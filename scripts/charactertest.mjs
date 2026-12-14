// npm run charactertest — character creation (2026-12-13): a new world asks who you are, the
// screen's tabs all work, Begin hands over the character, the body shows in third person, the
// save keeps it, a reload does not ask again, the mirror changes hair, the Drifter's map marks
// something. Shots: shots/char-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0`;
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
const settings = () => {
  if (!localStorage.getItem('eden:settings'))
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
    );
};
const watch = (page) => {
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
};
const game = async (page, url) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
    timeout: 180000,
  });
  await page.addStyleTag({
    content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
  });
};
const shown = (page) =>
  page.waitForFunction(() => window.__EDEN__.game.persona.screen?.person.shown, null, {
    timeout: 180000,
  });
// Let the preview draw the change before the picture is taken.
const settle = async (page, n = 3) => {
  const from = await page.evaluate(() => window.__EDEN__.game.persona.screen.frames);
  await page.waitForFunction((to) => window.__EDEN__.game.persona.screen.frames >= to, from + n, {
    timeout: 120000,
  });
};
const tab = async (page, name) => {
  await page.click(`.eden-char-tab[data-tab="${name}"]`);
  await settle(page, 8);
};
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(settings);
  const page = await context.newPage();
  watch(page);
  await game(page, `${base}&touch=0&time=0.4&character=1`);
  await page.waitForSelector('.eden-char:not(.eden-hidden)', { timeout: 120000 });
  say(true, 'a new world opens the character screen');
  await shown(page);
  const s0 = await page.evaluate(() => window.__EDEN__.game.steps());
  await settle(page, 6);
  const s1 = await page.evaluate(() => window.__EDEN__.game.steps());
  say(s1 === s0, 'the world waits behind it', `${s1 - s0} steps`);
  const pieces = await page.evaluate(() => window.__EDEN__.game.persona.screen.person.pieces);
  say(pieces >= 4, 'a whole person is drawn', `${pieces} pieces`);

  // Every tab, with a picture.
  await page.click('.eden-char-opt:has-text("Woman")');
  await shown(page);
  say(
    (await page.evaluate(() => window.__EDEN__.game.persona.screen.character.body)) === 'woman',
    'the body can be changed',
  );
  await page.click('.eden-char-opt:has-text("Man")');
  await page.$eval('.eden-char-slider input', (el) => {
    el.value = '100';
    el.dispatchEvent(new Event('input'));
  });
  const lines = await page.$eval('.eden-char-lines', (el) => el.textContent);
  say(/Stride \+4%/.test(lines), 'height shows its trade-offs', lines.slice(0, 60));
  await settle(page, 10);
  await page.screenshot({ path: resolve(root, 'shots/char-body.png') });
  await tab(page, 'face');
  await page.click('.eden-char-opt:has-text("Face 3")');
  await settle(page, 10);
  await page.screenshot({ path: resolve(root, 'shots/char-face.png') });
  await tab(page, 'hair');
  await page.click('.eden-char-opt:has-text("Hair 2")');
  await page.click('.eden-char-opt:has-text("Full")');
  await page.click('.eden-char-swatch:nth-child(7)');
  await settle(page, 10);
  await page.screenshot({ path: resolve(root, 'shots/char-hair.png') });
  await tab(page, 'marks');
  await page.click('.eden-char-opt:has-text("cheek")');
  await page.click('.eden-char-opt:has-text("left arm")');
  await settle(page, 10);
  await page.screenshot({ path: resolve(root, 'shots/char-marks.png') });
  await tab(page, 'clothes');
  const locked = await page.$$eval('.eden-char-opt:disabled', (els) => els.length);
  say(locked >= 5, 'locked clothes are shown with how to open them', `${locked} locked`);
  await page.click('.eden-char-opt[data-key="top:farmer"]');
  await page.click('.eden-char-opt[data-key="hat:farmer"]');
  await settle(page, 10);
  await page.screenshot({ path: resolve(root, 'shots/char-clothes.png') });
  await page.click('.eden-char-opt[data-key="hat:none"]');
  await tab(page, 'background');
  await page.click('.eden-char-opt:has-text("Drifter")');
  await page.screenshot({ path: resolve(root, 'shots/char-past.png') });
  await tab(page, 'name');
  await page.fill('.eden-char-name', 'Calder Voss');
  // Randomise keeps what is locked.
  await page.check('.eden-char-keep input');
  await page.click('.eden-char-random');
  const after = await page.evaluate(() => window.__EDEN__.game.persona.screen.character);
  say(after.name === 'Calder Voss', 'randomise keeps a locked part', after.name);
  await tab(page, 'background');
  await page.click('.eden-char-opt:has-text("Drifter")');
  await page.click('.eden-char-save');
  const looks = await page.evaluate(
    () => JSON.parse(localStorage.getItem('eden.profile.v1')).looks.length,
  );
  say(looks === 1, 'a look can be saved for other worlds');
  const rows0 = await page.evaluate(() => window.__EDEN__.game.inventory.pack.h);
  await page.click('.eden-char-begin');
  await page.waitForFunction(
    () => window.__EDEN__.game.persona.character && !window.__EDEN__.game.persona.open,
  );
  const me = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      c: g.persona.character,
      map: g.inventory.count('map-hand'),
      rows: g.inventory.pack.h,
    };
  });
  say(
    me.c.name === 'Calder Voss' && me.c.background === 'drifter',
    'Begin hands over the character',
  );
  say(
    me.map === 1 && me.rows === rows0 + 1,
    'the Drifter starts with the map and one more row',
    `rows ${rows0}→${me.rows}`,
  );
  await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, { timeout: 240000 });
  await page.waitForFunction(() => window.__EDEN__.game.persona.person.shown, null, {
    timeout: 120000,
  });
  await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  // The map marks something.
  await page.evaluate(() => window.__EDEN__.game.persona.readMap());
  const mark = await page.evaluate(() => window.__EDEN__.game.persona.mark);
  say(mark !== null, 'the map marks the nearest thing worth finding', mark ? mark.name : 'nothing');
  // Third person.
  await page.keyboard.press('F5');
  const f0 = await page.evaluate(() => window.__EDEN__.frame);
  await page.waitForFunction((to) => window.__EDEN__.frame >= to, f0 + 6, { timeout: 180000 });
  await page.screenshot({ path: resolve(root, 'shots/char-third.png') });
  say(
    await page.evaluate(() => window.__EDEN__.game.persona.person.root.visible),
    'the body stands where you stand (F5)',
  );
  await page.keyboard.press('F5');
  await page.waitForFunction((to) => window.__EDEN__.frame >= to, f0 + 12, { timeout: 180000 });
  await page.screenshot({ path: resolve(root, 'shots/char-first.png') });
  // The mirror.
  await page.evaluate(() => window.__EDEN__.game.persona.mirror());
  await page.waitForSelector('.eden-char:not(.eden-hidden)');
  const tabs = await page.$$eval('.eden-char-tab', (els) =>
    els.map((e) => e.dataset.tab).join(','),
  );
  say(tabs === 'hair,marks,clothes', 'a mirror offers hair, marks and clothes only', tabs);
  await shown(page);
  await page.click('.eden-char-opt:has-text("Shaved")');
  await page.click('.eden-char-begin');
  await page.waitForFunction(() => !window.__EDEN__.game.persona.open);
  say(
    (await page.evaluate(() => window.__EDEN__.game.persona.character.hair)) === 'none',
    'the mirror changes your hair',
  );
  // Saved, and not asked again.
  await page.evaluate(() => window.__EDEN__.game.save());
  await game(page, `${base}&touch=0&time=0.4&character=1`);
  await page.waitForFunction(() => window.__EDEN__.game.persona.character, null, {
    timeout: 120000,
  });
  const back = await page.evaluate(() => ({
    c: window.__EDEN__.game.persona.character,
    open: window.__EDEN__.game.persona.open,
  }));
  say(
    !back.open && back.c.name === 'Calder Voss' && back.c.hair === 'none',
    'a reload brings the same person back without asking',
  );
  await context.close();

  // A phone.
  const phone = await browser.newContext({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  await phone.addInitScript(settings);
  const p2 = await phone.newPage();
  watch(p2);
  await game(p2, `${base}&touch=1&time=0.4&character=1&seed2=1`);
  await p2.waitForSelector('.eden-char:not(.eden-hidden)', { timeout: 120000 });
  await shown(p2);
  await settle(p2, 10);
  await p2.screenshot({ path: resolve(root, 'shots/char-phone-body.png') });
  await tab(p2, 'clothes');
  await p2.screenshot({ path: resolve(root, 'shots/char-phone-clothes.png') });
  const begin = await p2.$eval('.eden-char-begin', (el) => {
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height, in: r.bottom <= innerHeight && r.right <= innerWidth };
  });
  say(
    begin.h >= 48 && begin.in,
    'the phone layout keeps Begin thumb-sized and on screen',
    JSON.stringify(begin),
  );
  await phone.close();
} catch (e) {
  failed++;
  console.log('  ✗ threw:', e.message.split('\n')[0]);
}
say(errors.length === 0, 'no errors in the console', errors.slice(0, 3).join(' | '));
await browser.close();
await server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
