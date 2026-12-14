import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BoxGeometry } from 'three';
import { deedClip, INK_LINE, poseFor, smoothInkNormals, trackPart } from './body';
import {
  BACKGROUND_IDS,
  BACKGROUNDS,
  choices,
  effectsOf,
  HEIGHT,
  isOpen,
  learn,
  LIMITS,
  loadProfile,
  NONE,
  type PeopleManifest,
  type Profile,
  randomCharacter,
  reach,
  repair,
  saveProfile,
  WEIGHT,
  WORN_SLOTS,
} from './character';
import { ITEMS } from '../data/items';
import { bearing } from '../game/persona';

const manifest = JSON.parse(
  readFileSync(new URL('../../public/models/people.json', import.meta.url), 'utf8'),
) as PeopleManifest;
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('people manifest', () => {
  it('gives each body faces, hair, clothes and the clips the game plays', () => {
    for (const body of ['man', 'woman'] as const) {
      const p = manifest[body].pieces;
      expect(Object.keys(p.face ?? {}).length).toBeGreaterThanOrEqual(6);
      expect(Object.keys(p.hair ?? {}).length).toBeGreaterThanOrEqual(6);
      for (const slot of ['top', 'legs', 'feet'] as const)
        expect(Object.keys(p[slot] ?? {}).length).toBeGreaterThanOrEqual(8);
      for (const clip of [
        'Idle_Neutral',
        'Walk',
        'Run',
        'Run_Back',
        'Run_Left',
        'Run_Right',
        'Death',
        'Sword_Slash',
      ])
        expect(manifest[body].clips).toContain(clip);
      // Every cloth piece can be dyed or is fixed: it has at least one role.
      for (const slot of Object.values(p))
        for (const piece of Object.values(slot)) expect(piece.roles.length).toBeGreaterThan(0);
    }
  });
});

describe('a random character', () => {
  it('is always whole and wears only what is open', () => {
    for (let seed = 1; seed < 200; seed++) {
      const c = randomCharacter(manifest, rng(seed));
      expect(choices(manifest, c.body, 'face')).toContain(c.face);
      expect(choices(manifest, c.body, 'hair')).toContain(c.hair);
      for (const slot of WORN_SLOTS) {
        expect(choices(manifest, c.body, slot)).toContain(c.worn[slot]);
        expect(isOpen(c.body, c.worn[slot], new Set())).toBe(true);
      }
      expect(c.worn.top).not.toBe(NONE);
      expect(c.worn.legs).not.toBe(NONE);
      expect(c.height).toBeGreaterThanOrEqual(HEIGHT[0]);
      expect(c.height).toBeLessThanOrEqual(HEIGHT[1]);
      if (c.body === 'woman') expect(c.beard).toBe(NONE);
    }
  });
  it('keeps the parts that are locked', () => {
    const keep = randomCharacter(manifest, rng(5));
    const next = randomCharacter(
      manifest,
      rng(99),
      new Set(),
      new Set(['name', 'background', 'body', 'clothes']),
      keep,
    );
    expect(next.name).toBe(keep.name);
    expect(next.background).toBe(keep.background);
    expect(next.body).toBe(keep.body);
    expect(next.height).toBe(keep.height);
    expect(next.worn).toEqual(keep.worn);
  });
});

describe('repair', () => {
  it('makes a drawable person out of nothing, rubbish, or an old record', () => {
    for (const raw of [
      null,
      {},
      { body: 'goat', face: 3, worn: { top: 'crown' }, height: 9, marks: 'x' },
    ] as never[]) {
      const c = repair(manifest, raw);
      expect(choices(manifest, c.body, 'face')).toContain(c.face);
      expect(choices(manifest, c.body, 'top')).toContain(c.worn.top);
      expect(c.height).toBeLessThanOrEqual(HEIGHT[1]);
      expect(Array.isArray(c.marks)).toBe(true);
    }
    const good = randomCharacter(manifest, rng(3));
    expect(repair(manifest, good)).toEqual(good);
  });
});

describe('what a body and a past are worth', () => {
  it('stays inside the small limits at both ends', () => {
    const base = randomCharacter(manifest, rng(1));
    for (const height of [HEIGHT[0], 1, HEIGHT[1]])
      for (const weight of [WEIGHT[0], 1, WEIGHT[1]]) {
        const e = effectsOf({ ...base, height, weight, background: 'medic' });
        expect(Math.abs(e.speed - 1)).toBeLessThanOrEqual(LIMITS.speed + 1e-9);
        expect(Math.abs(e.seen - 1)).toBeLessThanOrEqual(LIMITS.seen + 1e-9);
        expect(Math.abs(e.reach)).toBeLessThanOrEqual(LIMITS.reach + 1e-9);
        expect(Math.abs(e.chill - 1)).toBeLessThanOrEqual(LIMITS.chill + 1e-9);
        expect(Math.abs(e.stamina - 1)).toBeLessThanOrEqual(LIMITS.stamina + 1e-9);
        expect(e.packRows).toBe(weight === WEIGHT[1] ? 1 : 0);
      }
    const plain = effectsOf({ ...base, height: 1, weight: 1, background: 'medic' });
    expect(plain.speed).toBe(1);
    expect(plain.chill).toBe(1);
  });
  it('gives every background an edge and items that exist', () => {
    const base = randomCharacter(manifest, rng(1));
    for (const id of BACKGROUND_IDS) {
      for (const [item, n] of BACKGROUNDS[id].items) {
        expect(ITEMS[item], item).toBeDefined();
        expect(n).toBeGreaterThan(0);
      }
      const e = effectsOf({ ...base, height: 1, weight: 1, background: id });
      const edge =
        [e.butcher, e.bite, e.wood, e.heal, e.crops, e.boats].some((x) => x !== 1) ||
        e.packRows > 0;
      expect(edge, id).toBe(true);
    }
  });
});

describe('the profile', () => {
  it('survives a missing, corrupt or wrong-shaped store', () => {
    expect(loadProfile(null).unlocked).toEqual([]);
    for (const raw of ['', '{', 'null', '[]', '{"unlocked":7,"looks":"x"}'])
      expect(loadProfile({ getItem: () => raw })).toEqual({
        unlocked: [],
        milestones: [],
        looks: [],
      });
    let kept = '';
    const p: Profile = { unlocked: ['punk'], milestones: ['night-3'], looks: [] };
    saveProfile(p, { setItem: (_k, v) => (kept = v) });
    expect(loadProfile({ getItem: () => kept })).toEqual(p);
    saveProfile(p, {
      setItem: () => {
        throw new Error('full');
      },
    });
  });
  it('opens clothes at milestones once, and by patterns until none are left', () => {
    const p: Profile = { unlocked: [], milestones: [], looks: [] };
    expect(reach(p, 'guardian').sort()).toEqual(['soldier', 'swat']);
    expect(reach(p, 'guardian')).toEqual([]);
    expect(isOpen('man', 'swat', new Set(p.unlocked))).toBe(true);
    expect(isOpen('man', 'king', new Set(p.unlocked))).toBe(false);
    const got = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const g = learn(p, rng(i + 1));
      if (g) got.add(g);
    }
    expect(got.has('suit')).toBe(true);
    expect(learn(p, rng(1))).toBeNull();
  });
});

describe('poses and bearings', () => {
  it('reads a pose from how the body moves', () => {
    const still = { forward: 0, side: 0, swimming: false, dead: false };
    expect(poseFor(still)).toBe('idle');
    expect(poseFor({ ...still, forward: 1.6 })).toBe('walk');
    expect(poseFor({ ...still, forward: 5.5 })).toBe('run');
    expect(poseFor({ ...still, forward: -2 })).toBe('back');
    expect(poseFor({ ...still, side: 2 })).toBe('right');
    expect(poseFor({ ...still, side: -2 })).toBe('left');
    expect(poseFor({ ...still, forward: 3, swimming: true })).toBe('swim');
    expect(poseFor({ ...still, forward: 3, dead: true })).toBe('dead');
  });
  it('names the way to a mark with north at -z', () => {
    expect(bearing(0, -10)).toBe('north');
    expect(bearing(10, 0)).toBe('east');
    expect(bearing(0, 10)).toBe('south');
    expect(bearing(-10, 0)).toBe('west');
    expect(bearing(7, -7)).toBe('north-east');
  });
});

describe('the body in halves', () => {
  it('sorts every track into legs, arms or fingers', () => {
    expect(trackPart('Hips.quaternion')).toBe('lower');
    expect(trackPart('Root.position')).toBe('lower');
    expect(trackPart('UpperLegL.quaternion')).toBe('lower');
    expect(trackPart('Chest.quaternion')).toBe('upper');
    expect(trackPart('LowerArmR.quaternion')).toBe('upper');
    expect(trackPart('WristR.quaternion')).toBe('upper');
    expect(trackPart('Index2R.quaternion')).toBe('fingers');
    expect(trackPart('ThumbL.quaternion')).toBe('fingers');
  });
  it('picks the pack clip for a deed from what is held, and every one exists', () => {
    expect(deedClip('swing', 'none')).toBe('Punch_Right');
    expect(deedClip('swing', 'tool')).toBe('Sword_Slash');
    expect(deedClip('swing', 'gun')).toBe('Gun_Shoot');
    for (const deed of ['swing', 'interact', 'hurt', 'wave'] as const)
      for (const carry of ['none', 'tool', 'gun'] as const)
        for (const body of ['man', 'woman'] as const)
          expect(manifest[body].clips).toContain(deedClip(deed, carry));
    expect(manifest.man.clips).toContain('Idle_Sword');
  });
});

describe('the ink line', () => {
  it('gives corners that share a point one shared direction, so the hull cannot tear', () => {
    const box = new BoxGeometry(1, 1, 1);
    smoothInkNormals([box]);
    const p = box.getAttribute('position');
    const n = box.getAttribute('inkNormal');
    const seen = new Map<string, string>();
    for (let i = 0; i < p.count; i++) {
      const at = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
      const dir = `${n.getX(i).toFixed(4)},${n.getY(i).toFixed(4)},${n.getZ(i).toFixed(4)}`;
      if (seen.has(at)) expect(dir).toBe(seen.get(at));
      seen.set(at, dir);
      // A cube's corner direction is its diagonal: outward on every axis.
      expect(Math.sign(n.getX(i))).toBe(Math.sign(p.getX(i)));
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
    }
    expect(seen.size).toBe(8);
  });
  it('has a floor close up and a cap far off', () => {
    const [per, least, most] = INK_LINE;
    expect(least).toBeLessThan(most);
    // About two pixels at 3.5 m on a 720-line screen with a 70 degree lens.
    const pixel = (2 * 3.5 * Math.tan((35 * Math.PI) / 180)) / 720;
    expect((3.5 * per) / pixel).toBeGreaterThan(1.2);
    expect((3.5 * per) / pixel).toBeLessThan(3);
  });
});
