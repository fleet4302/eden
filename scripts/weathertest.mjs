// npm run weathertest — weather and seasons (M14 first cut): rain you can see, fog that closes
// in, a storm with lightning, a fire rained out, winter stopping the crops; all from the clock.
// Shots: shots/weather-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&touch=0`;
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
    if (!localStorage.getItem('eden:settings'))
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
      );
  });
  const page = await context.newPage();
  page.on('console', (m) =>
    m.type() === 'error'
      ? errors.push(m.text())
      : m.text().startsWith('DIAG') && console.log(m.text()),
  );
  page.on('pageerror', (e) => errors.push(e.message));
  const boot = async (time) => {
    await page.goto(`${base}&time=${time}`);
    await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
      timeout: 120000,
    });
    await page.addStyleTag({
      content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
    });
    await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, {
      timeout: 180000,
    });
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  };
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 400000,
    });
  };
  await boot(0.45);
  await steps(20);
  const start = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      sky: g.weatherAt(0).sky,
      rain: g.weather().rain,
      raining: g.raining(),
      season: g.weather().season,
    };
  });
  say(
    start.sky === 'clear' && !start.raining && start.season === 'spring',
    'a new world starts clear, in spring',
    JSON.stringify(start),
  );
  // Find a moment of each kind of sky for this seed, well inside its spell.
  const when = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const out = {};
    for (let spell = 1; spell < 400; spell++) {
      const t = spell * 360 + 200;
      const w = g.weatherAt(t);
      if (w.season === 'spring' || w.season === 'summer') out[w.sky] ??= t;
    }
    out.winter = 1440 * 7 * 3 + 1440 * 2 + 200;
    return out;
  });
  say(
    ['rain', 'fog', 'storm', 'overcast', 'clear'].every((k) => typeof when[k] === 'number'),
    'the year holds every kind of sky',
    JSON.stringify(when),
  );
  const at = async (clock) => {
    await page.evaluate((c) => window.__EDEN__.game.clock(c), clock);
    await steps(80);
    return page.evaluate(() => {
      const g = window.__EDEN__.game;
      const w = g.weather();
      return {
        sky: w.sky,
        rain: w.rain,
        fog: w.fog,
        snow: w.snow,
        season: w.season,
        raining: g.raining(),
        gloom: Number(document.querySelector('.eden-gloom').style.opacity),
      };
    });
  };
  // A campfire in the open, for the rain to find.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    g.homestead.addFire(p.x + 2, p.y, p.z);
    g.homestead.plant('berry', p.x - 2, p.y, p.z);
  });
  const rain = await at(when.rain);
  say(
    rain.sky === 'rain' && rain.raining && rain.gloom > 0.05,
    'when the clock says rain, it rains and the day dims',
    JSON.stringify(rain),
  );
  await page.screenshot({ path: resolve(root, 'shots', 'weather-1-rain.png') });
  const fireOut = await page.evaluate(() => window.__EDEN__.game.homestead.fires[0].lit);
  say(fireOut === false, 'rain puts out a campfire in the open');
  const fog = await at(when.fog);
  say(
    fog.sky === 'fog' && fog.fog > 0.8 && !fog.raining,
    'fog closes the world in',
    JSON.stringify(fog),
  );
  await page.screenshot({ path: resolve(root, 'shots', 'weather-2-fog.png') });
  const storm = await at(when.storm);
  await page.evaluate(() => (window.__EDEN__.game.audio.log.length = 0));
  let bolt = false;
  for (let i = 0; i < 40 && !bolt; i++) {
    await steps(30);
    bolt = await page.evaluate(
      () =>
        document.querySelector('.eden-lightning').classList.contains('eden-lightning-on') &&
        window.__EDEN__.game.weather().sky === 'storm',
    );
  }
  say(
    storm.sky === 'storm' && storm.raining && bolt,
    'a storm brings hard rain and lightning',
    JSON.stringify(storm),
  );
  await page.screenshot({ path: resolve(root, 'shots', 'weather-3-storm.png') });
  await page.waitForTimeout(3000);
  const thunder = await page.evaluate(() => window.__EDEN__.game.audio.log.includes('thunder'));
  say(thunder, 'and thunder follows');
  // Winter: snow, cold, and nothing grows.
  const g0 = await page.evaluate(() => window.__EDEN__.game.homestead.plots[0].grown);
  const winter = await at(when.winter);
  await steps(120);
  const g1 = await page.evaluate(() => window.__EDEN__.game.homestead.plots[0].grown);
  say(
    winter.season === 'winter' && winter.snow,
    'three seasons on it is winter',
    JSON.stringify(winter),
  );
  say(g1 - g0 < 1, 'and nothing grows in winter', `${(g1 - g0).toFixed(2)} s of growth`);
  const same = await page.evaluate((w) => {
    const g = window.__EDEN__.game;
    return JSON.stringify(g.weatherAt(w.rain)) === JSON.stringify(g.weatherAt(w.rain));
  }, when);
  say(same, 'the same clock always gives the same weather');
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
