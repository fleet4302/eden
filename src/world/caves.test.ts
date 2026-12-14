import { describe, expect, it } from 'vitest';
import { CAVES, caveDepth, caveFits, caveOpen, caveSky, layoutCave, type CaveSite } from './caves';
import { CHUNK_SIZE, PAD_LO, SAMPLES } from './coords';
import { WorldGen } from './density';

const N = SAMPLES;
const gen = new WorldGen(1337);

/** Every cave within `cells` grid cells of the origin. */
function cavesNear(cells: number): CaveSite[] {
  const out: CaveSite[] = [];
  for (let cz = -cells; cz <= cells; cz++)
    for (let cx = -cells; cx <= cells; cx++) {
      const s = gen.caves.site(cx, cz);
      if (s) out.push(s);
    }
  return out;
}
const found = cavesNear(5);

describe('caves', () => {
  it('a laid-out cave is a small system: way in, two chambers, a back room', () => {
    const c = layoutCave(1, 100, 20, 100, 1, 0, (k) => (k * 0.37) % 1);
    expect(c.segs.length).toBe(6);
    // It goes in and down, and never comes back above the mouth.
    for (const s of c.segs.slice(1)) expect(Math.max(s.ay, s.by)).toBeLessThan(20.2);
    const lowest = Math.min(...c.segs.map((s) => Math.min(s.ay, s.by)));
    expect(lowest).toBeLessThan(17);
    expect(lowest).toBeGreaterThan(14);
    // The painted wall is the deepest thing in it, and faces back into its chamber.
    const deepest = Math.max(...c.segs.map((s) => s.db));
    expect(deepest).toBeGreaterThan(25);
    expect(Math.hypot(c.wall.x - 100, c.wall.z - 100)).toBeGreaterThan(20);
    expect(Math.hypot(c.wall.nx, c.wall.nz)).toBeCloseTo(1);
    expect(Math.hypot(c.wall.x - 100, c.wall.z - 100)).toBeLessThan(CAVES.reach);
    expect(c.marks.length).toBe(4);
  });

  it('is only kept where the ground covers it and it is dry', () => {
    const c = layoutCave(1, 0, 20, 0, 1, 0, () => 0.3);
    const hill = { height: () => 40, wet: () => false, land: () => true, chance: () => 1 };
    expect(caveFits(c, hill)).toBe(true);
    expect(caveFits(c, { ...hill, height: () => 21 })).toBe(false);
    expect(caveFits(c, { ...hill, wet: () => true })).toBe(false);
    // Too near the sea: the lowest floor would flood.
    expect(
      caveFits(
        layoutCave(1, 0, 4, 0, 1, 0, () => 0.3),
        hill,
      ),
    ).toBe(false);
  });

  it('the world has caves, rare, each one whole', () => {
    // 11 x 11 cells of 640 m is about 50 square kilometres, much of it sea.
    expect(found.length).toBeGreaterThan(2);
    expect(found.length).toBeLessThan(60);
    for (const c of found) {
      expect(c.minY).toBeGreaterThan(0.9);
      expect(gen.height(c.mouth.x, c.mouth.z)).toBeCloseTo(c.mouth.y, 3);
      // Open air to stand in at the hearth and before the painted wall; rock over both.
      for (const p of [
        c.hearth,
        { x: c.wall.x + c.wall.nx * 1.5, y: c.wall.y - 1, z: c.wall.z + c.wall.nz * 1.5 },
      ]) {
        expect(gen.density(Math.round(p.x), Math.round(p.y + 1), Math.round(p.z))).toBeGreaterThan(
          0,
        );
        expect(gen.height(p.x, p.z)).toBeGreaterThan(p.y + 3);
      }
      // And you can walk in: head height is open just inside the mouth.
      expect(
        gen.density(
          Math.round(c.mouth.x + c.inX * 4),
          Math.round(c.mouth.y + 0.6),
          Math.round(c.mouth.z + c.inZ * 4),
        ),
      ).toBeGreaterThan(0);
    }
  });

  it('chunk buffers agree with the reference in a cave column, and it is never skipped', () => {
    const c = found[0]!;
    const cx = Math.floor(c.hearth.x / CHUNK_SIZE);
    const cz = Math.floor(c.hearth.z / CHUNK_SIZE);
    const cy = Math.floor(c.hearth.y / CHUNK_SIZE);
    const col = gen.sampleColumn(cx, cz);
    expect(col.caves).not.toBeNull();
    const buf = new Float32Array(N * N * N);
    expect(gen.fillDensity(col, cy, buf)).toBe('mixed');
    expect(gen.classify(col, cy)).toBe('mixed');
    for (let k = 0; k < N; k += 3)
      for (let j = 0; j < N; j += 2)
        for (let i = 0; i < N; i += 3) {
          const x = cx * CHUNK_SIZE - PAD_LO + i;
          const y = cy * CHUNK_SIZE - PAD_LO + j;
          const z = cz * CHUNK_SIZE - PAD_LO + k;
          expect(buf[i + N * (j + N * k)]).toBe(Math.fround(gen.density(x, y, z)));
        }
  });

  it('goes dark with depth, and knows how far in you are', () => {
    const c = layoutCave(1, 0, 20, 0, 1, 0, () => 0.3);
    // On the floor of the way in.
    const at = (d: number) => {
      const s = c.segs[0]!;
      const t = (d + 2.5) / 13.5;
      return [
        s.ax + (s.bx - s.ax) * t,
        s.ay + (s.by - s.ay) * t + 1,
        s.az + (s.bz - s.az) * t,
      ] as const;
    };
    expect(caveSky(c.segs, ...at(0))).toBeCloseTo(1, 1);
    expect(caveSky(c.segs, ...at(4))).toBeCloseTo(0.5, 1);
    expect(caveSky(c.segs, ...at(10))).toBeLessThan(0.05);
    expect(caveSky(c.segs, c.wall.x, c.wall.y, c.wall.z)).toBeLessThan(0.05);
    // Rock far from any tube keeps the sky.
    expect(caveSky(c.segs, 0, 60, 0)).toBe(1);
    expect(caveDepth(c.segs, ...at(6))).toBeCloseTo(6, 0);
    expect(caveDepth(c.segs, 0, 60, 0)).toBe(-1);
    expect(caveDepth(c.segs, c.hearth.x, c.hearth.y + 1, c.hearth.z)).toBeGreaterThan(8);
    // Inside a tube is open; a metre under its floor is not.
    expect(caveOpen(c.segs, ...at(6), 0)).toBeGreaterThan(0.5);
    const [x, y, z] = at(6);
    expect(caveOpen(c.segs, x, y - 2, z, 0)).toBeLessThan(0);
  });
});
