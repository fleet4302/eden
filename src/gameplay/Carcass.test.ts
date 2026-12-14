import { describe, expect, it } from 'vitest';
import { SPECIES } from '../data/species';
import { BUTCHER, Carcasses, Traps } from './Carcass';

const deer = { kind: 'stag' as const, x: 0, y: 0, z: 0, heading: 0 };

describe('carcasses', () => {
  it('by hand you get the meat and nothing else; a knife gets the lot, trophy last', () => {
    const c = new Carcasses();
    const body = c.fall(deer, SPECIES.stag.yields);
    const got: string[] = [];
    for (let t = 0; t < 60; t += 0.1) {
      const item = c.cut(body, 0.1, false);
      if (item) got.push(item);
    }
    expect(got.every((g) => g === 'meat')).toBe(true);
    expect(got.length).toBe(4);
    expect(c.list.length).toBe(1);
    expect(c.next(body, false)).toBeNull();
    const rest: string[] = [];
    for (let t = 0; t < 60 && c.list.length > 0; t += 0.1) {
      const item = c.cut(body, 0.1, true);
      if (item) rest.push(item);
    }
    expect(rest).toContain('hide');
    expect(rest).toContain('bone');
    expect(rest[rest.length - 1]).toBe('trophy-stag');
    expect(c.list.length).toBe(0);
  });
  it('a knife is more than twice as quick', () => {
    expect(BUTCHER.hand / BUTCHER.knife).toBeGreaterThan(2);
    const c = new Carcasses();
    const body = c.fall(deer, SPECIES.stag.yields);
    let cuts = 0;
    for (let t = 0; t < 2.15; t += 0.1) if (c.cut(body, 0.1, true)) cuts++;
    expect(cuts).toBe(2);
  });
  it('small game can go in the pack whole; a stag cannot', () => {
    const c = new Carcasses();
    expect(c.whole(c.fall({ ...deer, kind: 'rabbit' }, SPECIES.rabbit.yields))).toBe('game-small');
    expect(c.whole(c.fall(deer, SPECIES.stag.yields))).toBeNull();
  });
  it('begins to smell, loses meat to scavengers, and rots away', () => {
    const c = new Carcasses();
    const body = c.fall(deer, SPECIES.stag.yields);
    expect(c.smelling().length).toBe(0);
    c.update(BUTCHER.smellAfter + 1, () => false);
    expect(c.smelling()).toContain(body);
    const meat = () => body.left.find(([i]) => i === 'meat')?.[1] ?? 0;
    const before = meat();
    for (let t = 0; t < 45; t++) c.update(1, () => true);
    expect(meat()).toBeLessThan(before);
    expect(c.update(BUTCHER.rotAfter, () => false)).toContain(body.id);
    expect(c.list.length).toBe(0);
  });
  it('young and pale ones leave no trophy', () => {
    const c = new Carcasses();
    expect(c.fall({ ...deer, young: true }, [['meat', 1]]).trophy).toBeUndefined();
    expect(c.fall({ ...deer, pale: true }, [['hide', 1]]).trophy).toBeUndefined();
    expect(c.fall(deer, SPECIES.stag.yields).trophy).toBe('trophy-stag');
  });
  it('picks the one you are looking at', () => {
    const c = new Carcasses();
    const a = c.fall({ ...deer, x: 2 }, SPECIES.stag.yields);
    c.fall({ ...deer, x: 2, z: 5 }, SPECIES.stag.yields);
    expect(c.pick(0, 0.5, 0, 1, 0, 0, 3)).toBe(a);
    expect(c.pick(0, 0.5, 0, -1, 0, 0, 3)).toBeNull();
  });
});

describe('traps', () => {
  it('spring once, on whatever steps in them', () => {
    const t = new Traps();
    const trap = t.set(5, 0, 5);
    expect(t.spring(9, 9)).toBeNull();
    expect(t.spring(5.3, 5.2)).toBe(trap);
    expect(trap.armed).toBe(false);
    expect(t.spring(5.3, 5.2)).toBeNull();
  });
});
