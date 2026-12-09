// npm run worldmap — writes shots/worldmap-<seed>.png (top-down height map) and prints stats.
// Usage: npm run worldmap -- [seed] [--size=24000] [--step=40] [--cx=0] [--cz=0]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const a = args.find((v) => v.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) : def;
};
const size = opt('size', 24000);
const step = opt('step', 40);
const centreX = opt('cx', 0);
const centreZ = opt('cz', 0);

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))));

const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true } });
try {
  const { WorldGen } = await server.ssrLoadModule('/src/world/density.ts');
  const { CONFIG } = await server.ssrLoadModule('/src/data/config.ts');
  const seed = Number(args.find((a) => /^\d+$/.test(a)) ?? CONFIG.defaultSeed);
  const gen = new WorldGen(seed);
  const n = Math.round(size / step);
  const rgb = Buffer.alloc(n * n * 3);
  let land = 0;
  let hMax = -Infinity;
  let hMin = Infinity;
  const rows = [];
  for (let j = 0; j < n; j++) {
    const row = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = centreX + (i - n / 2) * step;
      const z = centreZ + (j - n / 2) * step;
      const cl = gen.sampleClimate(x, z);
      const h = cl.height;
      const inland = cl.water > -1e8 && cl.water > 0.04;
      hMax = Math.max(hMax, h);
      hMin = Math.min(hMin, h);
      let c;
      if (h < 0) c = lerp([101, 150, 167], [20, 36, 48], -h / 45);
      else if (h < 3.5) c = [190, 176, 140];
      else if (h < 120) c = lerp([125, 100, 62], [70, 66, 70], (h - 4) / 110);
      else c = [225, 228, 222];
      // Rivers (bright) and lakes (mid blue) are drawn over the land.
      if (inland) c = cl.flowX !== 0 || cl.flowZ !== 0 ? [70, 190, 235] : [40, 120, 200];
      if (h >= 0) {
        land++;
        row[i] = 1;
      }
      rgb.set(c, (j * n + i) * 3);
    }
    rows.push(row);
  }
  // 1 km grid + origin marker
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = centreX + (i - n / 2) * step;
      const z = centreZ + (j - n / 2) * step;
      const onGrid = Math.abs(x % 1000) < step / 2 || Math.abs(z % 1000) < step / 2;
      const o = (j * n + i) * 3;
      if (onGrid) for (let k = 0; k < 3; k++) rgb[o + k] = Math.round(rgb[o + k] * 0.86);
      if (Math.hypot(x, z) < step * 2.5) rgb.set([250, 60, 60], o);
    }
  // Run lengths of land / sea along rows and columns.
  const runs = { land: [], sea: [] };
  const scan = (get) => {
    for (let a = 0; a < n; a += 4) {
      let cur = get(a, 0);
      let len = 1;
      for (let b = 1; b < n; b++) {
        const v = get(a, b);
        if (v === cur) len++;
        else {
          (cur ? runs.land : runs.sea).push(len * step);
          cur = v;
          len = 1;
        }
      }
    }
  };
  scan((a, b) => rows[a][b]);
  scan((a, b) => rows[b][a]);
  const q = (arr, p) => [...arr].sort((x, y) => x - y)[Math.floor(arr.length * p)] ?? 0;
  const fmt = (arr) =>
    `median ${q(arr, 0.5)} m, p25 ${q(arr, 0.25)} m, p75 ${q(arr, 0.75)} m, p90 ${q(arr, 0.9)} m`;
  // Nearest land and sea from the centre.
  let nearLand = Infinity;
  let nearSea = Infinity;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const d = Math.hypot((i - n / 2) * step, (j - n / 2) * step);
      if (rows[j][i]) nearLand = Math.min(nearLand, d);
      else nearSea = Math.min(nearSea, d);
    }
  await mkdir(resolve(root, 'shots'), { recursive: true });
  const file = resolve(root, 'shots', `worldmap-${seed}.png`);
  await writeFile(file, png(n, n, rgb));
  console.log(`seed ${seed}: ${size / 1000} km square, ${step} m/px → ${file}`);
  console.log(
    `land ${((land / (n * n)) * 100).toFixed(1)}%  height ${hMin.toFixed(0)} … ${hMax.toFixed(0)} m`,
  );
  console.log(`land runs: ${fmt(runs.land)}`);
  console.log(`sea runs:  ${fmt(runs.sea)}`);
  console.log(
    `from centre: nearest land ${nearLand.toFixed(0)} m, nearest sea ${nearSea.toFixed(0)} m`,
  );
} finally {
  await server.close();
}
