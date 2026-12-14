// npm run fishtest — fishing (M10 first cut): cast, become the hook, swim the lure, a nibble,
// the strike, the fight, the catch in the pack, cooking it. Shots: shots/fish-*.png. Env: EDEN_CHROME=<path>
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
  const sea = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    for (let r = 10; r <= 90; r += 4)
      for (let a = 0; a < 24; a++) {
        const x = p.x + Math.cos((a / 12) * Math.PI) * r;
        const z = p.z + Math.sin((a / 12) * Math.PI) * r;
        const hit = g.collider.raycast(x, 1, z, 0, -1, 0, 40);
        if (hit && g.waterAt(x, z).level - hit.y > 5) return { x, z };
      }
    return null;
  });
  say(Boolean(sea), 'there is deep water near the start');
  if (!sea) throw new Error('no water');
  await page.evaluate((s) => {
    const g = window.__EDEN__.game;
    g.inventory.hotbar[0] = { item: 'rod', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(0);
    g.inventory.touch();
    g.cast(s.x, s.z);
  }, sea);
  await steps(60);
  const view = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const s = g.fishing();
    return {
      on: s !== null,
      fish: s?.fish.map((f) => f.species.name) ?? [],
      under: document.body.classList.contains('eden-under'),
      hands: document.querySelector('.eden-prompt')?.classList.contains('eden-hidden'),
      ly: s?.ly,
      surface: s?.surface,
    };
  });
  say(
    view.on && view.fish.length > 0,
    'casting puts fish in the water round the lure',
    view.fish.join(', '),
  );
  say(view.under && view.ly < view.surface, 'you see from the hook, under the water');
  // Bring a fish in front of the camera for the picture, then swim the lure.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const s = g.fishing();
    const f = g.player.forward;
    const h = Math.hypot(f.x, f.z) || 1;
    s.fish.forEach((k, i) => {
      k.x = s.lx + (f.x / h) * (1.6 + i * 0.7) + (f.z / h) * (i - 2) * 0.5;
      k.z = s.lz + (f.z / h) * (1.6 + i * 0.7) - (f.x / h) * (i - 2) * 0.5;
      k.y = s.ly + (i - 2) * 0.12;
    });
  });
  await steps(8);
  await page.screenshot({ path: resolve(root, 'shots', 'fish-1-hook-view.png') });
  const l0 = await page.evaluate(() => [
    window.__EDEN__.game.fishing().lx,
    window.__EDEN__.game.fishing().lz,
  ]);
  await page.keyboard.down('KeyW');
  await steps(120);
  await page.keyboard.up('KeyW');
  const l1 = await page.evaluate(() => [
    window.__EDEN__.game.fishing().lx,
    window.__EDEN__.game.fishing().lz,
  ]);
  say(
    Math.hypot(l1[0] - l0[0], l1[1] - l0[1]) > 1.5,
    'W swims the lure the way you look',
    `${Math.hypot(l1[0] - l0[0], l1[1] - l0[1]).toFixed(1)} m in 2 s`,
  );
  // A nibble, the strike.
  await page.evaluate(() => {
    const s = window.__EDEN__.game.fishing();
    const f = s.fish[0];
    f.x = s.lx + 0.4;
    f.y = s.ly;
    f.z = s.lz;
    f.state = 'nibble';
    f.timer = 30;
  });
  await steps(4);
  await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
  await steps(8);
  const hooked = await page.evaluate(() => {
    window.__EDEN__.game.input.release('Mouse0');
    const s = window.__EDEN__.game.fishing();
    return {
      name: s.hooked?.species.name ?? null,
      bar: !document.querySelector('.eden-line').classList.contains('eden-hidden'),
    };
  });
  say(
    hooked.name !== null && hooked.bar,
    'a press on a nibble sets the hook and the line gauge appears',
    String(hooked.name),
  );
  await page.screenshot({ path: resolve(root, 'shots', 'fish-2-fight.png') });
  // Land it: the unit tests time whole fights; here the fish is nearly spent.
  await page.evaluate(() => {
    const s = window.__EDEN__.game.fishing();
    s.fish[0].state = 'hooked';
    s.hooked = s.fish[0];
    s.stamina = 0.02;
    s.tension = 0.4;
    s.surging = false;
    window.__EDEN__.game.input.press('Mouse0');
  });
  await page.waitForFunction(() => window.__EDEN__.game.fishing() === null, null, {
    timeout: 240000,
  });
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  await steps(10);
  const got = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const all = [...g.inventory.pack.stacks, ...g.inventory.hotbar.filter(Boolean)].map(
      (s) => s.item,
    );
    return {
      fish: all.filter((i) => i.startsWith('fish-')),
      under: document.body.classList.contains('eden-under'),
    };
  });
  say(
    got.fish.length === 1,
    'the fish is in the pack and you are yourself again',
    got.fish.join(' '),
  );
  // It cooks at a furnace.
  const cook = await page.evaluate((id) => {
    const g = window.__EDEN__.game;
    g.crafting.stations.add('fire');
    const r = g.crafting.known().find((k) => k.id === `cook-${id.slice(5)}`);
    return r ? { out: r.out, blocked: g.crafting.blocked(r) } : null;
  }, got.fish[0] ?? 'fish-none');
  say(
    cook !== null && cook.out[0] === 'cooked-fish' && !cook.blocked,
    'and it can be cooked on a fire',
    JSON.stringify(cook),
  );
  // E reels in with nothing on.
  await page.evaluate((s) => window.__EDEN__.game.cast(s.x, s.z), sea);
  await steps(10);
  await page.keyboard.press('KeyE');
  await steps(10);
  say(await page.evaluate(() => window.__EDEN__.game.fishing() === null), 'E reels the line in');
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
