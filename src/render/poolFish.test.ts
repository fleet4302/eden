import { describe, expect, it } from 'vitest';
import { POOL_SWIM } from './coastModels';
import { poolFishPose } from './poolFish';

describe('pool fish', () => {
  const pool = [100, 1, -40, 0.3, 1.1] as const;

  it('keep inside their pool and just under its surface', () => {
    for (let slot = 0; slot < 3; slot++)
      for (let t = 0; t < 120; t += 0.37) {
        const f = poolFishPose(pool, slot, t);
        expect(Math.hypot(f.x - 100, f.z + 40)).toBeLessThan(POOL_SWIM * 1.1 * 1.05);
        expect(f.y).toBeGreaterThan(1.3);
        expect(f.y).toBeLessThan(1.45);
      }
  });

  it('move, each its own way, and face where they are going', () => {
    const a0 = poolFishPose(pool, 0, 10);
    const a1 = poolFishPose(pool, 0, 10.05);
    const b0 = poolFishPose(pool, 1, 10);
    const step = Math.hypot(a1.x - a0.x, a1.z - a0.z);
    expect(step).toBeGreaterThan(0.001);
    expect(step).toBeLessThan(0.2);
    expect(Math.hypot(a0.x - b0.x, a0.z - b0.z)).toBeGreaterThan(0.01);
    // Heading 0 faces +Z: the step taken lies along (sin h, cos h).
    const along =
      ((a1.x - a0.x) * Math.sin(a0.heading) + (a1.z - a0.z) * Math.cos(a0.heading)) / step;
    expect(along).toBeGreaterThan(0.8);
  });

  it('the same pool and moment always give the same fish', () => {
    expect(poolFishPose(pool, 2, 33.3)).toEqual(poolFishPose(pool, 2, 33.3));
  });
});
