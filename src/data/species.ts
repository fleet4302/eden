import { Biome, type BiomeId } from './terrain';

/**
 * Every animal that walks (animal pass, 2026-12-13). One table: how it looks, how it moves, how
 * it treats you, where and when it lives, what is left when it dies. The rules that read this
 * are in gameplay/Animals.ts; the drawing in render/animalView.ts.
 */
export type AnimalKind =
  | 'rabbit'
  | 'hare'
  | 'deer'
  | 'stag'
  | 'elk'
  | 'goat'
  | 'grouse'
  | 'fox'
  | 'badger'
  | 'boar'
  | 'bear'
  | 'lynx'
  | 'lion'
  | 'wolf'
  | 'raccoon'
  | 'mouse'
  | 'snake'
  | 'adder'
  | 'lizard'
  // Kept animals.
  | 'dog'
  | 'hen'
  | 'nanny'
  | 'pig'
  | 'sheep'
  | 'cow'
  | 'horse'
  | 'mule'
  // What guards the caves.
  | 'greatbear'
  | 'greatcat'
  | 'oldone';

/**
 * How it treats you. prey: bolts. small: scatters from your feet. shy: keeps its distance and
 * slips away. warns: leaves you alone unless crowded, warns, then attacks. pack: wolves.
 * stalker: a big cat, patient, from behind. pest: comes for unguarded food. tame: livestock.
 * guardian: does not leave its cave, and does not warn twice.
 */
export type Temper =
  'prey' | 'small' | 'shy' | 'warns' | 'pack' | 'stalker' | 'pest' | 'tame' | 'guardian';
export type Pose = 'idle' | 'graze' | 'walk' | 'run' | 'attack' | 'die' | 'hurt' | 'rest';
export type Hours = 'day' | 'night' | 'dusk' | 'any';

export interface Species {
  kind: AnimalKind;
  name: string;
  /** A converted model in public/models (manifest name), or 'built' for one made in code. */
  model: string;
  /** Height of the whole animal standing (m); the model is scaled to it. */
  height: number;
  /** Multiplies the model's colours (a second coat from one model). */
  tint?: string;
  hp: number;
  walk: number;
  run: number;
  /** How far it notices a walking player (running doubles it). */
  sense: number;
  temper: Temper;
  /** How many arrive together. */
  herd: readonly [number, number];
  /** Chance that a group arrives as a mother with young. */
  family?: number;
  biomes: readonly BiomeId[];
  hours: Hours;
  /** Damage of its bite, gore or swipe. */
  bite?: number;
  /** warns: closer than this it warns; closer than `press` (or if hurt) it comes for you. */
  warnAt?: number;
  press?: number;
  /** What a whole carcass gives, butchered. */
  yields: readonly (readonly [string, number])[];
  /** The head or rack you can take for the wall, and the hide that makes a rug. */
  trophy?: string;
  rug?: string;
  /** Small enough to put in the pack whole. */
  whole?: string;
  /** Can be won over with food: what it takes, how many feeds, and what it gives when kept. */
  tame?: {
    food: readonly string[];
    feeds: number;
    gives?: string;
    every?: number;
    youngOnly?: boolean;
  };
  /** Takes off when frightened. */
  flies?: boolean;
  /** Clips of the model for each pose, first that exists wins. */
  clips?: Partial<Record<Pose, readonly string[]>>;
}

const QUAD: Partial<Record<Pose, readonly string[]>> = {
  idle: ['Idle', 'default'],
  graze: ['Eating', 'Idle_Headlow', 'Idle_2_HeadLow', 'Idle'],
  walk: ['Walk', 'WalkSlow', 'Walking', 'walk'],
  run: ['Gallop', 'Run', 'Walk', 'Walking', 'walk'],
  attack: ['Attack', 'Attack_Headbutt', 'attack', 'Gallop', 'Walking'],
  die: ['Death'],
  hurt: ['Idle_HitReact1'],
  rest: ['Idle_Headlow', 'Idle_2_HeadLow', 'Idle'],
};
const B = Biome;
const WOODS = [B.Forest, B.AncientForest] as const;
const OPEN = [B.Grassland, B.Moor] as const;
const HIGH = [B.PineHighland, B.Alpine] as const;

const s = (x: Species): Species => x;
export const SPECIES: Record<AnimalKind, Species> = {
  rabbit: s({
    kind: 'rabbit',
    name: 'Rabbit',
    model: 'built',
    height: 0.28,
    hp: 6,
    walk: 0.8,
    run: 8.5,
    sense: 9,
    temper: 'prey',
    herd: [1, 2],
    biomes: [...OPEN, B.Forest],
    hours: 'day',
    yields: [['meat', 1]],
    whole: 'game-small',
    tame: { food: ['berries', 'root'], feeds: 3 },
  }),
  hare: s({
    kind: 'hare',
    name: 'Hare',
    model: 'built',
    height: 0.42,
    hp: 8,
    walk: 1,
    run: 11,
    sense: 14,
    temper: 'prey',
    herd: [1, 1],
    biomes: [B.Moor, B.Grassland, B.PineHighland],
    hours: 'dusk',
    yields: [
      ['meat', 1],
      ['hide', 1],
    ],
    whole: 'game-small',
  }),
  deer: s({
    kind: 'deer',
    name: 'Doe',
    model: 'deer',
    height: 1.25,
    hp: 30,
    walk: 1.1,
    run: 9.5,
    sense: 16,
    temper: 'prey',
    herd: [1, 3],
    family: 0.4,
    biomes: [...WOODS, B.Grassland],
    hours: 'day',
    yields: [
      ['meat', 3],
      ['hide', 1],
      ['bone', 1],
    ],
    clips: QUAD,
  }),
  stag: s({
    kind: 'stag',
    name: 'Stag',
    model: 'stag',
    height: 1.65,
    hp: 42,
    walk: 1.1,
    run: 9.8,
    sense: 18,
    temper: 'prey',
    herd: [1, 1],
    biomes: [...WOODS, B.Moor],
    hours: 'dusk',
    bite: 9,
    yields: [
      ['meat', 4],
      ['hide', 1],
      ['bone', 2],
    ],
    trophy: 'trophy-stag',
    clips: QUAD,
  }),
  elk: s({
    kind: 'elk',
    name: 'Elk',
    model: 'stag',
    height: 2.15,
    tint: '#8f7a66',
    hp: 70,
    walk: 1.2,
    run: 9,
    sense: 20,
    temper: 'warns',
    herd: [1, 2],
    biomes: HIGH,
    hours: 'day',
    bite: 16,
    warnAt: 9,
    press: 4.5,
    yields: [
      ['meat', 7],
      ['hide', 2],
      ['bone', 3],
    ],
    trophy: 'trophy-elk',
    clips: QUAD,
  }),
  goat: s({
    kind: 'goat',
    name: 'Mountain goat',
    model: 'built',
    height: 0.95,
    hp: 24,
    walk: 1.2,
    run: 8,
    sense: 22,
    temper: 'prey',
    herd: [2, 4],
    family: 0.3,
    biomes: [B.Alpine, B.PineHighland],
    hours: 'day',
    yields: [
      ['meat', 2],
      ['hide', 1],
      ['bone', 1],
    ],
    trophy: 'trophy-goat',
    tame: {
      food: ['berries', 'root', 'wheat'],
      feeds: 4,
      gives: 'milk',
      every: 240,
      youngOnly: true,
    },
  }),
  grouse: s({
    kind: 'grouse',
    name: 'Grouse',
    model: 'built',
    height: 0.32,
    hp: 4,
    walk: 0.7,
    run: 9,
    sense: 5,
    temper: 'prey',
    herd: [1, 3],
    biomes: [B.Moor, B.Forest, B.PineHighland],
    hours: 'day',
    flies: true,
    yields: [
      ['drumstick', 2],
      ['feather', 2],
    ],
    whole: 'game-bird',
  }),
  fox: s({
    kind: 'fox',
    name: 'Fox',
    model: 'fox',
    height: 0.5,
    hp: 14,
    walk: 1.5,
    run: 10,
    sense: 22,
    temper: 'shy',
    herd: [1, 1],
    biomes: [...WOODS, ...OPEN],
    hours: 'dusk',
    yields: [
      ['meat', 1],
      ['hide', 1],
    ],
    rug: 'pelt-fox',
    clips: QUAD,
  }),
  badger: s({
    kind: 'badger',
    name: 'Badger',
    model: 'built',
    height: 0.36,
    hp: 18,
    walk: 1.0,
    run: 5.5,
    sense: 10,
    temper: 'warns',
    herd: [1, 1],
    biomes: WOODS,
    hours: 'night',
    bite: 7,
    warnAt: 4,
    press: 2,
    yields: [
      ['meat', 1],
      ['hide', 1],
    ],
  }),
  boar: s({
    kind: 'boar',
    name: 'Boar',
    model: 'boar',
    height: 0.95,
    hp: 46,
    walk: 1.2,
    run: 8.6,
    sense: 14,
    temper: 'warns',
    herd: [1, 3],
    family: 0.45,
    biomes: [...WOODS, B.Marsh],
    hours: 'any',
    bite: 15,
    warnAt: 9,
    press: 4.5,
    yields: [
      ['meat', 4],
      ['hide', 1],
      ['bone', 2],
    ],
    trophy: 'trophy-boar',
    clips: QUAD,
    tame: { food: ['root', 'mushroom', 'berries'], feeds: 4, youngOnly: true },
  }),
  bear: s({
    kind: 'bear',
    name: 'Bear',
    model: 'built',
    height: 1.25,
    hp: 110,
    walk: 1.3,
    run: 9.2,
    sense: 20,
    temper: 'warns',
    herd: [1, 1],
    family: 0.3,
    biomes: [B.AncientForest, B.PineHighland, B.Forest],
    hours: 'any',
    bite: 26,
    warnAt: 12,
    press: 6,
    yields: [
      ['meat', 8],
      ['hide', 2],
      ['bone', 3],
    ],
    trophy: 'trophy-bear',
    rug: 'rug-bear',
  }),
  lynx: s({
    kind: 'lynx',
    name: 'Lynx',
    model: 'cat',
    height: 0.62,
    hp: 26,
    walk: 1.5,
    run: 10.5,
    sense: 26,
    temper: 'shy',
    herd: [1, 1],
    biomes: HIGH,
    hours: 'dusk',
    bite: 10,
    yields: [
      ['meat', 1],
      ['hide', 1],
    ],
    rug: 'pelt-lynx',
    clips: QUAD,
  }),
  lion: s({
    kind: 'lion',
    name: 'Lion',
    model: 'cat',
    height: 1.1,
    tint: '#c9a56b',
    hp: 80,
    walk: 1.5,
    run: 10.5,
    sense: 34,
    temper: 'stalker',
    herd: [1, 1],
    biomes: [B.Desert],
    hours: 'dusk',
    bite: 24,
    yields: [
      ['meat', 5],
      ['hide', 2],
      ['bone', 2],
    ],
    trophy: 'trophy-lion',
    rug: 'rug-lion',
    clips: QUAD,
  }),
  wolf: s({
    kind: 'wolf',
    name: 'Wolf',
    model: 'wolf',
    height: 0.85,
    hp: 34,
    walk: 1.6,
    run: 7.4,
    sense: 30,
    temper: 'pack',
    herd: [2, 3],
    biomes: [],
    hours: 'night',
    bite: 12,
    yields: [
      ['meat', 1],
      ['hide', 1],
      ['bone', 1],
    ],
    trophy: 'trophy-wolf',
    rug: 'rug-wolf',
    clips: QUAD,
    tame: { food: ['meat', 'cooked-meat'], feeds: 5, youngOnly: true },
  }),
  raccoon: s({
    kind: 'raccoon',
    name: 'Raccoon',
    model: 'built',
    height: 0.32,
    hp: 8,
    walk: 1.2,
    run: 6.5,
    sense: 8,
    temper: 'pest',
    herd: [1, 2],
    biomes: [...WOODS, ...OPEN, B.Marsh],
    hours: 'night',
    yields: [
      ['meat', 1],
      ['hide', 1],
    ],
    whole: 'game-small',
  }),
  mouse: s({
    kind: 'mouse',
    name: 'Mouse',
    model: 'mouse',
    height: 0.07,
    hp: 1,
    walk: 0.8,
    run: 4,
    sense: 4,
    temper: 'small',
    herd: [1, 3],
    biomes: [...WOODS, ...OPEN, B.Marsh],
    hours: 'any',
    yields: [],
    clips: { idle: ['Idle'], graze: ['Idle'], walk: ['Walk'], run: ['Run'], die: ['Death'] },
  }),
  snake: s({
    kind: 'snake',
    name: 'Grass snake',
    model: 'snake',
    height: 0.22,
    hp: 3,
    walk: 0.6,
    run: 2.6,
    sense: 4,
    temper: 'small',
    herd: [1, 1],
    biomes: [B.Grassland, B.Marsh, B.Forest],
    hours: 'day',
    yields: [['meat', 1]],
    clips: { idle: ['Idle'], graze: ['Idle'], walk: ['Walk'], run: ['Walk'], attack: ['Attack'] },
  }),
  adder: s({
    kind: 'adder',
    name: 'Adder',
    model: 'adder',
    height: 0.24,
    hp: 3,
    walk: 0.5,
    run: 2.2,
    sense: 4.5,
    temper: 'warns',
    herd: [1, 1],
    biomes: [B.Moor, B.Desert, B.Grassland],
    hours: 'day',
    bite: 4,
    warnAt: 3.2,
    press: 1.3,
    yields: [['meat', 1]],
    clips: { idle: ['Idle'], graze: ['Idle'], walk: ['Walk'], run: ['Walk'], attack: ['Attack'] },
  }),
  lizard: s({
    kind: 'lizard',
    name: 'Lizard',
    model: 'built',
    height: 0.06,
    hp: 1,
    walk: 0.5,
    run: 5,
    sense: 5,
    temper: 'small',
    herd: [1, 2],
    biomes: [B.Desert, B.Moor],
    hours: 'day',
    yields: [],
  }),
  dog: s({
    kind: 'dog',
    name: 'Dog',
    model: 'dog',
    height: 0.72,
    hp: 40,
    walk: 1.6,
    run: 8.5,
    sense: 26,
    temper: 'tame',
    herd: [1, 1],
    biomes: [],
    hours: 'any',
    bite: 9,
    yields: [],
    clips: QUAD,
    tame: { food: ['meat', 'cooked-meat', 'cooked-fish'], feeds: 3 },
  }),
  hen: s({
    kind: 'hen',
    name: 'Hen',
    model: 'built',
    height: 0.36,
    hp: 4,
    walk: 0.7,
    run: 4.5,
    sense: 5,
    temper: 'tame',
    herd: [2, 4],
    biomes: [],
    hours: 'day',
    yields: [
      ['drumstick', 2],
      ['feather', 2],
    ],
    whole: 'game-bird',
    tame: { food: ['berries', 'wheat', 'seed-berry'], feeds: 2, gives: 'egg', every: 150 },
  }),
  nanny: s({
    kind: 'nanny',
    name: 'Goat',
    model: 'built',
    height: 0.8,
    hp: 22,
    walk: 1.1,
    run: 7,
    sense: 9,
    temper: 'tame',
    herd: [1, 2],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 2],
      ['hide', 1],
    ],
    tame: { food: ['berries', 'root', 'wheat'], feeds: 3, gives: 'milk', every: 240 },
  }),
  pig: s({
    kind: 'pig',
    name: 'Pig',
    model: 'pig',
    height: 0.75,
    hp: 30,
    walk: 1.0,
    run: 6,
    sense: 8,
    temper: 'tame',
    herd: [1, 2],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 5],
      ['hide', 1],
    ],
    clips: QUAD,
    tame: { food: ['root', 'mushroom', 'berries'], feeds: 3 },
  }),
  sheep: s({
    kind: 'sheep',
    name: 'Sheep',
    model: 'sheep',
    height: 0.9,
    hp: 22,
    walk: 0.9,
    run: 6.5,
    sense: 10,
    temper: 'tame',
    herd: [2, 4],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 3],
      ['wool', 2],
    ],
    clips: QUAD,
    tame: { food: ['berries', 'wheat', 'root'], feeds: 3, gives: 'wool', every: 420 },
  }),
  cow: s({
    kind: 'cow',
    name: 'Cow',
    model: 'cow',
    height: 1.5,
    hp: 60,
    walk: 0.9,
    run: 6,
    sense: 9,
    temper: 'tame',
    herd: [1, 3],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 8],
      ['hide', 2],
      ['bone', 3],
    ],
    clips: QUAD,
    tame: { food: ['wheat', 'root', 'berries'], feeds: 4, gives: 'milk', every: 200 },
  }),
  horse: s({
    kind: 'horse',
    name: 'Horse',
    model: 'horse',
    height: 1.95,
    hp: 70,
    walk: 1.5,
    run: 11.5,
    sense: 22,
    temper: 'tame',
    herd: [1, 2],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 7],
      ['hide', 2],
      ['bone', 3],
    ],
    clips: QUAD,
    tame: { food: ['wheat', 'berries', 'root'], feeds: 5 },
  }),
  mule: s({
    kind: 'mule',
    name: 'Mule',
    model: 'mule',
    height: 1.6,
    hp: 60,
    walk: 1.4,
    run: 9,
    sense: 18,
    temper: 'tame',
    herd: [1, 1],
    biomes: [],
    hours: 'day',
    yields: [
      ['meat', 6],
      ['hide', 2],
      ['bone', 3],
    ],
    clips: QUAD,
    tame: { food: ['wheat', 'berries', 'root'], feeds: 4 },
  }),
  greatbear: s({
    kind: 'greatbear',
    name: 'The old bear',
    model: 'built',
    height: 2.0,
    hp: 320,
    walk: 1.4,
    run: 9.6,
    sense: 26,
    temper: 'guardian',
    herd: [1, 1],
    biomes: [],
    hours: 'any',
    bite: 38,
    yields: [
      ['meat', 12],
      ['hide', 4],
      ['bone', 5],
    ],
    trophy: 'trophy-greatbear',
    rug: 'rug-bear',
  }),
  greatcat: s({
    kind: 'greatcat',
    name: 'The pale cat',
    model: 'cat',
    height: 1.75,
    tint: '#b9b3a0',
    hp: 240,
    walk: 1.6,
    run: 11.5,
    sense: 30,
    temper: 'guardian',
    herd: [1, 1],
    biomes: [],
    hours: 'any',
    bite: 32,
    yields: [
      ['meat', 8],
      ['hide', 3],
      ['bone', 4],
    ],
    trophy: 'trophy-greatcat',
    rug: 'rug-lion',
    clips: QUAD,
  }),
  oldone: s({
    kind: 'oldone',
    name: 'What was here first',
    model: 'built',
    height: 3.1,
    hp: 520,
    walk: 1.2,
    run: 8.4,
    sense: 34,
    temper: 'guardian',
    herd: [1, 1],
    biomes: [],
    hours: 'any',
    bite: 44,
    yields: [
      ['bone', 6],
      ['pale-resin', 4],
    ],
    trophy: 'trophy-oldone',
  }),
};

/** Wild kinds that turn up by themselves on a biome's ground, by temper. */
export function wildOn(biome: BiomeId): AnimalKind[] {
  return (Object.keys(SPECIES) as AnimalKind[]).filter((k) => SPECIES[k].biomes.includes(biome));
}

/** Whether a kind is about at this hour (dark 0 = noon, 1 = midnight). */
export function about(kind: AnimalKind, dark: number): boolean {
  const h = SPECIES[kind].hours;
  if (h === 'any') return true;
  if (h === 'day') return dark < 0.6;
  if (h === 'night') return dark > 0.5;
  return dark > 0.25 && dark < 0.85;
}

/** Livestock gone feral round the ruined farms of the blight's edge and the old camps. */
export const STRAYS: readonly AnimalKind[] = [
  'hen',
  'nanny',
  'pig',
  'sheep',
  'cow',
  'horse',
  'mule',
  'dog',
];
