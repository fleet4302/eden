import { describe, expect, it } from 'vitest';
import { WorldGen } from '../world/density';
import { NO_WATER } from '../world/rivers';
import { buildWaterMesh } from './waterMesh';

const gen = new WorldGen(1337);

/** First column in a small search area that has inland water. */
function wetColumn() {
  for (let z = -3000; z <= 3000; z += 24)
    for (let x = -3000; x <= 3000; x += 24) {
      const c = gen.sampleClimate(x, z);
      if (c.water === NO_WATER || c.water < 1) continue;
      const col = gen.sampleColumn(Math.floor(x / 32), Math.floor(z / 32));
      if (col.hasWater) return col;
    }
  throw new Error('no inland water near spawn');
}

describe('buildWaterMesh', () => {
  it('returns null for a dry column', () => {
    const col = gen.sampleColumn(0, 0);
    col.hasWater = false;
    expect(buildWaterMesh(col)).toBeNull();
  });

  it("covers every wet sample with a surface at that sample's water level", () => {
    const col = wetColumn();
    const m = buildWaterMesh(col)!;
    expect(m.vertexCount % 6).toBe(0);
    expect(m.flow.length).toBe(m.vertexCount * 2);
    const at = new Map<string, number>();
    for (let v = 0; v < m.vertexCount; v++)
      at.set(`${m.positions[v * 3]},${m.positions[v * 3 + 2]}`, m.positions[v * 3 + 1]!);
    let wet = 0;
    for (let k = 0; k <= 32; k++)
      for (let i = 0; i <= 32; i++) {
        const w = col.water[i + 1 + (k + 1) * 34]!;
        if (w === NO_WATER || w <= 0.04) continue;
        wet++;
        expect(at.get(`${i},${k}`)).toBe(w);
      }
    expect(wet).toBeGreaterThan(0);
    expect(m.minY).toBeGreaterThan(0);
  });

  it('meets the next column exactly along their shared edge', () => {
    const a = wetColumn();
    const b = gen.sampleColumn(a.cx + 1, a.cz);
    // Shared samples: a's local x = 32 is b's local x = 0.
    for (let k = 0; k <= 32; k++)
      expect(a.water[33 + (k + 1) * 34]).toBe(b.water[1 + (k + 1) * 34]);
  });
});
