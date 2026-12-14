import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FROG_SHY, Frogs, frogSpot } from './frogs';

/** A straight bank: land rising to the east, water to the west of x = 0. */
const bank = (x: number) => x * 0.4;

describe('frogs', () => {
  it('sit only on the wet margin with water in reach', () => {
    expect(frogSpot((x) => bank(x), 0.6, 0, 1)).not.toBeNull();
    // Open water, and firm ground well back from it.
    expect(frogSpot((x) => bank(x), -3, 0, 1)).toBeNull();
    expect(frogSpot((x) => bank(x), 9, 0, 1)).toBeNull();
    // A puddle-less flat: margin height but nowhere to go.
    expect(frogSpot(() => 0.2, 0, 0, 1)).toBeNull();
    expect(frogSpot(() => null, 0, 0, 1)).toBeNull();
  });
  it('come out along the bank and go in with a plop when walked at', () => {
    const frogs = new Frogs((x) => bank(x));
    const far = new Vector3(0.5, 0, 0);
    for (let i = 0; i < 200; i++) frogs.update(0.1, i * 0.1, far, true, false);
    expect(frogs.sitting).toBeGreaterThan(2);
    const s = frogs.spots()[0]!;
    expect(s.y).toBeGreaterThan(0);
    expect(bank(s.wx)).toBeLessThan(-0.1);
    const before = frogs.sitting;
    const at = new Vector3(s.x + FROG_SHY - 1, 0, s.z);
    for (let i = 0; i < 12; i++) frogs.update(0.1, 30 + i * 0.1, at, true, false);
    expect(frogs.sitting).toBeLessThan(before);
    expect(frogs.plops.length).toBeGreaterThanOrEqual(2);
    frogs.dispose();
  });
});
