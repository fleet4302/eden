// npm run soundtest — sound (feel pass C): every file loads, the right sounds fire for the right
// actions, the sliders work, the title sputters. It checks that sounds are asked for and that
// the audio engine is running; it cannot hear them. Env: EDEN_CHROME=<path>
import { readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = server.resolvedUrls?.local[0];
const browser = await chromium.launch({
  executablePath: process.env.EDEN_CHROME || undefined,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--autoplay-policy=no-user-gesture-required',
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
      JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
    );
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  // The title first: it sputters when the flame gutters and stings when something appears.
  await page.goto(`${base}?seed=777&title=1&perf=0&time=0.45&touch=0`);
  await page.waitForFunction(() => window.__EDEN__?.title, null, { timeout: 120000 });
  await page.mouse.click(900, 600);
  await page.waitForTimeout(600);
  const t = await page.evaluate(async () => {
    const a = window.__EDEN__.audio;
    const d = window.__EDEN__.title.director;
    const t0 = performance.now();
    while (d.flickers < 2 && performance.now() - t0 < 30000)
      await new Promise((r) => setTimeout(r, 100));
    return { unlocked: a.unlocked, log: a.log.slice(), flickers: d.flickers };
  });
  say(t.unlocked, 'a click wakes the sound engine');
  say(
    t.log.includes('sputter'),
    'the lantern sputters when it gutters',
    `${t.flickers} flickers: ${t.log.join(' ')}`,
  );
  const sting = await page.evaluate(async () => {
    const a = window.__EDEN__.audio;
    const d = window.__EDEN__.title.director;
    const t0 = performance.now();
    while (!a.log.includes('sting') && performance.now() - t0 < 60000)
      await new Promise((r) => setTimeout(r, 100));
    return { heard: a.log.includes('sting'), shown: d.shown };
  });
  say(sting.heard, 'something low sounds when a thing appears', String(sting.shown));

  // Every file the game can ask for is really there and decodes.
  const files = (await readdir(resolve(root, 'public', 'audio'))).filter((f) => f.endsWith('.mp3'));
  const bad = await page.evaluate(async (files) => {
    const ctx = new AudioContext();
    const out = [];
    for (const f of files) {
      try {
        const r = await fetch(`/audio/${f}`);
        if (!r.ok) throw new Error(String(r.status));
        const buf = await ctx.decodeAudioData(await r.arrayBuffer());
        if (buf.duration < 0.005 || buf.duration > 6)
          out.push(`${f}: ${buf.duration.toFixed(2)} s`);
      } catch (e) {
        out.push(`${f}: ${e.message}`);
      }
    }
    await ctx.close();
    return out;
  }, files);
  say(
    bad.length === 0 && files.length > 90,
    `all ${files.length} sound files load`,
    bad.join(', '),
  );

  // In the game.
  await page.goto(`${base}?seed=1337&perf=0&time=0.45&touch=0&tool=spade-wood`);
  await page.waitForFunction(() => window.__EDEN__?.game, null, { timeout: 120000 });
  await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, {
    timeout: 180000,
  });
  await page.mouse.click(640, 360);
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 240000,
    });
  };
  const heard = () => page.evaluate(() => window.__EDEN__.game.audio.log.slice());
  const clear = () => page.evaluate(() => (window.__EDEN__.game.audio.log.length = 0));
  await steps(20);
  await clear();
  await page.keyboard.down('KeyW');
  await steps(150);
  await page.keyboard.up('KeyW');
  const walk = await heard();
  say(
    walk.filter((s) => s.startsWith('step-')).length >= 2,
    'walking makes footsteps',
    walk.join(' '),
  );
  await clear();
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -1.1;
    g.player.look(0, 0, 1, false);
    g.input.press('Mouse0');
  });
  await steps(150);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  const dig = await heard();
  const digs = dig.filter((s) => s === 'dig').length;
  say(digs >= 1 && digs <= 5, 'each scoop of the spade is heard, once', dig.join(' '));
  await clear();
  await page.keyboard.press('Tab');
  await steps(10);
  await page.keyboard.press('Tab');
  await steps(10);
  const pack = await heard();
  say(
    pack.includes('pack-open') && pack.includes('pack-close'),
    'the pack rustles open and shut',
    pack.join(' '),
  );
  await clear();
  await page.keyboard.press('Digit2');
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(800);
  const menu = await heard();
  say(menu.includes('ui-tick') && menu.includes('ui-open'), 'hotbar and menu tick', menu.join(' '));
  // Sliders.
  const vol = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.eden-menu-slider')];
    const names = rows.map((r) => r.firstChild.textContent);
    const input = rows[0].querySelector('input');
    input.value = '35';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return {
      names,
      stored: JSON.parse(localStorage.getItem('eden:settings')).data.masterVolume,
      shown: rows[0].lastChild.textContent,
      running: window.__EDEN__.game.audio.unlocked,
    };
  });
  say(
    vol.names.join() === 'Volume,Effects,Ambience,Interface' && vol.stored === 0.35,
    'four volume sliders, and they are remembered',
    `${vol.names.join(' ')}: ${vol.shown}`,
  );
  say(vol.running, 'the sound engine is running in the game');
  await page.screenshot({ path: resolve(root, 'shots', 'sound-1-sliders.png') });
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
