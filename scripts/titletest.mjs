// npm run titletest — the title screen (feel pass C): three lamps, the lantern guttering, the
// things the dark shows, starting a world, coming back to it, erasing it. Shots: shots/title-*.png
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=4242&title=1&perf=0&time=0.45`;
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
const shotDir = resolve(root, 'shots');
const titleUp = (page) =>
  page.waitForFunction(() => window.__EDEN__?.title || window.__EDEN__?.error, null, {
    timeout: 120000,
  });
const rows = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.eden-title-row .eden-title-slot')].map((b) =>
      [...b.children].map((s) => s.textContent).join('|'),
    ),
  );
/** Hold the flame steady with `what` on show, draw, and photograph it. */
const pose = async (page, what, name, times = 1) => {
  const state = await page.evaluate(
    ({ what, times }) => {
      const t = window.__EDEN__.title;
      t.frozen = true;
      const d = t.director;
      for (let i = 0; i < times; i++) {
        d.force(what);
        if (i < times - 1) d.force(null);
      }
      for (let i = 0; i < 20; i++) d.update(1 / 60);
      // Hold a bright moment.
      d.light = 0.9;
      t.draw();
      return {
        shown: d.shown,
        closeness: d.closeness,
        heading: document.querySelector('.eden-title-name').textContent,
      };
    },
    { what, times },
  );
  await page.screenshot({ path: resolve(shotDir, `title-${name}.png`) });
  return state;
};
try {
  await mkdir(shotDir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (!localStorage.getItem('eden:settings'))
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
      );
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await titleUp(page);
  const first = await rows(page);
  say(
    first.length === 3 && first.every((r) => r.includes('Unlit') && r.includes('Begin')),
    'three unlit lamps on a first visit',
    first.join('  '),
  );
  say(await page.evaluate(() => !window.__EDEN__.game), 'the world is not loaded behind the title');
  // The flame gutters by itself and things come and go.
  const live = await page.evaluate(async () => {
    const d = window.__EDEN__.title.director;
    let low = 1;
    let high = 0;
    const seen = new Set();
    const t0 = performance.now();
    while (performance.now() - t0 < 9000) {
      await new Promise((r) => setTimeout(r, 30));
      low = Math.min(low, d.light);
      high = Math.max(high, d.light);
      if (d.shown) seen.add(d.shown);
    }
    return { low, high, flickers: d.flickers, seen: [...seen] };
  });
  say(
    live.flickers >= 1 && live.low < 0.1 && live.high > 0.7,
    'the lantern burns and gutters',
    `${live.flickers} flicker(s), light ${live.low.toFixed(2)} to ${live.high.toFixed(2)}`,
  );
  const plain = await pose(page, null, '1-lantern');
  say(plain.shown === null && plain.heading === 'LANTERNFALL', 'alone with the lantern');
  const far = await pose(page, 'figure', '2-figure-far');
  const near = await pose(page, 'figure', '3-figure-near', 3);
  say(
    far.shown === 'figure' && near.closeness > far.closeness,
    'a figure stands at the edge of the light, nearer each time',
    `${far.closeness} then ${near.closeness}`,
  );
  await page.evaluate(() => (window.__EDEN__.title.director.closeness = -1));
  const eyes = await pose(page, 'eyes', '4-eyes');
  const hang = await pose(page, 'hanging', '5-hanging');
  const hand = await pose(page, 'hand', '6-hand');
  say(
    eyes.shown === 'eyes' && hang.shown === 'hanging' && hand.shown === 'hand',
    'eyes, something hanging, a hand on the post',
  );
  const whisper = await pose(page, 'title', '7-whisper');
  say(
    whisper.heading !== 'LANTERNFALL' && whisper.heading.length > 4,
    'for one flicker the title reads something else',
    whisper.heading,
  );
  const back = await pose(page, null, '1-lantern');
  say(back.heading === 'LANTERNFALL', 'and then it is the title again');
  await page.evaluate(() => (window.__EDEN__.title.frozen = false));

  // Settings open over the title.
  await page.click('.eden-title-settings');
  const set = await page.evaluate(() => ({
    open: !document.querySelector('.eden-menu').classList.contains('eden-hidden'),
    rows: [...document.querySelectorAll('.eden-menu-row')].map((r) => r.firstChild.textContent),
  }));
  say(
    set.open && set.rows.includes('UI style') && !set.rows.includes('Quit to title'),
    'settings open from the title',
    set.rows.join(', '),
  );
  await page.screenshot({ path: resolve(shotDir, 'title-8-settings.png') });
  await page.click('.eden-menu-row');

  // Begin a world in the second lamp.
  await page.click('.eden-title-row:nth-child(2) .eden-title-slot');
  await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
    timeout: 180000,
  });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 240000 },
  );
  await page.waitForFunction(() => !document.querySelector('.eden-title'), null, {
    timeout: 60000,
  });
  say(true, 'choosing a lamp loads the world and the title fades away');
  await page.waitForTimeout(1500);
  // Pause menu has the way back.
  const quit = await page.evaluate(async () => {
    const g = window.__EDEN__.game;
    await g.save();
    g.menu().toggle(true);
    return [...document.querySelectorAll('.eden-menu-row')].map((r) => r.firstChild.textContent);
  });
  say(quit.includes('Quit to title'), 'the pause menu can quit to the title', quit.join(', '));
  await page.evaluate(() =>
    [...document.querySelectorAll('.eden-menu-row')]
      .find((r) => r.textContent.startsWith('Quit to title'))
      .click(),
  );
  await page.waitForFunction(() => window.__EDEN__?.title && !window.__EDEN__?.game, null, {
    timeout: 120000,
  });
  const second = await rows(page);
  say(
    second[1].includes('Continue') && second[0].includes('Unlit') && second[2].includes('Unlit'),
    'back at the title the lamp is lit and offers Continue',
    second.join('  '),
  );
  await page.screenshot({ path: resolve(shotDir, 'title-9-continue.png') });
  // Erase asks twice.
  await page.click('.eden-title-erase');
  const asked = await rows(page);
  const armed = await page.evaluate(() => document.querySelector('.eden-title-erase').textContent);
  say(
    asked[1].includes('Continue') && /for good/.test(armed),
    'Erase asks before it does it',
    armed,
  );
  await page.click('.eden-title-erase');
  await page.waitForTimeout(600);
  const gone = await rows(page);
  const saved = await page.evaluate(
    () =>
      new Promise((res) => {
        const open = indexedDB.open('eden-save-w' + (window.__EDEN__.worldVersion ?? ''), 2);
        open.onerror = () => res('no-db');
        open.onsuccess = () => {
          try {
            const r = open.result.transaction('meta').objectStore('meta').get(4242);
            r.onsuccess = () => res(r.result ? 'still-there' : 'wiped');
            r.onerror = () => res('err');
          } catch {
            res('no-store');
          }
        };
      }),
  );
  say(
    gone.every((r) => r.includes('Unlit')),
    'the second press empties the lamp',
    gone.join('  '),
  );
  say(saved !== 'still-there', 'and the saved world is gone with it', saved);
  await context.close();

  // A phone, held sideways.
  const phone = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const pp = await phone.newPage();
  pp.on('pageerror', (e) => errors.push(e.message));
  await pp.goto(url + '&touch=1');
  await titleUp(pp);
  await pose(pp, 'eyes', '10-phone');
  const fit = await pp.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll('.eden-title-slot, .eden-title-name')) {
      const r = b.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
        out.push(b.textContent);
      if (b.classList.contains('eden-title-slot') && r.height < 43) out.push(`short ${r.height}`);
    }
    return out;
  });
  say(fit.length === 0, 'on a phone everything fits and is big enough to tap', fit.join(', '));
  await phone.close();
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
