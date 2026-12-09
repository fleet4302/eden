import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../data/config';
import { WorldGen } from '../density';
import { findPlaceholderSites } from './sites';

describe('placeholder sites', () => {
  it('finds a headland for the lighthouse and a waterline spot, deterministically', () => {
    const a = findPlaceholderSites(new WorldGen(CONFIG.defaultSeed));
    const b = findPlaceholderSites(new WorldGen(CONFIG.defaultSeed));
    expect(a).toEqual(b);
    const gen = new WorldGen(CONFIG.defaultSeed);
    expect(a.lighthouse.y).toBeGreaterThan(10);
    expect(Math.hypot(a.lighthouse.x, a.lighthouse.z)).toBeLessThan(1800);
    expect(Math.hypot(a.lighthouse.seaX, a.lighthouse.seaZ)).toBeCloseTo(1, 5);
    // There really is sea in the seaward direction.
    const l = a.lighthouse;
    expect(gen.height(l.x + l.seaX * 110, l.z + l.seaZ * 110)).toBeLessThan(0);
    expect(a.shore.y).toBeGreaterThan(0.5);
    expect(a.shore.y).toBeLessThan(2);
  });
  it('never throws on other seeds', () => {
    for (const seed of [1, 7, 42, 99999]) {
      const s = findPlaceholderSites(new WorldGen(seed));
      expect(Number.isFinite(s.lighthouse.y)).toBe(true);
      expect(Number.isFinite(s.shore.x)).toBe(true);
    }
  });
});
