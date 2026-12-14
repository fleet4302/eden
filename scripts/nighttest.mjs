// npm run nighttest — the night (M11 first cut): watchers that only move unseen, light holding
// them off, hunters called by noise, dread. Shots: shots/night-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&time=0.02&touch=0`;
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
  // Wolves are tested elsewhere (hunttest); here they would muddy who did what.
  await page.evaluate(() => {
    window.__EDEN__.game.animals.update = () => [];
  });
  const dark = await page.evaluate(() => window.__EDEN__.game.dark());
  say(dark > 0.6, 'it is night', `darkness ${dark.toFixed(2)}`);
  // Something comes.
  let came = false;
  for (let i = 0; i < 30 && !came; i++) {
    await steps(60);
    came = await page.evaluate(() =>
      window.__EDEN__.game.night.creatures.some((c) => c.kind === 'watcher'),
    );
  }
  say(came, 'in the dark, without a light, a watcher arrives');
  const place = (dist, ahead) =>
    page.evaluate(
      ({ dist, ahead }) => {
        const g = window.__EDEN__.game;
        const n = g.night;
        let c = n.creatures.find((k) => k.kind === 'watcher');
        if (!c) {
          c = {
            kind: 'watcher',
            x: 0,
            y: 0,
            z: 0,
            heading: 0,
            hp: 9999,
            state: 'stalk',
            timer: 0,
            tx: 0,
            tz: 0,
          };
          n.creatures.push(c);
        }
        n.creatures.length = 0;
        n.creatures.push(c);
        const f = g.player.forward;
        const h = Math.hypot(f.x, f.z) || 1;
        const s = ahead ? 1 : -1;
        c.x = g.player.pos.x + (f.x / h) * dist * s;
        c.z = g.player.pos.z + (f.z / h) * dist * s;
        c.y = g.player.pos.y;
      },
      { dist, ahead },
    );
  const dist = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      const c = g.night.creatures.find((k) => k.kind === 'watcher');
      return c ? Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) : -1;
    });
  await page.evaluate(() => {
    const p = window.__EDEN__.game.player;
    p.setPose(p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI, 0);
  });
  await place(11, true);
  await steps(150);
  const stared = await dist();
  say(
    Math.abs(stared - 11) < 0.3,
    'while you look at it, it does not move',
    `${stared.toFixed(1)} m`,
  );
  // Light it up for the picture: a torch reaches 8 m, so it stands just outside.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.hotbar[0] = { item: 'torch', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(0);
    g.inventory.touch();
  });
  await place(9.2, true);
  await steps(40);
  await page.screenshot({ path: resolve(root, 'shots', 'night-1-watcher.png') });
  // Behind you with a torch: it comes to the edge of the light and no nearer.
  await place(22, false);
  const h0 = await page.evaluate(() => window.__EDEN__.game.vitals.health);
  await steps(900);
  const held = await dist();
  const h1 = await page.evaluate(() => window.__EDEN__.game.vitals.health);
  say(
    held >= 7.5 && held < 11 && h1 >= h0,
    'behind you it comes on, but the torchlight holds it at the edge',
    `${held.toFixed(1)} m`,
  );
  // Put the torch away: it takes its touch.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.select(1);
  });
  await page.waitForFunction((h) => window.__EDEN__.game.vitals.health < h - 20, h1, {
    timeout: 300000,
  });
  const after = await page.evaluate(() => ({
    health: window.__EDEN__.game.vitals.health,
    left: window.__EDEN__.game.night.creatures.filter((c) => c.kind === 'watcher').length,
    panic: Number(document.body.style.getPropertyValue('--panic')),
  }));
  say(
    after.health < h1 - 20,
    'without a light it reaches you and takes its touch',
    `health ${h1.toFixed(0)} to ${after.health.toFixed(0)}`,
  );
  say(after.panic > 0.3, 'and dread closes in', `panic ${after.panic}`);
  await page.screenshot({ path: resolve(root, 'shots', 'night-2-dread.png') });
  // Noise calls the fast things.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.vitals.health = 100;
    g.night.creatures.length = 0;
    for (let i = 0; i < 4; i++) g.night.hear(g.player.pos.x, g.player.pos.z, 1);
  });
  await steps(30);
  const hunters = await page.evaluate(
    () => window.__EDEN__.game.night.creatures.filter((c) => c.kind === 'hunter').length,
  );
  say(hunters >= 1, 'enough noise in the dark calls hunters', `${hunters}`);
  await page.waitForFunction(
    () => {
      const g = window.__EDEN__.game;
      return (
        g.vitals.health < 90 &&
        g.night.creatures.some(
          (c) => c.kind === 'hunter' && Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) < 4,
        )
      );
    },
    null,
    { timeout: 300000 },
  );
  const bitten = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const h = g.night.creatures
      .filter((c) => c.kind === 'hunter')
      .sort(
        (a, b) =>
          Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) -
          Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z),
      )[0];
    const d = h ? Math.hypot(h.x - g.player.pos.x, h.z - g.player.pos.z) : -1;
    const fled = h ? !g.night.hit(h, 10) && h.state === 'flee' : false;
    const dead = h ? g.night.hit(h, 40) : false;
    return { d, fled, dead, health: g.vitals.health };
  });
  await page.screenshot({ path: resolve(root, 'shots', 'night-3-hunter.png') });
  say(
    bitten.d >= 0 && bitten.d < 4,
    'they run you down and bite',
    `${bitten.d.toFixed(1)} m, health ${bitten.health.toFixed(0)}`,
  );
  say(bitten.fled && bitten.dead, 'a blow drives one off and enough of them kill it');
  // Torch and lantern can be made.
  const craft = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    for (const id of ['stick', 'fibre', 'bar-copper', 'shell', 'cord']) g.inventory.seen.add(id);
    return g.crafting.known().map((r) => r.id);
  });
  say(
    craft.includes('torch') && craft.includes('lantern'),
    'a torch and a lantern can be made',
    craft.filter((c) => /torch|lantern/.test(c)).join(' '),
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
