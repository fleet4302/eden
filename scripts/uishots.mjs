// npm run uishots — the pack and crafting list in both UI themes, on a desktop and on a phone
// (shots/ui-*.png). Also checks the icons were drawn and nothing errors.
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = `${server.resolvedUrls?.local[0]}?seed=1337&perf=0&time=0.45`;
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle'],
});
await mkdir(resolve(root, 'shots'), { recursive: true });
let failed = 0;
const say = (ok, name, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  (${detail})` : ''}`);
};
try {
  for (const device of ['pc', 'phone']) {
    const phone = device === 'phone';
    const context = await browser.newContext(
      phone
        ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 720 } },
    );
    await context.addInitScript(() => {
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 5, quality: 'medium' } }),
      );
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}&touch=${phone ? 1 : 0}`);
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
    const info = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      const inv = g.inventory;
      inv.pack.resize(8, 5);
      for (const [item, n] of [
        ['log', 1],
        ['stick', 8],
        ['stone', 5],
        ['fibre', 12],
        ['reed', 3],
        ['shell', 3],
        ['bar-copper', 3],
        ['plank', 4],
        ['cord', 2],
        ['flint', 2],
        ['driftwood', 2],
        ['ore-copper', 4],
        ['axe-stone', 1],
        ['pick-copper', 1],
        ['shovel-stone', 1],
      ])
        inv.add(item, n);
      inv.hotbar[0].uses = 50;
      g.terraform.restore(
        g.terraform.stock.map((n, i) => (i === 4 ? 12 : i === 3 ? 7 : n)),
        4,
      );
      g.invUi().toggle();
      return {
        icons: document.querySelectorAll('.eden-pack-grid .eden-item-icon').length,
        stacks: inv.pack.stacks.length,
        recipes: g.crafting.known().length,
      };
    });
    say(
      info.icons === info.stacks && info.icons > 8,
      `${device}: every item in the pack has a drawn icon`,
      `${info.icons} of ${info.stacks}`,
    );
    for (const style of ['ledger', 'restraint']) {
      await page.evaluate((style) => {
        const g = window.__EDEN__.game;
        document.body.dataset.ui = style;
        g.invUi().render();
      }, style);
      if (!phone) {
        const box = await page.locator('.eden-pack-grid').boundingBox();
        await page.mouse.move(box.x + 46 * 0.5, box.y + 46 * 0.5);
        await page.mouse.move(box.x + 46 * 0.6, box.y + 46 * 0.6);
      }
      await page.waitForTimeout(1200);
      await page.screenshot({ path: resolve(root, 'shots', `ui-${device}-${style}.png`) });
      const fit = await page.evaluate(() => {
        const r = document.querySelector('.eden-pack-grid').getBoundingClientRect();
        const c = document.querySelector('.eden-craft').getBoundingClientRect();
        return (
          r.left >= 0 && r.bottom <= innerHeight && c.right <= innerWidth + 1 && r.right <= c.left
        );
      });
      say(fit, `${device} ${style}: the pack and the list fit on screen without overlapping`);
    }
    // Close it again and look at the bare HUD.
    await page.evaluate(() => window.__EDEN__.game.invUi().toggle());
    await page.waitForTimeout(600);
    await page.screenshot({ path: resolve(root, 'shots', `ui-${device}-hud.png`) });
    say(errors.length === 0, `${device}: no console errors`, errors.slice(0, 2).join(' | '));
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
