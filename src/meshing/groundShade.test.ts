import { describe, expect, it } from 'vitest';
import { TerrainMat } from '../data/terrain';
import { groundShade } from './chunkMesh';

describe('groundShade (coast pass)', () => {
  it('rock is near black where the tide wets it and dries out above the splash line', () => {
    const wet = groundShade(TerrainMat.Rock, 0, 0);
    const dry = groundShade(TerrainMat.Rock, 12, 0);
    expect(wet).toBeLessThan(0.62);
    expect(dry).toBeGreaterThan(0.9);
    expect(groundShade(TerrainMat.Basalt, -3, 0)).toBeLessThan(0.62);
  });

  it('sand darkens at the waterline, and less than rock does', () => {
    const wet = groundShade(TerrainMat.Sand, 0, 0);
    expect(wet).toBeLessThan(0.85);
    expect(wet).toBeGreaterThan(groundShade(TerrainMat.Rock, 0, 0));
    expect(groundShade(TerrainMat.Sand, 3, 0)).toBeCloseTo(1, 5);
  });

  it('inland ground only gets gentle light and dark patches', () => {
    for (const m of [TerrainMat.Grass, TerrainMat.ForestFloor, TerrainMat.Mud, TerrainMat.Snow]) {
      expect(groundShade(m, 0.5, 0)).toBe(1);
      expect(groundShade(m, 40, 1)).toBeCloseTo(1.07, 5);
      expect(groundShade(m, 40, -1)).toBeCloseTo(0.93, 5);
    }
  });

  it('never goes wild', () => {
    for (let m = 1; m < 16; m++)
      for (let y = -60; y < 200; y += 7)
        for (const b of [-1, 0, 1]) {
          const k = groundShade(m, y, b);
          expect(k).toBeGreaterThan(0.35);
          expect(k).toBeLessThan(1.2);
        }
  });
});
