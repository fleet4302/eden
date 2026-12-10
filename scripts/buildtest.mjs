// npm run buildtest — M7 acceptance: raise a two-storey hut with stairs, a pitched roof, a window
// and a door; walk inside, be stopped by the walls, climb the stairs, open the door, save and
// reload, and dig the ground out from under a post. Writes shots/m7-*.png.
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = 4242;
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=${seed}&perf=0&time=0.45&touch=0&tool=bore`;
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
const f = (n) => Number(n).toFixed(2);

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (!localStorage.getItem('eden:settings'))
      localStorage.setItem(
        'eden:settings',
        JSON.stringify({ v: 2, data: { renderDistance: 6, quality: 'medium' } }),
      );
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  const shot = (name) =>
    page.locator('#eden-canvas').screenshot({ path: resolve(root, 'shots', `m7-${name}.png`) });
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
  /** Wait for a number of simulation steps (the sandbox renders slowly). */
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 240000,
    });
  };
  const pose = (x, y, z, yaw, pitch = 0) =>
    page.evaluate((p) => window.__EDEN__.game.player.setPose(p.x, p.y, p.z, p.yaw, p.pitch), {
      x,
      y,
      z,
      yaw,
      pitch,
    });
  const pos = () =>
    page.evaluate(() => {
      const p = window.__EDEN__.game.player;
      return { x: p.pos.x, y: p.pos.y, z: p.pos.z, grounded: p.grounded };
    });
  const walk = async (n) => {
    await page.evaluate(() => window.__EDEN__.game.input.press('KeyW'));
    await steps(n);
    await page.evaluate(() => window.__EDEN__.game.input.release('KeyW'));
    await steps(10);
  };

  await boot();
  console.log('building');
  // Which yaw looks along each axis?
  const yaws = await page.evaluate(() => {
    const p = window.__EDEN__.game.player;
    const keep = [p.pos.x, p.pos.y, p.pos.z];
    const out = {};
    for (const deg of [0, 90, 180, 270]) {
      p.setPose(keep[0], keep[1], keep[2], deg, 0);
      const f = p.forward;
      out[Math.abs(f.x) > 0.5 ? (f.x > 0 ? 'px' : 'nx') : f.z > 0 ? 'pz' : 'nz'] = deg;
    }
    return out;
  });
  const site = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    const ox = Math.round(p.x) + 3;
    const oz = Math.round(p.z) + 3;
    // Stand the hut clear of the highest ground under it.
    let top = -Infinity;
    for (let z = 0; z <= 4; z++)
      for (let x = 0; x <= 4; x++) {
        let y = Math.ceil(p.y) + 6;
        while (y > p.y - 8 && g.densityAt(ox + x, y, oz + z) >= 0) y--;
        top = Math.max(top, y);
      }
    const oy = top + 2;
    const failed = [];
    const add = (kind, x, y, z, rot = 0) => {
      const piece = { kind, x: ox + x, y: oy + y, z: oz + z, rot, born: g.build.clock };
      if (!g.build.add(piece)) failed.push(`${kind} ${x},${y},${z}: ${g.build.blocked(piece)}`);
      return piece;
    };
    for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) add('foundation', x, 0, z);
    for (const [x, z] of [
      [0, 0],
      [4, 0],
      [0, 4],
      [4, 4],
    ])
      for (let y = 0; y < 5; y++) add('post', x, y, z);
    // Ground-floor walls, 3 m high: a doorway in the south wall, a window in the north.
    add('doorway', 2, 0, 0, 0);
    for (let y = 0; y < 3; y++)
      for (let i = 0; i < 4; i++) {
        if (!(i === 2 && y < 2)) add('wall', i, y, 0, 0);
        add(i === 2 && y === 1 ? 'window' : 'wall', i, y, 4, 0);
        add('wall', 0, y, i, 1);
        add('wall', 4, y, i, 1);
      }
    const door = add('door', 2, 0, 0, 0);
    // Stairs up the west side, the upper floor with a stairwell left open.
    for (let i = 0; i < 3; i++) add('stairs', i, i, 1, 0);
    for (let z = 0; z < 4; z++)
      for (let x = 0; x < 4; x++) if (!(z === 1 && x < 3)) add('floor', x, 3, z);
    for (let y = 3; y < 5; y++)
      for (let i = 0; i < 4; i++) {
        add(i === 1 && y === 3 ? 'window' : 'wall', i, y, 0, 0);
        add('wall', i, y, 4, 0);
        add('wall', 0, y, i, 1);
        add('wall', 4, y, i, 1);
      }
    // A pitched roof: two slopes meeting at a ridge.
    for (let x = 0; x < 4; x++) {
      add('roofMid', x, 5, 0, 1);
      add('roofMid', x, 6, 1, 1);
      add('roofMid', x, 5, 3, 3);
      add('roofMid', x, 6, 2, 3);
    }
    window.__door = door;
    let weakest = 100;
    for (const q of g.build.pieces) weakest = Math.min(weakest, g.build.stability.get(q) ?? 0);
    return { ox, oy, oz, failed, count: g.build.count, weakest };
  });
  const { ox, oy, oz } = site;
  check(
    'every piece of the two-storey hut could be placed',
    site.failed.length === 0,
    site.failed.slice(0, 4).join('; ') || `${site.count} pieces, weakest holds ${site.weakest}%`,
  );
  await steps(20);
  const draw = await page.evaluate(() => window.__EDEN__.game.buildView.drawCalls);
  check(
    'the hut is drawn with one mesh per chunk it stands in',
    draw >= 1 && draw <= 8,
    `${draw} draw calls for ${site.count} pieces`,
  );

  // Stand back and look at the middle of the hut.
  const lookFrom = async (x, y, z) => {
    const deg = (Math.atan2(oz + 2 - z, ox + 2 - x) * 180) / Math.PI;
    const turn = ((yaws.pz - yaws.px + 540) % 360) - 180;
    const dist = Math.hypot(ox + 2 - x, oz + 2 - z);
    const pitch = (Math.atan2(oy + 3 - (y + 1.6), dist) * 180) / Math.PI;
    await pose(x, y, z, yaws.px + (turn * deg) / 90, pitch);
    await page.evaluate(() => window.__EDEN__.game.setMode('walk'));
    await steps(50);
  };
  await lookFrom(ox - 6, oy + 1.5, oz - 8);
  await shot('1-hut-outside');

  // Inside, on the foundation.
  await pose(ox + 2.5, oy + 0.3, oz + 2.5, yaws.pz);
  await steps(60);
  let p = await pos();
  check(
    'you can stand inside on the floor',
    p.grounded && Math.abs(p.y - oy) < 0.25,
    `feet at ${f(p.y)}, floor at ${oy}`,
  );
  await shot('2-hut-inside');
  await walk(180);
  p = await pos();
  check('the wall stops you', p.z < oz + 4 && p.z > oz + 3, `z ${f(p.z)}, wall at ${oz + 4}`);

  // The door: shut it stops you, open it lets you out.
  await pose(ox + 2.5, oy + 0.3, oz + 0.6, yaws.nz);
  await walk(150);
  p = await pos();
  check('a shut door stops you', p.z > oz + 0.2, `z ${f(p.z)}, door at ${oz}`);
  const opened = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -0.2;
    g.player.look(0, 0, 1, false);
    const e = g.player.eye(1, g.player.pos.clone());
    const fw = g.player.forward;
    const hit = g.collider.raycast(e.x, e.y, e.z, fw.x, fw.y, fw.z, 3);
    const at = hit
      ? g.build.pieceAt(hit.x - hit.nx * 0.03, hit.y - hit.ny * 0.03, hit.z - hit.nz * 0.03)
      : null;
    window.__dbg = JSON.stringify({
      e: [e.x, e.y, e.z],
      fw: [fw.x, fw.y, fw.z],
      hit,
      at: at && at.kind,
    });
    return g.builder.useDoor(e, g.player.forward);
  });
  check(
    'looking at the door and using it opens it',
    opened === true,
    opened ? '' : await page.evaluate(() => window.__dbg),
  );
  await walk(200);
  p = await pos();
  check('an open door lets you through', p.z < oz - 0.3, `z ${f(p.z)}`);

  // Up the stairs.
  await pose(ox + 0.4, oy + 0.3, oz + 1.5, yaws.px);
  await walk(420);
  p = await pos();
  check(
    'the stairs take you to the upper floor',
    p.y > oy + 2.7 && p.grounded,
    `feet at ${f(p.y)}, upper floor at ${oy + 3}`,
  );
  await shot('3-hut-upstairs');
  await lookFrom(ox + 11, oy + 2.5, oz - 5);
  await shot('5-hut-other-side');

  // Real input: build mode on, aim at the ground, press place.
  await pose(ox - 6, oy + 0.5, oz + 10, yaws.pz, -45);
  await steps(60);
  const before = await page.evaluate(() => window.__EDEN__.game.build.count);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.input.press('KeyB');
  });
  await steps(8);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.input.release('KeyB');
    g.builder.select(3);
    g.input.press('Mouse0');
  });
  await steps(12);
  const ghostSeen = await page.evaluate(() => window.__EDEN__.game.builder.active);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  await steps(6);
  const after = await page.evaluate(() => window.__EDEN__.game.build.count);
  check(
    'build mode places a foundation where you aim',
    ghostSeen && after > before,
    `${before} -> ${after}`,
  );
  await shot('4-placed-by-hand');
  // Hammer it away again.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.builder.select(7);
    while (g.builder.kind !== 'hammer') g.builder.cycleVariant(1);
    g.input.press('Mouse0');
  });
  await steps(12);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.input.release('Mouse0');
    g.input.press('KeyB');
  });
  await steps(8);
  await page.evaluate(() => window.__EDEN__.game.input.release('KeyB'));
  const hammered = await page.evaluate(() => window.__EDEN__.game.build.count);
  check('the hammer removes a piece', hammered === after - 1, `${after} -> ${hammered}`);

  // Dig the ground out from under a lone post: it falls.
  const fell = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    const x = Math.round(p.x) - 4;
    const z = Math.round(p.z);
    let y = Math.ceil(p.y) + 3;
    while (y > p.y - 6 && g.densityAt(x, y - 0.25, z) >= 0) y--;
    const post = { kind: 'post', x, y, z, rot: 0, born: 0 };
    const placed = g.build.add(post);
    const n = g.build.count;
    g.edits.applyBrush(g.terraform.base, {
      mode: 'dig',
      x,
      y: y - 0.5,
      z,
      radius: 2.5,
      amount: 20,
    });
    const gone = g.build.settle().length;
    return { placed, n, gone, left: g.build.count };
  });
  check(
    'digging the ground out from under a post drops it',
    fell.placed && fell.gone === 1 && fell.left === fell.n - 1,
    JSON.stringify(fell),
  );

  // Save, reload: the hut is still there and still solid.
  await pose(ox + 3.5, oy + 3.3, oz + 2.5, yaws.pz);
  await steps(60);
  const saved = await page.evaluate(async () => {
    const g = window.__EDEN__.game;
    await g.save();
    return g.build.count;
  });
  await boot();
  await steps(40);
  const back = await page.evaluate(() => window.__EDEN__.game.build.count);
  p = await pos();
  check(
    'the hut survives a save and reload',
    back === saved && back > 100,
    `${saved} -> ${back} pieces`,
  );
  check('you are still standing upstairs after the reload', p.y > oy + 2.7, `feet at ${f(p.y)}`);
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
const passed = results.filter(Boolean).length;
console.log(`${passed} of ${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
