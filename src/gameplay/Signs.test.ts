import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import { RECIPES } from '../data/recipes';
import { PropType } from '../world/props';
import { isSign, PAINTINGS, readingTime, signAt, STONES } from './Signs';

describe('signs of people long before', () => {
  it('only painted rock and standing stones are studied', () => {
    expect(isSign(PropType.PaintedRock)).toBe(true);
    expect(isSign(PropType.StandingStone)).toBe(true);
    expect(isSign(PropType.Waymarker)).toBe(false);
    expect(isSign(PropType.Oak)).toBe(false);
  });

  it('a stone always carries the same sign, and different stones differ', () => {
    expect(signAt(PropType.PaintedRock, 120, -44)).toBe(signAt(PropType.PaintedRock, 120, -44));
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) seen.add(signAt(PropType.PaintedRock, i * 37, i * 11).text);
    expect(seen.size).toBe(PAINTINGS.length);
    const stones = new Set<string>();
    for (let i = 0; i < 80; i++) stones.add(signAt(PropType.StandingStone, i * 37, i * 11).text);
    expect(stones.size).toBe(STONES.length);
  });

  it('teaches only real items, and every painting teaches something a recipe needs', () => {
    const needed = new Set(RECIPES.flatMap((r) => r.needs.map(([item]) => item)));
    for (const s of [...PAINTINGS, ...STONES]) {
      expect(s.text.length).toBeGreaterThan(40);
      expect(s.text.length).toBeLessThan(220);
      for (const id of s.learn) expect(ITEMS[id], id).toBeDefined();
    }
    for (const s of PAINTINGS) expect(s.learn.some((id) => needed.has(id))).toBe(true);
  });

  it('gives long lines longer on the screen', () => {
    expect(readingTime('x'.repeat(150))).toBeGreaterThan(readingTime('x'.repeat(50)) + 5000);
    expect(readingTime('')).toBeGreaterThanOrEqual(2500);
  });
});
