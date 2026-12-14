import { PALETTE } from './palette';

/** Terrain material ids (06 schema). Stored as Uint8. */
export const TerrainMat = {
  Air: 0,
  Grass: 1,
  MoorGrass: 2,
  Dirt: 3,
  Sand: 4,
  Mud: 5,
  Rock: 6,
  Basalt: 7,
  Snow: 8,
  OreCopper: 9,
  OreIron: 10,
  OreBlackIron: 11,
  DesertSand: 12,
  ForestFloor: 13,
  PineFloor: 14,
  Ash: 15,
} as const;
export type TerrainMatId = (typeof TerrainMat)[keyof typeof TerrainMat];

const T = PALETTE.terrain;
/** Base colour per material id (index = id). Ores get their own colours in M5. */
export const TERRAIN_COLORS: readonly string[] = [
  T.coastalRock, // Air (never drawn)
  T.turf,
  T.moor,
  T.dirt,
  T.shingle,
  T.mud,
  T.coastalRock,
  T.basalt,
  T.snow,
  T.coastalRock,
  T.coastalRock,
  T.basalt,
  T.desertSand,
  T.forestFloor,
  T.pineFloor,
  T.ash,
];

/** Per-face lightness jitter (02 §3: ±3.5%). */
export const FACE_JITTER = 0.035;
/** Deterministic vertex jitter in metres (03 §5). */
export const VERTEX_JITTER = 0.08;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Player-facing material names (index = id). */
export const TERRAIN_NAMES: readonly string[] = [
  '',
  'Turf',
  'Moor turf',
  'Dirt',
  'Sand',
  'Mud',
  'Rock',
  'Basalt',
  'Snow',
  'Copper ore',
  'Iron ore',
  'Black iron ore',
  'Desert sand',
  'Forest soil',
  'Pine soil',
  'Ash',
];

/** Biomes (M5). Stored per column sample as Uint8. */
export const Biome = {
  Grassland: 0,
  Moor: 1,
  Marsh: 2,
  AncientForest: 3,
  Desert: 4,
  PineHighland: 5,
  Blight: 6,
  Alpine: 7,
  /** Forest pass (2026-12-11): the green, living wood. AncientForest is the deep, dark one. */
  Forest: 8,
} as const;
export type BiomeId = (typeof Biome)[keyof typeof Biome];
export const BIOME_NAMES: readonly string[] = [
  'Grassland',
  'Moor',
  'Marsh',
  'Ancient forest',
  'Desert',
  'Pine highland',
  'Blighted land',
  'Alpine',
  'Forest',
];
