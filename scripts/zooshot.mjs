// node scripts/zooshot.mjs — stands one of every animal in rows and photographs them
// (shots/zoo-*.png), to check the converted models and the code-built ones side by side.
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=1337&perf=0&time=0.45&touch=0&god=1`;
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle'],
});
const errors = [];
try {
  const page = await (
    await browser.newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game, null, { timeout: 120000 });
  await page.addStyleTag({
    content: '.lil-gui, .eden-hint, .eden-stats, .eden-prompt { display: none !important; }',
  });
  await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, { timeout: 180000 });
  const info = await page.evaluate(async (pose) => {
    const g = window.__EDEN__.game;
    g.tod.paused = true;
    g.animals.update = () => [];
    g.animals.list.length = 0;
    const names = Object.keys(await g.models.ready());
    await g.models.loadAll(names);
    const p = g.player.pos;
    const ground = () => p.y + 60;
    const made = g.beasts.zoo(p.x - 11, p.z + 6, ground, pose);
    return {
      failed: g.models.failed,
      loaded: g.models.count,
      n: made.length,
      at: [p.x, p.y, p.z],
      rows: Math.ceil(made.length / 8),
    };
  }, process.env.POSE || 'still');
  console.log(JSON.stringify(info));
  for (let row = 0; row < info.rows; row++) {
    for (const half of [0, 1]) {
      await page.evaluate(
        ({ at, row, half }) => {
          const g = window.__EDEN__.game;
          g.setMode('fly');
          const x = at[0] - 11 + 4.8 + half * 12.8;
          const z = at[2] + 6 + row * 4;
          g.fly.setPose(x, at[1] + 61.2, z - 8.5);
          g.fly.lookAt(x, at[1] + 60.9, z);
        },
        { at: info.at, row, half },
      );
      await page.waitForTimeout(6000);
      await page
        .locator('#eden-canvas')
        .screenshot({ path: resolve(root, 'shots', `zoo-${row}${half}.png`) });
    }
  }
  console.log('errors', errors.slice(0, 5));
} finally {
  await browser.close();
  await server.close();
}
