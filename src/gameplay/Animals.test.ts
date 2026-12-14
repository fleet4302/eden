import { describe, expect, it } from 'vitest';
import {
  type Animal,
  type AnimalEvent,
  Animals,
  ANIMALS,
  type AnimalWorld,
  HERD,
  PALE_KEEP,
} from './Animals';
import { damageAt, GUNS, shotDirection } from './Guns';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const world = (over: Partial<AnimalWorld> = {}): AnimalWorld => ({
  dark: 0,
  px: 0,
  pz: 0,
  loud: false,
  inLight: false,
  ground: () => 0,
  prey: ['rabbit', 'deer'],
  wolves: true,
  ...over,
});
const run = (a: Animals, w: AnimalWorld, seconds: number): AnimalEvent[] => {
  const out: AnimalEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) out.push(...a.update(1 / 30, w));
  return out;
};
const one = (kind: Animal['kind'], x: number, z: number): Animal => ({
  kind,
  x,
  y: 0,
  z,
  heading: 0,
  hp: ANIMALS[kind].hp,
  state: kind === 'wolf' ? 'stalk' : 'graze',
  timer: 1,
  side: 1,
});
const dist = (a: Animal) => Math.hypot(a.x, a.z);

describe('animals', () => {
  it('prey turns up by day, well away from you, never more than the land holds, and no wolves', () => {
    const a = new Animals(rng(1));
    let most = 0;
    for (let t = 0; t < 600; t += 1 / 30) {
      const before = a.list.length;
      a.update(1 / 30, world({ px: 500 }));
      if (a.list.length > before)
        for (const n of a.list.slice(before))
          expect(Math.hypot(n.x - 500, n.z)).toBeGreaterThan(HERD.near - 5);
      most = Math.max(most, a.list.length);
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(HERD.cap + 1);
    expect(a.list.some((n) => n.kind === 'wolf')).toBe(false);
  });
  it('nothing lives where the ground offers nothing, or on water', () => {
    const a = new Animals(rng(2));
    run(a, world({ prey: [], wolves: false }), 300);
    expect(a.list.length).toBe(0);
    run(a, world({ ground: () => null }), 300);
    expect(a.list.length).toBe(0);
  });
  it('a deer lets you get so close and no closer; running gives you away sooner', () => {
    const a = new Animals(rng(3));
    const deer = one('deer', 20, 0);
    a.list.push(deer);
    run(a, world(), 1);
    expect(deer.state).not.toBe('flee');
    deer.x = 14;
    deer.z = 0;
    run(a, world(), 3);
    expect(deer.state).toBe('flee');
    expect(dist(deer)).toBeGreaterThan(25);
    const b = new Animals(rng(3));
    const far = one('deer', 26, 0);
    b.list.push(far);
    run(b, world({ loud: true }), 0.5);
    expect(far.state).toBe('flee');
  });
  it('a loud noise scatters prey that never saw you', () => {
    const a = new Animals(rng(4));
    const deer = one('deer', 40, 0);
    a.list.push(deer);
    a.hear(30, 0, 5);
    a.update(1 / 30, world());
    expect(deer.state).toBe('flee');
    expect(Math.cos(deer.heading)).toBeGreaterThan(0.5);
  });
  it('a hit that does not kill sends it running; one that does leaves meat', () => {
    const a = new Animals(rng(5));
    const deer = one('deer', 10, 0);
    a.list.push(deer);
    expect(a.hit(deer, 10)).toBeNull();
    expect(deer.state).toBe('flee');
    expect(a.hit(deer, 30)).toEqual(ANIMALS.deer.drops);
    expect(a.list.length).toBe(0);
    const rabbit = one('rabbit', 5, 0);
    a.list.push(rabbit);
    expect(a.pick(0, 1.6, 0, 0.95, -0.3, 0, 30)).toBe(rabbit);
    expect(a.pick(0, 1.6, 0, 0, 0, 1, 30)).toBeNull();
  });
  it('wolves come with the dark, close in, and bite; daylight sends them off', () => {
    const a = new Animals(rng(6));
    const ev = run(a, world({ dark: 1, prey: [] }), 240);
    expect(ev.some((e) => e.type === 'howl')).toBe(true);
    expect(ev.filter((e) => e.type === 'bite').length).toBeGreaterThan(0);
    const wolf = a.list.find((n) => n.kind === 'wolf')!;
    expect(wolf).toBeDefined();
    run(a, world({ dark: 0, prey: [] }), 30);
    expect(a.list.filter((n) => n.kind === 'wolf').every((n) => dist(n) > 40)).toBe(true);
  });
  it('wolves will not come into firelight', () => {
    const a = new Animals(rng(7));
    for (const z of [-12, 12]) a.list.push(one('wolf', 14, z));
    const ev = run(a, world({ dark: 1, prey: [], inLight: true }), 120);
    expect(ev.some((e) => e.type === 'bite')).toBe(false);
    for (const n of a.list.filter((k) => k.kind === 'wolf')) expect(dist(n)).toBeGreaterThan(8);
  });
});

describe('taming', () => {
  it('a rabbit lets you close only with food held out; three feeds and it is yours', () => {
    const a = new Animals(rng(11));
    const r = one('rabbit', 3, 0);
    a.list.push(r);
    run(a, world(), 0.5);
    expect(r.state).toBe('flee');
    const b = new Animals(rng(11));
    const q = one('rabbit', 3, 0);
    b.list.push(q);
    run(b, world({ offering: true }), 2);
    expect(q.state).not.toBe('flee');
    expect(b.feed(q)).toBe(false);
    expect(b.feed(q)).toBe(false);
    expect(b.feed(q)).toBe(true);
    expect(q.pet).toBe(true);
    expect(b.feed(q)).toBe(false);
    expect(b.feed(one('deer', 0, 0))).toBe(false);
  });
  it('a pet follows you, is never left behind, and comes back after a reload', () => {
    const a = new Animals(rng(12));
    const q = one('rabbit', 3, 0);
    a.list.push(q);
    a.feed(q);
    a.feed(q);
    a.feed(q);
    run(a, world({ px: 60, prey: [], wolves: false }), 30);
    expect(Math.hypot(q.x - 60, q.z)).toBeLessThan(8);
    run(a, world({ px: 400, prey: [], wolves: false }), 1);
    expect(a.list.includes(q)).toBe(true);
    const again = new Animals(rng(1));
    again.loadPets(a.savePets());
    expect(again.list.length).toBe(1);
    expect(again.list[0]!.pet).toBe(true);
  });
});

describe('guns', () => {
  it('a rifle hits harder, farther and truer than a pistol, and is slower and louder', () => {
    const p = GUNS.pistol!;
    const r = GUNS.rifle!;
    expect(r.damage).toBeGreaterThan(p.damage);
    expect(r.range).toBeGreaterThan(p.range);
    expect(r.spread).toBeLessThan(p.spread);
    expect(r.cycle).toBeGreaterThan(p.cycle);
    expect(r.noise).toBeGreaterThan(p.noise);
    expect(p.parts).not.toEqual(r.parts);
    expect(p.parts).toContain('gun-receiver');
  });
  it('shots stay inside the gun cone and are unit length', () => {
    const r = rng(8);
    for (const def of Object.values(GUNS))
      for (let i = 0; i < 200; i++) {
        const d = shotDirection(def, 0.6, -0.2, 0.7745966, r);
        expect(Math.hypot(...d)).toBeCloseTo(1);
        const dot = d[0] * 0.6 + d[1] * -0.2 + d[2] * 0.7745966;
        expect(Math.acos(Math.min(1, dot))).toBeLessThanOrEqual(def.spread * 1.01);
      }
    expect(Math.hypot(...shotDirection(GUNS.pistol!, 0, 1, 0, r))).toBeCloseTo(1);
  });
  it('damage holds to half range and is gone by one and a half', () => {
    const p = GUNS.pistol!;
    expect(damageAt(p, 5)).toBe(p.damage);
    expect(damageAt(p, p.range)).toBeCloseTo(p.damage / 2);
    expect(damageAt(p, p.range * 1.6)).toBe(0);
  });
});

describe('pale animals of the blight', () => {
  const pale = (kind: Animal['kind'], x: number, z: number): Animal => ({
    ...one(kind, x, z),
    pale: true,
  });

  it('arrive pale on blighted ground, and only there', () => {
    const a = new Animals(rng(3));
    run(a, world({ pale: true, wolves: false }), 120);
    expect(a.list.length).toBeGreaterThan(0);
    expect(a.list.every((x) => x.pale === true)).toBe(true);
    const b = new Animals(rng(3));
    run(b, world({ wolves: false }), 120);
    expect(b.list.some((x) => x.pale)).toBe(false);
  });

  it('do not run: they turn to face you and keep their distance as you come on', () => {
    const a = new Animals(rng(1));
    const deer = pale('deer', 30, 0);
    a.list.push(deer);
    // Walk straight at it at walking pace for twenty seconds.
    let px = 0;
    for (let t = 0; t < 20; t += 1 / 30) {
      px += 2.2 / 30;
      a.update(1 / 30, world({ px, prey: [], wolves: false, loud: true }));
    }
    const d = Math.hypot(deer.x - px, deer.z);
    // An ordinary deer would be a hundred metres off by now. This one is just out of reach.
    expect(d).toBeGreaterThan(PALE_KEEP.day - 3);
    expect(d).toBeLessThan(PALE_KEEP.day + 6);
    expect(deer.state).not.toBe('flee');
    // Facing the player (who is to its west): heading points back along -X.
    expect(Math.cos(deer.heading)).toBeLessThan(-0.9);
  });

  it('follow when you walk away, and stand closer in the dark', () => {
    const near = (dark: number) => {
      const a = new Animals(rng(2));
      const deer = pale('deer', 26, 0);
      a.list.push(deer);
      for (let t = 0; t < 40; t += 1 / 30)
        a.update(1 / 30, world({ dark, prey: [], wolves: false }));
      return Math.hypot(deer.x, deer.z);
    };
    const day = near(0);
    const night = near(1);
    expect(day).toBeLessThan(26);
    expect(day).toBeGreaterThan(PALE_KEEP.day - 1);
    expect(night).toBeLessThan(day - 3);
    expect(night).toBeGreaterThan(PALE_KEEP.dark - 1);
  });

  it('do not bolt at a shot or a wound, and give pale resin, not meat', () => {
    const a = new Animals(rng(4));
    const deer = pale('deer', 12, 0);
    a.list.push(deer);
    a.hear(0, 0, 60);
    run(a, world({ prey: [], wolves: false }), 3);
    expect(dist(deer)).toBeLessThan(20);
    expect(a.hit(deer, 1)).toBeNull();
    expect(deer.state).not.toBe('flee');
    const drops = a.hit(deer, 999);
    expect(drops?.some(([item]) => item === 'pale-resin')).toBe(true);
    expect(drops?.some(([item]) => item.includes('meat'))).toBe(false);
  });
});
