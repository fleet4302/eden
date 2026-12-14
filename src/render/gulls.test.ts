import { describe, expect, it } from 'vitest';
import { GULL_SHY, gullStep, type GullState } from './gulls';

const at = (x: number, z: number): GullState => ({ x, y: 1, z, heading: 0, air: 0 });

describe('gulls', () => {
  it('stand their ground while the player keeps away', () => {
    let g = at(0, 0);
    for (let i = 0; i < 600; i++) g = gullStep(g, 40, 0, GULL_SHY, i / 60, 2, 1 / 60);
    expect(g.air).toBe(0);
    expect(g.y).toBe(1);
    // A few steps of wandering, no more.
    expect(Math.hypot(g.x, g.z)).toBeLessThan(6);
  });

  it('go up and away from a player who walks at them', () => {
    let g = at(0, 0);
    for (let i = 0; i < 240; i++) g = gullStep(g, -3, 0, GULL_SHY, i / 60, 0, 1 / 60);
    expect(g.air).toBeGreaterThan(3.9);
    expect(g.y).toBeGreaterThan(6);
    // The player came from -x, so the bird has gone towards +x.
    expect(g.x).toBeGreaterThan(8);
  });

  it('keep flying once up, even when the player backs off', () => {
    let g = gullStep(at(0, 0), 2, 0, GULL_SHY, 0, 1, 1 / 60);
    expect(g.air).toBeGreaterThan(0);
    const y = g.y;
    g = gullStep(g, 500, 0, GULL_SHY, 0.1, 1, 1 / 60);
    expect(g.y).toBeGreaterThan(y);
  });

  it('take fright from further off when the player is loud', () => {
    const calm = gullStep(at(0, 0), 12, 0, GULL_SHY, 0, 0, 1 / 60);
    const loud = gullStep(at(0, 0), 12, 0, GULL_SHY * 2, 0, 0, 1 / 60);
    expect(calm.air).toBe(0);
    expect(loud.air).toBeGreaterThan(0);
  });
});
