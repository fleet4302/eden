// npm run biketest — the off-road bicycle (M15 first cut): stand it, ride it, steer it, get
// off, and find it after a reload. Shots: shots/bike-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&touch=0`;
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
let failed = 0;
const say = (ok, name, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  (${detail})` : ''}`);
};
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (!localStorage.getItem('eden:settings'))
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
      );
  });
  const page = await context.newPage();
  page.on('console', (m) =>
    m.type() === 'error'
      ? errors.push(m.text())
      : m.text().startsWith('DIAG') && console.log(m.text()),
  );
  page.on('pageerror', (e) => errors.push(e.message));
  const boot = async (time) => {
    await page.goto(`${base}&time=${time}`);
    await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
      timeout: 120000,
    });
    await page.addStyleTag({
      content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
    });
    await page.waitForFunction(
      () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
      null,
      {
        timeout: 180000,
      },
    );
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  };
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 400000,
    });
  };
  await boot(0.45);
  await steps(20);
  const hold = (item, n = 1) =>
    page.evaluate(
      ({ item, n }) => {
        const g = window.__EDEN__.game;
        g.inventory.hotbar[0] = { item, n, x: 0, y: 0, rot: false };
        g.inventory.select(0);
        g.inventory.touch();
      },
      { item, n },
    );
  const look = (yawAdd, pitch) =>
    page.evaluate(
      ({ yawAdd, pitch }) => {
        const p = window.__EDEN__.game.player;
        p.setPose(p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI + yawAdd, pitch);
      },
      { yawAdd, pitch },
    );
  const label = () => page.evaluate(() => window.__EDEN__.game.aim()?.label ?? '');
  /** Turn until the ground in front offers what we want (slopes vary). */
  const aimFor = async (want) => {
    for (let i = 0; i < 12; i++) {
      await look(i === 0 ? 0 : 30, -48);
      await steps(8);
      if ((await label()) === want) return want;
    }
    return label();
  };
  await hold('bike');
  const l1 = await aimFor('Stand the bicycle here');
  await page.keyboard.press('KeyE');
  await steps(12);
  const stood = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { n: g.bikes.length, left: g.inventory.count('bike') };
  });
  say(
    l1 === 'Stand the bicycle here' && stood.n === 1 && stood.left === 0,
    'the bicycle is stood where you look',
    `${l1}: ${JSON.stringify(stood)}`,
  );
  await hold('stick');
  await steps(12);
  const l2 = await label();
  await page.screenshot({ path: resolve(root, 'shots', 'bike-1-parked.png') });
  await page.keyboard.press('KeyE');
  await steps(12);
  const on = await page.evaluate(() => window.__EDEN__.game.cycling() !== null);
  say(l2 === 'Ride bicycle' && on, 'it is outlined and E puts you in the saddle', l2);
  // Find open ground: try headings until one lets it run.
  let best = { went: 0, speed: 0 };
  for (let turn = 0; turn < 6 && best.went < 12; turn++) {
    await page.evaluate((t) => {
      const g = window.__EDEN__.game;
      const b = g.cycling();
      b.speed = 0;
      b.yaw += t === 0 ? 0 : 1.05;
      g.player.yaw = b.yaw;
    }, turn);
    const p0 = await page.evaluate(() => [
      window.__EDEN__.game.cycling().x,
      window.__EDEN__.game.cycling().z,
    ]);
    await page.keyboard.down('KeyW');
    await steps(240);
    const p1 = await page.evaluate(() => {
      const b = window.__EDEN__.game.cycling();
      return { x: b.x, z: b.z, speed: b.speed };
    });
    if (turn === 0 || Math.hypot(p1.x - p0[0], p1.z - p0[1]) > best.went) {
      best = { went: Math.hypot(p1.x - p0[0], p1.z - p0[1]), speed: p1.speed };
      if (best.went >= 12)
        await page.screenshot({ path: resolve(root, 'shots', 'bike-2-riding.png') });
    }
    await page.keyboard.up('KeyW');
  }
  say(
    best.went > 12,
    'W pedals it away faster than you can walk',
    `${best.went.toFixed(1)} m in 4 s`,
  );
  // Back the way it came (known to be open), and lean on the bars.
  const y0 = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.cycling();
    b.yaw += Math.PI;
    b.speed = 0;
    g.player.yaw = b.yaw;
    return b.yaw;
  });
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await steps(90);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  const y1 = await page.evaluate(() => window.__EDEN__.game.cycling().yaw);
  say(Math.abs(y1 - y0) > 0.2, 'A and D steer', `${(y1 - y0).toFixed(2)} rad`);
  const follow = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.cycling();
    const hit = g.collider.raycast(b.x, b.y + 3, b.z, 0, -1, 0, 9);
    return hit ? Math.abs(hit.y - b.y) : 99;
  });
  say(follow < 0.4, 'the wheels stay on the ground', `${follow.toFixed(2)} m off it`);
  await page.keyboard.press('KeyE');
  await steps(40);
  const off = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.bikes[0];
    return {
      riding: g.cycling() !== null,
      d: Math.hypot(g.player.pos.x - b.x, g.player.pos.z - b.z),
      where: [b.x, b.z],
    };
  });
  say(!off.riding && off.d < 3, 'E gets you off beside it', JSON.stringify(off));
  await page.evaluate(() => window.__EDEN__.game.save());
  await boot(0.45);
  await steps(10);
  const kept = await page.evaluate(() => window.__EDEN__.game.bikes.map((b) => [b.x, b.z]));
  say(
    kept.length === 1 && Math.abs(kept[0][0] - off.where[0]) < 0.01,
    'after a reload the bicycle is where you left it',
    JSON.stringify(kept),
  );
  const craft = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    for (const id of ['plank', 'bar-copper', 'hide', 'cord', 'bike-frame', 'bike-wheel'])
      g.inventory.seen.add(id);
    return g.crafting.known().map((r) => r.id);
  });
  say(
    ['bike', 'bike-frame', 'bike-wheel'].every((id) => craft.includes(id)),
    'it is built from a frame and two wheels',
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
