import { describe, expect, it } from 'vitest';
import { CONFIG } from '../data/config';
import { parseParams } from './params';

describe('parseParams', () => {
  it('uses defaults', () => {
    expect(parseParams('')).toEqual({
      seed: CONFIG.defaultSeed,
      shot: null,
      time: null,
      touch: null,
      tool: null,
      seedGiven: false,
      title: null,
      god: false,
      debug: false,
      nofog: false,
      perf: null,
      fly: null,
      flySpeed: 160,
    });
  });
  it('parses all params', () => {
    const p = parseParams('?seed=123&shot=3&time=0.8&debug=1&nofog&perf=0&fly=5000&flyspeed=80');
    expect(p).toEqual({
      seed: 123,
      shot: 3,
      time: 0.8,
      debug: true,
      nofog: true,
      perf: false,
      fly: 5000,
      flySpeed: 80,
      touch: null,
      tool: null,
      seedGiven: true,
      title: null,
      god: false,
    });
  });
  it('clamps time and ignores junk', () => {
    expect(parseParams('?time=4&seed=abc').time).toBe(1);
    expect(parseParams('?seed=abc').seed).toBe(CONFIG.defaultSeed);
  });
});
