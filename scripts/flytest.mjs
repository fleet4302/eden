// npm run flytest — M1 acceptance: fly 5 km in a straight line and report hitches + memory.
// Usage: npm run flytest -- [--distance=5000] [--speed=160] [--seed=1337] [--headed] [--small]
//        --small renders at 640×360 (for machines without a GPU)
// Env:   EDEN_CHROME=<path>  use a specific Chrome/Chromium executable
// Headless Chrome often has no real GPU; use --headed on your PC for true frame times.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const a = args.find((v) => v.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) : def;
};
const distance = opt('distance', 5000);
const speed = opt('speed', 160);
const seed = opt('seed', NaN);
const headed = args.includes('--headed');
const small = args.includes('--small');

const server = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await server.listen();
const url = server.resolvedUrls?.local[0];
const browser = await chromium.launch({
  headless: !headed,
  executablePath: process.env.EDEN_CHROME || undefined,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--enable-precise-memory-info',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
let failed = false;
try {
  const page = await browser.newPage({
    viewport: small ? { width: 640, height: 360 } : { width: 1920, height: 1080 },
  });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const q = `?fly=${distance}&flyspeed=${speed}&perf=0${Number.isFinite(seed) ? `&seed=${seed}` : ''}`;
  await page.goto(url + q);
  const timeout = (distance / speed) * 1000 * 4 + 180000;
  await page.waitForFunction(() => window.__EDEN__?.flyReport || window.__EDEN__?.error, null, {
    timeout,
  });
  const { report, error } = await page.evaluate(() => ({
    report: window.__EDEN__.flyReport,
    error: window.__EDEN__.error,
  }));
  if (error) throw new Error(error);
  await mkdir(resolve(root, 'shots'), { recursive: true });
  await page
    .locator('#eden-canvas')
    .screenshot({ path: resolve(root, 'shots', 'flytest-end.png') });
  await writeFile(resolve(root, 'shots', 'flytest.json'), JSON.stringify(report, null, 2));

  const software = /swiftshader|llvmpipe|software/i.test(report.renderer);
  const r = report;
  const f = (n, d = 1) => Number(n).toFixed(d);
  console.log(`Fly test: ${r.distance} m at ${r.speed} m/s in ${f(r.seconds)} s (${r.renderer})`);
  console.log(
    `  frames        ${r.frames}  avg ${f(r.avgFps)} fps  p95 ${f(r.frameMsP95)} ms  max ${f(r.frameMsMax)} ms`,
  );
  console.log(`  frame hitches > 50 ms: ${r.hitchesOver50ms}`);
  console.log(
    `  main thread   avg ${f(r.jsMsAvg, 2)} ms  p95 ${f(r.jsMsP95, 2)} ms  max ${f(r.jsMsMax, 2)} ms  (> 50 ms: ${r.jsOver50ms})`,
  );
  console.log(
    `  worker jobs   ${r.columnsLoaded} columns  avg ${f(r.jobMsAvg)} ms  max ${f(r.jobMsMax)} ms`,
  );
  console.log(
    `  chunk meshes  start ${r.geometriesStart}  peak ${r.geometriesPeak}  end ${r.geometriesEnd}  (on GPU at end: ${r.gpuGeometriesEnd})`,
  );
  if (r.heapStartMb !== null)
    console.log(`  JS heap       start ${f(r.heapStartMb)} MB  end ${f(r.heapEndMb)} MB`);
  console.log(`  worst missing columns near camera: ${r.worstMissingNear}`);

  const checks = [
    ['no console errors', errors.length === 0],
    ['main thread never blocks > 50 ms', r.jsOver50ms === 0],
    [
      'chunks dispose (geometry count bounded)',
      r.geometriesPeak <= r.geometriesStart * 3 + 100 && r.gpuGeometriesEnd <= r.geometriesEnd + 8,
    ],
    ['terrain keeps up with the camera', r.worstMissingNear <= 8],
  ];
  if (software)
    console.log(
      '  note: software renderer — frame hitches are not judged here; run with --headed on a real GPU.',
    );
  else checks.push(['no frame hitch > 50 ms', r.hitchesOver50ms === 0]);
  for (const [name, ok] of checks) {
    console.log(`  ${ok ? '✓' : '✗'} ${name}`);
    if (!ok) failed = true;
  }
  if (errors.length) console.error(errors.join('\n'));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
