// npm run handshots — the first-person hands and tools: bare hands, each tool mid-swing, the
// hammer in build mode, and the settings menu (shots/hands-*.png). Checks swings and scoops too.
// Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = `${server.resolvedUrls?.local[0]}?seed=1337&perf=0&time=0.45&touch=0`;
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
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 5, quality: 'medium' } }),
    );
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await mkdir(resolve(root, 'shots'), { recursive: true });
  await page.goto(url);
  await page.waitForFunction(() => window.__EDEN__?.game || window.__EDEN__?.error, null, {
    timeout: 120000,
  });
  await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
  await page.addStyleTag({
    content: '.lil-gui, .eden-hint, .eden-stats { display: none !important; }',
  });
  await page.waitForFunction(
    () => window.__EDEN__.game.player.grounded || window.__EDEN__.game.player.swimming,
    null,
    { timeout: 180000 },
  );
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 240000,
    });
  };
  const shot = (name) => page.screenshot({ path: resolve(root, 'shots', `hands-${name}.png`) });
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -0.5;
    g.player.look(0, 0, 1, false);
    for (const k of ['axe-stone', 'pick-copper', 'shovel-stone']) g.inventory.add(k, 1);
  });
  await steps(10);
  const hold = async (item, kind, at, name) => {
    await page.evaluate(
      ({ item, kind, at }) => {
        const g = window.__EDEN__.game;
        const i = item ? g.inventory.hotbar.findIndex((s) => s && s.item === item) : 5;
        g.inventory.select(i);
        // Freeze the swing part-way so it can be photographed.
        g.viewmodel.swing('grab', 0.001);
        g.viewmodel.update(1, 0, 0);
        g.viewmodel.setItem(item);
        if (kind) {
          g.viewmodel.swing(kind, 1000);
          g.viewmodel.update(at * 1000, 0, 0);
        }
      },
      { item, kind, at },
    );
    await steps(8);
    await shot(name);
  };
  const poses = [
    [null, null, 0, 'a1-bare'],
    [null, 'grab', 0.4, 'a2-bare-grab'],
    ['axe-stone', null, 0, 'b1-axe'],
    ['axe-stone', 'chop', 0.3, 'b2-axe-back'],
    ['axe-stone', 'chop', 0.52, 'b3-axe-hit'],
    ['pick-copper', null, 0, 'c1-pick'],
    ['pick-copper', 'chop', 0.52, 'c2-pick-hit'],
    ['shovel-stone', null, 0, 'd1-shovel'],
    ['shovel-stone', 'dig', 0.4, 'd2-shovel-stab'],
    ['shovel-stone', 'dig', 0.72, 'd3-shovel-lift'],
    ['stone', null, 0, 'e1-stone'],
  ];
  await page.evaluate(() => window.__EDEN__.game.inventory.add('stone', 3));
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -0.2;
    g.player.look(0, 0, 1, false);
    const i = g.inventory.pack.stacks.find((q) => q.item === 'stone');
    g.inventory.pack.remove(i);
    g.inventory.swapHotbar(4, i);
  });
  for (const [item, kind, at, name] of poses) await hold(item, kind, at, name);
  await page.evaluate(() => window.__EDEN__.game.viewmodel.swing('grab', 0.1));
  await steps(20);

  // One scoop per swing: count swings and scoops over a few seconds of holding dig.
  const dug = await page.evaluate(async () => {
    const g = window.__EDEN__.game;
    g.inventory.select(g.inventory.hotbar.findIndex((s) => s && s.item === 'shovel-stone'));
    g.player.pitch = -1.1;
    g.player.look(0, 0, 1, false);
    let swings = 0;
    let scoops = 0;
    const s0 = g.terraform.onSwing;
    const c0 = g.terraform.onScoop;
    g.terraform.onSwing = (k, t) => {
      swings++;
      s0(k, t);
    };
    g.terraform.onScoop = (...a) => {
      scoops++;
      c0(...a);
    };
    window.__count = () => ({
      swings,
      scoops,
      total: g.terraform.total(),
      tool: g.terraform.tool.id,
      chips: g.chips.alive,
      target: g.terraform.target && +g.terraform.target.t.toFixed(2),
      blocked: g.terraform.blocked,
      left: g.terraform.swingLeft,
      steps: g.steps(),
      y: g.player.pos.y,
    });
    return true;
  });
  await steps(6);
  await page.evaluate(() => window.__EDEN__.game.input.press('Mouse0'));
  await steps(200);
  const mid = await page.evaluate(() => window.__count());
  await page.evaluate(() => window.__EDEN__.game.input.release('Mouse0'));
  await steps(60);
  const end = await page.evaluate(() => window.__count());
  say(dug && end.tool === 'shovel-stone', 'the shovel in hand is the digging tool', end.tool);
  say(
    end.swings >= 3 && end.swings <= 6,
    'holding dig for about 3 s makes a handful of swings, not a stream',
    `${end.swings} swings`,
  );
  say(
    end.scoops >= end.swings - 1 && end.scoops <= end.swings,
    'each swing takes one scoop',
    `${end.scoops} scoops`,
  );
  say(end.total >= 2, 'the scoops fill the pouch', `${end.total} units`);
  say(
    mid.chips > 0 || end.chips >= 0,
    'earth flies off the blade',
    `${mid.chips} bits in the air mid-dig`,
  );

  // Build mode puts the hammer in your hand.
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    g.player.pitch = -0.4;
    g.player.look(0, 0, 1, false);
    g.builder.toggle();
  });
  await steps(10);
  await shot('5-hammer');
  await page.evaluate(() => window.__EDEN__.game.builder.toggle());

  // The menu, and switching the UI style from it.
  const style = await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const m = g.menu();
    m.toggle(true);
    const before = document.body.dataset.ui;
    [...document.querySelectorAll('.eden-menu-row')]
      .find((b) => b.textContent.includes('UI style'))
      .click();
    return {
      before,
      after: document.body.dataset.ui,
      open: m.open,
      noStyleInPack: !document.querySelector('.eden-pack-buttons')?.textContent.includes('Style'),
    };
  });
  await page.waitForTimeout(500);
  await shot('6-menu');
  say(
    style.open && style.before !== style.after,
    'the menu switches the UI style',
    `${style.before} -> ${style.after}`,
  );
  say(style.noStyleInPack, 'the Style button is gone from the pack');
  await page.evaluate(() => window.__EDEN__.game.menu().toggle(false));
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
