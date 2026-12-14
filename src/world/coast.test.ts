import { describe, expect, it } from 'vitest';
import { coastFactor, coastMist } from './coast';

describe('coast mood', () => {
  it('is full on the shore and at sea, and gone inland or high up', () => {
    expect(coastFactor(0.0, 1)).toBe(1);
    expect(coastFactor(-0.5, 0)).toBe(1);
    expect(coastFactor(0.03, 24)).toBe(1);
    expect(coastFactor(0.3, 10)).toBe(0);
    expect(coastFactor(0.0, 90)).toBe(0);
    const mid = coastFactor(0.1, 5);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it('mist is thickest with the sun low and never appears away from the coast', () => {
    expect(coastMist(0, -1)).toBe(0);
    expect(coastMist(1, 0.9)).toBeCloseTo(0.3);
    expect(coastMist(1, 0)).toBeCloseTo(0.85);
    expect(coastMist(1, -0.4)).toBeCloseTo(0.85);
    expect(coastMist(0.5, 0)).toBeLessThan(coastMist(1, 0));
  });
});
