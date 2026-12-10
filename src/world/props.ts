import { hash32 } from '../core/hash';
import { Biome } from '../data/terrain';
import { CHUNK_SIZE, PAD_LO, SAMPLES } from './coords';
import type { ColumnData } from './density';
import { NO_WATER } from './rivers';

/** Plants and rocks scattered over the land (M5). Built in code in render/props.ts. */
export const PropType = {
  Oak: 0,
  Ancient: 1,
  Pine: 2,
  Dead: 3,
  Bush: 4,
  Rock: 5,
  Thorn: 6,
  Driftwood: 7,
} as const;
export const PROP_TYPES = 8;
/**
 * How wide (m, at scale 1) and tall each prop is to walk into. Radius 0 = walk straight through
 * (bushes, scrub, driftwood).
 */
export const PROP_SOLID: readonly { radius: number; height: number }[] = [
  { radius: 0.3, height: 6 }, // oak
  { radius: 0.85, height: 12 }, // ancient
  { radius: 0.24, height: 8 }, // pine
  { radius: 0.22, height: 5 }, // dead
  { radius: 0, height: 0 }, // bush
  { radius: 0.8, height: 0.85 }, // rock
  { radius: 0, height: 0 }, // thorn
  { radius: 0, height: 0 }, // driftwood
];
/** Floats per prop: x, y, z (x/z local to the column, y world), yaw, scale, type. */
export const PROP_STRIDE = 6;
/**
 * Floats per grass tuft: x, y, z, yaw, scale, kind. Kinds 0–3 are grass (turf, green, dry, ash);
 * the rest are the other small ground cover drawn the same way, near the camera only.
 */
export const GRASS_STRIDE = 6;
export const GroundCover = {
  Flowers: 4,
  Reeds: 5,
  Shells: 6,
  Heather: 7,
} as const;
export const GRASS_TINTS = 8;

const TAG = { prop: 0xb1, grass: 0xb2, patch: 0xb3 } as const;
/** Flowers grow in patches this wide (m). */
const PATCH = 8;
/** Props are tried on a 4 m grid, grass on a 1 m grid (jittered). */
const PROP_CELL = 4;
const GRASS_CELL = 1.0;

/** Per biome: chance a prop cell is used, and cumulative weights by type [type, weight]. */
const TABLE: Record<number, { p: number; mix: [number, number][]; grass: number; tint: number }> = {
  [Biome.Grassland]: {
    p: 0.05,
    mix: [
      [PropType.Oak, 43],
      [PropType.Bush, 28],
      [PropType.Rock, 15],
      [PropType.Dead, 14],
    ],
    grass: 0.85,
    tint: 0,
  },
  [Biome.Moor]: {
    p: 0.035,
    mix: [
      [PropType.Rock, 50],
      [PropType.Bush, 35],
      [PropType.Dead, 15],
    ],
    grass: 0.55,
    tint: 2,
  },
  [Biome.Marsh]: {
    p: 0.09,
    mix: [
      [PropType.Dead, 50],
      [PropType.Bush, 40],
      [PropType.Oak, 10],
    ],
    grass: 0.7,
    tint: 1,
  },
  [Biome.AncientForest]: {
    p: 0.42,
    mix: [
      [PropType.Oak, 35],
      [PropType.Ancient, 31],
      [PropType.Bush, 20],
      [PropType.Dead, 9],
      [PropType.Rock, 5],
    ],
    grass: 0.4,
    tint: 1,
  },
  [Biome.Desert]: {
    p: 0.03,
    mix: [
      [PropType.Thorn, 60],
      [PropType.Rock, 35],
      [PropType.Dead, 5],
    ],
    grass: 0.04,
    tint: 2,
  },
  [Biome.PineHighland]: {
    p: 0.3,
    mix: [
      [PropType.Pine, 70],
      [PropType.Rock, 15],
      [PropType.Dead, 10],
      [PropType.Bush, 5],
    ],
    grass: 0.22,
    tint: 1,
  },
  [Biome.Blight]: {
    p: 0.07,
    mix: [
      [PropType.Dead, 75],
      [PropType.Rock, 25],
    ],
    grass: 0.12,
    tint: 3,
  },
  [Biome.Alpine]: { p: 0.03, mix: [[PropType.Rock, 100]], grass: 0, tint: 2 },
};

export interface ColumnProps {
  props: Float32Array;
  grass: Float32Array;
}

function h01(seed: number, a: number, b: number, tag: number, i: number): number {
  return hash32(seed, a, b, tag, i) / 4294967296;
}

/** Ground height at a point inside the column, blended from the four samples around it. */
function heightAt(col: ColumnData, lx: number, lz: number): number {
  const fx = lx + PAD_LO;
  const fz = lz + PAD_LO;
  const i = Math.floor(fx);
  const k = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - k;
  const N = SAMPLES;
  const h = col.height;
  const a = h[i + k * N]! * (1 - tx) + h[i + 1 + k * N]! * tx;
  const b = h[i + (k + 1) * N]! * (1 - tx) + h[i + 1 + (k + 1) * N]! * tx;
  return a * (1 - tz) + b * tz;
}

/**
 * Where plants, rocks and grass stand in one column. Pure in (seed, column): the same seed
 * always grows the same world, and nothing is ever placed in water or on steep ground.
 */
export function placeProps(seed: number, col: ColumnData): ColumnProps {
  const props: number[] = [];
  const grass: number[] = [];
  const N = SAMPLES;
  const wx = col.cx * CHUNK_SIZE;
  const wz = col.cz * CHUNK_SIZE;

  const cells = CHUNK_SIZE / PROP_CELL;
  for (let cz = 0; cz < cells; cz++)
    for (let cx = 0; cx < cells; cx++) {
      const gx = wx / PROP_CELL + cx;
      const gz = wz / PROP_CELL + cz;
      const lx = (cx + 0.1 + 0.8 * h01(seed, gx, gz, TAG.prop, 0)) * PROP_CELL;
      const lz = (cz + 0.1 + 0.8 * h01(seed, gx, gz, TAG.prop, 1)) * PROP_CELL;
      const s = Math.round(lx) + PAD_LO + (Math.round(lz) + PAD_LO) * N;
      if (col.water[s] !== NO_WATER) continue;
      const h = col.height[s]!;
      const slope = col.slope[s]!;
      const roll = h01(seed, gx, gz, TAG.prop, 2);
      let type = -1;
      if (h < 0.4) continue;
      if (h < 2.4) {
        // The strand line: driftwood, the odd rock.
        if (slope < 0.5 && roll < 0.05) type = roll < 0.036 ? PropType.Driftwood : PropType.Rock;
      } else if (slope > 0.75) {
        if (slope < 1.3 && roll < 0.04) type = PropType.Rock;
      } else {
        const t = TABLE[col.biome[s]!];
        if (t && roll < t.p) {
          let pick = h01(seed, gx, gz, TAG.prop, 3) * 100;
          for (const [ty, w] of t.mix) {
            if (pick < w) {
              type = ty;
              break;
            }
            pick -= w;
          }
        }
      }
      if (type < 0) continue;
      props.push(
        lx,
        heightAt(col, lx, lz) - 0.25,
        lz,
        h01(seed, gx, gz, TAG.prop, 4) * Math.PI * 2,
        0.78 + 0.6 * h01(seed, gx, gz, TAG.prop, 5),
        type,
      );
    }

  const gcells = Math.floor(CHUNK_SIZE / GRASS_CELL);
  for (let cz = 0; cz < gcells; cz++)
    for (let cx = 0; cx < gcells; cx++) {
      const gx = col.cx * gcells + cx;
      const gz = col.cz * gcells + cz;
      const lx = (cx + h01(seed, gx, gz, TAG.grass, 0)) * GRASS_CELL;
      const lz = (cz + h01(seed, gx, gz, TAG.grass, 1)) * GRASS_CELL;
      const s = Math.round(lx) + PAD_LO + (Math.round(lz) + PAD_LO) * N;
      if (col.water[s] !== NO_WATER) continue;
      const h = col.height[s]!;
      if (h < 0.4 || col.slope[s]! > 0.6) continue;
      const biome = col.biome[s]!;
      const yaw = h01(seed, gx, gz, TAG.grass, 3) * Math.PI * 2;
      const size = 0.7 + 0.7 * h01(seed, gx, gz, TAG.grass, 4);
      const small = h01(seed, gx, gz, TAG.grass, 5);
      // Fresh water within a metre: reeds crowd the bank (and dot the marsh).
      // Open water: the surface stands above the ground there.
      const wet = (i: number) => (col.water[i] ?? NO_WATER) > (col.height[i] ?? 0);
      const bank = wet(s - 1) || wet(s + 1) || wet(s - N) || wet(s + N);
      let kind = -1;
      if (h < 2.4) {
        // The strand line: shells and scraps of kelp.
        if (small < 0.014) kind = GroundCover.Shells;
        else if (bank && h > 0.8 && small < 0.5) kind = GroundCover.Reeds;
      } else if (bank ? small < 0.6 : biome === Biome.Marsh && small < 0.07) {
        kind = GroundCover.Reeds;
      } else if (
        (biome === Biome.Grassland || biome === Biome.Moor || biome === Biome.AncientForest) &&
        small < 0.3 &&
        h01(seed, Math.floor((wx + lx) / PATCH), Math.floor((wz + lz) / PATCH), TAG.patch, 0) <
          (biome === Biome.Moor ? 0.3 : 0.16)
      ) {
        kind = biome === Biome.Moor ? GroundCover.Heather : GroundCover.Flowers;
      }
      if (kind < 0) {
        if (h < 2.6) continue;
        const t = TABLE[biome];
        if (!t || h01(seed, gx, gz, TAG.grass, 2) >= t.grass) continue;
        kind = t.tint;
      }
      grass.push(lx, heightAt(col, lx, lz) - 0.06, lz, yaw, size, kind);
    }
  return { props: new Float32Array(props), grass: new Float32Array(grass) };
}
