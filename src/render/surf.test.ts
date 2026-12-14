import { describe, expect, it } from 'vitest';
import { Surf, type SurfWorld } from './surf';

/** A sea with a wall of rock along x = 10 (land beyond it). */
function wall(steep: boolean) {
  const sprays: { x: number; y: number; z: number; n: number; nx: number }[] = [];
  const world: SurfWorld = {
    depth: (x) => (x < 10 ? 5 : 0),
    ray: (ox, oy, oz, dx, _dz, reach) => {
      if (dx <= 0.2) return null;
      const t = (10 - ox) / dx;
      if (t < 0 || t > reach) return null;
      return { x: 10, y: oy, z: oz, nx: steep ? -1 : -0.3, ny: steep ? 0 : 0.95, nz: 0 };
    },
    spray: (x, y, z, n, nx) => sprays.push({ x, y, z, n, nx }),
  };
  return { world, sprays };
}

/** A fixed run of numbers so the test is the same every time. */
function dice() {
  let s = 12345;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('surf', () => {
  it('throws spray at the foot of steep rock, out of the water, away from the face', () => {
    const { world, sprays } = wall(true);
    const surf = new Surf(world, dice());
    for (let i = 0; i < 600; i++) surf.update(1 / 60, 4, 0, 0, 0.5);
    expect(sprays.length).toBeGreaterThan(2);
    expect(surf.bursts).toBe(sprays.length);
    for (const s of sprays) {
      expect(s.x).toBeLessThan(10);
      expect(s.x).toBeGreaterThan(9.5);
      expect(s.y).toBeCloseTo(0.1);
      expect(s.nx).toBeLessThan(0);
    }
  });

  it('leaves a gentle beach alone', () => {
    const { world, sprays } = wall(false);
    const surf = new Surf(world, dice());
    for (let i = 0; i < 600; i++) surf.update(1 / 60, 4, 0, 0, 1);
    expect(sprays.length).toBe(0);
  });

  it('a heavier sea throws more water, and a long frame is not a storm', () => {
    const calm = wall(true);
    const rough = wall(true);
    const a = new Surf(calm.world, dice());
    const b = new Surf(rough.world, dice());
    for (let i = 0; i < 600; i++) {
      a.update(1 / 60, 4, 0, 0, 0);
      b.update(1 / 60, 4, 0, 0, 1);
    }
    expect(rough.sprays[0]!.n).toBeGreaterThan(calm.sprays[0]!.n);
    const slow = wall(true);
    const c = new Surf(slow.world, dice());
    c.update(5, 4, 0, 0, 1);
    expect(slow.sprays.length).toBeLessThanOrEqual(3);
  });
});
