import { describe, expect, it } from 'vitest';
import { WaterSim, type WaterWorld } from './waterSim';

/**
 * Test world. Ground is solid below y = 10 except where `holes` says otherwise. A lake fills
 * x 0..9, z 0..9 from its bed at y = 7 up to level 9.5 (finite). Rivers and sea are opt-in.
 */
function world(opts: {
  holes?: (x: number, y: number, z: number) => boolean;
  river?: boolean;
}): WaterWorld {
  const inLake = (x: number, z: number) => x >= 0 && x <= 9 && z >= 0 && z <= 9;
  const natural = (x: number, y: number, z: number) => y >= 10 || (inLake(x, z) && y >= 7);
  return {
    open: (x, y, z) => natural(x, y, z) || (opts.holes?.(x, y, z) ?? false),
    natural,
    level: (x, z) => (inLake(x, z) ? 9.5 : -Infinity),
    endless: () => !!opts.river,
  };
}

function total(
  sim: WaterSim,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
) {
  let t = 0;
  for (let z = z0; z <= z1; z++)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) t += sim.amount(x, y, z);
  return t;
}

describe('WaterSim', () => {
  it('untouched water is the generated default and costs nothing', () => {
    const sim = new WaterSim(world({}));
    expect(sim.amount(5, 7, 5)).toBe(1);
    expect(sim.amount(5, 9, 5)).toBe(1);
    expect(sim.amount(5, 10, 5)).toBe(0); // level 9.5: cell 9 is full to 9.5, cell 10 empty
    expect(sim.amount(5, 6, 5)).toBe(0); // solid bed
    expect(sim.amount(20, 5, 20)).toBe(0);
    expect(sim.chunks.size).toBe(0);
    expect(sim.surfaceAt(5, 7, 5)).toBeCloseTo(9.5);
    expect(sim.surfaceAt(20, 10, 20)).toBe(-Infinity);
  });

  it('waking still water changes nothing and it goes back to sleep', () => {
    const sim = new WaterSim(world({}));
    sim.wake(-2, 6, -2, 12, 11, 12);
    expect(sim.awakeCount).toBeGreaterThan(0);
    sim.settle();
    expect(sim.awakeCount).toBe(0);
    expect(sim.chunks.size).toBe(0);
  });

  it('a pit dug beside a lake fills from it, and the lake drops (water is conserved)', () => {
    // Pit: x 10..13, z 3..6, y 6..9, open to the lake along x = 10.
    const pit = (x: number, y: number, z: number) =>
      x >= 10 && x <= 13 && z >= 3 && z <= 6 && y >= 6 && y <= 9;
    const before = new WaterSim(world({}));
    const lakeBefore = total(before, 0, 9, 7, 10, 0, 9);
    const sim = new WaterSim(world({ holes: pit }));
    sim.wake(9, 5, 2, 14, 11, 7);
    const ticks = sim.settle();
    expect(ticks).toBeLessThan(4000);
    const inPit = total(sim, 10, 13, 6, 10, 3, 6);
    const lakeAfter = total(sim, 0, 9, 7, 10, 0, 9);
    expect(inPit).toBeGreaterThan(20);
    expect(lakeAfter).toBeLessThan(lakeBefore - 15);
    expect(inPit + lakeAfter).toBeCloseTo(lakeBefore, 0);
    // The pit floor is under water and the two surfaces have levelled out.
    expect(sim.amount(12, 6, 5)).toBeGreaterThan(0.95);
    expect(Math.abs(sim.surfaceAt(12, 6, 5) - sim.surfaceAt(5, 7, 5))).toBeLessThan(0.3);
    expect(sim.surfaceAt(5, 7, 5)).toBeLessThan(9.4);
  });

  it('a river never runs dry: the pit fills and the river keeps its level', () => {
    const pit = (x: number, y: number, z: number) =>
      x >= 10 && x <= 13 && z >= 3 && z <= 6 && y >= 6 && y <= 9;
    const sim = new WaterSim(world({ holes: pit, river: true }));
    sim.wake(9, 5, 2, 14, 11, 7);
    sim.settle();
    expect(sim.surfaceAt(5, 7, 5)).toBeCloseTo(9.5);
    expect(sim.surfaceAt(12, 6, 5)).toBeGreaterThan(9.2);
    expect(sim.amount(11, 6, 4)).toBeGreaterThan(0.95);
  });

  it('water falls down a shaft and pools at the bottom', () => {
    // A drain under the lake corner: shaft at (2, 2) from y = 6 down to 2, with a 3×3 room.
    const hole = (x: number, y: number, z: number) =>
      (x === 2 && z === 2 && y >= 2 && y <= 6) ||
      (x >= 1 && x <= 3 && z >= 1 && z <= 3 && y >= 1 && y <= 2);
    const sim = new WaterSim(world({ holes: hole }));
    sim.wake(0, 0, 0, 4, 8, 4);
    sim.settle();
    expect(sim.amount(1, 1, 1)).toBeGreaterThan(0.95);
    expect(sim.amount(3, 2, 3)).toBeGreaterThan(0.95);
    expect(sim.surfaceAt(5, 7, 5)).toBeLessThan(9.5);
  });

  it('ground below sea level floods from the endless sea and stays put', () => {
    const sim = new WaterSim(
      world({ holes: (x, y, z) => x >= 30 && x <= 32 && z === 0 && y >= -3 }),
    );
    // Default: below sea level and open means water, with the surface at 0.
    expect(sim.amount(31, -2, 0)).toBe(1);
    expect(sim.amount(31, 0, 0)).toBe(0.5);
    expect(sim.surfaceAt(31, -3, 0)).toBeCloseTo(0);
    sim.wake(29, -4, -1, 33, 2, 1);
    sim.settle();
    expect(sim.chunks.size).toBe(0);
  });

  it('filling a cell with ground removes its water', () => {
    let filled = false;
    const base = world({});
    const sim = new WaterSim({
      ...base,
      open: (x, y, z) => (filled && x === 5 && z === 5 && y === 8 ? false : base.open(x, y, z)),
    });
    // Make the cell ordinary stored water first by disturbing the lake.
    filled = true;
    sim.wake(4, 7, 4, 6, 10, 6);
    sim.settle();
    expect(sim.amount(5, 8, 5)).toBe(0);
    expect(sim.amount(5, 7, 5)).toBe(1);
  });

  it('respects its time budget and stores only what changed', () => {
    const pit = (x: number, y: number, z: number) =>
      x >= 10 && x <= 30 && z >= 0 && z <= 9 && y >= 6 && y <= 9;
    const sim = new WaterSim(world({ holes: pit }));
    sim.wake(9, 5, -1, 31, 11, 10);
    const n = sim.tick(Infinity, 500);
    expect(n).toBeLessThanOrEqual(500);
    sim.settle(8000);
    for (const c of sim.chunks.values()) expect(c.cy).toBe(0);
    expect(sim.unsaved.size).toBe(sim.chunks.size);
    expect(sim.dirtyColumns.size).toBeGreaterThan(0);
  });
});

describe('WaterSim saved state', () => {
  it('wakeStored resumes water that was saved mid-flow', () => {
    const pit = (x: number, y: number, z: number) =>
      x >= 10 && x <= 13 && z >= 3 && z <= 6 && y >= 6 && y <= 9;
    const inLake = (x: number, z: number) => x >= 0 && x <= 9 && z >= 0 && z <= 9;
    const natural = (x: number, y: number, z: number) => y >= 10 || (inLake(x, z) && y >= 7);
    const w: WaterWorld = {
      open: (x, y, z) => natural(x, y, z) || pit(x, y, z),
      natural,
      level: (x, z) => (inLake(x, z) ? 9.5 : -Infinity),
      endless: () => false,
    };
    const a = new WaterSim(w);
    a.wake(9, 5, 2, 14, 11, 7);
    for (let i = 0; i < 6; i++) a.tick(Infinity, Infinity);
    const half = a.amount(13, 6, 5);
    // "Reload": a fresh simulation given the stored chunks.
    const b = new WaterSim(w);
    for (const c of a.chunks.values())
      b.load({ cx: c.cx, cy: c.cy, cz: c.cz, amount: c.amount.slice() });
    expect(b.awakeCount).toBe(0);
    expect(b.amount(13, 6, 5)).toBe(half);
    b.wakeStored();
    b.settle();
    a.settle();
    expect(b.amount(13, 6, 5)).toBeGreaterThan(0.95);
    expect(b.amount(13, 6, 5)).toBeCloseTo(a.amount(13, 6, 5), 1);
  });
});
