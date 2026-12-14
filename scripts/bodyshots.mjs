// npm run bodyshots — your own body in first person: bare hands, looking down, a tool held and
// swung, a torch, a rifle, and the same from behind. Shots: shots/body-*.png.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle'],
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${server.resolvedUrls.local[0]}?seed=2024&perf=0&touch=0&time=0.42&god=1`);
await page.waitForFunction(() => window.__EDEN__?.game?.persona?.person?.shown, null, {
  timeout: 240000,
});
await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, { timeout: 240000 });
await page.addStyleTag({
  content: '.lil-gui, .eden-hint, .eden-stats, .eden-prompt { display: none !important; }',
});
await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
const frames = async (n) => {
  const from = await page.evaluate(() => window.__EDEN__.frame);
  await page.waitForFunction((to) => window.__EDEN__.frame >= to, from + n, { timeout: 240000 });
};
const set = (item, pitch) =>
  page.evaluate(
    ([item, pitch]) => {
      const g = window.__EDEN__.game;
      g.inventory.hotbar[0] = item ? { item, n: 1, x: 0, y: 0, rot: false } : null;
      g.inventory.select(0);
      g.player.setPose(g.player.pos.x, g.player.pos.y, g.player.pos.z, 215, pitch);
    },
    [item, pitch],
  );
const shot = async (name) => page.screenshot({ path: resolve(root, 'shots', `body-${name}.png`) });
const only = process.argv.slice(2);
const want = (n) => only.length === 0 || only.includes(n);
for (const [name, item, pitch] of [
  ['bare', null, -6],
  ['down', null, -55],
  ['axe', 'axe-stone', -6],
  ['torch', 'torch', -6],
  ['rifle', 'rifle', -6],
  ['knife', 'knife', -25],
]) {
  if (!want(name)) continue;
  await set(item, pitch);
  await frames(5);
  await shot(name);
  if (name === 'axe') {
    await page.evaluate(() => window.__EDEN__.game.persona.act('swing'));
    await frames(2);
    await shot('axe-swing');
    await frames(8);
  }
}
if (want('third')) {
  await page.keyboard.press('F5');
  for (const [name, item] of [
    ['third', 'axe-stone'],
    ['third-gun', 'rifle'],
    ['third-bare', null],
  ]) {
    await set(item, -6);
    await frames(6);
    await page.screenshot({
      path: resolve(root, 'shots', `body-${name}.png`),
      clip: { x: 470, y: 330, width: 240, height: 270 },
    });
  }
  await set('axe-stone', -6);
  await page.evaluate(() => window.__EDEN__.game.persona.act('swing'));
  await frames(2);
  await page.screenshot({
    path: resolve(root, 'shots', 'body-third-swing.png'),
    clip: { x: 470, y: 330, width: 240, height: 270 },
  });
}
console.log(
  JSON.stringify({
    errors,
    playing: await page.evaluate(() => window.__EDEN__.game.persona.person.playing),
  }),
);
await browser.close();
await server.close();
