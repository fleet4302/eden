import { describe, expect, it } from 'vitest';
import { Loop } from './Loop';

const STEP = 1 / 60;

describe('Loop.accumulate', () => {
  it('runs one step per 60 Hz frame', () => {
    const r = Loop.accumulate(0, STEP, STEP, 0.25);
    expect(r.steps).toBe(1);
    expect(r.acc).toBeCloseTo(0);
  });
  it('catches up on long frames but clamps huge deltas', () => {
    expect(Loop.accumulate(0, 0.05, STEP, 0.25).steps).toBe(3);
    expect(Loop.accumulate(0, 10, STEP, 0.25).steps).toBe(15);
  });
  it('carries remainder for high refresh rates', () => {
    let acc = 0;
    let total = 0;
    for (let i = 0; i < 144; i++) {
      const r = Loop.accumulate(acc, 1 / 144, STEP, 0.25);
      acc = r.acc;
      total += r.steps;
    }
    expect(total).toBeGreaterThanOrEqual(59);
    expect(total).toBeLessThanOrEqual(60);
  });
});

describe('Loop.step', () => {
  it('advances time deterministically', () => {
    const times: number[] = [];
    let renders = 0;
    const loop = new Loop({ update: (_dt, t) => times.push(t), render: () => renders++ });
    loop.step(150);
    expect(times.length).toBe(150);
    expect(loop.time).toBeCloseTo(2.5, 10);
    expect(renders).toBe(1);
  });
});
