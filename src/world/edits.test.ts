import { describe, expect, it } from 'vitest';
import { buildChunkMesh, createMeshScratch } from '../meshing/chunkMesh';
import { TerrainMat } from '../data/terrain';
import { GeneratedWorld } from './baseWorld';
import { CHUNK_SIZE, chunkKey } from './coords';
import { WorldGen } from './density';
import { EDIT_FLOOR_Y, EditStore, type BaseWorld } from './edits';

/** Flat ground at y = 10: solid below, air above. */
const flat: BaseWorld = {
  density: (_x, y) => Math.max(-8, Math.min(8, y - 10)),
  material: () => TerrainMat.Rock,
};

function digFully(store: EditStore, base: BaseWorld, x: number, y: number, z: number) {
  const dug = new Map<number, number>();
  const touched = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const r = store.applyBrush(base, { mode: 'dig', x, y, z, radius: 1.5, amount: 0.2 });
    for (const [m, n] of r.dug) dug.set(m, (dug.get(m) ?? 0) + n);
    for (const k of r.touched) touched.add(k);
  }
  return { dug, touched };
}

describe('EditStore', () => {
  it('reads NaN where nothing was edited and round-trips set values', () => {
    const s = new EditStore();
    expect(s.get(3, 4, 5)).toBeNaN();
    s.set(-1, -33, 70, 0.5, TerrainMat.Sand);
    expect(s.get(-1, -33, 70)).toBeCloseTo(0.5);
    expect(s.getMaterial(-1, -33, 70)).toBe(TerrainMat.Sand);
    expect(s.chunks.has(chunkKey(-1, -2, 2))).toBe(true);
  });

  it('digging carves gradually, then a full sphere, and counts what came out', () => {
    const s = new EditStore();
    const one = s.applyBrush(flat, { mode: 'dig', x: 5, y: 9, z: 5, radius: 1.5, amount: 0.2 });
    // One small step moves no sample across the surface except those already nearly there.
    expect(s.get(5, 9, 5)).toBeCloseTo(-1 + 0.2);
    expect(s.get(5, 9, 5)).toBeLessThan(0);
    expect(one.touched.size).toBeGreaterThan(0);
    const { dug } = digFully(s, flat, 5, 9, 5);
    expect(s.get(5, 9, 5)).toBeGreaterThan(0);
    expect(s.get(5, 8, 5)).toBeGreaterThan(0);
    // Far outside the sphere nothing is stored.
    expect(s.get(5, 4, 5)).toBeNaN();
    const total =
      [...dug.values()].reduce((a, b) => a + b, 0) + (one.dug.get(TerrainMat.Rock) ?? 0);
    expect(total).toBeGreaterThanOrEqual(5);
    expect(total).toBeLessThanOrEqual(15);
    expect([...dug.keys()]).toEqual([TerrainMat.Rock]);
  });

  it('never digs through the unbreakable floor', () => {
    const s = new EditStore();
    const solid: BaseWorld = { density: () => -8, material: () => TerrainMat.Basalt };
    digFully(s, solid, 0, EDIT_FLOOR_Y, 0);
    expect(s.get(0, EDIT_FLOOR_Y, 0)).toBeNaN();
    expect(s.get(0, EDIT_FLOOR_Y - 1, 0)).toBeNaN();
    expect(s.get(0, EDIT_FLOOR_Y + 1, 0)).toBeGreaterThan(0);
  });

  it('filling spends the budget and stops when it runs out', () => {
    const s = new EditStore();
    let spent = 0;
    for (let i = 0; i < 40; i++) {
      spent += s.applyBrush(flat, {
        mode: 'fill',
        x: 5,
        y: 11,
        z: 5,
        radius: 1.5,
        amount: 0.2,
        material: TerrainMat.Sand,
        budget: 3 - spent,
      }).spent;
    }
    expect(spent).toBe(3);
    let solidPlaced = 0;
    for (let y = 10; y <= 13; y++)
      for (let z = 3; z <= 7; z++)
        for (let x = 3; x <= 7; x++) {
          const d = s.get(x, y, z);
          if (d < 0 && s.getMaterial(x, y, z) !== 0) {
            solidPlaced++;
            expect(s.getMaterial(x, y, z)).toBe(TerrainMat.Sand);
          }
        }
    expect(solidPlaced).toBe(3);
  });

  it('keepClear stops a fill from burying a protected spot', () => {
    const s = new EditStore();
    for (let i = 0; i < 40; i++)
      s.applyBrush(flat, {
        mode: 'fill',
        x: 5,
        y: 11,
        z: 5,
        radius: 1.5,
        amount: 0.2,
        material: TerrainMat.Sand,
        budget: 99,
        keepClear: (x, _y, z) => 1 - Math.hypot(x - 5, z - 5),
      });
    expect(s.get(5, 11, 5)).not.toBeLessThan(0);
  });

  it('an edit on a chunk border marks both chunks and appears in both padded blocks', () => {
    const s = new EditStore();
    const r = s.applyBrush(flat, { mode: 'dig', x: 32, y: 9, z: 5, radius: 1.5, amount: 2 });
    expect(r.touched.has(chunkKey(0, 0, 0))).toBe(true);
    expect(r.touched.has(chunkKey(1, 0, 0))).toBe(true);
    const a = s.padded(0, 0, 0)!;
    const b = s.padded(1, 0, 0)!;
    const N = CHUNK_SIZE + 2;
    const at = (p: { dens: Float32Array }, lx: number, ly: number, lz: number) =>
      p.dens[lx + 1 + N * (ly + 1 + N * (lz + 1))]!;
    // World sample (32, 9, 5) is local 32 in chunk 0 and local 0 in chunk 1.
    expect(at(a, 32, 9, 5)).toBe(s.get(32, 9, 5));
    expect(at(b, 0, 9, 5)).toBe(s.get(32, 9, 5));
    expect(at(a, 31, 9, 5)).toBe(s.get(31, 9, 5));
    expect(at(b, -1, 9, 5)).toBe(s.get(31, 9, 5));
    expect(s.padded(5, 0, 0)).toBeNull();
  });
});

describe('edits and the real generator', () => {
  const seed = 1337;
  const gen = new WorldGen(seed);
  const base = new GeneratedWorld(seed);

  it('GeneratedWorld matches the worker density exactly', () => {
    for (const [x, y, z] of [
      [3, 2, 7],
      [-40, -6, 95],
      [31, 0, 32],
      [64, 12, -1],
    ] as const) {
      expect(base.density(x, y, z)).toBe(gen.density(x, y, z));
    }
  });

  it('a hole dug across a chunk border meshes with no open edges', () => {
    const store = new EditStore();
    // Find ground near the x = 32 border.
    let gy = 60;
    while (gy > -40 && base.density(32, gy, 16) > 0) gy--;
    for (let i = 0; i < 30; i++)
      store.applyBrush(base, { mode: 'dig', x: 32, y: gy, z: 16, radius: 1.5, amount: 0.3 });
    const cy = Math.floor(gy / CHUNK_SIZE);
    const sc = createMeshScratch();
    const edges = new Map<string, number>();
    let tris = 0;
    for (const cx of [0, 1]) {
      const col = gen.sampleColumn(cx, 0);
      for (const c of [cy - 1, cy, cy + 1]) {
        const edit = store.padded(cx, c, 0) ?? undefined;
        const m = buildChunkMesh(gen, col, c, sc, edit);
        if (!m) continue;
        const key = (i: number) =>
          `${m.positions[i * 3]! + cx * 32},${m.positions[i * 3 + 1]! + c * 32},${m.positions[i * 3 + 2]!}`;
        for (let t = 0; t < m.vertexCount; t += 3) {
          tris++;
          for (let e = 0; e < 3; e++) {
            const a = key(t + e);
            const b = key(t + ((e + 1) % 3));
            const k = a < b ? `${a}|${b}` : `${b}|${a}`;
            edges.set(k, (edges.get(k) ?? 0) + 1);
          }
        }
      }
    }
    expect(tris).toBeGreaterThan(100);
    // Every edge strictly inside the two chunks' shared face region is used by two triangles.
    let open = 0;
    for (const [k, n] of edges) {
      if (n !== 1) continue;
      const [a, b] = k.split('|') as [string, string];
      const pa = a.split(',').map(Number) as [number, number, number];
      const pb = b.split(',').map(Number) as [number, number, number];
      const inside = (p: [number, number, number]) =>
        p[0] > 4 && p[0] < 60 && p[2] > 4 && p[2] < 28 && Math.abs(p[1] - gy) < 6;
      if (inside(pa) && inside(pb)) open++;
    }
    expect(open).toBe(0);
  });
});
