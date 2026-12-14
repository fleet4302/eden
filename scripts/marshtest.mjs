// npm run marshtest — the marsh pass (2026-12-11): finds the nearest marsh, its water, mud,
// sinkholes and firm ground, and what stands in it (reeds, drowned trees, willows, peat
// cuttings, boardwalks, stilt huts, eel traps, punts, marker poles, offerings); checks the mud,
// the leeches, the herons and frogs, the light and the mist; and photographs it
// (shots/marsh-*.png). Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(process.env.EDEN_SEED || 1337);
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
  'ReedBed',
  'DrownedTree',
  'Willow',
  'PeatCutting',
  'Boardwalk',
  'StiltHut',
  'EelTrap',
  'Punt',
  'MarkerPole',
  'Offering',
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
      const name = Object.fromEntries(Object.entries(PropType).map(([k, v]) => [v, k]));
      const out = { counts: {}, firm: null, margin: null, pool: null, sink: null, dry: null };
      const cols = [];
      for (let dz = -70; dz <= 70; dz++)
        for (let dx = -70; dx <= 70; dx++) cols.push([dx, dz, dx * dx + dz * dz]);
      cols.sort((a, b) => a[2] - b[2]);
      const marshAt = (x, z) => gen.biomeAt(x, z) === Biome.Marsh;
      for (const [cx, cz] of cols) {
        const x0 = cx * 32 + 16;
        const z0 = cz * 32 + 16;
        const h0 = gen.height(x0, z0);
        if (!marshAt(x0, z0)) {
          if (!out.dry && h0 > 12 && gen.biomeAt(x0, z0) === Biome.Grassland)
            out.dry = { x: x0, y: h0, z: z0 };
          continue;
        }
        if (h0 < -2.7 || h0 > 2) continue;
        // Well inside the marsh, not on its border.
        const inside = [
          [45, 0],
          [-45, 0],
          [0, 45],
          [0, -45],
        ].every(([ox, oz]) => marshAt(x0 + ox, z0 + oz) && gen.height(x0 + ox, z0 + oz) > -6);
        if (inside)
          for (let z = cz * 32; z < cz * 32 + 32; z += 2)
            for (let x = cx * 32; x < cx * 32 + 32; x += 2) {
              const h = gen.height(x, z);
              const flat = Math.abs(gen.height(x + 2, z) - h) + Math.abs(gen.height(x, z + 2) - h);
              if (!out.firm && h > 0.95 && h < 1.6 && flat < 0.2) {
                // Firm ground with open water in front of it and a long view over the wet:
                // stand there and face the water.
                for (let a = 0; a < 6.28 && !out.firm; a += 0.785) {
                  const dx = Math.cos(a);
                  const dz = Math.sin(a);
                  const at = (r) => gen.height(x + dx * r, z + dz * r);
                  const wet = [7, 11, 15, 19].filter((r) => at(r) < -0.4).length;
                  const clear = [25, 32, 40, 50, 60].every((r) => at(r) < 3);
                  if (wet >= 3 && clear) out.firm = { x, y: h, z, yaw: Math.atan2(-dx, -dz) };
                }
              }
              if (!out.margin && h > 0.02 && h < 0.2 && flat < 0.3) out.margin = { x, y: h, z };
              if (!out.pool && h > -0.75 && h < -0.5 && flat < 0.12) out.pool = { x, y: h, z };
              if (!out.sink && h < -4.6 && h > -8) out.sink = { x, y: h, z };
            }
        const props = placeProps(seed, gen.sampleColumn(cx, cz)).props;
        for (let i = 0; i < props.length; i += PROP_STRIDE) {
          const n = name[props[i + 5]];
          out.counts[n] = (out.counts[n] ?? 0) + 1;
          if (WANT.includes(n) && !out[n])
            out[n] = {
              x: cx * 32 + props[i],
              y: props[i + 1] + (props[i + 1] === 0 ? 0 : 0.25),
              z: cz * 32 + props[i + 2],
              yaw: props[i + 3],
              scale: props[i + 4],
            };
        }
        if (out.firm && out.margin && out.pool && out.sink && WANT.every((n) => out[n])) break;
      }
      return out;
    },
    { seed, WANT },
  );
  console.log('counted on the way:', JSON.stringify(found.counts));
  for (const k of ['firm', 'margin', 'pool', 'sink'])
    say(
      !!found[k],
      `the marsh has ${k === 'sink' ? 'a sinkhole' : k === 'pool' ? 'open water' : k === 'margin' ? 'a wet margin' : 'firm ground'}`,
      JSON.stringify(found[k]),
    );
  for (const n of WANT) say(!!found[n], `a ${n} stands somewhere in the marsh`);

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
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `marsh-${name}.png`) });
  const stand = (s, yaw = 0.6, pitch = -0.05) =>
    page.evaluate(
      ({ s, yaw, pitch }) => {
        const g = window.__EDEN__.game;
        g.setMode('walk');
        g.player.setPose(s.x, Math.max(s.y, 0) + 1.2, s.z);
        g.player.yaw = yaw;
        g.player.pitch = pitch;
      },
      { s, yaw, pitch },
    );
  const lookAt = (s, back, up, lift = 1, turn = 0) =>
    page.evaluate(
      ({ s, back, up, lift, turn }) => {
        const g = window.__EDEN__.game;
        // Stand where the view is clear: not inside a bank or behind a rise.
        let px = s.x;
        let pz = s.z;
        for (let k = 0; k < 8; k++) {
          px = s.x + Math.sin(s.yaw + turn + k * 0.785) * back;
          pz = s.z + Math.cos(s.yaw + turn + k * 0.785) * back;
          if (g.generated.heightAt(px, pz) < Math.max(s.y, 0) + up - 1) break;
        }
        g.setMode('walk');
        g.player.setPose(px, Math.max(s.y, 0) + 2.5, pz);
        g.setMode('fly');
        g.fly.setPose(px, Math.max(s.y, 0) + up, pz);
        g.fly.lookAt(s.x, s.y + lift, s.z);
      },
      { s, back, up, lift, turn },
    );
  const state = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      return {
        marsh: g.mire.marsh,
        light: g.tod.marsh,
        coast: g.coast(),
        drag: g.player.drag,
        herons: g.mire.herons.count,
        frogs: g.mire.frogs.sitting,
        soak: g.mire.leeches.soak,
        grounded: g.player.grounded,
        swimming: g.player.swimming,
        y: g.player.pos.y,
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

  // Firm ground in the middle of it.
  if (found.firm) {
    await stand(found.firm, found.firm.yaw);
    await settle(12000);
    const s = await until((s) => s.light > 0.85 && s.grounded && s.herons > 0 && s.frogs > 0, 40);
    console.log('firm', JSON.stringify(s));
    say(s.marsh, 'standing in it counts as marsh');
    say(
      s.light > 0.85,
      'the light has gone green-grey and the mist is down',
      `${s.light.toFixed(2)}`,
    );
    say(s.coast === 0, 'a marsh is not a shore (no gulls, no surf)', `${s.coast}`);
    say(s.drag === 1, 'firm ground lets you walk at full pace', `${s.drag}`);
    say(s.herons > 0, 'herons stand in the shallows', `${s.herons}`);
    say(s.frogs > 0, 'frogs sit at the water’s edge', `${s.frogs}`);
    await shot('wide');
    for (const [name, turn] of [
      ['wide-2', 0.9],
      ['wide-3', -0.9],
    ]) {
      await page.evaluate((yaw) => (window.__EDEN__.game.player.yaw = yaw), found.firm.yaw + turn);
      await page.waitForTimeout(4000);
      await shot(name);
    }
    // A heron, from a little way off.
    await page.evaluate(() => {
      const g = window.__EDEN__.game;
      const b = g.mire.herons.group.children.find((c) => c.visible);
      if (!b) return;
      const p = g.player.pos;
      const d = Math.hypot(b.position.x - p.x, b.position.z - p.z) || 1;
      g.setMode('fly');
      g.fly.setPose(
        b.position.x + ((p.x - b.position.x) / d) * 4,
        Math.max(b.position.y, 0) + 1.5,
        b.position.z + ((p.z - b.position.z) / d) * 4,
      );
      g.fly.lookAt(b.position.x, b.position.y + 1, b.position.z);
    });
    await page.waitForTimeout(4000);
    await shot('heron');
    await page.evaluate(() => window.__EDEN__.game.setMode('walk'));
    // Walk at a frog: it goes in with a plop.
    const plop = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const before = g.audio.log.filter((s) => s === 'plop').length;
      const f = g.mire.frogs.spots()[0];
      if (!f) return null;
      g.player.setPose(f.x + 1.2, f.y + 1.3, f.z);
      const t0 = performance.now();
      while (
        g.audio.log.filter((s) => s === 'plop').length === before &&
        performance.now() - t0 < 60000
      )
        await new Promise((r) => setTimeout(r, 200));
      return g.audio.log.filter((s) => s === 'plop').length - before;
    });
    say(plop > 0, 'a frog goes in with a plop when you walk at it', `${plop}`);
    // And at a heron: it goes up.
    const flush = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const t0 = performance.now();
      while (g.mire.herons.standing === 0 && performance.now() - t0 < 60000)
        await new Promise((r) => setTimeout(r, 300));
      const bird = g.mire.herons.group.children.find((c) => c.visible);
      if (!bird) return null;
      const standing = g.mire.herons.standing;
      const bed = bird.position.y;
      g.player.setPose(bird.position.x + 3, Math.max(bed, 0) + 1.3, bird.position.z);
      const t1 = performance.now();
      while (g.mire.herons.standing === standing && performance.now() - t1 < 60000)
        await new Promise((r) => setTimeout(r, 200));
      return { went: standing - g.mire.herons.standing, bed };
    });
    say(flush && flush.went > 0, 'a heron goes up when you walk at it', JSON.stringify(flush));
    say(
      flush && flush.bed < 0.5,
      'and it was standing in the wet',
      `bed ${flush?.bed?.toFixed(2)}`,
    );
  }

  // Mud.
  if (found.margin) {
    await stand(found.margin, 1.2);
    await settle(6000);
    const s = await until((s) => s.grounded && s.drag < 1, 20, 1500);
    say(
      s.drag === 0.5,
      'the wet margin is sucking mud: half your pace',
      `drag ${s.drag}, y ${s.y.toFixed(2)}`,
    );
  }
  // Open water: wade in and wait, and the leeches come.
  if (found.pool) {
    await stand(found.pool, 1.2);
    await settle(6000);
    const s = await until((s) => s.soak > 6, 40, 2000);
    say(s.soak > 6, 'stand in the water and leeches find you', `soaked ${s.soak.toFixed(1)} s`);
    say(!s.swimming, 'the pools are shallow enough to wade');
  }
  if (found.sink) {
    const depth = await page.evaluate(async (s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x, 1.2, s.z);
      await new Promise((r) => setTimeout(r, 4000));
      const t0 = performance.now();
      while (!g.chunks.columnReady(s.x, s.z) && performance.now() - t0 < 120000)
        await new Promise((r) => setTimeout(r, 300));
      await new Promise((r) => setTimeout(r, 6000));
      return { depth: g.depthAt(s.x, s.z), swimming: g.player.swimming };
    }, found.sink);
    say(
      depth.depth > 4,
      'a sinkhole is far deeper than the water round it',
      `${depth.depth.toFixed(1)} m`,
    );
    say(depth.swimming, 'and you are out of your depth in it');
  }

  // What stands in it.
  const VIEW = {
    ReedBed: [4.5, 1.7, 0.8],
    DrownedTree: [8, 2.2, 2.2],
    Willow: [10, 2.2, 3],
    PeatCutting: [5, 2.2, 0.2],
    Boardwalk: [8, 2.6, 0.4, 0.5],
    StiltHut: [9, 2.6, 2, 0.6],
    EelTrap: [4, 1.6, 0.6],
    Punt: [5.5, 2, 0.2, 0.9],
    MarkerPole: [5, 1.8, 1.6],
    Offering: [3.2, 1.6, 0],
  };
  for (const n of WANT) {
    if (!found[n]) continue;
    const [back, up, lift, turn] = VIEW[n];
    await lookAt(found[n], back, up, lift, turn ?? 0);
    await settle(9000);
    await shot(n.toLowerCase());
  }
  // A boardwalk carries you over the water.
  if (found.Boardwalk) {
    const on = await page.evaluate(async (s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      // The walk runs along the model's +Z from its foot.
      const x = s.x + Math.sin(s.yaw) * 3;
      const z = s.z + Math.cos(s.yaw) * 3;
      g.player.setPose(x, 2.2, z);
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 2500));
      while (!g.player.grounded && !g.player.swimming && performance.now() - t0 < 40000)
        await new Promise((r) => setTimeout(r, 200));
      return { y: g.player.pos.y, grounded: g.player.grounded, drag: g.player.drag };
    }, found.Boardwalk);
    say(
      on.grounded && on.y > 0.3 && on.y < 0.7,
      'a boardwalk carries you dry over the water',
      JSON.stringify(on),
    );
    say(on.drag === 1, 'and there is no mud on its boards', `${on.drag}`);
  }
  // Things can be searched and taken.
  const picks = await page.evaluate(
    async ({ found }) => {
      const { PropType } = await import('/src/world/props.ts');
      const { HUT_CHEST } = await import('/src/render/marshModels.ts');
      const { modelToWorld } = await import('/src/render/propSolids.ts');
      const { propPrompt } = await import('/src/gameplay/useTarget.ts');
      const g = window.__EDEN__.game;
      const out = {};
      const wait = async (x, z) => {
        g.setMode('walk');
        g.player.setPose(x, 3, z);
        const t0 = performance.now();
        while (
          !(g.chunks.columnReady(x, z) && g.chunks.isSettled()) &&
          performance.now() - t0 < 120000
        )
          await new Promise((r) => setTimeout(r, 300));
        await new Promise((r) => setTimeout(r, 3000));
      };
      for (const n of ['EelTrap', 'Offering', 'PeatCutting', 'Punt']) {
        const s = found[n];
        if (!s) continue;
        await wait(s.x, s.z);
        const ey = Math.max(s.y, 0) + 1.5;
        const d = Math.hypot(1.2, ey - (s.y + 0.3));
        const p = g.props.pick(s.x + 1.2, ey, s.z, -1.2 / d, -(ey - (s.y + 0.3)) / d, 0, 3.2);
        out[n] = p ? { type: p.type === PropType[n], prompt: propPrompt(p.type, 'hand') } : null;
      }
      if (found.StiltHut) {
        const s = found.StiltHut;
        await wait(s.x, s.z);
        const [wx, wy, wz] = modelToWorld(HUT_CHEST, s.x, s.y, s.z, s.yaw, s.scale);
        const p = g.props.pick(wx, wy + 1.4, wz, 0, -1, 0, 2.6);
        // From outside, at the wall, it cannot be searched.
        const q = g.props.pick(s.x + 6, 1.6, s.z, -1, 0, 0, 2.6);
        out.StiltHut = {
          type: p?.type === PropType.StiltHut,
          prompt: p ? propPrompt(p.type, 'hand') : null,
          outside: q?.type === PropType.StiltHut,
        };
      }
      return out;
    },
    { found },
  );
  console.log('picks', JSON.stringify(picks));
  for (const n of ['EelTrap', 'Offering', 'PeatCutting', 'Punt'])
    if (found[n]) say(picks[n]?.type, `a ${n} can be used`, picks[n]?.prompt ?? 'no hit');
  if (found.StiltHut) {
    say(
      picks.StiltHut.type,
      'the chest in a stilt hut can be searched',
      `${picks.StiltHut.prompt}`,
    );
    say(!picks.StiltHut.outside, 'but only from inside the hut');
  }

  // Night: the lights come out over the water.
  if (found.firm) {
    await stand(found.firm, found.firm.yaw);
    await page.evaluate(() => window.__EDEN__.game.tod.setTime(0.02));
    await settle(16000);
    const night = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const t0 = performance.now();
      while (!g.audio.log.includes('croak') && performance.now() - t0 < 90000)
        await new Promise((r) => setTimeout(r, 500));
      const wisps = window.__EDEN__.game.mire && document.querySelector('canvas') ? 1 : 0;
      return { croak: g.audio.log.includes('croak'), herons: g.mire.herons.standing, wisps };
    });
    say(night.croak, 'frogs call across the marsh after dark');
    say(night.herons === 0, 'the herons are gone at night', `${night.herons}`);
    await shot('night');
    await page.evaluate(() => window.__EDEN__.game.tod.setTime(0.45));
  }
  // Out of the marsh the light comes back.
  if (found.dry) {
    await stand(found.dry);
    await settle(8000);
    const s = await until((s) => s.light < 0.05, 20);
    say(!s.marsh && s.light < 0.05, 'out of the marsh the light clears', `${s.light.toFixed(2)}`);
    say(s.drag === 1, 'and the ground is firm');
  }
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall marsh checks passed');
process.exit(failed ? 1 : 0);
