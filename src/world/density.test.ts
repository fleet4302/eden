import { describe, expect, it } from 'vitest';
import { CONFIG } from '../data/config';
import { buildChunkMesh, createMeshScratch, type ChunkMesh } from '../meshing/chunkMesh';
import { CHUNK_SIZE, CY_MAX, CY_MIN, PAD_LO, SAMPLES, WORLD_Y_MAX, WORLD_Y_MIN } from './coords';
import { DENSITY_CLAMP, WorldGen } from './density';

const SEED = CONFIG.defaultSeed;
const N = SAMPLES;

/** Find a chunk column whose terrain has overhangs (mask > 0) near the origin. */
function findCliffColumn(gen: WorldGen): { cx: number; cz: number } {
  let best = { cx: 0, cz: 0, m: -1 };
  for (let cz = -12; cz <= 12; cz++)
    for (let cx = -12; cx <= 12; cx++) {
      const col = gen.sampleColumn(cx, cz);
      if (col.maskMax > best.m) best = { cx, cz, m: col.maskMax };
    }
  expect(best.m).toBeGreaterThan(0.5);
  return best;
}

function meshColumn(gen: WorldGen, cx: number, cz: number): ChunkMesh[] {
  const sc = createMeshScratch();
  const col = gen.sampleColumn(cx, cz);
  const out: ChunkMesh[] = [];
  for (let cy = CY_MIN; cy <= CY_MAX; cy++) {
    const m = buildChunkMesh(gen, col, cy, sc);
    if (m) out.push(m);
  }
  return out;
}

describe('WorldGen', () => {
  const gen = new WorldGen(SEED);

  it('keeps heights inside the vertical chunk range', () => {
    for (let i = 0; i < 4000; i++) {
      const h = gen.height(i * 97.3 - 150000, i * 61.7 + 40000);
      expect(h).toBeGreaterThan(WORLD_Y_MIN + 2);
      expect(h).toBeLessThan(WORLD_Y_MAX - 16);
    }
  });

  it('has both land and sea within 3 km of spawn (M1 acceptance)', () => {
    let land = 0;
    let sea = 0;
    for (let z = -3000; z <= 3000; z += 100)
      for (let x = -3000; x <= 3000; x += 100) {
        if (Math.hypot(x, z) > 3000) continue;
        if (gen.height(x, z) > 2) land++;
        else if (gen.height(x, z) < -5) sea++;
      }
    expect(land).toBeGreaterThan(200);
    expect(sea).toBeGreaterThan(200);
  });

  it('fillDensity matches the pure density(x,y,z) reference exactly', () => {
    const { cx, cz } = findCliffColumn(gen);
    const col = gen.sampleColumn(cx, cz);
    const buf = new Float32Array(N * N * N);
    const cy = Math.floor((col.hMin + col.hMax) / 2 / CHUNK_SIZE);
    expect(gen.fillDensity(col, cy, buf)).toBe('mixed');
    let checked = 0;
    for (let k = 0; k < N; k += 3)
      for (let j = 0; j < N; j += 2)
        for (let i = 0; i < N; i += 3) {
          const x = cx * CHUNK_SIZE - PAD_LO + i;
          const y = cy * CHUNK_SIZE - PAD_LO + j;
          const z = cz * CHUNK_SIZE - PAD_LO + k;
          expect(buf[i + N * (j + N * k)]).toBe(Math.fround(gen.density(x, y, z)));
          checked++;
        }
    expect(checked).toBeGreaterThan(1000);
    for (const v of buf) expect(Math.abs(v)).toBeLessThanOrEqual(DENSITY_CLAMP);
  });

  it('classify never rejects a chunk that has surface', () => {
    const buf = new Float32Array(N * N * N);
    for (const [cx, cz] of [
      [0, 0],
      [3, -2],
      [-7, 5],
      [20, 20],
    ] as const) {
      const col = gen.sampleColumn(cx, cz);
      for (let cy = CY_MIN; cy <= CY_MAX; cy++) {
        const fill = gen.fillDensity(col, cy, buf);
        if (fill === 'mixed') expect(gen.classify(col, cy)).toBe('mixed');
      }
    }
  });
});

describe('sea arches (coast pass)', () => {
  const gen = new WorldGen(SEED);
  /** The column with the strongest arch within a few kilometres. */
  function findArchColumn() {
    let best = { cx: 0, cz: 0, a: 0 };
    for (let cz = -90; cz <= 90; cz++)
      for (let cx = -90; cx <= 90; cx++) {
        // Cheap pre-check: arches only happen at the waterline.
        const c = gen.continentalness(cx * 32 + 16, cz * 32 + 16);
        if (c < -0.14 || c > 0.06) continue;
        const col = gen.sampleColumn(cx, cz);
        let a = 0;
        for (let i = 0; i < N * N; i++)
          if (col.height[i]! > 10 && col.arch[i]! > a) a = col.arch[i]!;
        if (a > best.a) best = { cx, cz, a };
      }
    return best;
  }
  const found = findArchColumn();

  it('tunnels through rock at the waterline, leaving a roof overhead', () => {
    expect(found.a).toBeGreaterThan(0.9);
    const col = gen.sampleColumn(found.cx, found.cz);
    let k = 0;
    // The strongest cut that has tall rock over it (flanks are cut too, to open the mouths).
    let best = -1;
    for (let i = 0; i < N * N; i++)
      if (col.height[i]! > 10 && col.arch[i]! > best) {
        best = col.arch[i]!;
        k = i;
      }
    expect(best).toBeGreaterThan(0.8);
    const x = found.cx * CHUNK_SIZE - PAD_LO + (k % N);
    const z = found.cz * CHUNK_SIZE - PAD_LO + Math.floor(k / N);
    const h = col.height[k]!;
    // Rock stands well above the sea here...
    expect(h).toBeGreaterThan(8);
    // ...yet at head height above the water it is open air,
    expect(gen.density(x, 1, z)).toBeGreaterThan(0);
    expect(gen.density(x, 4, z)).toBeGreaterThan(0);
    // with solid rock over it and a floor under the water.
    let roof = false;
    for (let y = 9; y <= h; y++) if (gen.density(x, y, z) < 0) roof = true;
    expect(roof).toBe(true);
    expect(gen.density(x, -6, z)).toBeLessThan(0);
  });

  it('the chunk buffers agree with the reference, and no hollow chunk is skipped', () => {
    const col = gen.sampleColumn(found.cx, found.cz);
    const buf = new Float32Array(N * N * N);
    for (let cy = -1; cy <= 0; cy++) {
      const fill = gen.fillDensity(col, cy, buf);
      if (fill === 'mixed') expect(gen.classify(col, cy)).toBe('mixed');
      for (let k = 0; k < N; k += 3)
        for (let j = 0; j < N; j += 2)
          for (let i = 0; i < N; i += 3) {
            const x = found.cx * CHUNK_SIZE - PAD_LO + i;
            const y = cy * CHUNK_SIZE - PAD_LO + j;
            const z = found.cz * CHUNK_SIZE - PAD_LO + k;
            expect(buf[i + N * (j + N * k)]).toBe(Math.fround(gen.density(x, y, z)));
          }
    }
  });

  it('never cuts into low, gentle ground: beaches and the open sea bed are untouched', () => {
    for (let cz = -30; cz <= 30; cz += 2)
      for (let cx = -30; cx <= 30; cx += 2) {
        const col = gen.sampleColumn(cx, cz);
        for (let i = 0; i < N * N; i += 7)
          if (col.height[i]! < 5 && col.slope[i]! < 0.6) expect(col.arch[i]).toBe(0);
      }
  });
});

describe('chunk meshing', () => {
  it('same seed + chunk → byte-identical buffers (determinism, 03 §9)', () => {
    const a = meshColumn(new WorldGen(SEED), 2, -1);
    const b = meshColumn(new WorldGen(SEED), 2, -1);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i++) {
      expect(a[i]!.cy).toBe(b[i]!.cy);
      expect(Buffer.from(a[i]!.positions.buffer).equals(Buffer.from(b[i]!.positions.buffer))).toBe(
        true,
      );
      expect(Buffer.from(a[i]!.normals.buffer).equals(Buffer.from(b[i]!.normals.buffer))).toBe(
        true,
      );
      expect(Buffer.from(a[i]!.colors.buffer).equals(Buffer.from(b[i]!.colors.buffer))).toBe(true);
    }
    const c = meshColumn(new WorldGen(SEED + 1), 2, -1);
    const same =
      c.length === a.length &&
      c.every((m, i) =>
        Buffer.from(m.positions.buffer).equals(Buffer.from(a[i]!.positions.buffer)),
      );
    expect(same).toBe(false);
  });

  it('has no seams or cracks across chunk borders (incl. overhang terrain)', () => {
    const gen = new WorldGen(SEED);
    const { cx, cz } = findCliffColumn(gen);
    // Mesh a 3×3 block of columns (all vertical chunks) and pool triangles in world space.
    const edges = new Map<string, number>();
    const x0 = (cx - 1) * CHUNK_SIZE;
    const z0 = (cz - 1) * CHUNK_SIZE;
    const span = 3 * CHUNK_SIZE;
    let tris = 0;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        for (const m of meshColumn(gen, cx + dx, cz + dz)) {
          const ox = (cx + dx) * CHUNK_SIZE;
          const oy = m.cy * CHUNK_SIZE;
          const oz = (cz + dz) * CHUNK_SIZE;
          const P = m.positions;
          for (let t = 0; t < m.vertexCount; t += 3) {
            tris++;
            const v: [number, number, number][] = [];
            for (let k = 0; k < 3; k++)
              v.push([P[(t + k) * 3]! + ox, P[(t + k) * 3 + 1]! + oy, P[(t + k) * 3 + 2]! + oz]);
            for (let k = 0; k < 3; k++) {
              const a = v[k]!;
              const b = v[(k + 1) % 3]!;
              // Only edges well inside the block: the outer rim is open by construction.
              const inside = (p: [number, number, number]) =>
                p[0] > x0 + 2.5 &&
                p[0] < x0 + span - 2.5 &&
                p[2] > z0 + 2.5 &&
                p[2] < z0 + span - 2.5;
              if (!inside(a) || !inside(b)) continue;
              const ka = a.join(',');
              const kb = b.join(',');
              const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
              edges.set(key, (edges.get(key) ?? 0) + 1);
            }
          }
        }
    expect(tris).toBeGreaterThan(5000);
    let open = 0;
    for (const count of edges.values()) if (count % 2 !== 0) open++;
    expect(open).toBe(0);
  });

  it('normals are unit length and mostly face up on open ground', () => {
    const meshes = meshColumn(new WorldGen(SEED), 2, -1);
    let up = 0;
    let total = 0;
    for (const m of meshes)
      for (let v = 0; v < m.vertexCount; v += 3) {
        const nx = m.normals[v * 4]! / 127;
        const ny = m.normals[v * 4 + 1]! / 127;
        const nz = m.normals[v * 4 + 2]! / 127;
        expect(Math.hypot(nx, ny, nz)).toBeGreaterThan(0.97);
        if (ny > 0) up++;
        total++;
      }
    expect(up / total).toBeGreaterThan(0.9);
  });
});
