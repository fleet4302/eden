import { describe, expect, it } from 'vitest';
import { BLIGHT, BlightBody, Leeches, MIRE, mudDrag } from './Hazards';

describe('marsh mud', () => {
  it('slows you only on wet marsh ground', () => {
    expect(mudDrag(true, 0.1, true, false)).toBe(MIRE.mudDrag);
    expect(mudDrag(true, -0.4, true, false)).toBe(MIRE.mudDrag);
    // Firm tussock, another biome, in the air, swimming: full pace.
    expect(mudDrag(true, 0.8, true, false)).toBe(1);
    expect(mudDrag(false, 0.1, true, false)).toBe(1);
    expect(mudDrag(true, 0.1, false, false)).toBe(1);
    expect(mudDrag(true, -1, true, true)).toBe(1);
  });
});

describe('leeches', () => {
  it('leave you alone on a quick crossing and bite on a long one', () => {
    const l = new Leeches();
    let hurt = 0;
    for (let t = 0; t < 4; t += 0.1) hurt += l.step(0.1, true);
    expect(hurt).toBe(0);
    for (let t = 0; t < 14; t += 0.1) hurt += l.step(0.1, true);
    // First at 5 s, then every 6: 5, 11, 17 → three bites in 18 s.
    expect(hurt).toBe(3 * MIRE.leechBite);
  });
  it('drop off once you are out', () => {
    const l = new Leeches();
    for (let t = 0; t < 4.5; t += 0.1) l.step(0.1, true);
    for (let t = 0; t < 5; t += 0.1) expect(l.step(0.1, false)).toBe(0);
    expect(l.soak).toBe(0);
    let hurt = 0;
    for (let t = 0; t < 4; t += 0.1) hurt += l.step(0.1, true);
    expect(hurt).toBe(0);
  });
});

describe('the blight in you', () => {
  it('builds dread with time, faster in the deep, and it drains when you leave', () => {
    const edge = new BlightBody();
    const deep = new BlightBody();
    for (let t = 0; t < 60; t++) {
      edge.step(1, 0.05, true);
      deep.step(1, 1, true);
    }
    expect(edge.dread).toBeGreaterThan(0.1);
    expect(deep.dread).toBeGreaterThan(edge.dread * 2);
    for (let t = 0; t < 600; t++) deep.step(1, 1, true);
    expect(deep.dread).toBe(BLIGHT.dreadMax);
    for (let t = 0; t < 70; t++) deep.step(1, 0, false);
    expect(deep.dread).toBe(0);
  });
  it('does slow harm in the deep only, and not to someone carrying a flame', () => {
    const run = (deep: number, lit: boolean) => {
      const b = new BlightBody();
      let hurt = 0;
      for (let t = 0; t < 60; t += 0.5) hurt += b.step(0.5, deep, lit);
      return hurt;
    };
    expect(run(0.3, false)).toBe(0);
    expect(run(0.9, true)).toBe(0);
    expect(run(0.9, false)).toBe(12 * BLIGHT.harm);
  });
});
