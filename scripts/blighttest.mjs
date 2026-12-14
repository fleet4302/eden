// npm run blighttest — the blight pass (2026-12-11): finds the nearest blight, its edge and its
// deep, and what stands in it (pale growth, pods, veined trees, tendrils, farmhouses, carts,
// carcasses, fences, a heart); checks its sky, the dread that builds, the pale animals that do
// not run, the heart's light and hum, and that a pod gives pale resin; and photographs it
// (shots/blight-*.png). Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(process.env.EDEN_SEED || 7);
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.45&touch=0&god=1`;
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
const WANT = [
  'PaleGrowth',
  'Pod',
  'VeinedTree',
  'Tendril',
  'Farmhouse',
  'Cart',
  'Carcass',
  'Fence',
  'Heart',
];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 6, quality: 'high' } }),
    );
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
    timeout: 120000,
  });
  await page.addStyleTag({
    content: '.lil-gui, .eden-hint, .eden-stats, .eden-prompt { display: none !important; }',
  });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 180000 },
  );
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.tod.paused = true;
    g.input.touchLook = true;
  });

  const found = await page.evaluate(
    async ({ seed, WANT }) => {
      const { WorldGen } = await import('/src/world/density.ts');
      const { Biome } = await import('/src/data/terrain.ts');
      const { placeProps, PROP_STRIDE, PropType } = await import('/src/world/props.ts');
      const gen = new WorldGen(seed);
      const g = window.__EDEN__.game;
      const name = Object.fromEntries(Object.entries(PropType).map(([k, v]) => [v, k]));
      const out = { counts: {}, edge: null, deep: null, clean: null };
      const cols = [];
      for (let dz = -70; dz <= 70; dz++)
        for (let dx = -70; dx <= 70; dx++) cols.push([dx, dz, dx * dx + dz * dz]);
      cols.sort((a, b) => a[2] - b[2]);
      for (const [cx, cz] of cols) {
        const x = cx * 32 + 16;
        const z = cz * 32 + 16;
        const h = gen.height(x, z);
        if (h < 3) continue;
        const flat = Math.abs(gen.height(x + 3, z) - h) + Math.abs(gen.height(x, z + 3) - h) < 1;
        if (gen.biomeAt(x, z) !== Biome.Blight) {
          if (!out.clean && flat && gen.biomeAt(x, z) === Biome.Grassland)
            out.clean = { x, y: h, z };
          continue;
        }
        const d = g.generated.blightAt(x, z);
        if (!out.edge && flat && d > 0.08 && d < 0.3) out.edge = { x, y: h, z, d };
        if (!out.deep && flat && d > 0.85) out.deep = { x, y: h, z, d };
        const props = placeProps(seed, gen.sampleColumn(cx, cz)).props;
        for (let i = 0; i < props.length; i += PROP_STRIDE) {
          const n = name[props[i + 5]];
          out.counts[n] = (out.counts[n] ?? 0) + 1;
          if (WANT.includes(n) && !out[n])
            out[n] = {
              x: cx * 32 + props[i],
              y: props[i + 1] + 0.25,
              z: cz * 32 + props[i + 2],
              yaw: props[i + 3],
              scale: props[i + 4],
            };
        }
        if (out.edge && out.deep && WANT.every((n) => out[n])) break;
      }
      return out;
    },
    { seed, WANT },
  );
  console.log('counted on the way:', JSON.stringify(found.counts));
  say(!!found.edge, 'the blight has an edge', JSON.stringify(found.edge));
  say(!!found.deep, 'and a deep', JSON.stringify(found.deep));
  for (const n of WANT) say(!!found[n], `a ${n} stands somewhere in the blight`);

  const settle = async (ms) => {
    await page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.columnReady(g.player.pos.x, g.player.pos.z) && g.chunks.isSettled();
      },
      null,
      { timeout: 300000 },
    );
    await page.waitForTimeout(ms);
  };
  const shot = (name) =>
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `blight-${name}.png`) });
  const stand = (s, yaw = 0.6, pitch = 0.02) =>
    page.evaluate(
      ({ s, yaw, pitch }) => {
        const g = window.__EDEN__.game;
        g.setMode('walk');
        g.player.setPose(s.x, s.y + 1.6, s.z);
        g.player.yaw = yaw;
        g.player.pitch = pitch;
      },
      { s, yaw, pitch },
    );
  const lookAt = (s, back, up, lift = 1, turn = 0) =>
    page.evaluate(
      ({ s, back, up, lift, turn }) => {
        const g = window.__EDEN__.game;
        const px = s.x + Math.sin(s.yaw + turn) * back;
        const pz = s.z + Math.cos(s.yaw + turn) * back;
        g.setMode('walk');
        g.player.setPose(px, s.y + 3, pz);
        g.setMode('fly');
        g.fly.setPose(px, s.y + up, pz);
        g.fly.lookAt(s.x, s.y + lift, s.z);
      },
      { s, back, up, lift, turn },
    );
  const state = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      return {
        deep: g.mire.deep,
        sky: g.tod.blight,
        stay: g.mire.body.stay,
        dread: g.mire.body.dread,
        panic: g.night.panic,
        heart: g.mire.heart,
        grounded: g.player.grounded,
        animals: g.animals.list.map((a) => ({ kind: a.kind, pale: !!a.pale, state: a.state })),
      };
    });
  const until = async (ok, tries = 30, ms = 2500) => {
    let s = await state();
    for (let i = 0; i < tries && !ok(s); i++) {
      await page.waitForTimeout(ms);
      s = await state();
    }
    return s;
  };

  // The edge: the sky has already turned.
  if (found.edge) {
    await stand(found.edge, 0.6);
    await settle(12000);
    const s = await until((s) => s.sky > 0.45 && s.grounded, 40);
    console.log('edge', JSON.stringify(s));
    say(
      s.deep > 0 && s.deep < 0.35,
      'standing at its edge counts as shallow blight',
      `${s.deep.toFixed(2)}`,
    );
    say(s.sky > 0.45 && s.sky < 0.75, 'the sky has begun to turn', `${s.sky.toFixed(2)}`);
    await shot('edge');
  }
  // The deep.
  if (found.deep) {
    await stand(found.deep, 0.6);
    await settle(12000);
    const s = await until((s) => s.sky > 0.92 && s.stay > 20 && s.panic > 0.05, 60);
    console.log('deep', JSON.stringify(s));
    say(s.deep > 0.8, 'standing in its deep counts as deep blight', `${s.deep.toFixed(2)}`);
    say(s.sky > 0.92, 'the blight has its own sky', `${s.sky.toFixed(2)}`);
    say(
      s.stay > 20 && s.dread > 0.05,
      'dread builds the longer you stay',
      `${s.stay.toFixed(0)} s, dread ${s.dread.toFixed(2)}`,
    );
    say(
      s.panic >= s.dread - 0.001 && s.panic > 0.05,
      'and it is felt by day (the edges close in)',
      `panic ${s.panic.toFixed(2)}`,
    );
    await shot('deep');
    for (const [name, yaw] of [
      ['deep-2', 2.4],
      ['deep-3', 4.2],
    ]) {
      await page.evaluate((yaw) => (window.__EDEN__.game.player.yaw = yaw), yaw);
      await page.waitForTimeout(4000);
      await shot(name);
    }
    // What lives here is pale, and does not run.
    const pale = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const t0 = performance.now();
      while (!g.animals.list.some((a) => a.pale) && performance.now() - t0 < 240000) {
        g.animals.spawnIn = Math.min(g.animals.spawnIn, 0.5);
        await new Promise((r) => setTimeout(r, 500));
      }
      const a = g.animals.list.find((x) => x.pale);
      if (!a) return null;
      const ordinary = g.animals.list.filter((x) => !x.pale && x.kind !== 'wolf').length;
      // Walk straight up to within a few metres of it and wait.
      const d0 = Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z);
      const ux = (g.player.pos.x - a.x) / d0;
      const uz = (g.player.pos.z - a.z) / d0;
      g.player.setPose(a.x + ux * 6, a.y + 1.5, a.z + uz * 6);
      await new Promise((r) => setTimeout(r, 12000));
      const d1 = Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z);
      const facing =
        Math.cos(a.heading) * (g.player.pos.x - a.x) + Math.sin(a.heading) * (g.player.pos.z - a.z);
      return {
        kind: a.kind,
        ordinary,
        d1,
        state: a.state,
        facing: facing / d1,
        alive: g.animals.list.includes(a),
        x: a.x,
        y: a.y,
        z: a.z,
      };
    });
    console.log('pale', JSON.stringify(pale));
    say(!!pale, 'a pale animal turns up in the blight', pale?.kind);
    say(pale && pale.ordinary === 0, 'and nothing ordinary does');
    say(
      pale && pale.alive && pale.state !== 'flee' && pale.d1 < 22,
      'walked at, it does not run: it backs off and stays',
      `${pale?.d1.toFixed(1)} m`,
    );
    say(pale && pale.facing > 0.8, 'and it keeps facing you', `${pale?.facing.toFixed(2)}`);
    if (pale) {
      await page.evaluate((a) => {
        const g = window.__EDEN__.game;
        const p = g.player.pos;
        g.setMode('fly');
        const d = Math.hypot(a.x - p.x, a.z - p.z) || 1;
        g.fly.setPose(a.x + ((p.x - a.x) / d) * 4.5, a.y + 1.3, a.z + ((p.z - a.z) / d) * 4.5);
        g.fly.lookAt(a.x, a.y + 0.7, a.z);
      }, pale);
      await page.waitForTimeout(5000);
      await shot('pale');
    }
  }

  // What stands in it.
  const VIEW = {
    PaleGrowth: [3.5, 1.5, 0.6],
    Pod: [3.2, 1.4, 0.7],
    VeinedTree: [8, 2, 2.8],
    Tendril: [11, 2.2, 3.5],
    Farmhouse: [13, 3.4, 1.6, 0.7],
    Cart: [7, 2.2, 0.8, 1.9],
    Carcass: [4.2, 1.7, 0.5, 1.2],
    Fence: [7, 1.9, 0.6, 1.4],
    Heart: [17, 4, 3],
  };
  for (const n of WANT) {
    if (!found[n]) continue;
    const [back, up, lift, turn] = VIEW[n];
    await lookAt(found[n], back, up, lift, turn ?? 0);
    await settle(9000);
    await shot(n.toLowerCase());
  }
  // A farmhouse: walk in, stand on its floor under what is left of the roof, search the table.
  if (found.Farmhouse) {
    const farm = await page.evaluate(async (s) => {
      const { PropType } = await import('/src/world/props.ts');
      const { FARM_TABLE } = await import('/src/render/blightModels.ts');
      const { modelToWorld } = await import('/src/render/propSolids.ts');
      const { propPrompt } = await import('/src/gameplay/useTarget.ts');
      const g = window.__EDEN__.game;
      g.setMode('walk');
      const [ix, , iz] = modelToWorld([0.6, 0, 0.4], s.x, s.y, s.z, s.yaw, s.scale);
      g.player.setPose(ix, s.y + 1.6, iz);
      await new Promise((r) => setTimeout(r, 2500));
      const t0 = performance.now();
      while (!g.player.grounded && performance.now() - t0 < 40000)
        await new Promise((r) => setTimeout(r, 200));
      const [wx, wy, wz] = modelToWorld(FARM_TABLE, s.x, s.y, s.z, s.yaw, s.scale);
      const p = g.props.pick(wx, wy + 1.2, wz, 0, -1, 0, 2.4);
      // A wall stops you: nothing passes from the middle of the room out through the back wall.
      const [bx, , bz] = modelToWorld([0, 0, -6], s.x, s.y, s.z, s.yaw, s.scale);
      const [cx, , cz] = modelToWorld([0, 0, -0.5], s.x, s.y, s.z, s.yaw, s.scale);
      const len = Math.hypot(bx - cx, bz - cz);
      const hit = g.collider.raycast(cx, s.y + 1.2, cz, (bx - cx) / len, 0, (bz - cz) / len, len);
      const pushed = !!hit && hit.t < 3.2;
      return {
        grounded: g.player.grounded,
        y: g.player.pos.y - s.y,
        table: p?.type === PropType.Farmhouse,
        prompt: p ? propPrompt(p.type, 'hand') : null,
        pushed,
      };
    }, found.Farmhouse);
    console.log('farm', JSON.stringify(farm));
    say(
      farm.grounded && Math.abs(farm.y) < 1.2,
      'you can walk into a farmhouse',
      `y ${farm.y.toFixed(2)}`,
    );
    say(farm.table, 'and search what was left on the table', `${farm.prompt}`);
    say(farm.pushed, 'its walls are solid');
    // From inside, looking out of the door.
    await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      g.player.yaw = -s.yaw + Math.PI;
      g.player.pitch = 0;
    }, found.Farmhouse);
    await page.waitForTimeout(4000);
    await shot('farm-inside');
  }
  // A pod gives pale resin.
  if (found.Pod) {
    const resin = await page.evaluate(async (s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x + 1.3, s.y + 2.2, s.z);
      g.player.yaw = Math.PI / 2;
      await new Promise((r) => setTimeout(r, 2500));
      const t0 = performance.now();
      while (!g.player.grounded && performance.now() - t0 < 40000)
        await new Promise((r) => setTimeout(r, 200));
      // Face the pod and look at its body.
      const p = g.player.pos;
      g.player.yaw = Math.atan2(-(s.x - p.x), -(s.z - p.z));
      g.player.pitch = Math.atan2(s.y + 0.8 - (p.y + 1.6), Math.hypot(s.x - p.x, s.z - p.z));
      await new Promise((r) => setTimeout(r, 1500));
      const label = g.aim()?.label ?? null;
      const before = g.inventory.count('pale-resin');
      const t1 = performance.now();
      while (g.inventory.count('pale-resin') === before && performance.now() - t1 < 60000) {
        g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
        await new Promise((r) => setTimeout(r, 900));
      }
      return { label, got: g.inventory.count('pale-resin') - before };
    }, found.Pod);
    console.log('pod', JSON.stringify(resin));
    say(resin.label === 'Split the pod', 'a pod offers to be split', `${resin.label}`);
    say(resin.got > 0, 'and gives pale resin, found nowhere else', `${resin.got}`);
  }
  // The heart: it glows, and it can be heard.
  if (found.Heart) {
    const s = found.Heart;
    await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x + 9, s.y + 3, s.z + 6);
    }, s);
    await settle(9000);
    const h = await page.evaluate(async (s) => {
      const g = window.__EDEN__.game;
      const t0 = performance.now();
      while ((!g.mire.heart || !g.audio.log.includes('hum')) && performance.now() - t0 < 90000)
        await new Promise((r) => setTimeout(r, 400));
      const at = g.mire.heart;
      return {
        near: at ? Math.hypot(at[0] - s.x, at[2] - s.z) : null,
        light: g.mire.heartLight.intensity,
        hum: g.audio.log.includes('hum'),
        deep: g.mire.deep,
      };
    }, s);
    console.log('heart', JSON.stringify(h));
    say(h.near !== null && h.near < 1, 'the heart is found when you are near it');
    say(h.light > 0.5, 'it gives off its own light', `${h.light.toFixed(2)}`);
    say(h.hum, 'and it can be heard');
    say(h.deep > 0.45, 'it stands in the deep', `${h.deep.toFixed(2)}`);
    // By night it is the brightest thing for a long way.
    await page.evaluate(() => window.__EDEN__.game.tod.setTime(0.02));
    await lookAt(s, 19, 4, 3, 0.8);
    await settle(14000);
    await shot('heart-night');
    await page.evaluate(() => window.__EDEN__.game.tod.setTime(0.45));
  }
  // Out of it, the sky comes back and the dread drains.
  if (found.clean) {
    await stand(found.clean);
    await settle(8000);
    const s = await until((s) => s.sky < 0.05 && s.dread < 0.02, 60);
    say(
      s.deep === 0 && s.sky < 0.05,
      'out of the blight the sky is the sky again',
      `${s.sky.toFixed(2)}`,
    );
    say(s.dread < 0.02, 'and the dread drains away', `${s.dread.toFixed(2)}`);
  }
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall blight checks passed');
process.exit(failed ? 1 : 0);
