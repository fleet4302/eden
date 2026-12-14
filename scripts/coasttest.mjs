// npm run coasttest — the coast pass (2026-12-11): finds a wreck, a jetty, a tide pool, flotsam
// and a sea arch near the spawn, checks each is really there, that the coast has its cold light,
// mist and gulls, and photographs them (shots/coast-*.png). Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(process.env.EDEN_SEED || 1337);
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.34&touch=0&god=1`;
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
    content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
  });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 180000 },
  );
  // Hold the morning still: the trip takes longer than the light would last.
  await page.evaluate(() => (window.__EDEN__.game.tod.paused = true));

  // Scan the generator round the spawn for one of each thing, and the strongest sea arch.
  const found = await page.evaluate(async (seed) => {
    const { WorldGen } = await import('/src/world/density.ts');
    const { placeProps, PROP_STRIDE, PropType } = await import('/src/world/props.ts');
    const gen = new WorldGen(seed);
    const p = window.__EDEN__.game.player.pos;
    const c0x = Math.floor(p.x / 32);
    const c0z = Math.floor(p.z / 32);
    const out = { counts: {}, arch: null, inland: null };
    const want = { Wreck: 0, Jetty: 0, TidePool: 0, Flotsam: 0, BlackRock: 0, Hulk: 0 };
    const name = Object.fromEntries(Object.entries(PropType).map(([k, v]) => [v, k]));
    // Nearest first, so the shots are a short trip from where a new player starts.
    const cols = [];
    for (let dz = -70; dz <= 70; dz++)
      for (let dx = -70; dx <= 70; dx++) cols.push([dx, dz, dx * dx + dz * dz]);
    cols.sort((a, b) => a[2] - b[2]);
    for (const [dx, dz] of cols) {
      const cx = c0x + dx;
      const cz = c0z + dz;
      const c = gen.continentalness(cx * 32 + 16, cz * 32 + 16);
      if (c > 0.3 && !out.inland) {
        const h = gen.height(cx * 32 + 16, cz * 32 + 16);
        if (h > 6 && h < 40) out.inland = { x: cx * 32 + 16, y: h, z: cz * 32 + 16 };
      }
      if (c < -0.15 || c > 0.07) continue;
      const col = gen.sampleColumn(cx, cz);
      // A proper arch: tall rock with a clear line of sight through it at the waterline, a
      // pillar standing on either side and a roof over the middle. The nearest one wins.
      if (!out.arch && col.archMax > 0.9)
        search: for (let k = 2; k < 32; k += 3)
          for (let i = 2; i < 32; i += 3) {
            const s = i + k * 34;
            if (col.arch[s] < 0.9 || col.height[s] < 13) continue;
            const x = cx * 32 - 1 + i;
            const z = cz * 32 - 1 + k;
            if (gen.density(x, 11, z) >= 0) continue;
            for (let n = 0; n < 16; n++) {
              const a = (n / 16) * Math.PI;
              const ax = Math.sin(a);
              const az = Math.cos(a);
              let clear = true;
              for (let t = -24; t <= 24 && clear; t += 2)
                if (gen.density(x + ax * t, 3, z + az * t) < 0) clear = false;
              if (!clear) continue;
              const solid = (side, y) => gen.density(x + az * 9 * side, y, z - ax * 9 * side) < 0;
              if (!solid(1, 3) || !solid(-1, 3) || !solid(1, 9) || !solid(-1, 9)) continue;
              out.arch = { x, z, h: col.height[s], strength: col.arch[s], along: a };
              break search;
            }
          }
      const props = placeProps(seed, col).props;
      for (let i = 0; i < props.length; i += PROP_STRIDE) {
        const n = name[props[i + 5]];
        out.counts[n] = (out.counts[n] ?? 0) + 1;
        if (n in want && !out[n])
          out[n] = {
            x: cx * 32 + props[i],
            y: props[i + 1],
            z: cz * 32 + props[i + 2],
            yaw: props[i + 3],
            scale: props[i + 4],
          };
      }
    }
    // Ground heights the camera needs.
    out.height = {};
    for (const n of Object.keys(want)) {
      const s = out[n];
      if (!s) continue;
      // Stand on the landward side: the direction the ground rises.
      let up = { h: -99, a: 0 };
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const h = gen.height(s.x + Math.sin(a) * 7, s.z + Math.cos(a) * 7);
        if (h > up.h && h < 6) up = { h, a };
      }
      s.cam = { x: s.x + Math.sin(up.a) * 7, y: Math.max(up.h, 0.3), z: s.z + Math.cos(up.a) * 7 };
    }
    if (out.arch) {
      const a = out.arch;
      // Look down the tunnel from whichever end is open sea.
      const ends = [1, -1].map((sgn) => {
        const x = a.x + Math.sin(a.along) * 34 * sgn;
        const z = a.z + Math.cos(a.along) * 34 * sgn;
        return { x, z, h: gen.height(x, z) };
      });
      a.cam = ends[0].h < ends[1].h ? ends[0] : ends[1];
    }
    return out;
  }, seed);
  console.log('shore props within 2 km:', JSON.stringify(found.counts));
  for (const n of ['Wreck', 'Jetty', 'TidePool', 'Flotsam', 'BlackRock', 'Hulk'])
    say(!!found[n], `a ${n} is placed on a shore near the spawn`);
  say(!!found.arch, 'a sea arch stands within 2 km of the spawn', JSON.stringify(found.arch));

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
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `coast-${name}.png`) });

  // Each thing: stand the player beside it, look from a little above and behind.
  for (const n of ['Wreck', 'Jetty', 'TidePool', 'Flotsam']) {
    const s = found[n];
    if (!s) continue;
    await page.evaluate(
      ({ s, n }) => {
        const g = window.__EDEN__.game;
        g.setMode('walk');
        g.player.setPose(s.cam.x, s.cam.y + 1.2, s.cam.z);
        g.setMode('fly');
        const back = n === 'Jetty' ? 1.5 : n === 'Wreck' ? 0.95 : 0.55;
        g.fly.setPose(
          s.x + (s.cam.x - s.x) * back,
          s.cam.y + (n === 'Jetty' ? 3.2 : n === 'Wreck' ? 1.9 : 1.7),
          s.z + (s.cam.z - s.z) * back,
        );
        const tx = n === 'Jetty' ? s.x + Math.sin(s.yaw) * 6 : s.x;
        const tz = n === 'Jetty' ? s.z + Math.cos(s.yaw) * 6 : s.z;
        g.fly.lookAt(tx, n === 'Jetty' ? 1 : s.y + 0.6, tz);
      },
      { s, n },
    );
    await settle(9000);
    const info = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { coast: g.coast(), chill: g.tod.chill, mist: g.tod.mist, gulls: g.gulls.count };
    });
    console.log(n, JSON.stringify(s), JSON.stringify(info));
    await shot(n.toLowerCase());
    if (n === 'Wreck') {
      say(info.coast > 0.9, 'the shore counts as coast', info.coast.toFixed(2));
      // Aim at her bow from beside it, well away from her middle.
      const aimed = await page.evaluate(async (s) => {
        const { PropType } = await import('/src/world/props.ts');
        const g = window.__EDEN__.game;
        const reach = 2.4 * s.scale;
        const bx = s.x + Math.sin(s.yaw) * reach;
        const bz = s.z + Math.cos(s.yaw) * reach;
        const ox = bx + Math.cos(s.yaw) * 1.8;
        const oz = bz - Math.sin(s.yaw) * 1.8;
        const d = Math.hypot(bx - ox, 0.9, bz - oz);
        const p = g.props.pick(ox, s.y + 1.4, oz, (bx - ox) / d, -0.9 / d, (bz - oz) / d, 2.6);
        // Her timbers are solid: something stands above the sand somewhere along her.
        let top = -99;
        for (let t = -2; t <= 2; t += 0.25) {
          const h = g.collider.raycast(
            s.x + Math.sin(s.yaw) * t * s.scale,
            s.y + 4,
            s.z + Math.cos(s.yaw) * t * s.scale,
            0,
            -1,
            0,
            8,
          );
          if (h && h.y > top) top = h.y;
        }
        return { wreck: p?.type === PropType.Wreck, top: top - s.y };
      }, s);
      say(aimed.wreck, 'a wreck can be aimed at from her bow, not only her middle');
      say(aimed.top > 0.35, 'her timbers are solid', `${aimed.top.toFixed(2)} m above the sand`);
    }
    if (n === 'Jetty') {
      const deck = await page.evaluate(async (s) => {
        const g = window.__EDEN__.game;
        let plank = null;
        let gaps = 0;
        for (let t = 0.3; t < 8.4; t += 0.17) {
          const x = s.x + Math.sin(s.yaw) * t;
          const z = s.z + Math.cos(s.yaw) * t;
          const h = g.collider.raycast(x, 4, z, 0, -1, 0, 9);
          if (h && h.y > 1.1 && h.y < 1.6) plank ??= { x, z, y: h.y, t };
          else if (t > 1) gaps++;
        }
        if (!plank) return { plank: null, gaps };
        g.setMode('walk');
        g.player.setPose(plank.x, plank.y + 0.4, plank.z);
        const t0 = performance.now();
        while (!g.player.grounded && performance.now() - t0 < 30000)
          await new Promise((r) => setTimeout(r, 200));
        await new Promise((r) => setTimeout(r, 1500));
        return { plank, gaps, grounded: g.player.grounded, y: g.player.pos.y };
      }, s);
      say(!!deck.plank, 'a jetty still has planks', JSON.stringify(deck.plank));
      say(
        deck.grounded && deck.y > 1.05,
        'you can stand on a plank',
        `feet at ${deck.y?.toFixed(2)} m`,
      );
      say(deck.gaps > 3, 'and there are gaps to fall through', `${deck.gaps} open samples`);
    }
    if (n === 'TidePool') {
      const fish = await page.evaluate(async () => {
        const g = window.__EDEN__.game;
        const m = g.poolFish.mesh;
        const a = m.instanceMatrix.array.slice(12, 15);
        await new Promise((r) => setTimeout(r, 2500));
        const b = m.instanceMatrix.array.slice(12, 15);
        return { count: g.poolFish.count, moved: Math.hypot(b[0] - a[0], b[2] - a[2]) };
      });
      say(fish.count >= 3, 'fish are in the tide pool', `${fish.count} fish`);
      say(fish.moved > 0.005, 'and they swim', `${fish.moved.toFixed(3)} m in 2.5 s`);
    }
  }

  // The coast's own weather has had several shots' worth of time to ease in.
  const mood = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { chill: g.tod.chill, mist: g.tod.mist, coast: g.coast() };
  });
  say(mood.chill > 0.6, 'the light has gone cold by the sea', `chill ${mood.chill.toFixed(2)}`);
  say(mood.mist > 0.2, 'sea mist lies on the shore', `mist ${mood.mist.toFixed(2)}`);

  // Gulls: wait on the beach in daylight, then walk at one.
  await page.evaluate(() => window.__EDEN__.game.setMode('walk'));
  let gulls = { count: 0, standing: 0 };
  for (let i = 0; i < 40 && gulls.standing === 0; i++) {
    await page.waitForTimeout(3000);
    gulls = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { count: g.gulls.count, standing: g.gulls.standing };
    });
  }
  say(gulls.standing > 0, 'gulls come down on the shore by day', JSON.stringify(gulls));
  if (gulls.standing > 0) {
    await shot('gulls');
    const up = await page.evaluate(async () => {
      const g = window.__EDEN__.game;
      const before = g.audio.log.filter((s) => s === 'gull').length;
      const bird = g.gulls.group.children.find((c) => c.visible);
      g.player.setPose(bird.position.x + 2, bird.position.y + 1.2, bird.position.z);
      const y0 = bird.position.y;
      const t0 = performance.now();
      while (bird.position.y < y0 + 1 && bird.visible && performance.now() - t0 < 60000)
        await new Promise((r) => setTimeout(r, 200));
      return {
        rose: bird.position.y - y0,
        cries: g.audio.log.filter((s) => s === 'gull').length - before,
      };
    });
    say(up.rose >= 1, 'a gull you walk at takes off', `rose ${up.rose.toFixed(1)} m`);
    say(up.cries > 0, 'and cries as it goes', `${up.cries} cries`);
  }

  // The arch: look down the tunnel from the sea, then check it really is open.
  if (found.arch) {
    const a = found.arch;
    await page.evaluate((a) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(a.x, 0.5, a.z);
      g.setMode('fly');
      g.fly.setPose(a.cam.x, 2.4, a.cam.z);
      g.fly.lookAt(a.x, 5, a.z);
    }, a);
    await settle(9000);
    await shot('arch');
    const open = await page.evaluate((a) => {
      const g = window.__EDEN__.game;
      const down = g.collider.raycast(a.x, 4, a.z, 0, -1, 0, 14);
      const up = g.collider.raycast(a.x, 1, a.z, 0, 1, 0, 40);
      return { floor: down?.y ?? null, roof: up?.y ?? null };
    }, a);
    say(
      open.floor !== null && open.floor < -1.5,
      'the arch is open at the waterline',
      `floor ${open.floor}`,
    );
    say(open.roof !== null && open.roof > 2.5, 'with rock overhead', `roof ${open.roof}`);
    // And from the side, a wider view of the stacks and the black rock.
    await page.evaluate((a) => {
      const g = window.__EDEN__.game;
      g.fly.setPose(a.cam.x + (a.cam.z - a.z) * 0.5, 7, a.cam.z - (a.cam.x - a.x) * 0.5);
      g.fly.lookAt(a.x, 6, a.z);
    }, a);
    await settle(7000);
    await shot('stacks');
  }

  // Spray: the camera has been beside the stacks for two shots.
  const bursts = await page.evaluate(() => window.__EDEN__.game.surf.bursts);
  say(bursts > 0, 'the sea throws spray at the foot of the rock', `${bursts} bursts`);

  // The ship aground: her hold can be searched from inside, and stays dry under the deck.
  if (found.Hulk) {
    const s = found.Hulk;
    await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x, Math.max(s.y, 0) + 3, s.z);
      g.setMode('fly');
      // Off her breached side (model +X), a little ahead, looking back at her.
      const px = Math.cos(s.yaw);
      const pz = -Math.sin(s.yaw);
      g.fly.setPose(s.x + px * 15 + Math.sin(s.yaw) * 5, 3.2, s.z + pz * 15 + Math.cos(s.yaw) * 5);
      g.fly.lookAt(s.x, 1.5, s.z);
    }, s);
    await settle(9000);
    await shot('hulk');
    const hold = await page.evaluate(async (s) => {
      const { PropType } = await import('/src/world/props.ts');
      const { HULK_CARGO } = await import('/src/render/coastModels.ts');
      const { modelToWorld } = await import('/src/render/propSolids.ts');
      const { PROP_RULES, rollYields } = await import('/src/gameplay/gather.ts');
      const g = window.__EDEN__.game;
      const [cx, cy, cz] = modelToWorld(HULK_CARGO, s.x, s.y, s.z, s.yaw, 1);
      // Stand a pace forward of the cargo, inside her, and look at it.
      const ox = cx + Math.sin(s.yaw) * 1.6;
      const oz = cz + Math.cos(s.yaw) * 1.6;
      const d = Math.hypot(cx - ox, 0.5, cz - oz);
      const p = g.props.pick(ox, cy + 0.5, oz, (cx - ox) / d, -0.5 / d, (cz - oz) / d, 2.6);
      const outside = g.props.pick(s.x + 30, cy + 0.5, s.z, -1, 0, 0, 2.6);
      const sole = g.collider.raycast(ox, cy + 0.6, oz, 0, -1, 0, 4);
      const bed = g.collider.raycast(s.x + 30, cy + 3, s.z, 0, -1, 0, 12);
      const deck = g.collider.raycast(cx, cy + 1.3, cz, 0, 1, 0, 5);
      const loot = rollYields(PROP_RULES[PropType.Hulk].yields, s.x, s.y, s.z);
      return {
        cargo: p?.type === PropType.Hulk,
        outside: outside?.type === PropType.Hulk,
        sole: sole ? cy - sole.y : null,
        soleY: sole?.y ?? null,
        bedY: bed?.y ?? null,
        baseY: s.y,
        deck: deck ? deck.y - cy : null,
        loot,
      };
    }, s);
    say(hold.cargo, 'her cargo can be searched from inside the hold');
    say(!hold.outside, 'but not from out on the shore');
    say(
      hold.soleY !== null && hold.soleY > hold.baseY + 0.05,
      'there are boards to stand on in the hold',
      `boards at ${hold.soleY}, bed at ${hold.baseY}`,
    );
    say(hold.deck !== null, 'and a deck overhead to keep the rain off', `${hold.deck}`);
    say(
      hold.loot.some(([item]) => item === 'round'),
      'the hold is worth the trip',
      JSON.stringify(hold.loot),
    );
  }

  // Inland the sea's mood lets go.
  if (found.inland) {
    await page.evaluate((s) => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(s.x, s.y + 1.5, s.z);
    }, found.inland);
    await settle(12000);
    const inland = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { coast: g.coast(), chill: g.tod.chill };
    });
    say(inland.coast < 0.05, 'inland is not coast', inland.coast.toFixed(2));
    say(inland.chill < 0.3, 'and the cold light lifts', `chill ${inland.chill.toFixed(2)}`);
    await shot('inland');
  }
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall coast checks passed');
process.exit(failed ? 1 : 0);
