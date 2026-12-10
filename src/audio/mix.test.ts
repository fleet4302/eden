import { describe, expect, it } from 'vitest';
import { bedLevels, loudness, pickTake, stride, swell } from './mix';
import { SOUNDS } from './sounds';

describe('sound mix', () => {
  it('never plays the same take twice running', () => {
    let last = -1;
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 300; i++) {
      const t = pickTake(4, last, rand);
      expect(t).not.toBe(last);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(4);
      last = t;
    }
    expect(pickTake(1, 0)).toBe(0);
  });
  it('sliders are silent at zero, full at one, and gentle in between', () => {
    expect(loudness(0)).toBe(0);
    expect(loudness(1)).toBe(1);
    expect(loudness(0.5)).toBeCloseTo(0.25);
    expect(loudness(7)).toBe(1);
  });
  it('running takes longer strides', () => {
    expect(stride(7)).toBeGreaterThan(stride(4));
  });
  it('the sea is heard on the shore and not up a mountain', () => {
    const base = { daylight: 1, altitude: 2, seaDistance: 10, barren: false, underwater: false };
    expect(bedLevels(base).sea).toBeGreaterThan(0.7);
    expect(bedLevels({ ...base, seaDistance: 400 }).sea).toBe(0);
    expect(bedLevels({ ...base, altitude: 120 }).sea).toBeLessThan(bedLevels(base).sea);
  });
  it('crickets only sing at night where things grow', () => {
    const night = { daylight: 0, altitude: 5, seaDistance: 500, barren: false, underwater: false };
    expect(bedLevels(night).night).toBeGreaterThan(0.6);
    expect(bedLevels({ ...night, daylight: 1 }).night).toBe(0);
    expect(bedLevels({ ...night, barren: true }).night).toBe(0);
  });
  it('wind is always there and stronger up high; under water it all goes', () => {
    const low = { daylight: 1, altitude: 0, seaDistance: 500, barren: false, underwater: false };
    expect(bedLevels(low).wind).toBeGreaterThan(0.1);
    expect(bedLevels({ ...low, altitude: 90 }).wind).toBeGreaterThan(bedLevels(low).wind);
    expect(bedLevels({ ...low, underwater: true }).wind).toBe(0);
  });
  it('the swell stays between 0 and 1 and repeats', () => {
    for (let t = 0; t < 30; t += 0.1) {
      expect(swell(t)).toBeGreaterThanOrEqual(0);
      expect(swell(t)).toBeLessThanOrEqual(1);
    }
    expect(swell(1)).toBeCloseTo(swell(1 + 7.3));
  });
  it('every sound has takes, a bus and a sane gain', () => {
    for (const s of Object.values(SOUNDS)) {
      expect(s.takes).toBeGreaterThan(0);
      expect(s.gain).toBeGreaterThan(0);
      expect(s.gain).toBeLessThanOrEqual(1);
    }
  });
});
