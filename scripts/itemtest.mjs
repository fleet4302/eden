// npm run itemtest — M8 checkpoint 1: slow bare-hand digging into a capped pouch, gathering by
// hand, felling a tree with an axe, picking up logs and reeds, the pack, tool wear, save/reload.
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
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `m8-${name}.png`) });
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
  const settle = () =>
    page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.columnReady(g.player.pos.x, g.player.pos.z) && g.chunks.isSettled();
      },
      null,
      { timeout: 240000 },
    );
  /** Stand `back` metres from a point and look straight at it. */
  const face = (t, back = 1.6, up = 0.9) =>
    page.evaluate(
      ({ t, back, up }) => {
        const g = window.__EDEN__.game;
        const p = g.player;
        const a = (t.salt ?? 0.7) * 6.28;
        const x = t.x + Math.cos(a) * back;
        const z = t.z + Math.sin(a) * back;
        const hit = g.collider.raycast(x, t.y + 6, z, 0, -1, 0, 14);
        const y = hit ? hit.y + 0.05 : t.y;
        const want = [t.x - x, t.y + up - (y + 1.6), t.z - z];
        const len = Math.hypot(...want);
        let best = [-2, 0, 0];
        for (let yaw = 0; yaw < 360; yaw += 2)
          for (let pitch = -70; pitch <= 40; pitch += 5) {
            p.setPose(x, y, z, yaw, pitch);
            const f = p.forward;
            const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
            if (d > best[0]) best = [d, yaw, pitch];
          }
        p.setPose(x, y, z, best[1], best[2]);
        return best[0];
      },
      { t, back, up },
    );
  const holdUntil = async (code, cond, max = 400) => {
    await page.evaluate((c) => window.__EDEN__.game.input.press(c), code);
    let ok = false;
    for (let i = 0; i < max / 10 && !ok; i++) {
      await steps(10);
      ok = await page.evaluate(cond);
    }
    await page.evaluate((c) => window.__EDEN__.game.input.release(c), code);
    await steps(4);
    return ok;
  };
  const tap = async (code) => {
    await page.evaluate((c) => window.__EDEN__.game.input.press(c), code);
    await steps(6);
    await page.evaluate((c) => window.__EDEN__.game.input.release(c), code);
    await steps(4);
  };
  const count = (item) => page.evaluate((i) => window.__EDEN__.game.inventory.count(i), item);

  await boot();
  console.log('items');
  // Bare hands: a slow scrape into a small pouch.
  const dig = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -1.2;
    g.player.look(0, 0, 1, false);
    return { tool: g.terraform.tool.id, cap: g.terraform.capacity };
  });
  await steps(4);
  const s0 = await page.evaluate(() => window.__EDEN__.game.steps());
  await holdUntil('Mouse0', () => window.__EDEN__.game.terraform.total() >= 1, 900);
  const s1 = await page.evaluate(() => window.__EDEN__.game.steps());
  const afterDig = await page.evaluate(() => ({
    total: window.__EDEN__.game.terraform.total(),
    cap: window.__EDEN__.game.terraform.capacity,
  }));
  check('you start with bare hands', dig.tool === 'hands', dig.tool);
  check(
    'bare hands dig slowly: the first unit of earth takes over a second',
    afterDig.total >= 1 && afterDig.total <= 4 && (s1 - s0) / 60 > 1,
    `${afterDig.total} unit(s) after ${((s1 - s0) / 60).toFixed(1)} s`,
  );
  check('the earth pouch has a limit', afterDig.cap === 40, `${afterDig.cap} units`);

  // Find things to gather near the spawn, straight from the generator.
  const found = await page.evaluate(async (seed) => {
    const { WorldGen } = await import('/src/world/density.ts');
    const { placeProps, PROP_STRIDE, GRASS_STRIDE } = await import('/src/world/props.ts');
    const gen = new WorldGen(seed);
    const p = window.__EDEN__.game.player.pos;
    const c0x = Math.floor(p.x / 32);
    const c0z = Math.floor(p.z / 32);
    const out = {};
    const near = (k, x, y, z) => {
      const d = Math.hypot(x - p.x, z - p.z);
      if (!out[k] || d < out[k].d) out[k] = { x, y, z, d };
    };
    for (let cz = c0z - 12; cz <= c0z + 12; cz++)
      for (let cx = c0x - 12; cx <= c0x + 12; cx++) {
        const r = placeProps(seed, gen.sampleColumn(cx, cz));
        for (let i = 0; i < r.props.length; i += PROP_STRIDE)
          near(
            `p${r.props[i + 5]}`,
            cx * 32 + r.props[i],
            r.props[i + 1],
            cz * 32 + r.props[i + 2],
          );
        for (let i = 0; i < r.grass.length; i += GRASS_STRIDE)
          if (r.grass[i + 5] >= 4)
            near(
              `c${r.grass[i + 5]}`,
              cx * 32 + r.grass[i],
              r.grass[i + 1],
              cz * 32 + r.grass[i + 2],
            );
      }
    return out;
  }, seed);
  const bush = found.p4;
  const tree = found.p0 ?? found.p2;
  const cover = found.c5 ?? found.c4 ?? found.c7 ?? found.c6;
  check(
    'a bush, a tree and something to pick are within reach of the spawn',
    !!(bush && tree && cover),
    Object.keys(found).join(' '),
  );

  // A bush by hand.
  await face(bush, 1.5, 0.5);
  await settle();
  await steps(30);
  const aimBush = await face(bush, 1.5, 0.5);
  await steps(6);
  const gotSticks = await holdUntil(
    'Mouse0',
    () => window.__EDEN__.game.inventory.count('fibre') > 0,
    600,
  );
  check(
    'bare hands strip a bush for sticks and fibre',
    gotSticks,
    `aim ${aimBush.toFixed(2)}, ${await count('stick')} sticks, ${await count('fibre')} fibre`,
  );
  const bushGone = await page.evaluate(
    (b) => window.__EDEN__.game.gathering.isGone(Math.round(b.x), Math.round(b.y), Math.round(b.z)),
    bush,
  );
  check('the bush is gone afterwards', bushGone);

  // A tree: no axe, no tree.
  await face(tree, 1.7, 1.2);
  await settle();
  await steps(30);
  await face(tree, 1.7, 1.2);
  await steps(6);
  const bodies0 = await page.evaluate(() => window.__EDEN__.game.physics.bodies.length);
  await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
  await steps(120);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  const stillThere = await page.evaluate(
    (t) =>
      !window.__EDEN__.game.gathering.isGone(Math.round(t.x), Math.round(t.y), Math.round(t.z)),
    tree,
  );
  check('bare hands cannot fell a tree', stillThere);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.add('axe-stone', 1);
    g.inventory.select(g.inventory.hotbar.findIndex((s) => s && s.item === 'axe-stone'));
  });
  await face(tree, 1.7, 1.2);
  await steps(6);
  const felled = await holdUntil(
    'Mouse0',
    () => window.__EDEN__.game.physics.bodies.length >= 2,
    900,
  );
  const axe = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { uses: g.inventory.hand()?.uses, bodies: g.physics.bodies.length };
  });
  check(
    'an axe fells it and logs come down',
    felled && axe.bodies >= bodies0 + 2,
    `${axe.bodies - bodies0} logs`,
  );
  check('the axe wore a little', axe.uses < 70 && axe.uses > 50, `${axe.uses} of 70 uses left`);
  await steps(240);
  await shot('1-felled-tree');

  // Pick up a log.
  const logAt = await page.evaluate(() => {
    const t = window.__EDEN__.game.physics.bodies[0].body.translation();
    return { x: t.x, y: t.y, z: t.z };
  });
  await face(logAt, 1.8, 0);
  await steps(6);
  await tap('KeyE');
  check(
    'you can pick up a log',
    (await count('log')) === 1,
    `${await count('log')} log in the pack`,
  );

  // Pick ground cover.
  await face(cover, 1.2, 0);
  await settle();
  await steps(30);
  await face(cover, 1.2, 0);
  await steps(6);
  const before = await page.evaluate(() =>
    window.__EDEN__.game.inventory.pack.stacks.reduce((a, s) => a + s.n, 0),
  );
  await tap('KeyE');
  const after = await page.evaluate(() =>
    window.__EDEN__.game.inventory.pack.stacks.reduce((a, s) => a + s.n, 0),
  );
  check(
    'you can pick reeds, flowers or shells off the ground',
    after > before,
    `${after - before} item(s)`,
  );

  // The pack: open it, lift a stack, put it somewhere else.
  await tap('Tab');
  const packed = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const ui = g.invUi();
    const open = ui.open;
    const s = g.inventory.pack.stacks.find((q) => q.item === 'log');
    ui.clickCell(s.x, s.y);
    const lifted = ui.held === s;
    ui.turn();
    ui.clickCell(0, 3);
    return {
      open,
      lifted,
      placed: ui.held === null && s.x === 0 && s.y === 3 && s.rot,
      stacks: g.inventory.pack.stacks.length,
    };
  });
  await steps(6);
  await shot('2-pack-open');
  await tap('Tab');
  const closed = await page.evaluate(() => !window.__EDEN__.game.invUi().open);
  check(
    'the pack opens, and a log can be lifted, turned and put down',
    packed.open && packed.lifted && packed.placed && closed,
    JSON.stringify(packed),
  );

  // A worn-out tool breaks for good.
  const broke = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.hand().uses = 1;
    g.inventory.wear(1);
    return { hand: g.inventory.hand(), axes: g.inventory.count('axe-stone') };
  });
  check('a worn-out tool breaks for good', broke.hand === null && broke.axes === 0);

  // Save and reload.
  const saved = await page.evaluate(async () => {
    const g = window.__EDEN__.game;
    await g.save();
    return {
      sticks: g.inventory.count('stick'),
      logs: g.inventory.count('log'),
      gone: g.gathering.gone.size,
    };
  });
  await boot();
  await steps(30);
  const back = await page.evaluate((b) => {
    const g = window.__EDEN__.game;
    return {
      sticks: g.inventory.count('stick'),
      logs: g.inventory.count('log'),
      gone: g.gathering.gone.size,
      bushGone: g.gathering.isGone(Math.round(b.x), Math.round(b.y), Math.round(b.z)),
    };
  }, bush);
  check(
    'the pack and what you gathered survive a save and reload',
    back.sticks === saved.sticks &&
      back.logs === saved.logs &&
      back.gone === saved.gone &&
      back.bushGone,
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
