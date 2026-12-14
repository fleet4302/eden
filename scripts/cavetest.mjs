// npm run cavetest — caves (2026-12-11): finds the nearest cave, checks you can walk in, that
// it goes dark, that the painted wall cannot be read without a light and can with one, that
// the cache and hearth can be searched, and photographs the mouth and the wall by torchlight
// (shots/cave-*.png). Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(process.env.EDEN_SEED || 1337);
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.45&touch=0&god=1`;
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
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 5, quality: 'high' } }),
    );
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
    timeout: 120000,
  });
  await page.addStyleTag({
    content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
  });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 180000 },
  );
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.tod.paused = true;
    g.input.touchLook = true;
  });

  const cave = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    const all = g.generated.cavesNear(p.x, p.z, 3200);
    all.sort(
      (a, b) =>
        Math.hypot(a.mouth.x - p.x, a.mouth.z - p.z) - Math.hypot(b.mouth.x - p.x, b.mouth.z - p.z),
    );
    const c = all[0];
    if (!c) return null;
    return {
      count: all.length,
      mouth: c.mouth,
      inX: c.inX,
      inZ: c.inZ,
      wall: c.wall,
      cache: c.cache,
      hearth: c.hearth,
      den: c.den,
      dist: Math.hypot(c.mouth.x - p.x, c.mouth.z - p.z),
    };
  });
  say(
    !!cave,
    'there is a cave within 3 km of the spawn',
    cave ? `${cave.count} caves, nearest ${Math.round(cave.dist)} m` : '',
  );
  if (!cave) throw new Error('no cave to test');
  say(cave.count < 40, 'caves are rare', `${cave.count} within 3.2 km`);

  const settle = async (ms) => {
    await page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.columnReady(g.player.pos.x, g.player.pos.z) && g.chunks.isSettled();
      },
      null,
      { timeout: 300000 },
    );
    await page.waitForTimeout(ms);
  };
  const shot = (name) =>
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `cave-${name}.png`) });
  /** Drop the player onto the cave floor at a point and face along (fx, fz). */
  const standAt = (x, y, z, fx, fz, pitch = 0) =>
    page.evaluate(
      async ({ x, y, z, fx, fz, pitch }) => {
        const g = window.__EDEN__.game;
        g.setMode('walk');
        g.player.setPose(x, y + 0.4, z);
        // Forward is (-sin yaw, -cos yaw).
        g.player.yaw = Math.atan2(-fx, -fz);
        g.player.pitch = pitch;
        await new Promise((r) => setTimeout(r, 2500));
        const t0 = performance.now();
        while (!g.player.grounded && performance.now() - t0 < 30000)
          await new Promise((r) => setTimeout(r, 200));
        return { y: g.player.pos.y, grounded: g.player.grounded };
      },
      { x, y, z, fx, fz, pitch },
    );

  // From outside: the mouth is a dark hole in the face, with signs beside it.
  await page.evaluate((c) => {
    const g = window.__EDEN__.game;
    g.setMode('walk');
    g.player.setPose(c.mouth.x - c.inX * 4, c.mouth.y + 2, c.mouth.z - c.inZ * 4);
    g.setMode('fly');
    g.fly.setPose(
      c.mouth.x - c.inX * 11 - c.inZ * 2,
      c.mouth.y + 2.6,
      c.mouth.z - c.inZ * 11 + c.inX * 2,
    );
    g.fly.lookAt(c.mouth.x + c.inX * 2, c.mouth.y + 0.8, c.mouth.z + c.inZ * 2);
  }, cave);
  await settle(10000);
  await shot('mouth');
  const way = await page.evaluate((c) => {
    const g = window.__EDEN__.game;
    // A ray down the way in, at chest height, following the floor's fall.
    const d = Math.hypot(1, 0.17);
    const hit = g.collider.raycast(
      c.mouth.x,
      c.mouth.y + 1.2,
      c.mouth.z,
      c.inX / d,
      -0.17 / d,
      c.inZ / d,
      9,
    );
    const roof = g.collider.raycast(
      c.mouth.x + c.inX * 7,
      c.mouth.y - 0.4,
      c.mouth.z + c.inZ * 7,
      0,
      1,
      0,
      8,
    );
    return {
      clear: hit ? hit.t : 9,
      roof: roof ? roof.y - (c.mouth.y - 1.4) : null,
      shown: g.caveView.count,
    };
  }, cave);
  say(way.clear > 7, 'the way in is open', `clear for ${way.clear.toFixed(1)} m`);
  say(
    way.roof !== null && way.roof > 1.9,
    'with a roof you can stand under',
    `${way.roof?.toFixed(2)} m of headroom`,
  );
  say(way.shown > 0, 'the things in the cave are there');

  // Walk in: stand at the hearth. It is dark, and you are deep.
  const h = await standAt(cave.hearth.x, cave.hearth.y, cave.hearth.z, cave.inX, cave.inZ);
  await settle(6000);
  const inside = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    return {
      depth: g.caveDepth(),
      dark: g.tod.cave,
      roof: g.collider.raycast(p.x, p.y + 1.7, p.z, 0, 1, 0, 9) !== null,
    };
  });
  say(
    h.grounded && Math.abs(h.y - cave.hearth.y) < 1.2,
    'you can stand on the floor of the first chamber',
    `feet ${h.y.toFixed(2)}, floor ${cave.hearth.y.toFixed(2)}`,
  );
  say(inside.depth > 8, 'the game knows you are deep in a cave', `${inside.depth.toFixed(1)} m in`);
  say(inside.dark > 0.9, 'and it is black in there', `dark ${inside.dark.toFixed(2)}`);
  say(inside.roof, 'there is rock overhead: out of the rain');
  await shot('dark');
  const hearth = await page.evaluate(async (c) => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    g.player.setPose(c.hearth.x - c.inX * 1.1, p.y + 0.2, c.hearth.z - c.inZ * 1.1);
    g.player.yaw = Math.atan2(-c.inX, -c.inZ);
    await new Promise((r) => setTimeout(r, 2500));
    g.player.pitch = Math.atan2(c.hearth.y + 0.3 - (g.player.pos.y + 1.6), 1.1);
    await new Promise((r) => setTimeout(r, 1500));
    const label = g.aim()?.label ?? null;
    const before =
      g.inventory.count('stick') + g.inventory.count('stone') + g.inventory.count('flint');
    g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
    await new Promise((r) => setTimeout(r, 3000));
    const after =
      g.inventory.count('stick') + g.inventory.count('stone') + g.inventory.count('flint');
    return { label, got: after - before, again: g.aim()?.label ?? null };
  }, cave);
  say(
    hearth.label === 'Rake through the old hearth',
    'the old hearth can be raked through',
    `${hearth.label}`,
  );
  say(hearth.got > 0, 'and gives something', `${hearth.got} things`);
  say(hearth.again !== 'Rake through the old hearth', 'but only once');

  // The painted wall: not without a light; with one, it is read and teaches.
  const w = cave.wall;
  await standAt(w.x + w.nx * 2.7, w.y - 1.55, w.z + w.nz * 2.7, -w.nx, -w.nz);
  await settle(5000);
  const read = await page.evaluate(async (w) => {
    const g = window.__EDEN__.game;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    g.player.pitch = Math.atan2(w.y - (g.player.pos.y + 1.6), 2.7);
    await wait(1500);
    const darkLabel = g.aim()?.label ?? null;
    const known = g.crafting.known().length;
    g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
    await wait(2500);
    const learnedDark = g.crafting.known().length - known;
    // Light a torch.
    g.inventory.hotbar[0] = { item: 'torch', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(0);
    g.inventory.touch();
    await wait(3000);
    const litLabel = g.aim()?.label ?? null;
    g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
    const note = document.querySelector('.eden-note');
    const t1 = performance.now();
    while (!note.classList.contains('eden-note-long') && performance.now() - t1 < 30000)
      await wait(200);
    return {
      darkLabel,
      learnedDark,
      litLabel,
      text: note.textContent,
      long: note.classList.contains('eden-note-long'),
      learned: g.crafting.known().length - known,
      hand: g.inventory.hand()?.item ?? null,
    };
  }, w);
  say(
    read.darkLabel === 'Too dark to make anything out',
    'without a light the wall cannot be read',
    `${read.darkLabel}`,
  );
  say(read.learnedDark === 0, 'and teaches nothing');
  say(
    read.litLabel === 'Study the paintings',
    'with a torch in hand it can be studied',
    `${read.litLabel} (holding ${read.hand})`,
  );
  say(read.long && read.text.length > 40, 'studying it tells you what is painted there', read.text);
  say(read.learned > 0, 'and you learn to make something from it', `${read.learned} recipes`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: resolve(root, 'shots', 'cave-wall.png') });

  // The cache.
  const cache = await page.evaluate(async (c) => {
    const g = window.__EDEN__.game;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const k = c.cache;
    // Come at it from the middle of the chamber.
    const dx = c.wall.x - k.x;
    const dz = c.wall.z - k.z;
    const d = Math.hypot(dx, dz);
    g.player.setPose(k.x + (dx / d) * 1.1, g.player.pos.y + 0.2, k.z + (dz / d) * 1.1);
    g.player.yaw = Math.atan2(dx / d, dz / d);
    await wait(2500);
    g.player.pitch = Math.atan2(k.y + 0.35 - (g.player.pos.y + 1.6), 1.1);
    await wait(1500);
    const label = g.aim()?.label ?? null;
    const before = g.inventory.count('flint');
    g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
    await wait(3000);
    return { label, flint: g.inventory.count('flint') - before };
  }, cave);
  say(cache.label === 'Search the cache', 'a cache lies in the painted chamber', `${cache.label}`);
  say(cache.flint >= 2, 'and holds flint at least', `${cache.flint} flint`);

  // Back outside, the light comes back.
  await page.evaluate((c) => {
    const g = window.__EDEN__.game;
    g.player.setPose(c.mouth.x - c.inX * 8, c.mouth.y + 2, c.mouth.z - c.inZ * 8);
  }, cave);
  await page.waitForTimeout(8000);
  const out = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { depth: g.caveDepth(), dark: g.tod.cave };
  });
  say(
    out.depth < 0 && out.dark < 0.1,
    'outside, the day comes back',
    `dark ${out.dark.toFixed(2)}`,
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall cave checks passed');
process.exit(failed ? 1 : 0);
