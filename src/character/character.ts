/**
 * Who you are (character creation, 2026-12-13): the record a world saves, the pieces a body can
 * wear, what is open from the start and how the rest unlocks, backgrounds, and the small
 * trade-offs of height and weight. Pure data and rules: nothing here draws.
 */

export type BodyKind = 'man' | 'woman';
export type Slot = 'face' | 'hair' | 'beard' | 'hat' | 'top' | 'legs' | 'feet' | 'back';
export type WornSlot = 'hat' | 'top' | 'legs' | 'feet' | 'back';
export const WORN_SLOTS: readonly WornSlot[] = ['hat', 'top', 'legs', 'feet', 'back'];

export interface PieceInfo {
  roles: string[];
  tris: number;
  /** The colour its dye starts as. */
  dye?: string;
  colour?: string;
  /** A helmet or mask that covers the whole head. */
  full?: boolean;
}
export interface BodyManifest {
  file: string;
  pieces: Partial<Record<Slot, Record<string, PieceInfo>>>;
  clips: string[];
  bones: Record<string, [number, number, number]>;
  source: string;
}
export type PeopleManifest = Record<BodyKind, BodyManifest>;

export interface Character {
  name: string;
  background: BackgroundId;
  body: BodyKind;
  face: string;
  /** Index into SKIN_TONES and HAIR_COLOURS. */
  skin: number;
  hair: string;
  hairColour: number;
  beard: string;
  /** 0.9 to 1.08 of the model's height; 0.85 to 1.25 of its width. */
  height: number;
  weight: number;
  marks: string[];
  worn: Record<WornSlot, string>;
  /** A dye per worn slot ('' = the piece's own colour). */
  dyes: Record<WornSlot, string>;
  /** 0 clean to 1 filthy. */
  dirt: number;
}

export const HEIGHT: readonly [number, number] = [0.9, 1.08];
export const WEIGHT: readonly [number, number] = [0.85, 1.25];
export const NONE = 'none';

export const SKIN_TONES = [
  '#e6c3a8',
  '#d9ad8c',
  '#c99672',
  '#b5805c',
  '#9a6a48',
  '#7d5238',
  '#5f3d2a',
  '#44291c',
] as const;
export const HAIR_COLOURS = [
  '#17130f',
  '#2e221a',
  '#4a3324',
  '#6b4a2e',
  '#8c6a3c',
  '#b39256',
  '#7a3a22',
  '#8d8a84',
] as const;
/** Worn, muted cloth colours. */
export const DYES = [
  '#4d473b',
  '#3c4438',
  '#2f3a40',
  '#5a4634',
  '#6b3a30',
  '#766c41',
  '#35303c',
  '#7a766c',
  '#22211f',
  '#52423a',
] as const;

export const BEARDS = [NONE, 'stubble', 'moustache', 'short', 'full'] as const;
export const MARKS = [
  'scar-cheek',
  'scar-brow',
  'scar-lip',
  'scar-arm',
  'tattoo-neck',
  'tattoo-arm-l',
  'tattoo-arm-r',
] as const;
export const MARK_NAMES: Record<(typeof MARKS)[number], string> = {
  'scar-cheek': 'Scar on the cheek',
  'scar-brow': 'Scar through the brow',
  'scar-lip': 'Split lip, healed',
  'scar-arm': 'Scar down the forearm',
  'tattoo-neck': 'Tattoo on the neck',
  'tattoo-arm-l': 'Band on the left arm',
  'tattoo-arm-r': 'Band on the right arm',
};

export type BackgroundId =
  'hunter' | 'fisher' | 'carpenter' | 'medic' | 'farmer' | 'sailor' | 'drifter';
export interface Background {
  name: string;
  /** What you start with, as [item, count]. */
  items: [string, number][];
  brings: string;
  edge: string;
}
export const BACKGROUNDS: Record<BackgroundId, Background> = {
  hunter: {
    name: 'Hunter',
    items: [['knife', 1]],
    brings: 'A knife',
    edge: 'Butchers a quarter faster. Tracks stay readable for longer.',
  },
  fisher: {
    name: 'Fisher',
    items: [['rod', 1]],
    brings: 'A line and hook',
    edge: 'Bites come a fifth sooner.',
  },
  carpenter: {
    name: 'Carpenter',
    items: [
      ['axe-stone', 1],
      ['plank', 4],
    ],
    brings: 'An axe and four planks',
    edge: 'Building takes a tenth less wood.',
  },
  medic: {
    name: 'Medic',
    items: [['bandage', 2]],
    brings: 'Two bandages',
    edge: 'Bandages and food heal a quarter more.',
  },
  farmer: {
    name: 'Farmer',
    items: [
      ['seed-berry', 2],
      ['seed-root', 2],
    ],
    brings: 'A handful of seeds',
    edge: 'Crops come up 15% faster.',
  },
  sailor: {
    name: 'Sailor',
    items: [['cord', 3]],
    brings: 'Three lengths of cord',
    edge: 'Boats row and sail a tenth faster.',
  },
  drifter: {
    name: 'Drifter',
    items: [['map-hand', 1]],
    brings: 'A hand-drawn map that leads to the nearest thing worth finding',
    edge: 'Carries one more row in the pack.',
  },
};
export const BACKGROUND_IDS = Object.keys(BACKGROUNDS) as BackgroundId[];

/** Outfits whose pieces are open from the start: the worn survivor clothes. */
const STARTING: Record<BodyKind, readonly string[]> = {
  man: ['farmer', 'worker', 'adventurer', 'casual', 'casual2'],
  woman: ['adventurer', 'casual', 'worker', 'medieval'],
};
export type Milestone = 'night-3' | 'night-10' | 'boat' | 'guardian' | 'tamed' | 'trophy';
export const MILESTONE_NAMES: Record<Milestone, string> = {
  'night-3': 'live through three nights',
  'night-10': 'live through ten nights',
  boat: 'put to sea in a boat',
  guardian: 'kill what guards a cave',
  tamed: 'earn an animal’s trust',
  trophy: 'hang a trophy',
};
/** How each locked outfit comes open: a milestone, or a pattern found in the world. */
const LOCKED: Record<string, Milestone | 'pattern'> = {
  beach: 'boat',
  punk: 'night-3',
  suit: 'pattern',
  formal: 'pattern',
  soldier: 'guardian',
  swat: 'guardian',
  king: 'trophy',
  witch: 'trophy',
  spacesuit: 'pattern',
  scifi: 'pattern',
  backpack: 'tamed',
  horse: 'night-10',
};

/** The id a piece is unlocked under. Outfits unlock whole: every slot of them, on both bodies. */
export const outfitOf = (piece: string): string => piece;

export function isOpen(body: BodyKind, piece: string, unlocked: ReadonlySet<string>): boolean {
  if (piece === NONE) return true;
  return STARTING[body].includes(piece) || unlocked.has(outfitOf(piece));
}
/** How a locked piece comes open, in words. */
export function howToUnlock(piece: string): string {
  const how = LOCKED[piece] ?? 'pattern';
  return how === 'pattern' ? 'Find its pattern' : `To open: ${MILESTONE_NAMES[how]}`;
}
/** The outfits a milestone opens. */
export function opens(m: Milestone): string[] {
  return Object.keys(LOCKED).filter((k) => LOCKED[k] === m);
}
/** The outfits only a pattern opens. */
export function patternOutfits(): string[] {
  return Object.keys(LOCKED).filter((k) => LOCKED[k] === 'pattern');
}
export function outfitName(piece: string): string {
  return piece === NONE
    ? 'None'
    : piece.charAt(0).toUpperCase() + piece.slice(1).replace('2', ' II');
}

/** Every choice a slot offers on a body, 'none' first where the slot may be empty. */
export function choices(m: PeopleManifest, body: BodyKind, slot: Slot): string[] {
  const have = Object.keys(m[body].pieces[slot] ?? {}).sort();
  if (slot === 'beard') return body === 'man' ? [...BEARDS] : [NONE];
  if (slot === 'face' || slot === 'top' || slot === 'legs') return have;
  return [NONE, ...have];
}

const NAMES = [
  'Ash',
  'Wren',
  'Calder',
  'Maren',
  'Tobias',
  'Edda',
  'Corin',
  'Hale',
  'Isolde',
  'Bram',
  'Sorrel',
  'Ines',
  'Garrick',
  'Tamsin',
  'Odell',
  'Mabon',
];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** A whole, believable survivor in starting clothes. `rand()` gives 0..1. */
export function randomCharacter(
  m: PeopleManifest,
  rand: () => number,
  unlocked: ReadonlySet<string> = new Set(),
  /** Parts to leave as they are in `keep`. */
  locks: ReadonlySet<Tab> = new Set(),
  keep?: Character,
): Character {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length]!;
  const body: BodyKind = locks.has('body') && keep ? keep.body : rand() < 0.5 ? 'man' : 'woman';
  const same = keep?.body === body ? keep : undefined;
  const open = (slot: Slot) => choices(m, body, slot).filter((p) => isOpen(body, p, unlocked));
  const c: Character = {
    name: pick(NAMES),
    background: pick(BACKGROUND_IDS),
    body,
    face: pick(choices(m, body, 'face')),
    skin: Math.floor(rand() * SKIN_TONES.length),
    hair: pick(choices(m, body, 'hair')),
    hairColour: Math.floor(rand() * HAIR_COLOURS.length),
    beard: body === 'man' && rand() < 0.6 ? pick(BEARDS) : NONE,
    height: HEIGHT[0] + rand() * (HEIGHT[1] - HEIGHT[0]),
    weight: 0.9 + rand() * 0.25,
    marks: MARKS.filter(() => rand() < 0.12),
    worn: {
      hat: rand() < 0.3 ? pick(open('hat')) : NONE,
      top: pick(open('top')),
      legs: pick(open('legs')),
      feet: pick(open('feet').filter((p) => p !== NONE)),
      back: NONE,
    },
    dyes: { hat: '', top: pick(DYES), legs: pick(DYES), feet: '', back: '' },
    dirt: 0.15 + rand() * 0.3,
  };
  if (!keep) return c;
  if (locks.has('name')) c.name = keep.name;
  if (locks.has('background')) c.background = keep.background;
  if (locks.has('body')) {
    c.skin = keep.skin;
    c.height = keep.height;
    c.weight = keep.weight;
  }
  if (same && locks.has('face')) c.face = same.face;
  if (locks.has('hair')) {
    c.hairColour = keep.hairColour;
    if (same) {
      c.hair = same.hair;
      c.beard = same.beard;
    }
  }
  if (locks.has('marks')) {
    c.marks = [...keep.marks];
    c.dirt = keep.dirt;
  }
  if (same && locks.has('clothes')) {
    c.worn = { ...same.worn };
    c.dyes = { ...same.dyes };
  }
  return c;
}

/** Make any record safe to draw: missing or unknown parts fall back to something that exists. */
export function repair(m: PeopleManifest, raw: Partial<Character> | null | undefined): Character {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const base = randomCharacter(m, rand);
  if (!raw) return base;
  const body: BodyKind = raw.body === 'woman' || raw.body === 'man' ? raw.body : base.body;
  const fresh =
    body === base.body
      ? base
      : randomCharacter(m, rand, new Set(), new Set(['body']), { ...base, body });
  const ok = (slot: Slot, v: unknown, fallback: string) =>
    typeof v === 'string' && choices(m, body, slot).includes(v) ? v : fallback;
  const idx = (v: unknown, n: number, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), 0, n - 1) : d;
  const num = (v: unknown, r: readonly [number, number], d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, r[0], r[1]) : d;
  const worn = (raw.worn ?? {}) as Partial<Record<WornSlot, string>>;
  const dyes = (raw.dyes ?? {}) as Partial<Record<WornSlot, string>>;
  const dye = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '');
  return {
    name:
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 18) : fresh.name,
    background:
      raw.background && BACKGROUND_IDS.includes(raw.background) ? raw.background : fresh.background,
    body,
    face: ok('face', raw.face, fresh.face),
    skin: idx(raw.skin, SKIN_TONES.length, fresh.skin),
    hair: ok('hair', raw.hair, fresh.hair),
    hairColour: idx(raw.hairColour, HAIR_COLOURS.length, fresh.hairColour),
    beard: ok('beard', raw.beard, NONE),
    height: num(raw.height, HEIGHT, 1),
    weight: num(raw.weight, WEIGHT, 1),
    marks: Array.isArray(raw.marks)
      ? MARKS.filter((k) => (raw.marks as string[]).includes(k))
      : fresh.marks,
    worn: {
      hat: ok('hat', worn.hat, NONE),
      top: ok('top', worn.top, fresh.worn.top),
      legs: ok('legs', worn.legs, fresh.worn.legs),
      feet: ok('feet', worn.feet, fresh.worn.feet),
      back: ok('back', worn.back, NONE),
    },
    dyes: {
      hat: dye(dyes.hat),
      top: dye(dyes.top),
      legs: dye(dyes.legs),
      feet: dye(dyes.feet),
      back: dye(dyes.back),
    },
    dirt: num(raw.dirt, [0, 1], 0.2),
  };
}

export type Tab = 'body' | 'face' | 'hair' | 'marks' | 'clothes' | 'background' | 'name';
export const TABS: readonly Tab[] = [
  'body',
  'face',
  'hair',
  'marks',
  'clothes',
  'background',
  'name',
];
/** The tabs a mirror offers: what a person can change about themselves in an afternoon. */
export const MIRROR_TABS: readonly Tab[] = ['hair', 'marks', 'clothes'];

/** What a body and a past are worth, as multipliers the game reads. */
export interface Effects {
  /** Extra reach (m), top speed, how far you are seen, how fast the cold gets in. */
  reach: number;
  speed: number;
  seen: number;
  chill: number;
  /** Sprint stamina, extra pack rows. */
  stamina: number;
  packRows: number;
  butcher: number;
  tracks: number;
  bite: number;
  wood: number;
  heal: number;
  crops: number;
  boats: number;
}
export const LIMITS = { reach: 0.15, speed: 0.04, seen: 0.1, chill: 0.15, stamina: 0.12 } as const;

export function effectsOf(c: Character): Effects {
  // -1 (shortest, lightest) to 1 (tallest, heaviest).
  const t = c.height >= 1 ? (c.height - 1) / (HEIGHT[1] - 1) : (c.height - 1) / (1 - HEIGHT[0]);
  const u = c.weight >= 1 ? (c.weight - 1) / (WEIGHT[1] - 1) : (c.weight - 1) / (1 - WEIGHT[0]);
  const b = c.background;
  return {
    reach: LIMITS.reach * clamp(t, -1, 1),
    speed: 1 + LIMITS.speed * clamp(t, -1, 1),
    seen: 1 + LIMITS.seen * clamp(t, -1, 1),
    chill: 1 - LIMITS.chill * clamp(u, -1, 1),
    stamina: 1 - LIMITS.stamina * clamp(u, -1, 1),
    packRows: (u >= 0.8 ? 1 : 0) + (b === 'drifter' ? 1 : 0),
    butcher: b === 'hunter' ? 1.25 : 1,
    tracks: b === 'hunter' ? 1.5 : 1,
    bite: b === 'fisher' ? 0.8 : 1,
    wood: b === 'carpenter' ? 0.9 : 1,
    heal: b === 'medic' ? 1.25 : 1,
    crops: b === 'farmer' ? 1.15 : 1,
    boats: b === 'sailor' ? 1.1 : 1,
  };
}

/** The trade-offs as plain lines for the screen. */
export function tradeOffs(c: Character): string[] {
  const e = effectsOf(c);
  const pct = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`;
  const out: string[] = [];
  if (Math.abs(e.speed - 1) > 0.004) {
    out.push(`Stride ${pct(e.speed - 1)}, reach ${e.reach > 0 ? '+' : ''}${e.reach.toFixed(2)} m`);
    out.push(`Seen from ${pct(e.seen - 1)} ${e.seen > 1 ? 'further' : 'nearer'}`);
  }
  if (Math.abs(e.chill - 1) > 0.004) {
    out.push(`Cold gets in ${pct(e.chill - 1)}`);
    out.push(`Running takes ${pct(1 / e.stamina - 1)} food and water`);
  }
  if (e.packRows > (c.background === 'drifter' ? 1 : 0)) out.push('Carries one more row');
  return out.length ? out : ['An ordinary build: no edge either way.'];
}

/** What lives outside any one world: what you have unlocked, and looks you saved. */
export interface Profile {
  unlocked: string[];
  milestones: string[];
  looks: { name: string; character: Character }[];
}
const KEY = 'eden.profile.v1';
const emptyProfile = (): Profile => ({ unlocked: [], milestones: [], looks: [] });

export function loadProfile(store: Pick<Storage, 'getItem'> | null = safeStorage()): Profile {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return emptyProfile();
    const p = JSON.parse(raw) as Partial<Profile> | null;
    if (!p || typeof p !== 'object') return emptyProfile();
    const strings = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
      unlocked: strings(p.unlocked),
      milestones: strings(p.milestones),
      looks: Array.isArray(p.looks)
        ? p.looks
            .filter((l) => l && typeof l.name === 'string' && typeof l.character === 'object')
            .slice(0, 12)
        : [],
    };
  } catch {
    return emptyProfile();
  }
}
export function saveProfile(
  p: Profile,
  store: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  try {
    store?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Private mode or a full disk: the profile simply does not persist.
  }
}
function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Reaching a milestone: returns the outfits it newly opened. */
export function reach(p: Profile, m: Milestone): string[] {
  if (p.milestones.includes(m)) return [];
  p.milestones.push(m);
  const fresh = opens(m).filter((o) => !p.unlocked.includes(o));
  p.unlocked.push(...fresh);
  return fresh;
}
/** A pattern found: opens one outfit not yet open (pattern outfits first), or nothing. */
export function learn(p: Profile, rand: () => number): string | null {
  let pool = patternOutfits().filter((o) => !p.unlocked.includes(o));
  if (!pool.length) pool = Object.keys(LOCKED).filter((o) => !p.unlocked.includes(o));
  if (!pool.length) return null;
  const got = pool[Math.floor(rand() * pool.length) % pool.length]!;
  p.unlocked.push(got);
  return got;
}
