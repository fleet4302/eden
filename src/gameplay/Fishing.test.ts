import { describe, expect, it } from 'vitest';
import {
  FISHING,
  FishingSession,
  type FishingEvent,
  pickSpecies,
  SPECIES,
  speciesById,
  speciesHere,
  type Water,
} from './Fishing';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const idle = { mx: 0, my: 0, mz: 0, pressed: false, held: false };

/** Play a fight well: reel while the line has room, ease off when it is tight. */
function fight(s: FishingSession, limit = 400): { events: FishingEvent[]; seconds: number } {
  const events: FishingEvent[] = [];
  let t = 0;
  for (; t < limit && s.hooked && !s.done; t += 1 / 60)
    events.push(...s.update(1 / 60, { ...idle, held: s.tension < 0.7 }));
  return { events, seconds: t };
}
/** Hook the first fish in the session by force, for fight tests. */
function hook(s: FishingSession) {
  const f = s.fish[0]!;
  f.state = 'nibble';
  f.timer = 1;
  return s.update(1 / 60, { ...idle, pressed: true });
}

describe('fishing', () => {
  it('has at least twelve species spread over at least four kinds of water', () => {
    expect(SPECIES.length).toBeGreaterThanOrEqual(12);
    const waters = new Set<Water>(SPECIES.flatMap((s) => [...s.waters]));
    expect(waters.size).toBeGreaterThanOrEqual(4);
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length);
    for (const w of waters)
      expect(speciesHere(w, 30, false).length + speciesHere(w, 30, true).length).toBeGreaterThan(2);
  });
  it('what swims here depends on the water, the depth and the hour', () => {
    const shallow = speciesHere('sea', 3, false).map((s) => s.id);
    expect(shallow).toContain('sprat');
    expect(shallow).not.toContain('deepeel');
    expect(speciesHere('sea', 30, true).map((s) => s.id)).toContain('deepeel');
    expect(speciesHere('sea', 30, false).map((s) => s.id)).not.toContain('lanternfish');
    expect(
      speciesHere('lake', 5, false).some(
        (s) => s.waters.includes('sea') && !s.waters.includes('lake'),
      ),
    ).toBe(false);
  });
  it('common fish come up far more often than rare ones', () => {
    const r = rng(4);
    const pool = speciesHere('sea', 30, true);
    const n = new Map<number, number>();
    for (let i = 0; i < 4000; i++) {
      const s = pickSpecies(pool, r)!;
      n.set(s.rarity, (n.get(s.rarity) ?? 0) + 1);
    }
    expect(n.get(1)!).toBeGreaterThan(n.get(4)! * 5);
    expect(n.get(4)!).toBeGreaterThan(0);
    expect(pickSpecies([], r)).toBeNull();
  });
  it('a lively lure brings a fish in to nibble; a press then hooks it', () => {
    const s = new FishingSession(0, 0, 0, 8, [speciesById('greyling')!], rng(9), 4);
    const seen: string[] = [];
    let hooked = false;
    for (let t = 0; t < 240 && !hooked; t += 1 / 60) {
      const nib = s.fish.some((f) => f.state === 'nibble');
      // Twitch now and then; strike when something nibbles.
      const press = nib || Math.floor(t * 60) % 90 === 0;
      for (const e of s.update(1 / 60, { ...idle, pressed: press })) {
        seen.push(e.type);
        if (e.type === 'hooked') hooked = true;
      }
    }
    expect(seen).toContain('nibble');
    expect(hooked).toBe(true);
    expect(s.hooked?.state).toBe('hooked');
  });
  it('a dead lure far from any fish catches nothing', () => {
    const s = new FishingSession(0, 0, 0, 8, [speciesById('greyling')!], rng(9), 4);
    for (const f of s.fish) f.x += 40;
    const seen: string[] = [];
    for (let t = 0; t < 60; t += 1 / 60) for (const e of s.update(1 / 60, idle)) seen.push(e.type);
    expect(seen).toEqual([]);
  });
  it('wary fish bolt when you twitch in their face', () => {
    const s = new FishingSession(0, 0, 0, 20, [speciesById('deepeel')!], rng(3), 1);
    const f = s.fish[0]!;
    f.x = s.lx + 0.8;
    f.y = s.ly;
    f.z = s.lz;
    const e = s.update(1 / 60, { ...idle, pressed: true });
    expect(e.map((x) => x.type)).toEqual(['spooked']);
    expect(f.state).toBe('spooked');
  });
  it('the lure stays on its leash and between the surface and the bed', () => {
    const s = new FishingSession(0, 0, 0, 3, [], rng(1), 0);
    for (let t = 0; t < 60; t += 1 / 60) s.update(1 / 60, { ...idle, mx: 1, my: -1 });
    expect(Math.hypot(s.lx, s.lz)).toBeLessThanOrEqual(FISHING.leash + 1e-6);
    expect(s.ly).toBeGreaterThanOrEqual(-3 + 0.1);
    for (let t = 0; t < 60; t += 1 / 60) s.update(1 / 60, { ...idle, my: 1 });
    expect(s.ly).toBeLessThan(0);
  });
  it('a common fish takes about 25 seconds to land and a rare one up to about two minutes', () => {
    const times = (id: string) =>
      [1, 2, 3, 4, 5].map((seed) => {
        const s = new FishingSession(0, 0, 0, 30, [speciesById(id)!], rng(seed), 1);
        hook(s);
        const r = fight(s);
        expect(r.events.at(-1)?.type).toBe('landed');
        return r.seconds;
      });
    const common = times('greyling');
    const rare = times('deepeel');
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(common)).toBeGreaterThan(15);
    expect(avg(common)).toBeLessThan(40);
    expect(avg(rare)).toBeGreaterThan(70);
    expect(Math.max(...rare)).toBeLessThan(150);
  });
  it('hauling without ever easing off snaps the line; never reeling lets it slip', () => {
    const a = new FishingSession(0, 0, 0, 30, [speciesById('reedpike')!], rng(2), 1);
    hook(a);
    const ev: string[] = [];
    for (let t = 0; t < 120 && a.hooked; t += 1 / 60)
      ev.push(...a.update(1 / 60, { ...idle, held: true }).map((e) => e.type));
    expect(ev).toContain('snapped');
    expect(a.done).toBe(false);
    const b = new FishingSession(0, 0, 0, 30, [speciesById('minnow')!], rng(2), 1);
    hook(b);
    const ev2: string[] = [];
    for (let t = 0; t < 120 && b.hooked; t += 1 / 60)
      ev2.push(...b.update(1 / 60, idle).map((e) => e.type));
    expect(ev2).toContain('slipped');
  });
});
