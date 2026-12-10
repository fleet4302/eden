// npm run usetest — looking at things and using them (feel pass C): the amber outline and the
// prompt, a real pause, and on a phone: no Use, Sprint or View buttons, tap the thing itself,
// push the stick to its rim to run. Shots: shots/use-*.png. Env: EDEN_CHROME=<path>
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const base = `${server.resolvedUrls?.local[0]}?seed=1337&perf=0&time=0.45`;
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
const open = async (viewport, query, extra = {}) => {
  const context = await browser.newContext({ viewport, ...extra });
  await context.addInitScript(() => {
    localStorage.setItem(
      'eden:settings',
      JSON.stringify({ v: 2, data: { renderDistance: 4, quality: 'medium' } }),
    );
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + query);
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
  const steps = async (n) => {
    const from = await page.evaluate(() => window.__EDEN__.game.steps());
    await page.waitForFunction((to) => window.__EDEN__.game.steps() >= to, from + n, {
      timeout: 240000,
    });
  };
  return { page, steps, context };
};
/** Drop a log near the player, let it settle, then stand by it and look at it. */
const logAhead = async (page, steps) => {
  await page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player.pos;
    g.physics.spawn('log', p.x + 2.5, p.y + 0.8, p.z, [0.7071, 0, 0, 0.7071]);
  });
  await steps(150);
  return page.evaluate(() => {
    const g = window.__EDEN__.game;
    const p = g.player;
    const t = g.physics.bodies.find((b) => b.kind === 'log').body.translation();
    const x = t.x + 1.7;
    const z = t.z + 0.2;
    const hit = g.collider.raycast(x, t.y + 6, z, 0, -1, 0, 14);
    const y = hit ? hit.y + 0.05 : t.y;
    const want = [t.x - x, t.y - (y + 1.6), t.z - z];
    const len = Math.hypot(...want);
    let best = [-2, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 2)
      for (let pitch = -70; pitch <= 40; pitch += 5) {
        p.setPose(x, y, z, yaw, pitch);
        const f = p.forward;
        const d = (f.x * want[0] + f.y * want[1] + f.z * want[2]) / len;
        if (d > best[0]) best = [d, yaw, pitch];
      }
    p.setPose(x, y, z, best[1], best[2]);
    return best[0];
  });
};
const promptText = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.eden-prompt');
    return el && !el.classList.contains('eden-hidden') ? el.textContent : '';
  });
try {
  await mkdir(resolve(root, 'shots'), { recursive: true });
  // ---- Desktop ----
  {
    const { page, steps } = await open({ width: 1280, height: 720 }, '&touch=0');
    await page.evaluate(() => (window.__EDEN__.game.input.touchLook = true));
    await steps(10);
    const none = await promptText(page);
    await logAhead(page, steps);
    await steps(30);
    const seen = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { aim: g.aim()?.kind ?? null, lit: g.highlight.mesh.visible };
    });
    const words = await promptText(page);
    say(none === '' || none !== words, 'no prompt when there is nothing to use', `"${none}"`);
    say(
      seen.aim === 'log' && seen.lit,
      'a log in reach gets the amber outline',
      JSON.stringify(seen),
    );
    say(
      words.includes('Pick up log') && words.startsWith('E'),
      'and the prompt says what E does',
      words,
    );
    await page.screenshot({ path: resolve(root, 'shots', 'use-1-log-prompt.png') });
    await page.keyboard.press('KeyE');
    await steps(20);
    const took = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return {
        logs: g.inventory.count('log'),
        left: g.physics.bodies.filter((b) => b.kind === 'log').length,
        lit: g.highlight.mesh.visible,
      };
    });
    say(took.logs === 1 && took.left === 0, 'E picks it up', JSON.stringify(took));
    say(!took.lit && (await promptText(page)) === '', 'the outline and prompt go with it');

    // A real pause: nothing moves while the menu is open.
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(400);
    const a = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return { open: g.menu().open, steps: g.steps(), time: g.simTime(), y: g.player.pos.y };
    });
    await page.waitForTimeout(2500);
    const b = await page.evaluate(() => {
      const g = window.__EDEN__.game;
      return {
        steps: g.steps(),
        time: g.simTime(),
        paused: document.body.classList.contains('eden-paused'),
      };
    });
    say(a.open && b.paused, 'P opens the menu and the screen shows it is paused');
    say(
      b.steps === a.steps && b.time === a.time,
      'the world stands still while paused',
      `${b.steps - a.steps} steps, ${(b.time - a.time).toFixed(2)} s`,
    );
    await page.screenshot({ path: resolve(root, 'shots', 'use-2-paused.png') });
    const view = await page.evaluate(() => {
      const row = [...document.querySelectorAll('.eden-menu-row')].find((r) =>
        r.textContent.startsWith('View'),
      );
      const before = row?.textContent;
      row?.click();
      const after = [...document.querySelectorAll('.eden-menu-row')].find((r) =>
        r.textContent.startsWith('View'),
      )?.textContent;
      [...document.querySelectorAll('.eden-menu-row')]
        .find((r) => r.textContent.startsWith('View'))
        .click();
      return { before, after };
    });
    say(
      Boolean(view.before) && view.before !== view.after,
      'the view switch lives in the menu',
      `${view.before} -> ${view.after}`,
    );
    await page.keyboard.press('KeyP');
    await steps(20);
    const c = await page.evaluate(() => ({
      open: window.__EDEN__.game.menu().open,
      steps: window.__EDEN__.game.steps(),
    }));
    say(!c.open && c.steps > b.steps, 'P again and it runs on');
    await page.context().close();
  }
  // ---- Phone ----
  {
    const { page, steps } = await open({ width: 844, height: 390 }, '&touch=1', {
      hasTouch: true,
      isMobile: true,
    });
    await steps(10);
    const buttons = await page.evaluate(() =>
      [...document.querySelectorAll('.eden-tb')]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => b.textContent),
    );
    say(
      !buttons.some((t) => ['Use', 'Sprint', 'View', 'Turn', 'Type'].includes(t)),
      'no Use, Sprint or View button, and no Turn or Type outside build mode',
      buttons.join(' '),
    );
    await logAhead(page, steps);
    await steps(30);
    const words = await promptText(page);
    say(words === 'Pick up log', 'the prompt names the thing, with no key', words);
    await page.screenshot({ path: resolve(root, 'shots', 'use-3-phone-prompt.png') });
    // Tap the log itself: find where it is on screen from the outline's position.
    const cdp = await page.context().newCDPSession(page);
    // Start and end are sent back to back: this machine is slow enough that a wait between
    // them can turn the tap into a hold.
    const tap = (x, y) =>
      Promise.all([
        cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y, id: 7 }],
        }),
        cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
      ]);
    let logs = 0;
    for (let i = 0; i < 4 && logs === 0; i++) {
      await tap(422, 195);
      await steps(30);
      logs = await page.evaluate(() => window.__EDEN__.game.inventory.count('log'));
    }
    say(logs === 1, 'tapping the log picks it up', `${logs} in the pack`);
    // Stick to the rim runs; half-way walks.
    const drag = async (dy) => {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: 140, y: 280, id: 3 }],
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 140, y: 280 - dy, id: 3 }],
      });
      await steps(6);
      const run = await page.evaluate(() => window.__EDEN__.game.input.isDown('sprint'));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await steps(4);
      return run;
    };
    const half = await drag(28);
    const full = await drag(80);
    const after = await page.evaluate(() => window.__EDEN__.game.input.isDown('sprint'));
    say(
      !half && full && !after,
      'the stick at its rim runs, half-way walks',
      `${half} ${full} ${after}`,
    );
    await page.context().close();
  }
  say(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
