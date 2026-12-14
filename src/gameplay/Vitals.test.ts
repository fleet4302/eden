import { describe, expect, it } from 'vitest';
import { coldness, SURVIVAL, Vitals } from './Vitals';

const mild = { sprinting: false, under: false, cold: 0.1, fire: false };
const run = (v: Vitals, seconds: number, env = mild, dt = 0.5) => {
  for (let t = 0; t < seconds && !v.dead; t += dt) v.update(dt, env);
};

describe('vitals', () => {
  it('a game day at rest leaves you hungry and thirsty but alive and unhurt', () => {
    const v = new Vitals();
    run(v, 12 * 60);
    expect(v.food).toBeGreaterThan(50);
    expect(v.food).toBeLessThan(70);
    expect(v.water).toBeGreaterThan(35);
    expect(v.health).toBe(100);
  });
  it('running costs more', () => {
    const a = new Vitals();
    const b = new Vitals();
    run(a, 300);
    run(b, 300, { ...mild, sprinting: true });
    expect(b.food).toBeLessThan(a.food);
    expect(b.water).toBeLessThan(a.water);
  });
  it('neglect kills slowly, never at once', () => {
    const v = new Vitals();
    v.water = 0;
    run(v, 60);
    expect(v.dead).toBe(false);
    expect(v.health).toBeLessThan(100);
    run(v, 20 * 60);
    expect(v.dead).toBe(true);
    expect(v.cause).toBe('thirst');
  });
  it('food and drink bring the meters back and health mends when you are well', () => {
    const v = new Vitals();
    v.food = 10;
    v.water = 10;
    v.health = 50;
    run(v, 60);
    expect(v.health).toBe(50);
    v.eat(45, 45);
    run(v, 60);
    expect(v.health).toBeGreaterThan(55);
  });
  it('cold drains warmth, a fire restores it fast, mild air slowly', () => {
    const v = new Vitals();
    run(v, 100, { ...mild, cold: 1 });
    expect(v.warmth).toBeLessThan(45);
    const chilled = v.warmth;
    run(v, 10, { ...mild, cold: 1, fire: true });
    expect(v.warmth).toBeGreaterThan(chilled + 20);
    run(v, 200, { ...mild, cold: 1 });
    expect(v.warmth).toBe(0);
    run(v, 30, { ...mild, cold: 1 });
    expect(v.health).toBeLessThan(100);
  });
  it('you can hold your breath a while, then you drown quickly; air comes back fast', () => {
    const v = new Vitals();
    run(v, SURVIVAL.breathSeconds - 3, { ...mild, under: true }, 0.1);
    expect(v.health).toBe(100);
    run(v, 6, { ...mild, under: true }, 0.1);
    expect(v.health).toBeLessThan(80);
    run(v, 4, mild, 0.1);
    expect(v.breath).toBe(100);
    run(v, 45, { ...mild, under: true }, 0.1);
    expect(v.dead).toBe(true);
    expect(v.cause).toBe('drowning');
  });
  it('short drops are free, long ones hurt, very long ones open a wound that a bandage closes', () => {
    const v = new Vitals();
    expect(v.land(10)).toBe(0);
    expect(v.land(15)).toBeGreaterThan(10);
    expect(v.wounds.length).toBe(0);
    v.health = 100;
    v.land(18);
    expect(v.wounds.length).toBe(1);
    const h = v.health;
    run(v, 10);
    expect(v.health).toBeLessThan(h);
    expect(v.bandage()).toBe(true);
    expect(v.bandage()).toBe(false);
  });
  it('an untreated wound stops by itself in the end', () => {
    const v = new Vitals();
    v.damage(SURVIVAL.woundAt, 'the dark');
    run(v, SURVIVAL.bleedSeconds + 5);
    expect(v.wounds.length).toBe(0);
    expect(v.dead).toBe(false);
  });
  it('waking after death: whole but hungry; saves round-trip', () => {
    const v = new Vitals();
    v.damage(500, 'a fall');
    expect(v.dead).toBe(true);
    v.revive();
    expect([v.dead, v.health, v.food]).toEqual([false, 100, 60]);
    v.wounds = [10, 10];
    const w = new Vitals();
    w.load(v.save());
    expect(w.save()).toEqual(v.save());
    w.load({ health: -5 });
    expect(w.health).toBe(1);
  });
});

describe('coldness', () => {
  const noon = { daylight: 1, altitude: 5, snow: false, wet: false, sheltered: false };
  it('a mild day is not cold; night, height, snow and wet each add to it; shelter helps', () => {
    expect(coldness(noon)).toBeLessThan(0.45);
    expect(coldness({ ...noon, daylight: 0 })).toBeGreaterThan(0.45);
    expect(coldness({ ...noon, altitude: 130 })).toBeGreaterThan(coldness(noon));
    expect(coldness({ ...noon, snow: true, wet: true })).toBeGreaterThan(0.45);
    const night = { ...noon, daylight: 0 };
    expect(coldness({ ...night, sheltered: true })).toBeLessThan(coldness(night));
    expect(coldness({ ...night, snow: true, wet: true, altitude: 200 })).toBe(1);
  });
});
