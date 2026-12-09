import { describe, expect, it } from 'vitest';
import { WorldGen } from './density';
import { NO_WATER, RIVER } from './rivers';

const gen = new WorldGen(1337);

describe('rivers and lakes', () => {
  it('water always runs downhill and most land drains to the sea', () => {
    let land = 0;
    let toSea = 0;
    for (let z = -3000; z <= 3000; z += RIVER.cell)
      for (let x = -3000; x <= 3000; x += RIVER.cell) {
        const chain = gen.rivers.trace(x, z);
        if (chain[0]!.level <= 0) continue;
        land++;
        for (let i = 1; i < chain.length; i++) {
          expect(chain[i]!.level).toBeLessThanOrEqual(chain[i - 1]!.level);
          // Streams only grow as they go down (until they reach the sea, order 0).
          if (chain[i]!.order > 0)
            expect(chain[i]!.order).toBeGreaterThanOrEqual(chain[i - 1]!.order);
        }
        if (gen.rivers.reachesSea(x, z)) toSea++;
      }
    expect(land).toBeGreaterThan(200);
    expect(toSea / land).toBeGreaterThan(0.7);
  });

  it('is deterministic and independent of query order', () => {
    const a = new WorldGen(99);
    const b = new WorldGen(99);
    const pts: [number, number][] = [];
    for (let i = 0; i < 300; i++) pts.push([(i * 7919) % 4000, (i * 104729) % 4000]);
    const ha = pts.map(([x, z]) => a.height(x, z));
    const hb = [...pts]
      .reverse()
      .map(([x, z]) => b.height(x, z))
      .reverse();
    expect(hb).toEqual(ha);
  });

  it('carves real channels: water sits above its bed and below its banks', () => {
    let wet = 0;
    let rivers = 0;
    let lakes = 0;
    let minDepth = Infinity;
    for (let z = -2000; z <= 2000; z += 7)
      for (let x = -2000; x <= 2000; x += 7) {
        const c = gen.sampleClimate(x, z);
        if (c.water === NO_WATER) continue;
        wet++;
        if (c.flowX !== 0 || c.flowZ !== 0) rivers++;
        else lakes++;
        minDepth = Math.min(minDepth, c.water - c.height);
      }
    // Both kinds exist near spawn, and inland water covers a sensible share of the map.
    expect(rivers).toBeGreaterThan(300);
    expect(lakes).toBeGreaterThan(300);
    expect(wet / (571 * 571)).toBeLessThan(0.08);
    expect(minDepth).toBeGreaterThan(-0.05);
  });

  it('main rivers are wide and deep enough for a small boat', () => {
    expect(RIVER.halfWidth[RIVER.navOrder] * 2).toBeGreaterThanOrEqual(10);
    expect(RIVER.depth[RIVER.navOrder]).toBeGreaterThanOrEqual(2.5);
  });

  it('column data carries the same water as point samples', () => {
    for (const [cx, cz] of [
      [0, 0],
      [3, -7],
      [-12, 5],
    ] as const) {
      const col = gen.sampleColumn(cx, cz);
      let any = false;
      for (let k = 0; k < 34; k += 5)
        for (let i = 0; i < 34; i += 5) {
          const c = gen.sampleClimate(cx * 32 - 1 + i, cz * 32 - 1 + k);
          expect(col.water[i + k * 34]).toBe(Math.fround(c.water));
          if (c.water !== NO_WATER) any = true;
        }
      expect(col.hasWater || !any).toBe(true);
    }
  });
});
