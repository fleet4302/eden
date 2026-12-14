// npm run foresttest — the forest pass (2026-12-11): finds the green forest and the ancient one
// near the spawn, a glade, a cart track, a camp, a hide, a standing stone and a pool; checks
// the shade, the birds and squirrels and drinking from a pool (paintings: see cavetest);
// and photographs them (shots/forest-*.png). Env: EDEN_CHROME=<path>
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
    // Looking counts without the mouse being captured, as on a phone.
    g.input.touchLook = true;
  });

  // Scan the generator for the nearest of everything.
  const found = await page.evaluate(async (seed) => {
    const { WorldGen } = await import('/src/world/density.ts');
    const { Biome } = await import('/src/data/terrain.ts');
    const { placeProps, PROP_STRIDE, PropType, isGlade } = await import('/src/world/props.ts');
    const gen = new WorldGen(seed);
    const p = window.__EDEN__.game.player.pos;
    const c0x = Math.floor(p.x / 32);
    const c0z = Math.floor(p.z / 32);
    const name = Object.fromEntries(Object.entries(PropType).map(([k, v]) => [v, k]));
    const want = [
      'Giant',
      'CharmTree',
      'Camp',
      'Hide',
      'Snare',
      'FireRing',
      'Waymarker',
      'StandingStone',
      'ForestPool',
      'Log',
      'MossBoulder',
    ];
    const out = { counts: {}, forest: null, ancient: null, glade: null, open: null };
    const cols = [];
    for (let dz = -90; dz <= 90; dz++)
      for (let dx = -90; dx <= 90; dx++) cols.push([dx, dz, dx * dx + dz * dz]);
    cols.sort((a, b) => a[2] - b[2]);
    for (const [dx, dz] of cols) {
      const cx = c0x + dx;
      const cz = c0z + dz;
      const x = cx * 32 + 16;
      const z = cz * 32 + 16;
      const cl = gen.sampleClimate(x, z);
      const h = cl.height;
      if (h < 4) continue;
      const biome = WorldGen.biome(cl.temperature, cl.humidity, h, cl.blight);
      const wood = biome === Biome.Forest || biome === Biome.AncientForest;
      if (!wood) {
        if (!out.open && biome === Biome.Grassland && cl.continentalness > 0.2)
          out.open = { x, y: h, z };
        continue;
      }
      // A spot well inside the wood (the same biome 40 m every way), not in a glade.
      const deep = [
        [40, 0],
        [-40, 0],
        [0, 40],
        [0, -40],
      ].every(([ox, oz]) => {
        const c = gen.sampleClimate(x + ox, z + oz);
        return WorldGen.biome(c.temperature, c.humidity, c.height, c.blight) === biome;
      });
      const glade = isGlade(seed, x, z);
      const slot = biome === Biome.Forest ? 'forest' : 'ancient';
      if (deep && !glade && !out[slot]) out[slot] = { x, y: h, z };
      if (deep && glade && biome === Biome.Forest && !out.glade) out.glade = { x, y: h, z };
      const col = gen.sampleColumn(cx, cz);
      const props = placeProps(seed, col).props;
      for (let i = 0; i < props.length; i += PROP_STRIDE) {
        const n = name[props[i + 5]];
        out.counts[n] = (out.counts[n] ?? 0) + 1;
        if (want.includes(n) && !out[n])
          out[n] = {
            x: cx * 32 + props[i],
            y: props[i + 1] + 0.25,
            z: cz * 32 + props[i + 2],
            yaw: props[i + 3],
            scale: props[i + 4],
          };
      }
      if (out.forest && out.ancient && out.glade && want.every((n) => out[n])) break;
    }
    return out;
  }, seed);
  console.log('woodland props counted on the way:', JSON.stringify(found.counts));
  say(!!found.forest, 'the green forest grows near the spawn', JSON.stringify(found.forest));
  say(!!found.ancient, 'and so does the ancient forest', JSON.stringify(found.ancient));
  for (const n of [
    'Giant',
    'CharmTree',
    'Camp',
    'Hide',
    'Snare',
    'FireRing',
    'Waymarker',
    'StandingStone',
    'ForestPool',
  ])
    say(!!found[n], `a ${n} stands somewhere in the woods`);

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
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `forest-${name}.png`) });
  /** Stand the player somewhere and look from eye height in a direction (walk view, no hands). */
  const stand = (s, yaw = 0.6, pitch = -0.02) =>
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
  /** Look at a thing from `back` metres off on its +Z side, `up` metres above its foot. */
  const lookAt = (s, back, up, lift = 1) =>
    page.evaluate(
      ({ s, back, up, lift }) => {
        const g = window.__EDEN__.game;
        g.setMode('walk');
        const px = s.x + Math.sin(s.yaw) * back;
        const pz = s.z + Math.cos(s.yaw) * back;
        g.player.setPose(px, s.y + 1.2, pz);
        g.setMode('fly');
        g.fly.setPose(px, s.y + up, pz);
        g.fly.lookAt(s.x, s.y + lift, s.z);
      },
      { s, back, up, lift },
    );
  const state = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      return {
        wood: g.wood(),
        shade: g.tod.shade,
        crows: g.crows.count,
        sparrows: g.sparrows.count,
        squirrels: g.squirrels.count,
        grounded: g.player.grounded,
      };
    });

  // The green forest: by day, shaded a little, alive.
  if (found.forest) {
    await stand(found.forest);
    await settle(14000);
    let s = await state();
    for (let i = 0; i < 30 && (s.sparrows === 0 || s.squirrels === 0 || s.shade < 0.3); i++) {
      await page.waitForTimeout(3000);
      s = await state();
    }
    console.log('forest', JSON.stringify(s));
    say(s.wood === 1, 'standing in it counts as the green forest');
    say(s.shade > 0.3 && s.shade < 0.55, 'it is shaded a little', `shade ${s.shade.toFixed(2)}`);
    say(s.sparrows > 0, 'small birds feed on the ground', `${s.sparrows}`);
    say(s.squirrels > 0, 'squirrels are on the trunks', `${s.squirrels}`);
    await shot('green');
    // Walk at a small bird: the flock goes up together and there is a flurry of song.
    const flush = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const before = g.audio.log.filter((s) => s === 'birdsong').length;
      const bird = g.sparrows.group.children.find((c) => c.visible);
      if (!bird) return null;
      const standing = g.sparrows.standing;
      g.player.setPose(bird.position.x + 1.5, bird.position.y + 1.2, bird.position.z);
      const t0 = performance.now();
      while (g.sparrows.standing === standing && performance.now() - t0 < 60000)
        await new Promise((r) => setTimeout(r, 200));
      await new Promise((r) => setTimeout(r, 1500));
      return {
        went: standing - g.sparrows.standing,
        song: g.audio.log.filter((s) => s === 'birdsong').length - before,
      };
    });
    say(flush && flush.went > 0, 'small birds go up when you walk at them', JSON.stringify(flush));
    say(flush && flush.song > 0, 'with a flurry of song');
  }
  if (found.glade) {
    await stand(found.glade, 2.2);
    await settle(9000);
    let s = await state();
    for (let i = 0; i < 12 && s.shade > 0.2; i++) {
      await page.waitForTimeout(2500);
      s = await state();
    }
    say(s.shade < 0.2, 'a glade lets the light back in', `shade ${s.shade.toFixed(2)}`);
    await shot('glade');
  }

  // The ancient forest: dark, huge, hung with moss.
  if (found.ancient) {
    await stand(found.ancient, 1.1, 0.12);
    await settle(14000);
    let s = await state();
    for (let i = 0; i < 20 && s.shade < 0.8; i++) {
      await page.waitForTimeout(3000);
      s = await state();
    }
    console.log('ancient', JSON.stringify(s));
    say(s.wood === 2, 'standing in it counts as the ancient forest');
    say(s.shade > 0.8, 'it is dim under the old trees', `shade ${s.shade.toFixed(2)}`);
    await shot('ancient');
  }
  if (found.Giant) {
    await lookAt(found.Giant, 21, 3, 12);
    await settle(8000);
    await shot('giant');
    const trunk = await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      const feet = { x: s.x + 0.4, y: s.y + 0.3, z: s.z };
      const moved = g.props.collide(feet, 0.35);
      return { moved, out: Math.hypot(feet.x - s.x, feet.z - s.z) };
    }, found.Giant);
    say(
      trunk.moved && trunk.out > 1.3,
      'a giant is too thick to walk through',
      `${trunk.out.toFixed(2)} m`,
    );
  }
  if (found.CharmTree) {
    await lookAt(found.CharmTree, 6.5, 2.2, 4.2);
    await settle(8000);
    await shot('charms');
  }

  // What people left.
  for (const n of ['Camp', 'Hide', 'Waymarker']) {
    if (!found[n]) continue;
    await lookAt(found[n], n === 'Waymarker' ? 4 : 5.5, 1.9, 0.8);
    await settle(8000);
    await shot(n.toLowerCase());
  }
  if (found.Camp) {
    const loot = await page.evaluate(async (s) => {
      const { PropType } = await import('/src/world/props.ts');
      const g = window.__EDEN__.game;
      const px = s.x + Math.sin(s.yaw) * 1.6;
      const pz = s.z + Math.cos(s.yaw) * 1.6;
      const d = Math.hypot(s.x - px, 0.8, s.z - pz);
      const p = g.props.pick(px, s.y + 1.4, pz, (s.x - px) / d, -0.8 / d, (s.z - pz) / d, 2.6);
      return p?.type === PropType.Camp;
    }, found.Camp);
    say(loot, 'a camp can be searched');
  }

  if (found.StandingStone) {
    await lookAt(found.StandingStone, 4.2, 1.7, 1.5);
    await settle(8000);
    await shot('stone');
  }
  if (found.ForestPool) {
    const s = found.ForestPool;
    await lookAt(s, 6, 2.4, 0.3);
    await settle(8000);
    await shot('pool');
    const drink = await page.evaluate(async (s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x + Math.sin(s.yaw) * 1.4, s.y + 2.5, s.z + Math.cos(s.yaw) * 1.4);
      g.player.yaw = s.yaw;
      g.player.pitch = -0.75;
      await new Promise((r) => setTimeout(r, 2500));
      const t0 = performance.now();
      while (!g.player.grounded && performance.now() - t0 < 30000)
        await new Promise((r) => setTimeout(r, 200));
      g.player.pitch = Math.atan2(s.y + 0.2 - (g.player.pos.y + 1.6), 1.4);
      await new Promise((r) => setTimeout(r, 1500));
      g.vitals.water = 40;
      const label = g.aim()?.label ?? null;
      g.input.tap = { x: innerWidth / 2, y: innerHeight / 2 };
      const t1 = performance.now();
      while (g.vitals.water < 60 && performance.now() - t1 < 30000)
        await new Promise((r) => setTimeout(r, 200));
      return { label, water: g.vitals.water };
    }, s);
    say(drink.label === 'Drink', 'a forest pool offers a drink', `${drink.label}`);
    say(drink.water > 60, 'and drinking from it slakes thirst', `water ${Math.round(drink.water)}`);
  }

  // Out of the woods the shade lifts.
  if (found.open) {
    await stand(found.open);
    await settle(9000);
    let s = await state();
    for (let i = 0; i < 12 && s.shade > 0.05; i++) {
      await page.waitForTimeout(2500);
      s = await state();
    }
    say(
      s.wood === 0 && s.shade < 0.05,
      'open country is not shaded',
      `shade ${s.shade.toFixed(2)}`,
    );
  }
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall forest checks passed');
process.exit(failed ? 1 : 0);
