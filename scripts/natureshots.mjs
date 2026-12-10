// npm run natureshots — finds a flower patch, a reed bank and a shell beach near the spawn and
// photographs each (shots/nature-*.png), then reports how many crabs came out on the beach.
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = 1337;
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.5&touch=0`;
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle'],
});
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 6, quality: 'high' } }),
    );
  });
  const page = await context.newPage();
  const errors = [];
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
  // Scan the generator for the richest column of each kind of ground cover.
  const spots = await page.evaluate(async (seed) => {
    const { WorldGen } = await import('/src/world/density.ts');
    const { placeProps, GRASS_STRIDE } = await import('/src/world/props.ts');
    const gen = new WorldGen(seed);
    const p = window.__EDEN__.game.player.pos;
    const c0x = Math.floor(p.x / 32);
    const c0z = Math.floor(p.z / 32);
    const best = {};
    for (let cz = c0z - 40; cz <= c0z + 40; cz++)
      for (let cx = c0x - 40; cx <= c0x + 40; cx++) {
        const g = placeProps(seed, gen.sampleColumn(cx, cz)).grass;
        const sum = {};
        for (let i = 0; i < g.length; i += GRASS_STRIDE) {
          const k = g[i + 5];
          if (k < 4) continue;
          const s = (sum[k] ??= { n: 0, x: 0, y: 0, z: 0 });
          s.n++;
          s.x += cx * 32 + g[i];
          s.y += g[i + 1];
          s.z += cz * 32 + g[i + 2];
        }
        for (const [k, s] of Object.entries(sum))
          if (!best[k] || s.n > best[k].n)
            best[k] = { n: s.n, x: s.x / s.n, y: s.y / s.n, z: s.z / s.n };
      }
    return best;
  }, seed);
  console.log('richest columns:', JSON.stringify(spots));
  const names = { 4: 'flowers', 5: 'reeds', 6: 'shells', 7: 'heather' };
  for (const [k, s] of Object.entries(spots)) {
    await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      g.player.setPose(s.x - 4, s.y + 1.5, s.z - 4);
      g.player.yaw = Math.atan2(-4, -4) + Math.PI;
      g.player.pitch = -0.3;
    }, s);
    await page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.columnReady(g.player.pos.x, g.player.pos.z) && g.chunks.isSettled();
      },
      null,
      { timeout: 240000 },
    );
    await page.waitForTimeout(k === '6' ? 25000 : 6000);
    const info = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { crabs: g.crabs.count, y: g.player.pos.y, grounded: g.player.grounded };
    });
    console.log(names[k], JSON.stringify(s), JSON.stringify(info));
    await page
      .locator('#eden-canvas')
      .screenshot({ path: resolve(root, 'shots', `nature-${names[k]}.png`) });
  }
  console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
} finally {
  await browser.close();
  await server.close();
}
