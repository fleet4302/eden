import { describe, expect, it } from 'vitest';
import {
  CLIMATE,
  dayOf,
  seasonOf,
  sinceLightning,
  skyOfSpell,
  weatherAt,
  yearPhase,
} from './Weather';

describe('weather and seasons', () => {
  it('is the same every time for the same seed and clock, and differs between seeds', () => {
    const a = Array.from({ length: 200 }, (_, i) => skyOfSpell(42, i));
    const b = Array.from({ length: 200 }, (_, i) => skyOfSpell(42, i));
    const c = Array.from({ length: 200 }, (_, i) => skyOfSpell(43, i));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(weatherAt(42, 12345.6)).toEqual(weatherAt(42, 12345.6));
  });
  it('a new world starts under a clear sky', () => {
    expect(weatherAt(7, 0).sky).toBe('clear');
    expect(weatherAt(7, 100).rain).toBe(0);
  });
  it('over a year every kind of sky turns up, and clear days are common', () => {
    const year = (CLIMATE.day * CLIMATE.seasonDays * 4) / CLIMATE.spell;
    const n = new Map<string, number>();
    for (let i = 1; i < year; i++) n.set(skyOfSpell(9, i), (n.get(skyOfSpell(9, i)) ?? 0) + 1);
    for (const sky of ['clear', 'overcast', 'rain', 'fog', 'storm'])
      expect(n.get(sky) ?? 0).toBeGreaterThan(3);
    expect(n.get('clear')!).toBeGreaterThan(n.get('storm')!);
  });
  it('the year goes spring, summer, autumn, winter, seven days each, and round again', () => {
    const d = CLIMATE.day;
    expect(seasonOf(0)).toBe('spring');
    expect(seasonOf(d * 6.9)).toBe('spring');
    expect(seasonOf(d * 7)).toBe('summer');
    expect(seasonOf(d * 14)).toBe('autumn');
    expect(seasonOf(d * 21)).toBe('winter');
    expect(seasonOf(d * 28)).toBe('spring');
    expect(dayOf(d * 3.5)).toBe(3);
    expect(yearPhase(d * 14)).toBeCloseTo(0.5);
  });
  it('nothing grows in winter, winter is colder, and what falls then is snow', () => {
    const d = CLIMATE.day;
    const summer = weatherAt(1, d * 10);
    const winter = weatherAt(1, d * 24);
    expect(winter.growth).toBe(0);
    expect(summer.growth).toBeGreaterThan(1);
    expect(winter.chill).toBeGreaterThan(summer.chill);
    expect(winter.snow).toBe(true);
    expect(summer.snow).toBe(false);
    expect(weatherAt(1, d * 10, true).snow).toBe(true);
  });
  it('weather changes gradually: no jump in rain or fog from one second to the next', () => {
    let last = weatherAt(5, 0);
    for (let t = 1; t < CLIMATE.day * 3; t += 1) {
      const w = weatherAt(5, t);
      expect(Math.abs(w.rain - last.rain)).toBeLessThan(0.03);
      expect(Math.abs(w.fog - last.fog)).toBeLessThan(0.03);
      expect(w.rain).toBeGreaterThanOrEqual(0);
      expect(w.rain).toBeLessThanOrEqual(1);
      last = w;
    }
  });
  it('lightning only strikes in a storm, now and then, at the same moments each time', () => {
    expect(sinceLightning(3, 500, 0.2)).toBe(999);
    let strikes = 0;
    let prev = 999;
    for (let t = 0; t < 600; t += 0.25) {
      const s = sinceLightning(3, t, 1);
      if (s < prev) strikes++;
      prev = s;
    }
    expect(strikes).toBeGreaterThan(5);
    expect(strikes).toBeLessThan(40);
    expect(sinceLightning(3, 123.4, 1)).toBe(sinceLightning(3, 123.4, 1));
  });
});
