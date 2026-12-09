// npm run playtest — M3 acceptance: walk across chunk borders, dig a 10 m tunnel, fill a bay
// with sand, save, reload and check it is all still there. Drives the real game through its
// input layer and writes screenshots to shots/m3-*.png.
// Usage: npm run playtest -- [--seed=1337] [--headed]
// Env:   EDEN_CHROME=<path>  use a specific Chrome/Chromium executable
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const seedArg = args.find((v) => v.startsWith('--seed='));
const seed = seedArg ? Number(seedArg.split('=')[1]) : 1337;
const headed = args.includes('--headed');
const SAND = 4;

const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.5&touch=0`;
const browser = await chromium.launch({
  headless: !headed,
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
const f = (n) => Number(n).toFixed(2);

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  const shot = (name) =>
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `m3-${name}.png`) });

  const boot = async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
      timeout: 120000,
    });
    const err = await page.evaluate(() => window.__EDEN__.error);
    if (err) throw new Error(err);
    // Mouse look needs pointer lock, which a headless page cannot take: turn look on directly.
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
    // Keep the debug panels out of the screenshots.
    await page.addStyleTag({
      content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
    });
    await page.waitForFunction(
      () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
      null,
      {
        timeout: 180000,
      },
    );
  };
  /** Let the simulation run for `seconds` of game time. */
  const sim = async (seconds) => {
    const target = await page.evaluate(
      (n) => window.__EDEN__.game.steps() + n,
      Math.round(seconds * 60),
    );
    await page.waitForFunction((t) => window.__EDEN__.game.steps() >= t, target, {
      timeout: seconds * 20000 + 60000,
    });
  };
  const settle = () =>
    page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.editsSettled() && g.chunks.isSettled();
      },
      null,
      { timeout: 180000 },
    );
  const state = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      const p = g.player;
      return {
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        grounded: p.grounded,
        swimming: p.swimming,
        stock: [...g.terraform.stock],
        edits: g.edits.size,
      };
    });
  const press = (code) => page.evaluate((c) => window.__EDEN__.game.input.press(c), code);
  const release = (code) => page.evaluate((c) => window.__EDEN__.game.input.release(c), code);
  const aim = (yawDeg, pitchDeg) =>
    page.evaluate(
      ([y, p]) => {
        const pl = window.__EDEN__.game.player;
        pl.yaw = (y * Math.PI) / 180;
        pl.pitch = (p * Math.PI) / 180;
        pl.look(0, 0, 1, false);
      },
      [yawDeg, pitchDeg],
    );

  console.log(`Play test, seed ${seed}`);
  await boot();
  const spawn = await state();
  check('player spawns standing on dry land', spawn.grounded && spawn.y > 0.5, `y ${f(spawn.y)}`);
  await shot('1-spawn');

  // --- Walk and sprint across chunk borders -----------------------------------------
  // On every frame, record how far the player's chest is from solid ground.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const w = (window.__walk = { minGap: Infinity, borders: new Set(), on: true });
    const tick = () => {
      if (!w.on) return;
      const p = g.player.pos;
      // Density at the chest, blended from the 8 samples around it: below zero would mean the
      // body is inside solid ground.
      if (g.chunks.columnReady(p.x, p.z)) {
        const cy = p.y + 1.1;
        const x0 = Math.floor(p.x);
        const y0 = Math.floor(cy);
        const z0 = Math.floor(p.z);
        const fx = p.x - x0;
        const fy = cy - y0;
        const fz = p.z - z0;
        let d = 0;
        for (let i = 0; i < 8; i++) {
          const ix = i & 1;
          const iy = (i >> 1) & 1;
          const iz = (i >> 2) & 1;
          d +=
            g.densityAt(x0 + ix, y0 + iy, z0 + iz) *
            (ix ? fx : 1 - fx) *
            (iy ? fy : 1 - fy) *
            (iz ? fz : 1 - fz);
        }
        w.minGap = Math.min(w.minGap, d);
      }
      w.borders.add(`${Math.floor(p.x / 32)},${Math.floor(p.z / 32)}`);
      requestAnimationFrame(tick);
    };
    tick();
  });
  let walked = 0;
  let last = spawn;
  for (const yaw of [215, 125, 35, 305]) {
    await aim(yaw, -8);
    await press('KeyW');
    await press('ShiftLeft');
    await sim(6);
    await press('Space');
    await sim(0.2);
    await release('Space');
    await sim(2);
    await release('KeyW');
    await release('ShiftLeft');
    const s = await state();
    walked += Math.hypot(s.x - last.x, s.z - last.z);
    last = s;
  }
  const walk = await page.evaluate(() => {
    window.__walk.on = false;
    return { minGap: window.__walk.minGap, borders: window.__walk.borders.size };
  });
  check('walks, sprints and jumps', walked > 40, `${f(walked)} m`);
  check('crosses chunk borders', walk.borders >= 2, `${walk.borders} columns`);
  check(
    'never sinks into or falls through the ground',
    walk.minGap > -0.1,
    `chest clearance ${f(walk.minGap)} m`,
  );

  // --- Dig a 10 m tunnel ------------------------------------------------------------
  // Go back to the spawn, face inland-ish and dig down at a slope while walking forward.
  await page.evaluate(
    ([x, y, z]) => window.__EDEN__.game.player.setPose(x, y + 0.5, z),
    [spawn.x, spawn.y, spawn.z],
  );
  await sim(1);
  const start = await state();
  // Face uphill so the tunnel goes into the hillside.
  const uphill = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    let best = { yaw: 0, y: -Infinity };
    for (let d = 0; d < 360; d += 15) {
      const a = (d * Math.PI) / 180;
      const hit = g.collider.raycast(
        p.x - Math.sin(a) * 6,
        p.y + 40,
        p.z - Math.cos(a) * 6,
        0,
        -1,
        0,
        90,
      );
      if (hit && hit.y > best.y) best = { yaw: d, y: hit.y };
    }
    return best.yaw;
  });
  await aim(uphill, -18);
  // Dig like a player does: carve the face, step into the space, repeat.
  await press('Mouse0');
  let tunnel = start;
  for (let i = 0; i < 80; i++) {
    await sim(0.5);
    await press('KeyW');
    await sim(0.3);
    await release('KeyW');
    tunnel = await state();
    if (Math.hypot(tunnel.x - start.x, tunnel.y - start.y, tunnel.z - start.z) >= 11) break;
  }
  await release('KeyW');
  await release('Mouse0');
  await settle();
  await sim(0.5);
  tunnel = await state();
  const length = Math.hypot(tunnel.x - start.x, tunnel.y - start.y, tunnel.z - start.z);
  const roof = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    const hit = g.collider.raycast(p.x, p.y + 1.6, p.z, 0, 1, 0, 30);
    return hit ? hit.t : null;
  });
  const dugUnits = tunnel.stock.reduce((a, b) => a + b, 0);
  check('digs a tunnel at least 10 m long', length >= 10, `${f(length)} m`);
  check(
    'the tunnel has a roof overhead',
    roof !== null,
    roof === null ? 'open sky' : `${f(roof)} m up`,
  );
  check('dug material is counted', dugUnits > 30, `${dugUnits} units`);
  check('player stands inside the tunnel', tunnel.grounded && tunnel.y < start.y - 1.5);
  await aim(uphill + 180, 14);
  await sim(0.3);
  await shot('2-tunnel-looking-out');
  await aim(uphill, -10);
  await sim(0.3);
  await shot('3-tunnel-face');

  // --- Fill a bay with sand ---------------------------------------------------------
  // Find shallow water near the spawn by probing the loaded terrain.
  const bay = await page.evaluate(
    ([sx, sz]) => {
      const g = window.__EDEN__.game;
      let best = null;
      for (let r = 6; r <= 220 && !best; r += 3)
        for (let i = 0; i < 36 && !best; i++) {
          const a = (i / 36) * Math.PI * 2;
          const x = sx + Math.cos(a) * r;
          const z = sz + Math.sin(a) * r;
          const hit = g.collider.raycast(x, 20, z, 0, -1, 0, 40);
          if (!hit || hit.y > -0.8 || hit.y < -1.8) continue;
          // Shallow all around, so the player stands in the water with seabed in reach.
          let ok = true;
          for (const [dx, dz] of [
            [3, 0],
            [-3, 0],
            [0, 3],
            [0, -3],
          ]) {
            const h = g.collider.raycast(x + dx, 20, z + dz, 0, -1, 0, 40);
            if (!h || h.y > -0.3 || h.y < -3.5) ok = false;
          }
          if (ok) best = { x, y: hit.y, z };
        }
      return best;
    },
    [spawn.x, spawn.z],
  );
  let bayDry = -1;
  if (!bay) {
    check('found shallow water near the spawn to fill', false);
  } else {
    await page.evaluate(
      ([b, sand]) => {
        const g = window.__EDEN__.game;
        g.player.setPose(b.x, b.y + 0.3, b.z);
        g.terraform.restore(
          g.terraform.stock.map((n, i) => (i === sand ? 600 : n)),
          sand,
        );
      },
      [bay, SAND],
    );
    await sim(1);
    const before = await state();
    await press('Mouse2');
    // Hold fill while turning slowly, aiming at the seabed a few metres out.
    for (let yaw = 0; yaw < 360; yaw += 45) {
      await aim(yaw, -30);
      await sim(2.5);
    }
    await release('Mouse2');
    await settle();
    await sim(0.5);
    const after = await state();
    const land = await page.evaluate(
      ([b, sand]) => {
        const g = window.__EDEN__.game;
        let dry = 0;
        let total = 0;
        let sandy = 0;
        // Square metres of new land within 5 m of where the player stood.
        for (let dz = -5; dz <= 5; dz++)
          for (let dx = -5; dx <= 5; dx++) {
            if (dx * dx + dz * dz > 25) continue;
            const x = Math.round(b.x) + dx;
            const z = Math.round(b.z) + dz;
            const hit = g.collider.raycast(x, 20, z, 0, -1, 0, 40);
            total++;
            if (!hit || hit.y <= 0.05) continue;
            dry++;
            for (let y = Math.floor(hit.y); y >= Math.floor(hit.y) - 1; y--)
              if (g.edits.getMaterial(x, y, z) === sand) {
                sandy++;
                break;
              }
          }
        return { dry, total, sandy };
      },
      [bay, SAND],
    );
    bayDry = land.dry;
    const spent = before.stock[SAND] - after.stock[SAND];
    check(
      'fills the bay above the water line',
      land.dry >= 9,
      `${land.dry}/${land.total} points dry`,
    );
    check('the new ground is sand', land.sandy >= land.dry * 0.6, `${land.sandy}/${land.dry}`);
    check('filling spends the sand', spent > 30, `${spent} units`);
    check('the player is not buried', after.y >= before.y - 0.2 && after.grounded !== undefined);
    // Photograph the new land from above with the free camera, then put the player back.
    await page.evaluate((b) => {
      const g = window.__EDEN__.game;
      const p = g.player;
      window.__back = [p.pos.x, p.pos.y, p.pos.z];
      g.setMode('fly');
      g.fly.setPose(b.x + 11, 7, b.z + 11);
      g.fly.lookAt(b.x, 0, b.z);
    }, bay);
    await sim(0.5);
    await shot('4-bay-filled');
    await page.evaluate(() => {
      const g = window.__EDEN__.game;
      g.setMode('walk');
      g.player.setPose(...window.__back);
    });
    await sim(1);
  }

  // --- Rivers and lakes (M4) -----------------------------------------------------------
  const inland = await page.evaluate(
    ([sx, sz]) => {
      const g = window.__EDEN__.game;
      let river = null;
      let lake = null;
      for (let r = 6; r <= 900 && !(river && lake); r += 6)
        for (let i = 0; i < 48 && !(river && lake); i++) {
          const a = (i / 48) * Math.PI * 2;
          const x = Math.round(sx + Math.cos(a) * r);
          const z = Math.round(sz + Math.sin(a) * r);
          const w = g.waterAt(x, z);
          if (w.level < 1) continue;
          const sp = Math.hypot(w.flowX, w.flowZ);
          if (sp > 0.5 && !river) river = { x, z, ...w };
          // Take a lake point with lake all around it, so it is out of the shallows.
          if (sp === 0 && !lake) {
            let open = true;
            for (const [dx, dz] of [
              [8, 0],
              [-8, 0],
              [0, 8],
              [0, -8],
            ]) {
              const n = g.waterAt(x + dx, z + dz);
              if (n.level !== w.level || n.flowX !== 0 || n.flowZ !== 0) open = false;
            }
            if (open) lake = { x, z, ...w };
          }
        }
      return { river, lake };
    },
    [spawn.x, spawn.z],
  );
  check('a river and a lake exist within 900 m of the spawn', !!(inland.river && inland.lake));
  const dropIn = async (w) => {
    await page.evaluate((p) => window.__EDEN__.game.player.setPose(p.x, p.level, p.z), w);
    await page.waitForFunction(
      () => {
        const g = window.__EDEN__.game;
        return g.chunks.columnReady(g.player.pos.x, g.player.pos.z) && g.chunks.isSettled();
      },
      null,
      { timeout: 180000 },
    );
  };
  if (inland.lake) {
    await dropIn(inland.lake);
    await sim(5);
    const s = await state();
    check(
      'the player floats at the lake surface, above sea level',
      s.swimming && Math.abs(s.y + 1.45 - inland.lake.level) < 0.35,
      `lake at ${f(inland.lake.level)} m, feet at ${f(s.y)} m`,
    );
    await page.evaluate((l) => {
      const g = window.__EDEN__.game;
      g.setMode('fly');
      g.fly.setPose(l.x + 38, l.level + 16, l.z + 38);
      g.fly.lookAt(l.x, l.level, l.z);
    }, inland.lake);
    await sim(0.5);
    await shot('8-lake');
    await page.evaluate(() => window.__EDEN__.game.setMode('walk'));
  }
  if (inland.river) {
    const r = inland.river;
    await dropIn(r);
    await sim(1);
    const a = await state();
    await sim(6);
    const b = await state();
    const sp = Math.hypot(r.flowX, r.flowZ);
    const along = ((b.x - a.x) * r.flowX + (b.z - a.z) * r.flowZ) / sp;
    check('the river current carries a swimmer downstream', along > 2.5, `${f(along)} m in 6 s`);
    await page.evaluate((p) => {
      const g = window.__EDEN__.game;
      const sp = Math.hypot(p.flowX, p.flowZ);
      g.setMode('fly');
      g.fly.setPose(p.x - (p.flowX / sp) * 30, p.level + 9, p.z - (p.flowZ / sp) * 30);
      g.fly.lookAt(p.x + (p.flowX / sp) * 20, p.level, p.z + (p.flowZ / sp) * 20);
    }, r);
    await sim(0.5);
    await shot('9-river');
    await page.evaluate(() => window.__EDEN__.game.setMode('walk'));
  }

  // Back on dry ground in the tunnel, so the saved position is a still one.
  await page.evaluate((t) => window.__EDEN__.game.player.setPose(t.x, t.y + 0.1, t.z), tunnel);
  await settle();
  await sim(1);

  // --- Save, reload, still there ------------------------------------------------------
  const sample = (pt) =>
    page.evaluate(([x, y, z]) => {
      const g = window.__EDEN__.game;
      return g.edits.get(Math.round(x), Math.round(y), Math.round(z));
    }, pt);
  const tunnelPoint = [
    (start.x + tunnel.x) / 2,
    (start.y + tunnel.y) / 2 + 1,
    (start.z + tunnel.z) / 2,
  ];
  const savedState = await state();
  const savedDensity = await sample(tunnelPoint);
  await page.evaluate(() => window.__EDEN__.game.save());
  await boot();
  await settle();
  const loaded = await state();
  const loadedDensity = await sample(tunnelPoint);
  check(
    'edits persist after a reload',
    loaded.edits === savedState.edits && loaded.edits > 0,
    `${loaded.edits} chunks`,
  );
  check(
    'the tunnel is still dug out',
    Number.isFinite(savedDensity) && savedDensity > 0 && loadedDensity === savedDensity,
    `density ${f(loadedDensity)}`,
  );
  check(
    'player position persists',
    Math.hypot(loaded.x - savedState.x, loaded.z - savedState.z) < 0.5 &&
      Math.abs(loaded.y - savedState.y) < 0.6,
  );
  check('held materials persist', loaded.stock.join() === savedState.stock.join());
  if (bay) {
    const dry = await page.evaluate((b) => {
      const g = window.__EDEN__.game;
      let n = 0;
      for (let dz = -5; dz <= 5; dz++)
        for (let dx = -5; dx <= 5; dx++) {
          if (dx * dx + dz * dz > 25) continue;
          const hit = g.collider.raycast(
            Math.round(b.x) + dx,
            20,
            Math.round(b.z) + dz,
            0,
            -1,
            0,
            40,
          );
          if (hit && hit.y > 0.05) n++;
        }
      return n;
    }, bay);
    check('the filled bay is still land after a reload', dry === bayDry, `${dry} m²`);
  }
  await sim(0.5);
  await shot('5-after-reload');

  // --- Phone: touch controls ---------------------------------------------------------
  const phone = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const tp = await phone.newPage();
  tp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  tp.on('pageerror', (e) => errors.push(e.message));
  await tp.goto(url.replace('touch=0', 'touch=1'));
  await tp.waitForFunction(() => window.__EDEN__?.game?.player.grounded, null, { timeout: 180000 });
  await tp.addStyleTag({ content: '.lil-gui, .eden-stats { display: none !important; }' });
  const cdp = await phone.newCDPSession(tp);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
    });
  const tstate = () =>
    tp.evaluate(() => {
      const g = window.__EDEN__.game;
      return { x: g.player.pos.x, z: g.player.pos.z, yaw: g.player.yaw, steps: g.steps() };
    });
  const tsim = async (seconds) => {
    const t = (await tstate()).steps + Math.round(seconds * 60);
    await tp.waitForFunction((n) => window.__EDEN__.game.steps() >= n, t, { timeout: 120000 });
  };
  const t0 = await tstate();
  // Left thumb: push the stick forward. Right thumb: drag to turn.
  await touch('touchStart', [[150, 280, 1]]);
  await touch('touchMove', [[150, 200, 1]]);
  await tsim(2);
  await tp.screenshot({ path: resolve(root, 'shots', 'm3-6-phone-touch.png') });
  await touch('touchStart', [
    [150, 200, 1],
    [600, 150, 2],
  ]);
  await touch('touchMove', [
    [150, 200, 1],
    [660, 150, 2],
  ]);
  await tsim(0.3);
  await touch('touchEnd', []);
  await tsim(0.3);
  const t1 = await tstate();
  const quality = await tp.evaluate(
    () => JSON.parse(localStorage.getItem('eden:settings')).data.quality,
  );
  check(
    'touch stick moves the player',
    Math.hypot(t1.x - t0.x, t1.z - t0.z) > 3,
    `${f(Math.hypot(t1.x - t0.x, t1.z - t0.z))} m`,
  );
  check('touch drag turns the camera', Math.abs(t1.yaw - t0.yaw) > 0.1);
  check('phones start on Low quality', quality === 'low', quality);
  const before = await tp.evaluate(() =>
    window.__EDEN__.game.terraform.stock.reduce((a, b) => a + b, 0),
  );
  await tp.evaluate(() => {
    const p = window.__EDEN__.game.player;
    p.pitch = -1.1;
    p.look(0, 0, 1, false);
  });
  const dig = await tp.locator('.eden-tb-dig').boundingBox();
  await touch('touchStart', [[dig.x + dig.width / 2, dig.y + dig.height / 2, 3]]);
  await tsim(3);
  await touch('touchEnd', []);
  const afterDig = await tp.evaluate(() =>
    window.__EDEN__.game.terraform.stock.reduce((a, b) => a + b, 0),
  );
  check('the touch Dig button digs', afterDig > before, `${afterDig - before} units`);
  await phone.close();

  check('no console errors', errors.length === 0);
  if (errors.length) console.error(errors.join('\n'));
} finally {
  await browser.close();
  await server.close();
}
process.exit(results.every(Boolean) ? 0 : 1);
