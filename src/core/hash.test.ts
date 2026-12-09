import { describe, expect, it } from 'vitest';
import { hash01, hash32, hashSigned, makeRng } from './hash';

describe('hash32', () => {
  it('is deterministic', () => {
    expect(hash32(42, 1, 2, 3)).toBe(hash32(42, 1, 2, 3));
  });
  it('returns unsigned 32-bit ints', () => {
    for (let i = -50; i < 50; i++) {
      const h = hash32(7, i, -i, i * 31);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(2 ** 32);
    }
  });
  it('changes with seed, inputs, order and arity', () => {
    const base = hash32(1, 10, 20);
    expect(hash32(2, 10, 20)).not.toBe(base);
    expect(hash32(1, 20, 10)).not.toBe(base);
    expect(hash32(1, 10, 21)).not.toBe(base);
    expect(hash32(1, 10, 20, 0)).not.toBe(base);
  });
  it('locks known values (catches accidental algorithm changes)', () => {
    expect([hash32(0), hash32(1337, 0, 0, 0), hash32(1337, -1, 5, 99)]).toMatchSnapshot();
  });
  it('distributes roughly uniformly', () => {
    const buckets = new Array<number>(16).fill(0);
    const n = 64000;
    for (let i = 0; i < n; i++) {
      const b = Math.floor(hash01(99, i, i >> 3) * 16);
      buckets[b] = (buckets[b] ?? 0) + 1;
    }
    for (const c of buckets) expect(Math.abs(c - n / 16)).toBeLessThan((n / 16) * 0.06);
  });
  it('hashSigned stays in [-1, 1)', () => {
    for (let i = 0; i < 1000; i++) {
      const v = hashSigned(3, i);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('makeRng', () => {
  it('reproduces sequences from a seed', () => {
    const a = makeRng(hash32(5, 1));
    const b = makeRng(hash32(5, 1));
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });
});
