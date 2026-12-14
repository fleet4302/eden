// npm run survivetest — body and needs (M8.3): meters that show when it matters, eating, binding
// a wound, falls, drowning murk, death, the bag, waking, and all of it saved.
// Shots: shots/survive-*.png. Env: EDEN_CHROME=<path>
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=2024&perf=0&time=0.45&touch=0`;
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
const shot = (page, name) =>
  page.screenshot({ path: resolve(root, 'shots', `survive-${name}.png`) });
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
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const boot = async () => {
    await page.goto(url);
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
  const bars = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.eden-vital')]
        .filter((r) => r.classList.contains('eden-vital-on'))
        .map((r) => r.firstChild.textContent),
    );
  await boot();
  await steps(20);
  const full = await bars();
  say(full.length === 0, 'no meters on screen while you are well', full.join(' '));

  // Hungry and thirsty: the meters appear; berries help.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.vitals.food = 20;
    g.vitals.water = 50;
    g.inventory.hotbar[0] = { item: 'berries', n: 3, x: 0, y: 0, rot: false };
    g.inventory.hotbar[1] = { item: 'bandage', n: 1, x: 0, y: 0, rot: false };
    g.inventory.touch();
  });
  await steps(20);
  const low = await bars();
  say(
    low.includes('Food') && low.includes('Water') && !low.includes('Warmth'),
    'low meters fade in, and only those',
    low.join(' '),
  );
  await shot(page, '1-meters');
  const slot = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const i = g.inventory.hotbar.findIndex((s) => s?.item === 'berries');
    if (i >= 0) g.inventory.select(i);
    return i;
  });
  const before = await page.evaluate(() => window.__EDEN__.game.vitals.food);
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
    await steps(6);
    await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
    await steps(40);
  }
  const ate = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { food: g.vitals.food, left: g.inventory.count('berries'), dug: g.terraform.total() };
  });
  say(
    slot >= 0 && ate.food > before + 20 && ate.left === 1,
    'a press with berries in the hand eats one',
    `food ${before.toFixed(0)} to ${ate.food.toFixed(0)}, ${ate.left} left`,
  );
  say(ate.dug === 0, 'and does not dig', `${ate.dug} units`);

  // A long fall hurts and opens a wound; a bandage closes it.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    g.player.setPose(p.x, p.y + 9, p.z);
  });
  await page.waitForFunction(() => window.__EDEN__.game.vitals.health < 100, null, {
    timeout: 120000,
  });
  await steps(10);
  const fell = await page.evaluate(() => {
    const v = window.__EDEN__.game.vitals;
    return { health: v.health, wounds: v.wounds.length, dead: v.dead };
  });
  say(
    !fell.dead && fell.health < 75 && fell.wounds === 1,
    'a long fall hurts and opens a wound',
    JSON.stringify(fell),
  );
  await shot(page, '2-hurt');
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.select(g.inventory.hotbar.findIndex((s) => s?.item === 'bandage'));
    g.input.press('Mouse0');
  });
  await steps(6);
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  await steps(10);
  const bound = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { wounds: g.vitals.wounds.length, left: g.inventory.count('bandage') };
  });
  say(bound.wounds === 0 && bound.left === 0, 'a bandage binds it', JSON.stringify(bound));

  // Under water: murk, a breath meter.
  const sea = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    for (let r = 15; r <= 95; r += 5)
      for (let a = 0; a < 16; a++) {
        const x = p.x + Math.cos((a / 8) * Math.PI) * r;
        const z = p.z + Math.sin((a / 8) * Math.PI) * r;
        const level = g.waterAt(x, z).level;
        const hit = g.collider.raycast(x, level + 40, z, 0, -1, 0, 80);
        if (hit && level - hit.y > 3.5) return { x, z, level, bed: hit.y, home: [p.x, p.y, p.z] };
      }
    return null;
  });
  if (sea) {
    await page.evaluate((s) => window.__EDEN__.game.player.setPose(s.x, s.level - 2.6, s.z), sea);
    await page.evaluate(() => window.__EDEN__.game.input.press('KeyC'));
    await steps(120);
    const wet = await page.evaluate(() => ({
      under: document.body.classList.contains('eden-under'),
      breath: window.__EDEN__.game.vitals.breath,
      meter: !document.querySelector('.eden-breath').classList.contains('eden-hidden'),
    }));
    say(
      wet.under && wet.breath < 99 && wet.meter,
      'under water the world goes to murk and breath runs down',
      JSON.stringify(wet),
    );
    await shot(page, '3-underwater');
    await page.evaluate(() => window.__EDEN__.game.input.release('KeyC'));
    await page.evaluate((s) => window.__EDEN__.game.player.setPose(...s.home), sea);
    await steps(60);
  } else say(false, 'found deep water near the start to test drowning');

  // Death: a card, a bag with everything, an empty pack; then waking.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.inventory.add('stick', 4);
    g.inventory.add('stone', 2);
  });
  const where = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    g.vitals.damage(999, 'a fall');
    return [p.x, p.y, p.z];
  });
  await steps(12);
  const dead = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      card: document.querySelector('.eden-death')?.textContent ?? '',
      shown: !document.querySelector('.eden-death').classList.contains('eden-hidden'),
      bags: g.bags.list.length,
      inBag: g.bags.list[0]?.stacks.map((s) => `${s.n} ${s.item}`).join(', '),
      carried:
        g.inventory.count('stick') + g.inventory.count('stone') + g.inventory.count('berries'),
    };
  });
  say(dead.shown && /Day 1/.test(dead.card), 'dying shows the day and what took you', dead.card);
  say(dead.bags === 1 && dead.carried === 0, 'everything carried is left in a bag', dead.inBag);
  await shot(page, '4-death');
  await page.waitForFunction(() => !window.__EDEN__.game.vitals.dead, null, { timeout: 240000 });
  await page.waitForFunction(() => window.__EDEN__.game.player.grounded, null, { timeout: 120000 });
  const woke = await page.evaluate(() => {
    const v = window.__EDEN__.game.vitals;
    return {
      health: v.health,
      food: v.food,
      card: document.querySelector('.eden-death').classList.contains('eden-hidden'),
    };
  });
  say(
    woke.health === 100 && woke.food <= 60 && woke.card,
    'you wake whole but hungry',
    JSON.stringify(woke),
  );

  // Saved: reload and the bag and the body are as they were.
  await page.evaluate(() => {
    window.__EDEN__.game.vitals.water = 33;
    return window.__EDEN__.game.save();
  });
  await boot();
  await steps(10);
  const kept = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return { water: Math.round(g.vitals.water), bags: g.bags.list.length };
  });
  say(
    kept.bags === 1 && Math.abs(kept.water - 33) <= 1,
    'the bag and your thirst survive a reload',
    JSON.stringify(kept),
  );
  // Go back for it.
  await page.evaluate((w) => {
    const g = window.__EDEN__.game;
    const p = g.player;
    const b = g.bags.list[0];
    const x = b.x + 1.4;
    const z = b.z + 0.2;
    const want = [b.x - x, b.y + 0.2 - (w[1] + 1.6), b.z - z];
    const len = Math.hypot(...want);
    let best = [-2, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 2)
      for (let pitch = -75; pitch <= 30; pitch += 5) {
        p.setPose(x, w[1] + 0.05, z, yaw, pitch);
        const f = p.forward;
        const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
        if (d > best[0]) best = [d, yaw, pitch];
      }
    p.setPose(x, w[1] + 0.05, z, best[1], best[2]);
  }, where);
  await steps(30);
  const prompt = await page.evaluate(
    () => document.querySelector('.eden-prompt')?.textContent ?? '',
  );
  await shot(page, '5-bag');
  await page.keyboard.press('KeyE');
  await steps(15);
  const back = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    return {
      sticks: g.inventory.count('stick'),
      stones: g.inventory.count('stone'),
      bags: g.bags.list.length,
    };
  });
  say(/Take what you left/.test(prompt), 'the bag is outlined and named', prompt);
  say(
    back.sticks === 4 && back.stones === 2 && back.bags === 0,
    'E takes it all back and the bag is gone',
    JSON.stringify(back),
  );
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
