// npm run hometest — the homestead (M13 first cut): a campfire that warms and cooks, a crop
// planted and harvested, a rabbit tamed, and all of it there after a reload.
// Shots: shots/home-*.png. Env: EDEN_CHROME=<path>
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
  const hold = (item, n = 1) =>
    page.evaluate(
      ({ item, n }) => {
        const g = window.__EDEN__.game;
        g.inventory.hotbar[0] = { item, n, x: 0, y: 0, rot: false };
        g.inventory.select(0);
        g.inventory.touch();
      },
      { item, n },
    );
  const look = (yawAdd, pitch) =>
    page.evaluate(
      ({ yawAdd, pitch }) => {
        const p = window.__EDEN__.game.player;
        p.setPose(p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI + yawAdd, pitch);
      },
      { yawAdd, pitch },
    );
  const label = () => page.evaluate(() => window.__EDEN__.game.aim()?.label ?? '');
  /** Turn until the ground in front offers what we want (slopes vary). */
  const aimFor = async (want) => {
    for (let i = 0; i < 12; i++) {
      await look(i === 0 ? 0 : 30, -48);
      await steps(8);
      if ((await label()) === want) return want;
    }
    return label();
  };
  await hold('campfire');
  const l1 = await aimFor('Set campfire');
  await page.keyboard.press('KeyE');
  await steps(40);
  const fire = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      n: g.homestead.fires.length,
      lit: g.homestead.fires[0]?.lit,
      left: g.inventory.count('campfire'),
      stations: [...g.crafting.stations],
    };
  });
  say(
    l1 === 'Set campfire' && fire.n === 1 && fire.lit && fire.left === 0,
    'a campfire is set down where you look',
    `${l1}: ${JSON.stringify(fire)}`,
  );
  const cook = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.add('meat', 1);
    const r = g.crafting.known().find((k) => k.id === 'cook-meat');
    return r ? g.crafting.blocked(r) : 'unknown';
  });
  say(
    fire.stations.includes('fire') && !cook,
    'it counts as a fire to cook on',
    `${fire.stations.join(' ')}; blocked: ${cook}`,
  );
  await page.evaluate(() => (window.__EDEN__.game.vitals.warmth = 20));
  await steps(200);
  const warm = await page.evaluate(() => window.__EDEN__.game.vitals.warmth);
  say(warm > 24, 'and it warms you', `warmth 20 to ${warm.toFixed(0)}`);
  // Plant beside it.
  await hold('seed-berry', 2);
  await look(60, -48);
  const l2 = await aimFor('Plant berry bush');
  await page.keyboard.press('KeyE');
  await steps(12);
  const planted = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { plots: g.homestead.plots.length, seeds: g.inventory.count('seed-berry') };
  });
  say(
    l2 === 'Plant berry bush' && planted.plots === 1 && planted.seeds === 1,
    'a seed goes in the ground',
    `${l2}: ${JSON.stringify(planted)}`,
  );
  await hold('stick');
  await steps(12);
  const growing = await label();
  say(/growing \(1 of 4\)/.test(growing), 'looking at it says how far along it is', growing);
  await page.evaluate(() => window.__EDEN__.game.homestead.update(1500));
  await steps(4);
  await page.screenshot({ path: resolve(root, 'shots', 'home-1-fire-and-crop.png') });
  await page.evaluate(() => window.__EDEN__.game.homestead.update(1500));
  await steps(12);
  const l3 = await label();
  await page.keyboard.press('KeyE');
  await steps(12);
  const reaped = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      berries: g.inventory.count('berries'),
      seeds: g.inventory.count('seed-berry'),
      plots: g.homestead.plots.length,
    };
  });
  say(
    l3 === 'Harvest berry bush' && reaped.berries >= 4 && reaped.plots === 0,
    'two days on it is ripe, and harvesting gives berries and seed',
    `${l3}: ${JSON.stringify(reaped)}`,
  );
  // A rabbit and a handful of berries.
  await hold('berries', 5);
  await look(90, -42);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const f = g.player.forward;
    g.animals.list.length = 0;
    g.animals.list.push({
      kind: 'rabbit',
      x: g.player.pos.x + (f.x / Math.hypot(f.x, f.z)) * 1.6,
      y: g.player.pos.y,
      z: g.player.pos.z + (f.z / Math.hypot(f.x, f.z)) * 1.6,
      heading: 0,
      hp: 6,
      state: 'graze',
      timer: 60,
      side: 1,
    });
  });
  await steps(20);
  const calm = await page.evaluate(() => window.__EDEN__.game.animals.list[0]?.state);
  let fed = '';
  for (let i = 0; i < 3; i++) {
    // Keep it in front of you: it grazes about.
    await page.evaluate(() => {
      const g = window.__EDEN__.game;
      const f = g.player.forward;
      const a = g.animals.list[0];
      a.x = g.player.pos.x + (f.x / Math.hypot(f.x, f.z)) * 1.6;
      a.z = g.player.pos.z + (f.z / Math.hypot(f.x, f.z)) * 1.6;
      a.state = 'graze';
      a.timer = 60;
    });
    await steps(8);
    fed = await label();
    await page.keyboard.press('KeyE');
    await steps(8);
  }
  const pet = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { pet: g.animals.list[0]?.pet === true, berries: g.inventory.count('berries') };
  });
  say(
    calm !== 'flee' && /^Offer it to the rabbit/.test(fed) && pet.pet,
    'with berries held out a rabbit stays, and three feeds tame it',
    `${calm}; ${fed}; ${JSON.stringify(pet)}`,
  );
  await page.evaluate(() => window.__EDEN__.game.save());
  await boot(0.45);
  await steps(10);
  const kept = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { fires: g.homestead.fires.length, pets: g.animals.list.filter((a) => a.pet).length };
  });
  say(
    kept.fires === 1 && kept.pets === 1,
    'the fire and the rabbit are still there after a reload',
    JSON.stringify(kept),
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
