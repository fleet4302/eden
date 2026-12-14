// npm run helpshot — the How to play panel in the pause menu, on a PC and a phone, in both styles.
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
let failed = 0;
const say = (ok, name, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  (${detail})` : ''}`);
};
try {
  for (const [name, viewport, touch] of [
    ['pc', { width: 1280, height: 720 }, 0],
    ['phone', { width: 844, height: 390 }, 1],
  ]) {
    const context = await browser.newContext({
      viewport,
      hasTouch: touch === 1,
      isMobile: touch === 1,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(
      `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&time=0.45&touch=${touch}&god=1`,
    );
    await page.waitForFunction(() => window.__EDEN__?.game, null, { timeout: 120000 });
    await page.waitForFunction(
      () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
      null,
      { timeout: 180000 },
    );
    await page.evaluate(() => window.__EDEN__.game.menu().toggle(true));
    const rows = await page.evaluate(() => {
      [...document.querySelectorAll('.eden-menu-row')]
        .find((r) => r.textContent.startsWith('How to play'))
        .click();
      const box = document.querySelector('.eden-help');
      const r = box.getBoundingClientRect();
      return {
        heads: [...box.querySelectorAll('h3')].map((h) => h.textContent),
        fits: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        keys: box.textContent.includes('(E)'),
      };
    });
    say(
      rows.heads.length === 6 && rows.fits,
      `${name}: How to play opens with six sections and fits the screen`,
      rows.heads.join(', '),
    );
    say(rows.keys === (touch === 0), `${name}: keys are ${touch ? 'left out' : 'named'}`);
    await page.screenshot({ path: resolve(root, 'shots', `help-${name}.png`) });
    const back = await page.evaluate(() => {
      document.querySelector('.eden-menu-row').click();
      return [...document.querySelectorAll('.eden-menu-row')].map((r) => r.firstChild.textContent);
    });
    say(
      back.includes('How to play') && back.includes('Volume'),
      `${name}: and goes back to the menu`,
    );
    say(errors.length === 0, `${name}: no errors`, errors.join(' | '));
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
