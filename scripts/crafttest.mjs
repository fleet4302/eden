// npm run crafttest — M8 checkpoint 2: recipes found by picking things up, crafting by hand and
// at a workbench and furnace up to copper tools, a bigger pack, twig building that costs sticks
// and the hammer upgrading it, save/reload.
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = 1337;
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.45&touch=0`;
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
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? `  (${detail})` : ''}`);
};

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (!localStorage.getItem('eden:settings'))
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 5, quality: 'high' } }),
      );
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  const shot = (name) =>
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `m8c-${name}.png`) });
  const boot = async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
      timeout: 120000,
    });
    const err = await page.evaluate(() => window.__EDEN__.error);
    if (err) throw new Error(err);
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
    await page.addStyleTag({
      content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
    });
    await page.waitForFunction(
      () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
      null,
      { timeout: 180000 },
    );
  };
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 240000,
    });
  };
  const tap = async (code) => {
    await page.evaluate((c) => window.__EDEN__.game.input.press(c), code);
    await steps(6);
    await page.evaluate((c) => window.__EDEN__.game.input.release(c), code);
    await steps(4);
  };
  const count = (item) => page.evaluate((i) => window.__EDEN__.game.inventory.count(i), item);

  await boot();
  console.log('crafting');
  const ev = (fn, arg) => page.evaluate(fn, arg);
  /** Start a recipe and wait for it to finish. */
  const make = async (id) => {
    const ok = await ev((id) => {
      const g = window.__EDEN__.game;
      const r = g.crafting.known().find((q) => q.id === id);
      return r ? g.crafting.start(r) || g.crafting.blocked(r) : 'unknown recipe';
    }, id);
    if (ok !== true) return ok;
    await page.waitForFunction(() => window.__EDEN__.game.crafting.current === null, null, {
      timeout: 240000,
    });
    return true;
  };
  const give = (list) =>
    ev((list) => {
      for (const [item, n] of list) window.__EDEN__.game.inventory.add(item, n);
    }, list);

  check(
    'nothing can be made before you pick anything up',
    (await ev(() => window.__EDEN__.game.crafting.known().length)) === 0,
  );
  await give([
    ['fibre', 12],
    ['stick', 6],
    ['stone', 6],
  ]);
  const first = await ev(() => window.__EDEN__.game.crafting.known().map((r) => r.id));
  check(
    'picking up fibre reveals cord, and nothing that needs cord yet',
    first.includes('cord') && !first.includes('axe-stone'),
    first.join(' '),
  );
  check('cord is twisted by hand', (await make('cord')) === true && (await count('cord')) === 1);
  check(
    'a stone axe is made by hand from stick, stone and cord',
    (await make('axe-stone')) === true && (await count('axe-stone')) === 1,
  );

  // Logs into planks with the axe, then a workbench.
  await give([['log', 3]]);
  for (let i = 0; i < 3; i++) await make('plank-hand');
  await make('cord');
  await make('cord');
  check(
    'logs split into planks with the axe',
    (await count('plank')) === 6,
    `${await count('plank')} planks`,
  );
  const noBench = await make('furnace');
  check(
    'the workbench is made by hand',
    (await make('workbench')) === true && (await count('workbench')) === 1,
  );

  // Put it down through build mode, for real.
  const place = async (group, variantSteps = 0) => {
    await ev(
      ({ group, variantSteps }) => {
        const g = window.__EDEN__.game;
        if (!g.builder.active) g.builder.toggle();
        g.builder.select(group);
        while (g.builder.variant[group] !== variantSteps) g.builder.cycleVariant(1);
      },
      { group, variantSteps },
    );
    await steps(6);
    await tap('Mouse0');
  };
  await ev(() => {
    const p = window.__EDEN__.game.player;
    p.pitch = -0.75;
    p.look(0, 0, 1, false);
  });
  await steps(4);
  await place(8, 0);
  const bench = await ev(() => {
    const g = window.__EDEN__.game;
    return {
      placed: [...g.build.pieces].filter((p) => p.kind === 'workbench').length,
      left: g.inventory.count('workbench'),
    };
  });
  check(
    'the workbench goes down from the pack',
    bench.placed === 1 && bench.left === 0,
    JSON.stringify(bench),
  );
  await ev(() => window.__EDEN__.game.builder.toggle());
  await steps(40);
  await give([
    ['stone', 12],
    ['log', 1],
  ]);
  check(
    'the furnace needs the workbench',
    typeof noBench === 'string' && noBench.includes('workbench'),
    String(noBench),
  );
  await make('plank-bench');
  check(
    'the bench saws a log into four planks',
    (await count('plank')) === 4,
    `${await count('plank')} planks`,
  );
  check(
    'the furnace is made at the bench',
    (await make('furnace')) === true && (await count('furnace')) === 1,
  );
  await ev(() => {
    const p = window.__EDEN__.game.player;
    p.yaw += 1.2;
    p.look(0, 0, 1, false);
  });
  await steps(4);
  await place(8, 1);
  await ev(() => window.__EDEN__.game.builder.toggle());
  await steps(40);
  await give([
    ['ore-copper', 6],
    ['stick', 10],
    ['fibre', 6],
  ]);
  for (let i = 0; i < 3; i++) await make('bar-copper');
  check(
    'copper ore smelts to bars at the furnace',
    (await count('bar-copper')) === 3,
    `${await count('bar-copper')} bars`,
  );
  await make('cord');
  check(
    'a copper pick is made at the bench',
    (await make('pick-copper')) === true && (await count('pick-copper')) === 1,
  );
  await shot('1-stations');

  // A bigger pack.
  await give([
    ['reed', 8],
    ['fibre', 12],
  ]);
  for (let i = 0; i < 4; i++) await make('cord');
  const satchel = await make('satchel');
  const size = await ev(() => [
    window.__EDEN__.game.inventory.pack.w,
    window.__EDEN__.game.inventory.pack.h,
  ]);
  check(
    'a woven satchel makes the pack bigger',
    satchel === true && size[0] === 8 && size[1] === 5,
    size.join(' x '),
  );

  // Building costs sticks; the hammer upgrades twig to wood for planks.
  await ev(() => {
    const g = window.__EDEN__.game;
    g.inventory.take('stick', g.inventory.count('stick'));
    g.player.yaw += 1.6;
    g.player.look(0, 0, 1, false);
  });
  await steps(4);
  const pieces0 = await ev(() => window.__EDEN__.game.build.count);
  await place(3, 0);
  const broke = await ev(() => ({
    n: window.__EDEN__.game.build.count,
    why: window.__EDEN__.game.builder.reason,
  }));
  check(
    'no sticks, no building',
    broke.n === pieces0 && String(broke.why).includes('stick'),
    String(broke.why),
  );
  await give([
    ['stick', 3],
    ['plank', 2],
  ]);
  await steps(6);
  await tap('Mouse0');
  const built = await ev(() => {
    const g = window.__EDEN__.game;
    const f = [...g.build.pieces].find((p) => p.kind === 'foundation');
    return { n: g.build.count, sticks: g.inventory.count('stick'), tier: f && f.tier };
  });
  check(
    'a twig foundation costs three sticks',
    built.n === pieces0 + 1 && built.sticks === 0 && built.tier === 0,
    JSON.stringify(built),
  );
  await ev(() => {
    const g = window.__EDEN__.game;
    g.builder.select(7);
    while (g.builder.kind !== 'upgrade') g.builder.cycleVariant(1);
  });
  await steps(6);
  await tap('Mouse0');
  const up = await ev(() => {
    const g = window.__EDEN__.game;
    const f = [...g.build.pieces].find((p) => p.kind === 'foundation');
    return {
      tier: f && f.tier,
      planks: g.inventory.count('plank'),
      aimed: g.builder.aimed && g.builder.aimed.kind,
      why: g.builder.reason,
      kind: g.builder.kind,
      active: g.builder.active,
    };
  });
  check(
    'the hammer upgrades it to wood for two planks',
    up.tier === 1 && up.planks === 0,
    JSON.stringify(up),
  );
  await shot('2-upgraded');
  await ev(() => window.__EDEN__.game.builder.toggle());
  await tap('Tab');
  await steps(10);
  await shot('3-crafting-list');
  await tap('Tab');

  const saved = await ev(async () => {
    const g = window.__EDEN__.game;
    await g.save();
    return {
      known: g.crafting.known().length,
      pick: g.inventory.count('pick-copper'),
      w: g.inventory.pack.w,
    };
  });
  await boot();
  await steps(30);
  const back = await ev(() => {
    const g = window.__EDEN__.game;
    const f = [...g.build.pieces].find((p) => p.kind === 'foundation');
    return {
      known: g.crafting.known().length,
      pick: g.inventory.count('pick-copper'),
      w: g.inventory.pack.w,
      tier: f && f.tier,
      stations: [...g.build.pieces].filter((p) => p.kind === 'workbench' || p.kind === 'furnace')
        .length,
    };
  });
  check(
    'recipes, the bigger pack, stations and the upgrade survive a save and reload',
    back.known === saved.known &&
      back.pick === 1 &&
      back.w === 8 &&
      back.tier === 1 &&
      back.stations === 2,
    JSON.stringify(back),
  );
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
const passed = results.filter(Boolean).length;
console.log(`${passed} of ${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
