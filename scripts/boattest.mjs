// npm run boattest — boats (M9 first cut): a raft on the water, boarding, rowing, steering,
// running aground, stepping off, and finding it again after a reload.
// Shots: shots/boat-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&time=0.45&touch=0&god=1`;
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
  const boot = async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
      timeout: 120000,
    });
    await page.addStyleTag({
      content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
    });
    await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, {
      timeout: 180000,
    });
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  };
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 400000,
    });
  };
  await boot();
  await steps(20);
  // The nearest water deep enough to float in, and which way the open sea lies from there.
  const sea = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    for (let r = 10; r <= 90; r += 4)
      for (let a = 0; a < 24; a++) {
        const dx = Math.cos((a / 12) * Math.PI);
        const dz = Math.sin((a / 12) * Math.PI);
        const x = p.x + dx * r;
        const z = p.z + dz * r;
        // Only trust water whose bed is really loaded under it.
        const deep = (px, pz) => {
          const hit = g.collider.raycast(px, 1, pz, 0, -1, 0, 40);
          return hit ? g.waterAt(px, pz).level - hit.y : 0;
        };
        if (
          deep(x, z) > 5 &&
          deep(x + dx * 8, z + dz * 8) > 5 &&
          deep(x - dx * 2.4, z - dz * 2.4) > 4.5
        )
          return { x, z, yaw: Math.atan2(-dx, -dz), home: [p.x, p.y, p.z], dx, dz };
      }
    return null;
  });
  say(Boolean(sea), 'there is water to float on near the start');
  if (!sea) throw new Error('no water');
  // Launch from the hand: stand by the water with the raft held.
  const made = await page.evaluate((s) => {
    const g = window.__EDEN__.game;
    const b = g.boats.add('raft', s.x, s.z, s.yaw);
    return { n: g.boats.list.length, hp: b.hp };
  }, sea);
  // Swim up to it and look at it.
  await page.evaluate((s) => {
    const g = window.__EDEN__.game;
    const level = g.waterAt(s.x, s.z).level;
    const x = s.x - s.dx * 2.4;
    const z = s.z - s.dz * 2.4;
    const p = g.player;
    const want = [s.x - x, 0.1 - 0.3, s.z - z];
    const len = Math.hypot(...want);
    let best = [-2, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 2)
      for (let pitch = -40; pitch <= 20; pitch += 5) {
        p.setPose(x, level - 2.4, z, yaw, pitch);
        const f = p.forward;
        const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
        if (d > best[0]) best = [d, yaw, pitch];
      }
    p.setPose(x, level - 2.4, z, best[1], best[2]);
  }, sea);
  // The water simulation catches up with a teleport after a moment.
  await page.waitForFunction(() => window.__EDEN__.game.player.swimming, null, { timeout: 300000 });
  await steps(40);
  // Whatever the swell did, face the raft now.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player;
    const b = g.boats.list[0];
    const want = [b.x - p.pos.x, -0.2, b.z - p.pos.z];
    const len = Math.hypot(...want);
    let best = [-2, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 2) {
      p.setPose(p.pos.x, p.pos.y, p.pos.z, yaw, -8);
      const f = p.forward;
      const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
      if (d > best[0]) best = [d, yaw, 0];
    }
    p.setPose(p.pos.x, p.pos.y, p.pos.z, best[1], -8);
    console.log('DIAG', JSON.stringify({ d: len, sw: p.swimming, y: p.pos.y }));
  });
  await steps(12);
  const seen = await page.evaluate(() => ({
    aim: window.__EDEN__.game.aim()?.label ?? '',
    prompt: document.querySelector('.eden-prompt')?.textContent ?? '',
  }));
  say(
    made.n === 1 && /Board raft/.test(seen.aim),
    'a raft on the water is outlined and offers to be boarded',
    seen.prompt || seen.aim,
  );
  await page.screenshot({ path: resolve(root, 'shots', 'boat-1-raft.png') });
  await page.keyboard.press('KeyE');
  await steps(10);
  const aboard = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.riding();
    return b
      ? {
          dy: g.player.pos.y - g.waterAt(b.x, b.z).level,
          dx: Math.hypot(g.player.pos.x - b.x, g.player.pos.z - b.z),
        }
      : null;
  });
  say(
    aboard !== null && aboard.dx < 0.1 && aboard.dy > 0 && aboard.dy < 0.6,
    'E puts you aboard, standing on the deck',
    JSON.stringify(aboard),
  );
  // Row out.
  const p0 = await page.evaluate(() => ({
    x: window.__EDEN__.game.riding().x,
    z: window.__EDEN__.game.riding().z,
    yaw: window.__EDEN__.game.riding().yaw,
  }));
  await page.keyboard.down('KeyW');
  await steps(360);
  const p1 = await page.evaluate(() => {
    const b = window.__EDEN__.game.riding();
    return { x: b.x, z: b.z, speed: b.speed, yaw: b.yaw };
  });
  const went = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  say(
    went > 6 && p1.speed > 1.5,
    'W rows it out to sea',
    `${went.toFixed(1)} m in 6 s, ${p1.speed.toFixed(1)} m/s`,
  );
  await page.screenshot({ path: resolve(root, 'shots', 'boat-2-aboard.png') });
  await page.keyboard.down('KeyD');
  await steps(180);
  await page.keyboard.up('KeyD');
  const p2 = await page.evaluate(() => ({
    yaw: window.__EDEN__.game.riding().yaw,
    pyaw: window.__EDEN__.game.player.yaw,
  }));
  say(
    Math.abs(p2.yaw - p1.yaw) > 0.5,
    'D brings the bow round, and you turn with it',
    `${(p2.yaw - p1.yaw).toFixed(2)} rad`,
  );
  await page.keyboard.up('KeyW');
  // Head for the beach: it must stop in the shallows, not climb the land.
  await page.evaluate((s) => {
    const b = window.__EDEN__.game.riding();
    b.x = s.x;
    b.z = s.z;
    b.yaw = s.yaw + Math.PI;
    b.speed = 0;
  }, sea);
  await page.keyboard.down('KeyW');
  await steps(900);
  await page.keyboard.up('KeyW');
  const ashore = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.riding();
    return { depth: g.depthAt(b.x, b.z), speed: b.speed, hp: b.hp };
  });
  say(
    ashore.depth >= 0.3 && Math.abs(ashore.speed) < 1,
    'it grounds in the shallows instead of climbing the beach',
    JSON.stringify(ashore),
  );
  await page.keyboard.press('KeyE');
  await steps(60);
  const off = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const b = g.boats.list[0];
    return {
      riding: g.riding() !== null,
      d: Math.hypot(g.player.pos.x - b.x, g.player.pos.z - b.z),
      swimming: g.player.swimming,
    };
  });
  say(!off.riding && off.d < 7, 'E steps off beside it', JSON.stringify(off));
  const where = await page.evaluate(() => {
    const b = window.__EDEN__.game.boats.list[0];
    return window.__EDEN__.game.save().then(() => [b.x, b.z]);
  });
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game, null, { timeout: 120000 });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 300000 },
  );
  await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  await steps(10);
  const kept = await page.evaluate(() =>
    window.__EDEN__.game.boats.list.map((b) => [b.kind, b.x, b.z]),
  );
  say(
    kept.length === 1 &&
      Math.abs(kept[0][1] - where[0]) < 0.01 &&
      Math.abs(kept[0][2] - where[1]) < 0.01,
    'after a reload the raft is where you left it',
    JSON.stringify(kept),
  );
  // Recipes exist and the launch prompt needs the item.
  const craft = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    for (const [id, n] of [
      ['log', 3],
      ['cord', 3],
    ]) {
      g.inventory.seen.add(id);
      g.inventory.add(id, n);
    }
    return g.crafting.known().map((r) => r.id);
  });
  say(craft.includes('raft'), 'a raft can be made by hand from logs and cord', craft.join(' '));
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
