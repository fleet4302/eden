// npm run shots — renders every ?shot=N at 1920×1080 into shots/ and samples live FPS.
// Usage: npm run shots            (all shots + perf sample)
//        npm run shots -- 1 3     (only those shot ids)
//        npm run shots -- --no-perf
// Env:   EDEN_CHROME=<path>       use a specific Chrome/Chromium executable
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'shots');
const WIDTH = 1920;
const HEIGHT = 1080;

const args = process.argv.slice(2);
const doPerf = !args.includes('--no-perf');
const onlyIds = args.filter((a) => /^\d+$/.test(a)).map(Number);

async function readShotIds(server) {
  const mod = await server.ssrLoadModule('/src/debug/shots.ts');
  return mod.SHOTS.map((s) => ({ id: s.id, name: s.name, reference: s.reference }));
}

async function waitReady(page, timeout = 30000) {
  await page.waitForFunction(() => window.__EDEN__?.ready || window.__EDEN__?.error, null, {
    timeout,
  });
  const err = await page.evaluate(() => window.__EDEN__?.error);
  if (err) throw new Error(`Game reported error: ${err}`);
}

const mime = (f) => (f.endsWith('.png') ? 'image/png' : 'image/jpeg');

/** Side-by-side sheet: our shot next to its reference, for the look sign-off (02 §5). */
async function compareSheet(context, shot, file) {
  let ref;
  try {
    ref = await readFile(resolve(root, shot.reference));
  } catch {
    return null; // references are git-ignored; skip quietly when absent
  }
  const ours = await readFile(file);
  const img = (buf, f) => `data:${mime(f)};base64,${buf.toString('base64')}`;
  const page = await context.newPage();
  await page.setViewportSize({ width: 1920, height: 596 });
  await page.setContent(`<body style="margin:0;background:#171317;color:#f2efe9;font:600 20px sans-serif">
    <div style="display:flex;gap:0">
      <figure style="margin:0"><img src="${img(ours, file)}" style="width:960px;height:540px;object-fit:cover;display:block">
        <figcaption style="padding:14px 18px">EDEN · shot ${shot.id} · ${shot.name}</figcaption></figure>
      <figure style="margin:0"><img src="${img(ref, shot.reference)}" style="width:960px;height:540px;object-fit:cover;display:block">
        <figcaption style="padding:14px 18px;color:#cababc">Reference · ${shot.reference} (comparison only, never shipped)</figcaption></figure>
    </div></body>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const out = resolve(outDir, `compare-${shot.id}-${shot.name}.png`);
  await page.screenshot({ path: out });
  await page.close();
  return out;
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { port: 0, strictPort: false },
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('vite did not report a URL');

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.EDEN_CHROME || undefined,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle'],
  });
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  const failures = [];

  try {
    let shots = await readShotIds(server);
    if (onlyIds.length) shots = shots.filter((s) => onlyIds.includes(s.id));
    for (const shot of shots) {
      const page = await context.newPage();
      const logs = [];
      page.on('console', (m) => m.type() === 'error' && logs.push(m.text()));
      page.on('pageerror', (e) => logs.push(e.message));
      try {
        await page.goto(`${url}?shot=${shot.id}`);
        await waitReady(page);
        const file = resolve(outDir, `shot-${shot.id}-${shot.name}.png`);
        await page.locator('#eden-canvas').screenshot({ path: file });
        if (logs.length) throw new Error(logs.join('\n'));
        console.log(`✓ shot ${shot.id} → ${file}`);
        const sheet = await compareSheet(context, shot, file);
        if (sheet) console.log(`  compare → ${sheet}`);
      } catch (e) {
        failures.push(`shot ${shot.id}: ${e.message}`);
        console.error(`✗ shot ${shot.id}: ${e.message}`);
      } finally {
        await page.close();
      }
    }

    if (doPerf) {
      const page = await context.newPage();
      await page.goto(`${url}?perf=1`);
      await waitReady(page);
      const sample = await page.evaluate(
        () =>
          new Promise((done) => {
            const times = [];
            const start = performance.now();
            const tick = (t) => {
              times.push(t);
              if (t - start < 3000) requestAnimationFrame(tick);
              else {
                const d = times.slice(1).map((v, i) => v - times[i]);
                d.sort((a, b) => a - b);
                done({
                  frames: d.length,
                  avgFps: (d.length * 1000) / (times.at(-1) - times[0]),
                  p95FrameMs: d[Math.floor(d.length * 0.95)],
                  maxFrameMs: d.at(-1),
                  renderer: (() => {
                    const gl = document.createElement('canvas').getContext('webgl2');
                    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
                    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
                  })(),
                });
              }
            };
            requestAnimationFrame(tick);
          }),
      );
      await writeFile(resolve(outDir, 'perf.json'), JSON.stringify(sample, null, 2));
      console.log(
        `perf: ${sample.avgFps.toFixed(1)} fps avg, p95 ${sample.p95FrameMs.toFixed(2)} ms, ` +
          `max ${sample.maxFrameMs.toFixed(2)} ms (${sample.renderer})`,
      );
      if (/swiftshader|llvmpipe/i.test(sample.renderer))
        console.log('  note: software renderer — FPS here is not representative of real hardware.');
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }

  if (failures.length) {
    console.error(`\n${failures.length} shot(s) failed.`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
