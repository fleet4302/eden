import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { modelToWorld, rayModelBox, solidModel, subdivide } from './propSolids';

describe('prop solids', () => {
  it('cuts long triangles up without losing area', () => {
    const tri = [0, 0, 0, 10, 0, 0, 0, 0, 2];
    const out = subdivide(tri, 1.5);
    expect(out.length % 9).toBe(0);
    expect(out.length / 9).toBeGreaterThan(8);
    let area = 0;
    for (let i = 0; i < out.length; i += 9) {
      const ux = out[i + 3]! - out[i]!;
      const uz = out[i + 5]! - out[i + 2]!;
      const vx = out[i + 6]! - out[i]!;
      const vz = out[i + 8]! - out[i + 2]!;
      area += Math.abs(ux * vz - uz * vx) / 2;
      for (const [a, b] of [
        [0, 3],
        [3, 6],
        [6, 0],
      ] as const)
        expect(
          Math.hypot(
            out[i + a]! - out[i + b]!,
            out[i + a + 1]! - out[i + b + 1]!,
            out[i + a + 2]! - out[i + b + 2]!,
          ),
        ).toBeLessThanOrEqual(1.5 + 1e-6);
    }
    expect(area).toBeCloseTo(10, 4);
  });

  it('boxes a model', () => {
    const g = new BoxGeometry(2, 1, 6).toNonIndexed();
    const m = solidModel(g);
    expect(m.min).toEqual([-1, -0.5, -3]);
    expect(m.max).toEqual([1, 0.5, 3]);
    expect(m.tris.length / 9).toBeGreaterThan(12);
  });

  it('a ray finds a turned, scaled box where three.js would draw it', () => {
    const min = [-1, 0, 0] as const;
    const max = [1, 1, 10] as const;
    // Unturned: the box runs out along +Z from (5, 0, 5).
    expect(rayModelBox(5, 0.5, 0, 0, 0, 1, 5, 0, 5, 0, 1, min, max)).toBeCloseTo(5);
    // Turned a quarter: +Z now points along +X, so it runs from x=5 to x=15.
    const q = Math.PI / 2;
    expect(rayModelBox(0, 0.5, 5, 1, 0, 0, 5, 0, 5, q, 1, min, max)).toBeCloseTo(5);
    expect(rayModelBox(12, 0.5, 0, 0, 0, 1, 5, 0, 5, q, 1, min, max)).toBeCloseTo(4);
    expect(rayModelBox(12, 0.5, 0, 0, 0, 1, 5, 0, 5, 0, 1, min, max)).toBeNull();
    // Doubled in size it reaches x=25.
    expect(rayModelBox(22, 0.5, 0, 0, 0, 1, 5, 0, 5, q, 2, min, max)).toBeCloseTo(3);
    // From inside, the distance is zero.
    expect(rayModelBox(5, 0.5, 8, 0, 0, 1, 5, 0, 5, 0, 1, min, max)).toBe(0);
    // And a model point lands where the box says it is.
    const w = modelToWorld([0, 0.5, 10], 5, 0, 5, q, 2);
    expect(w[0]).toBeCloseTo(25);
    expect(w[1]).toBeCloseTo(1);
    expect(w[2]).toBeCloseTo(5);
  });
});
