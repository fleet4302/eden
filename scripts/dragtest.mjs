// npm run dragtest — drags items in the pack with real touch events on a phone-sized page.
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
const ctx = await browser.newContext({
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
});
const tp = await ctx.newPage();
const errors = [];
tp.on('pageerror', (e) => errors.push(e.message));
await tp.goto(`${server.resolvedUrls?.local[0]}?seed=1337&perf=0&touch=1`);
await tp.waitForFunction(() => window.__EDEN__?.game, null, { timeout: 120000 });
await tp.waitForTimeout(2000);
const cdp = await ctx.newCDPSession(tp);
const touch = (type, pts) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })),
  });
await tp.evaluate(() => {
  const g = window.__EDEN__.game;
  g.inventory.add('log', 1);
  g.inventory.add('stick', 4);
  g.inventory.add('axe-stone', 1);
  g.invUi().toggle();
});
await tp.waitForTimeout(500);
const box = await tp.locator('.eden-pack-grid').boundingBox();
const size = await tp.evaluate(() => window.__EDEN__.game.invUi().cell);
const cell = (x, y) => [box.x + x * size + size / 2, box.y + y * size + size / 2];
const log0 = await tp.evaluate(() => {
  const s = window.__EDEN__.game.inventory.pack.stacks.find((q) => q.item === 'log');
  return { x: s.x, y: s.y, rot: s.rot };
});
// Drag the log by its middle square two rows down and one across.
const from = log0.rot ? cell(log0.x + 1, log0.y) : cell(log0.x, log0.y + 1);
const to = [from[0] + size * 2, from[1] + size];
await touch('touchStart', [from]);
for (let i = 1; i <= 6; i++) {
  await touch('touchMove', [
    [from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6],
  ]);
  await tp.waitForTimeout(40);
}
const mid = await tp.evaluate(() => {
  const c = document.querySelector('.eden-item-held');
  const r = c.getBoundingClientRect();
  return {
    hidden: c.classList.contains('eden-hidden'),
    left: Math.round(r.left),
    top: Math.round(r.top),
  };
});
await touch('touchEnd', []);
await tp.waitForTimeout(200);
const log1 = await tp.evaluate(() => {
  const g = window.__EDEN__.game;
  const s = g.inventory.pack.stacks.find((q) => q.item === 'log');
  return { s: s && { x: s.x, y: s.y }, held: g.invUi().held && g.invUi().held.item };
});
// Drag the sticks onto hotbar slot 4.
const st = await tp.evaluate(() => {
  const s = window.__EDEN__.game.inventory.pack.stacks.find((q) => q.item === 'stick');
  return { x: s.x, y: s.y };
});
const slot = await tp.locator('.eden-slot').nth(3).boundingBox();
const a = cell(st.x, st.y);
const b = [slot.x + 23, slot.y + 23];
await touch('touchStart', [a]);
for (let i = 1; i <= 6; i++) {
  await touch('touchMove', [[a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6]]);
  await tp.waitForTimeout(40);
}
await touch('touchEnd', []);
await tp.waitForTimeout(200);
const hot = await tp.evaluate(() => window.__EDEN__.game.inventory.hotbar.map((s) => s && s.item));
await tp.screenshot({ path: resolve(root, 'shots', 'm8-3-phone-pack.png') });
const ok =
  !mid.hidden &&
  log1.held === null &&
  log1.s?.x === 2 &&
  log1.s?.y === 1 &&
  hot[3] === 'stick' &&
  errors.length === 0;
console.log(
  `${ok ? '✓' : '✗'} touch drag moves a log in the pack and sticks onto the hotbar`,
  JSON.stringify({ log1, hot }),
  errors,
);
process.exitCode = ok ? 0 : 1;
await browser.close();
await server.close();
