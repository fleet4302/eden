import { describe, expect, it } from 'vitest';
import { inLight, Night, NIGHT, type NightEvent, type NightWorld, panicStep } from './Night';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const world = (over: Partial<NightWorld> = {}): NightWorld => ({
  dark: 1,
  px: 0,
  py: 0,
  pz: 0,
  fx: 1,
  fz: 0,
  lights: [],
  ground: () => 0,
  depth: 0,
  afloat: false,
  swimming: false,
  ...over,
});
/** Let the night run until a watcher turns up, and hand it over alone. */
const aWatcher = (n: Night) => {
  for (let t = 0; t < 200; t += 1 / 30) {
    n.update(1 / 30, world());
    const c = n.creatures.find((k) => k.kind === 'watcher');
    if (c) {
      n.creatures.length = 0;
      n.creatures.push(c);
      return c;
    }
  }
  throw new Error('no watcher came');
};
const run = (n: Night, w: NightWorld, seconds: number): NightEvent[] => {
  const out: NightEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) out.push(...n.update(1 / 30, w));
  return out;
};

describe('the night', () => {
  it('nothing comes by day, and dawn clears what the night left', () => {
    const n = new Night(rng(1));
    run(n, world({ dark: 0 }), 120);
    expect(n.creatures.length).toBe(0);
    run(n, world(), 60);
    expect(n.creatures.length).toBeGreaterThan(0);
    run(n, world({ dark: 0.2 }), 1);
    expect(n.creatures.length).toBe(0);
  });
  it('watchers arrive behind you, never more than three, and do not move while you look at them', () => {
    const n = new Night(rng(2));
    let most = 0;
    const seenNew = new Set<object>();
    for (let t = 0; t < 300; t += 1 / 30) {
      n.update(1 / 30, world());
      const ws = n.creatures.filter((c) => c.kind === 'watcher');
      most = Math.max(most, ws.length);
      for (const c of ws)
        if (!seenNew.has(c)) {
          seenNew.add(c);
          // You look along +x: it must have appeared somewhere behind that.
          expect(c.x).toBeLessThan(5);
        }
    }
    expect(seenNew.size).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(NIGHT.watchers);
    // Put one dead ahead and stare at it.
    const c = aWatcher(new Night(rng(2)));
    n.creatures.length = 0;
    n.creatures.push(c);
    c.x = 20;
    c.z = 0;
    const still = world({ lights: [{ x: 0, z: 200, r: 1 }] });
    for (let t = 0; t < 20; t += 1 / 30) {
      const before = n.creatures.length;
      n.update(1 / 30, still);
      if (n.creatures.length > before) n.creatures.length = before;
    }
    expect(c.x).toBe(20);
    expect(c.state).toBe('still');
  });
  it('look away and it comes; it reaches you and takes its touch', () => {
    const n = new Night(rng(3));
    const c = aWatcher(n);
    c.x = -20;
    c.z = 0;
    const ev = run(n, world(), 12);
    const hits = ev.filter((e) => e.type === 'struck');
    expect(ev.some((e) => e.type === 'watcher-near')).toBe(true);
    expect(hits[0]).toEqual({ type: 'struck', by: 'watcher', damage: NIGHT.watcherHit });
    expect(n.creatures.includes(c)).toBe(false);
  });
  it('light holds a watcher at its edge', () => {
    const n = new Night(rng(3));
    const c = aWatcher(n);
    c.x = -20;
    c.z = 0;
    const lights = [{ x: 0, z: 0, r: 8 }];
    const ev = run(n, world({ lights }), 60);
    expect(ev.some((e) => e.type === 'struck')).toBe(false);
    expect(Math.hypot(c.x, c.z)).toBeGreaterThanOrEqual(8);
    expect(Math.hypot(c.x, c.z)).toBeLessThan(10);
    expect(inLight(lights, 0, 0)).toBe(true);
  });
  it('enough noise in the dark calls hunters, which run to the sound and bite', () => {
    const n = new Night(rng(5));
    const quiet = run(n, world({ lights: [{ x: 0, z: 0, r: 6 }] }), 30);
    expect(quiet.some((e) => e.type === 'hunters-come')).toBe(false);
    for (let i = 0; i < 4; i++) n.hear(0, 0, 1);
    const ev = run(n, world(), 15);
    expect(ev.some((e) => e.type === 'hunters-come')).toBe(true);
    expect(ev.some((e) => e.type === 'struck' && e.by === 'hunter')).toBe(true);
  });
  it('a hunter that hears nothing more searches a while and leaves; a blow drives it off, enough kill it', () => {
    const n = new Night(rng(6));
    for (let i = 0; i < 4; i++) n.hear(60, 0, 1);
    // The noise was 60 m from where you stand, in the light.
    const w = world({ lights: [{ x: 0, z: 0, r: 9 }] });
    run(n, w, 3);
    const h = n.creatures.find((c) => c.kind === 'hunter')!;
    expect(h).toBeDefined();
    expect(n.hit(h, 10)).toBe(false);
    expect(h.state).toBe('flee');
    expect(n.hit(h, 25)).toBe(true);
    run(n, w, 400);
    expect(n.creatures.filter((c) => c.kind === 'hunter').length).toBe(0);
  });
  it('deep water at night stirs, then strikes a swimmer or the hull; shallows and daylight are safe', () => {
    const n = new Night(rng(7));
    const swim = world({ swimming: true, depth: 9, lights: [{ x: 0, z: 0, r: 30 }] });
    const ev = run(n, swim, NIGHT.belowStir + NIGHT.belowStrike + 2);
    expect(ev.map((e) => e.type)).toEqual(['below-stirs', 'struck']);
    const m = new Night(rng(7));
    const raft = run(m, { ...swim, swimming: false, afloat: true }, 40);
    expect(raft.some((e) => e.type === 'hull')).toBe(true);
    const o = new Night(rng(7));
    expect(run(o, { ...swim, depth: 2 }, 60)).toEqual([]);
    expect(run(o, { ...swim, dark: 0 }, 60)).toEqual([]);
  });
  it('dread climbs in the dark, faster with something near, and drains in light', () => {
    let p = 0;
    for (let t = 0; t < 30; t++) p = panicStep(p, 1, 1, false, 0);
    const alone = p;
    let q = 0;
    for (let t = 0; t < 30; t++) q = panicStep(q, 1, 1, false, 1);
    expect(alone).toBeGreaterThan(0.2);
    expect(q).toBeGreaterThan(alone);
    for (let t = 0; t < 20; t++) q = panicStep(q, 1, 1, true, 1);
    expect(q).toBe(0);
  });
});
