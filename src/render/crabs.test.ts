import { describe, expect, it } from 'vitest';
import { crabStep } from './crabs';

describe('crabStep', () => {
  it('bolts away from a player who comes close', () => {
    let c = { x: 2, z: 0, heading: 0 };
    for (let i = 0; i < 60; i++) c = crabStep(c.x, c.z, c.heading, 0, 0, i / 60, 1, 1 / 60);
    expect(Math.hypot(c.x, c.z)).toBeGreaterThan(4);
  });

  it('ambles slowly when left alone and is the same every time', () => {
    const walk = () => {
      let c = { x: 50, z: 50, heading: 0 };
      for (let i = 0; i < 600; i++) c = crabStep(c.x, c.z, c.heading, 0, 0, i / 60, 2, 1 / 60);
      return c;
    };
    const a = walk();
    expect(a).toEqual(walk());
    const moved = Math.hypot(a.x - 50, a.z - 50);
    expect(moved).toBeGreaterThan(0.2);
    expect(moved).toBeLessThan(6);
  });
});
