// npm run animaltest — the animal pass (2026-12-13): every kind draws, a boar warns before it
// charges, a trap holds what walks into it, a stray dog is won with food, a horse is ridden,
// a hive gives honey and stings, the open sea brings a shark. Shots: shots/animal-*.png.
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
      timeout: 240000,
    });
  };
  const frames = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.frame);
    await page.waitForFunction((to) => window.__EDEN__.frame >= to, from + n, { timeout: 240000 });
  };
  // In front of the player at `d` metres, as [x, z].
  const ahead = (d) =>
    page.evaluate((d) => {
      const g = window.__EDEN__.game;
      const f = g.player.forward;
      const h = Math.hypot(f.x, f.z);
      return [g.player.pos.x + (f.x / h) * d, g.player.pos.z + (f.z / h) * d];
    }, d);
  const clear = () => page.evaluate(() => (window.__EDEN__.game.animals.list.length = 0));
  const hold = (item) =>
    page.evaluate((item) => {
      const g = window.__EDEN__.game;
      g.inventory.hotbar[0] = item ? { item, n: 5, x: 0, y: 0, rot: false } : null;
      g.inventory.select(0);
    }, item);
  const label = () => page.evaluate(() => window.__EDEN__.game.aim()?.label ?? '');
  const act = () =>
    page.evaluate(() => {
      const a = window.__EDEN__.game.aim();
      if (a?.kind === 'act') a.act();
    });

  await boot(0.45);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.setPose(g.player.pos.x, g.player.pos.y, g.player.pos.z, 200, -20);
  });
  await steps(3);

  // 1. Every kind stands and draws.
  const zoo = await page.evaluate(async () => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    await g.models.loadAll(Object.keys(await g.models.ready()));
    g.animals.list.length = 0;
    const made = g.beasts.zoo(p.x - 11, p.z + 6, () => p.y, 'still');
    return {
      n: made.length,
      kinds: new Set(made.map((a) => a.kind)).size,
      failed: g.models.failed,
    };
  });
  await frames(4);
  const drawn = await page.evaluate(() => window.__EDEN__.game.beasts.view.drawn);
  say(
    zoo.failed.length === 0 && zoo.kinds >= 28 && drawn >= zoo.n,
    'every kind of animal has a body and is drawn',
    `${zoo.kinds} kinds, ${drawn} of ${zoo.n} drawn, failed: ${zoo.failed.join(',') || 'none'}`,
  );
  await clear();

  // 2. A boar warns first; press it and it comes.
  let [x, z] = await ahead(7);
  await page.evaluate(
    ([x, z]) => {
      const g = window.__EDEN__.game;
      g.animals.add('boar', x, z, { state: 'graze', timer: 60 });
      g.audio.log.length = 0;
    },
    [x, z],
  );
  await steps(40);
  const warned = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { state: g.animals.list[0]?.state, health: g.vitals.health, log: g.audio.log.slice() };
  });
  say(
    warned.health === 100 && warned.log.includes('huff'),
    'a boar you come near huffs and stamps before anything else',
    JSON.stringify(warned),
  );
  // Walk right up to it.
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => {
      const g = window.__EDEN__.game;
      const a = g.animals.list[0];
      if (a) g.player.setPose(a.x + 1.2, g.player.pos.y, a.z, 90, -10);
    });
    await steps(30);
  }
  const gored = await page.evaluate(() => window.__EDEN__.game.vitals.health);
  say(gored < 100, 'keep crowding it and it charges', `health ${gored.toFixed(0)}`);
  await clear();
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.vitals.health = 100;
    g.vitals.wounds.length = 0;
  });

  // 3. A trap holds what walks into it.
  [x, z] = await ahead(4);
  const trap = await page.evaluate(
    ([x, z]) => {
      const g = window.__EDEN__.game;
      g.inventory.add('beartrap', 1);
      g.beasts.put('beartrap', x, g.player.pos.y, z);
      const a = g.animals.add('fox', x + 0.2, z, { state: 'graze', timer: 60 });
      return { hp: a.hp, traps: g.beasts.traps.list.length };
    },
    [x, z],
  );
  await steps(20);
  const caught = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const a = g.animals.list.find((a) => a.kind === 'fox');
    return {
      armed: g.beasts.traps.list[0]?.armed,
      hp: a?.hp ?? 0,
      hold: a?.hold ?? 0,
      carcass: g.beasts.carcasses.list.length,
    };
  });
  say(
    trap.traps === 1 && caught.armed === false && (caught.hp < trap.hp || caught.carcass === 1),
    'a bear trap springs on what steps in it',
    JSON.stringify(caught),
  );
  await clear();

  // 4. A stray dog is won with food.
  [x, z] = await ahead(1.6);
  await page.evaluate(
    ([x, z]) => {
      const g = window.__EDEN__.game;
      g.animals.add('dog', x, z, { state: 'graze', timer: 600 });
    },
    [x, z],
  );
  await hold('meat');
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.setPose(
      g.player.pos.x,
      g.player.pos.y,
      g.player.pos.z,
      (g.player.yaw * 180) / Math.PI,
      -42,
    );
  });
  let offer = '';
  for (let i = 0; i < 8; i++) {
    const [ax, az] = await ahead(1.6);
    await page.evaluate(
      ([ax, az]) => {
        const a = window.__EDEN__.game.animals.list[0];
        a.x = ax;
        a.z = az;
        a.state = 'graze';
        a.timer = 600;
      },
      [ax, az],
    );
    await steps(4);
    offer ||= await label();
    await act();
    await steps(4);
    if (await page.evaluate(() => window.__EDEN__.game.animals.list[0]?.pet === true)) break;
  }
  const dog = await page.evaluate(() => window.__EDEN__.game.animals.list[0]?.pet === true);
  say(
    dog && /^Offer it to the dog/.test(offer),
    'a stray dog takes meat from your hand until it is yours',
    offer,
  );
  await clear();

  // 5. A horse of yours can be ridden.
  [x, z] = await ahead(1.8);
  await page.evaluate(
    ([x, z]) => {
      const g = window.__EDEN__.game;
      g.animals.add('horse', x, z, { state: 'graze', timer: 600, pet: true, mode: 'stay' });
    },
    [x, z],
  );
  await hold(null);
  await steps(4);
  const ride = await label();
  await act();
  await steps(3);
  const from = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { mounted: g.beasts.mount !== null, x: g.player.pos.x, z: g.player.pos.z };
  });
  await page.evaluate(() => window.__EDEN__.game.input.press('KeyW'));
  await steps(120);
  await frames(2);
  await page.screenshot({ path: resolve(root, 'shots', 'animal-ride.png') });
  await page.evaluate(() => window.__EDEN__.game.input.release('KeyW'));
  const to = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { x: g.player.pos.x, z: g.player.pos.z };
  });
  const rode = Math.hypot(to.x - from.x, to.z - from.z);
  say(
    /^Ride the horse/.test(ride) && from.mounted && rode > 6,
    'a tamed horse carries you',
    `${ride}; ${rode.toFixed(1)} m in 2 s`,
  );
  await page.evaluate(() => window.__EDEN__.game.beasts.dismount());
  await clear();
  await steps(3);

  // 6. A wild hive: honey, and stings by day.
  [x, z] = await ahead(1.4);
  await page.evaluate(
    ([x, z]) => {
      const g = window.__EDEN__.game;
      const mesh = g.life.loafers[0].mesh;
      g.life.sites.set('hive:test', {
        kind: 'hive',
        key: 'hive:test',
        x,
        y: g.player.pos.y,
        z,
        mesh,
      });
      g.player.setPose(
        g.player.pos.x,
        g.player.pos.y,
        g.player.pos.z,
        (g.player.yaw * 180) / Math.PI,
        -20,
      );
    },
    [x, z],
  );
  await steps(3);
  const hive = await label();
  await act();
  const stung = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.life.sites.delete('hive:test');
    return { honey: g.inventory.count('honey'), health: g.vitals.health };
  });
  say(
    /^Take honey/.test(hive) && stung.honey === 2 && stung.health < 100,
    'a wild hive gives honey, and stings by day',
    `${hive}; ${JSON.stringify(stung)}`,
  );

  // 7. The open sea brings a shark.
  const sea = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    for (let r = 10; r < 110; r += 5)
      for (let a = 0; a < 16; a++) {
        const x = p.x + Math.cos((a / 16) * 6.283) * r;
        const z = p.z + Math.sin((a / 16) * 6.283) * r;
        const d = g.depthAt(x, z);
        if (d > 5.5 && d < 30) {
          g.player.setPose(x, -1.4, z, 0, 0);
          g.vitals.health = 100;
          return true;
        }
      }
    return false;
  });
  await steps(30);
  await page.evaluate(() => (window.__EDEN__.game.life.adrift = 19.5));
  await steps(60);
  const fin = await page.evaluate(() => window.__EDEN__.game.life.shark !== null);
  await page.evaluate(() => (window.__EDEN__.game.life.biteIn = 0.2));
  await steps(30);
  await frames(2);
  await page.screenshot({ path: resolve(root, 'shots', 'animal-shark.png') });
  const bitten = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      health: g.vitals.health,
      cause: g.vitals.cause,
      swim: g.player.swimming,
      adrift: g.life.adrift,
    };
  });
  say(
    (sea && fin && bitten.cause === 'a shark') ||
      (sea && fin && bitten.health < 100 && bitten.health > 0),
    'swim the open sea too long and a shark finds you',
    `sea ${sea}, fin ${fin}, ${JSON.stringify(bitten)}`,
  );
} catch (e) {
  failed++;
  console.log('  ✗ threw:', e.message.split('\n')[0]);
}
say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
await browser.close();
await server.close();
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
