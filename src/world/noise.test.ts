import { describe, expect, it } from 'vitest';
import { Simplex, smoothstep, spline } from './noise';

describe('Simplex', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = new Simplex(1);
    const b = new Simplex(1);
    const c = new Simplex(2);
    let differs = false;
    for (let i = 0; i < 200; i++) {
      const x = i * 0.37 - 20;
      const y = i * 0.11 + 3;
      expect(a.noise2(x, y)).toBe(b.noise2(x, y));
      expect(a.noise3(x, y, x * 0.5)).toBe(b.noise3(x, y, x * 0.5));
      if (a.noise2(x, y) !== c.noise2(x, y)) differs = true;
    }
    expect(differs).toBe(true);
  });

  it('stays within [-1, 1] and actually uses the range', () => {
    const n = new Simplex(77);
    let lo2 = 0,
      hi2 = 0,
      lo3 = 0,
      hi3 = 0;
    for (let i = 0; i < 40000; i++) {
      const x = (i % 200) * 0.173 - 400;
      const y = Math.floor(i / 200) * 0.191 + 50;
      const v2 = n.noise2(x, y);
      const v3 = n.noise3(x, y, i * 0.013);
      lo2 = Math.min(lo2, v2);
      hi2 = Math.max(hi2, v2);
      lo3 = Math.min(lo3, v3);
      hi3 = Math.max(hi3, v3);
    }
    for (const v of [lo2, lo3]) {
      expect(v).toBeGreaterThanOrEqual(-1.001);
      expect(v).toBeLessThan(-0.7);
    }
    for (const v of [hi2, hi3]) {
      expect(v).toBeLessThanOrEqual(1.001);
      expect(v).toBeGreaterThan(0.7);
    }
  });

  it('is continuous (small step → small change), including negative coordinates', () => {
    const n = new Simplex(5);
    for (let i = 0; i < 2000; i++) {
      const x = i * 0.731 - 700;
      const y = i * 0.377 - 300;
      expect(Math.abs(n.noise2(x + 1e-4, y) - n.noise2(x, y))).toBeLessThan(0.01);
      expect(Math.abs(n.noise3(x, y + 1e-4, x) - n.noise3(x, y, x))).toBeLessThan(0.01);
    }
  });

  it('fbm and ridged stay in range', () => {
    const n = new Simplex(9);
    for (let i = 0; i < 5000; i++) {
      const f = n.fbm2(i * 0.31, i * 0.07, 5);
      const r = n.ridged2(i * 0.31, i * 0.07, 3);
      expect(Math.abs(f)).toBeLessThanOrEqual(1.001);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1.001);
    }
  });
});

describe('spline / smoothstep', () => {
  const t = [
    [0, 0],
    [1, 10],
    [3, 30],
  ] as const;
  it('interpolates and clamps', () => {
    expect(spline(t, -5)).toBe(0);
    expect(spline(t, 0.5)).toBe(5);
    expect(spline(t, 2)).toBe(20);
    expect(spline(t, 99)).toBe(30);
  });
  it('smoothstep handles reversed edges', () => {
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(1, 0, 0.25)).toBeCloseTo(0.84375);
  });
});
