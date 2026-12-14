// npm run hunttest — animals and guns (M12 first cut): deer that bolt, a rifle that drops one,
// rounds spent, the noise it makes, wolves in the dark and firelight holding them off.
// Shots: shots/hunt-*.png. Env: EDEN_CHROME=<path>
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
  const mk = (kind, dist) =>
    page.evaluate(
      ({ kind, dist }) => {
        const g = window.__EDEN__.game;
        const f = g.player.forward;
        const h = Math.hypot(f.x, f.z) || 1;
        const a = {
          kind,
          x: g.player.pos.x + (f.x / h) * dist,
          y: g.player.pos.y,
          z: g.player.pos.z + (f.z / h) * dist,
          heading: 0,
          hp: { deer: 30, rabbit: 6, wolf: 34 }[kind],
          state: kind === 'wolf' ? 'stalk' : 'graze',
          timer: 30,
          side: 1,
        };
        g.animals.list.length = 0;
        g.animals.list.push(a);
      },
      { kind, dist },
    );
  const first = () =>
    page.evaluate(() => {
      const g = window.__EDEN__.game;
      const a = g.animals.list[0];
      return a
        ? {
            d: Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z),
            state: a.state,
            hp: a.hp,
            y: a.y - g.player.pos.y,
          }
        : null;
    });
  await page.evaluate(() => {
    const p = window.__EDEN__.game.player;
    p.setPose(p.pos.x, p.pos.y, p.pos.z, (p.yaw * 180) / Math.PI, 0);
  });
  await mk('deer', 24);
  await steps(30);
  const calm = await first();
  say(
    calm !== null && calm.state !== 'flee' && Math.abs(calm.d - 24) < 4,
    'a deer at a distance grazes',
    JSON.stringify(calm),
  );
  await page.screenshot({ path: resolve(root, 'shots', 'hunt-1-deer.png') });
  await mk('deer', 10);
  await steps(90);
  const bolted = await first();
  say(
    bolted !== null && bolted.state === 'flee' && bolted.d > 14,
    'come too close and it bolts',
    JSON.stringify(bolted),
  );
  // A rifle and three rounds.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.hotbar[0] = { item: 'rifle', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(0);
    g.inventory.add('round', 3);
    g.inventory.touch();
  });
  await mk('deer', 22);
  // Aim at its shoulder.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player;
    const a = g.animals.list[0];
    a.timer = 60;
    const eyeY = p.pos.y + 1.6;
    const want = [a.x - p.pos.x, a.y + 0.7 - eyeY, a.z - p.pos.z];
    const len = Math.hypot(...want);
    let best = [-2, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 0.5)
      for (let pitch = -20; pitch <= 20; pitch += 0.5) {
        p.setPose(p.pos.x, p.pos.y, p.pos.z, yaw, pitch);
        const f = p.forward;
        const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
        if (d > best[0]) best = [d, yaw, pitch];
      }
    p.setPose(p.pos.x, p.pos.y, p.pos.z, best[1], best[2]);
    g.audio.log.length = 0;
  });
  await page.screenshot({ path: resolve(root, 'shots', 'hunt-2-rifle.png') });
  await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
  await steps(6);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  await steps(6);
  const shot = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      left: g.animals.list.filter((x) => x.kind === 'deer' && x.hp > 0).length,
      carcass: g.beasts.carcasses.list.map((c) => c.kind).join(','),
      meat: g.inventory.count('meat'),
      hide: g.inventory.count('hide'),
      rounds: g.inventory.count('round'),
      heard: g.night.noise,
      log: g.audio.log.slice(),
    };
  });
  say(shot.rounds === 2, 'a shot spends one round', `${shot.rounds} left`);
  say(
    shot.left === 0 && shot.carcass === 'deer' && shot.meat === 0,
    'one rifle shot drops a deer, and it lies where it fell',
    JSON.stringify(shot),
  );
  say(
    shot.heard > 3 && shot.log.includes('shot'),
    'and everything for a long way round hears it',
    `noise ${shot.heard.toFixed(1)}`,
  );
  // Butchering: bare hands tear the meat off; the hide wants a knife.
  const work = async (tries) => {
    for (let i = 0; i < tries; i++) {
      const went = await page.evaluate(() => {
        const g = window.__EDEN__.game;
        const c = g.beasts.carcasses.list[0];
        if (!c) return 'gone';
        g.player.setPose(c.x + 0.8, c.y, c.z, 90, -58);
        const a = g.aim();
        if (a?.kind !== 'act') return 'no aim';
        if (a.warn) return a.label;
        a.act();
        return 'cut';
      });
      if (went !== 'cut') return went;
      await steps(1);
    }
    return 'still cutting';
  };
  const byHand = await work(60);
  const torn = await page.evaluate(() => ({
    meat: window.__EDEN__.game.inventory.count('meat'),
    hide: window.__EDEN__.game.inventory.count('hide'),
  }));
  say(
    torn.meat === 3 && torn.hide === 0 && /knife/.test(byHand),
    'bare hands tear off the meat, and the rest needs a knife',
    `${JSON.stringify(torn)} ${byHand}`,
  );
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.hotbar[1] = { item: 'knife', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(1);
  });
  await steps(2);
  const byKnife = await work(60);
  const cut = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const out = {
      hide: g.inventory.count('hide'),
      bone: g.inventory.count('bone'),
      left: g.beasts.carcasses.list.length,
    };
    g.inventory.select(0);
    return out;
  });
  say(
    cut.hide === 1 && cut.bone >= 1,
    'a knife takes the hide and the bones',
    `${JSON.stringify(cut)} ${byKnife}`,
  );
  await steps(2);
  // Empty gun.
  await page.evaluate(() => window.__EDEN__.game.inventory.take('round', 2));
  await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
  await steps(6);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  const dry = await page.evaluate(() => ({ dug: window.__EDEN__.game.terraform.total() }));
  say(dry.dug === 0, 'an empty gun only clicks, and never digs', JSON.stringify(dry));
  // The pistol is built from parts and is the weaker gun.
  const craft = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    for (const id of [
      'bar-copper',
      'flint',
      'plank',
      'cord',
      'hide',
      'meat',
      'gun-receiver',
      'gun-barrel-short',
      'gun-barrel-long',
      'gun-grip',
      'gun-stock',
    ])
      g.inventory.seen.add(id);
    return g.crafting.known().map((r) => r.id);
  });
  say(
    ['pistol', 'rifle', 'round', 'gun-receiver', 'cook-meat'].every((id) => craft.includes(id)),
    'pistol and rifle are assembled from made parts; rounds and cooked meat have recipes',
  );

  // Night: wolves.
  await boot(0.02);
  await steps(20);
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.night.creatures.length = 0;
    // Keep the night's own things out of this test.
    g.night.update = () => [];
  });
  await mk('wolf', 13);
  const h0 = await page.evaluate(() => window.__EDEN__.game.vitals.health);
  await page.waitForFunction((h) => window.__EDEN__.game.vitals.health < h - 8, h0, {
    timeout: 300000,
  });
  const bit = await first();
  await page.screenshot({ path: resolve(root, 'shots', 'hunt-3-wolf.png') });
  say(bit !== null && bit.d < 9, 'in the dark a wolf circles in and bites', JSON.stringify(bit));
  // Torch out: it keeps its distance.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.hotbar[0] = { item: 'torch', n: 1, x: 0, y: 0, rot: false };
    g.inventory.select(0);
    g.inventory.touch();
    g.vitals.health = 100;
    g.vitals.wounds = [];
  });
  await mk('wolf', 14);
  await steps(600);
  const kept = await first();
  const h2 = await page.evaluate(() => window.__EDEN__.game.vitals.health);
  say(
    kept !== null && kept.d > 7 && h2 > 97,
    'with a torch lit it stays out at the edge of the light',
    `${kept?.d.toFixed(1)} m, health ${h2.toFixed(0)}`,
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
