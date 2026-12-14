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
  /** Coast pass (2026-12-11): what the sea and people left on the shore. */
  Wreck: 8,
  Jetty: 9,
  Flotsam: 10,
  BlackRock: 11,
  TidePool: 12,
  /** A ship aground, with a hold to search. Rare. */
  Hulk: 13,
  /** Forest pass (2026-12-11): the green wood, the ancient wood, and what people left in them. */
  Beech: 14,
  Birch: 15,
  Giant: 16,
  /** An ancient tree with things hung in it. */
  CharmTree: 17,
  Log: 18,
  Stump: 19,
  MossBoulder: 20,
  Bramble: 21,
  Camp: 22,
  FireRing: 23,
  Hide: 24,
  Snare: 25,
  Waymarker: 26,
  /** Signs of people long before: studied, not gathered. */
  StandingStone: 27,
  /** No longer placed: paintings are in caves now (user, 2026-12-11). The id is kept. */
  PaintedRock: 28,
  ForestPool: 29,
  /** Marsh pass (2026-12-11). */
  ReedBed: 30,
  DrownedTree: 31,
  Willow: 32,
  PeatCutting: 33,
  Boardwalk: 34,
  StiltHut: 35,
  EelTrap: 36,
  Punt: 37,
  MarkerPole: 38,
  Offering: 39,
  /** Blight pass (2026-12-11). */
  PaleGrowth: 40,
  Pod: 41,
  VeinedTree: 42,
  Tendril: 43,
  Farmhouse: 44,
  Cart: 45,
  Carcass: 46,
  Fence: 47,
  /** Where a blight spreads from. One to a blight, at its deepest. */
  Heart: 48,
} as const;
export const PROP_TYPES = 49;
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
  { radius: 0, height: 0 }, // wreck (its own timbers are solid: see render/propSolids.ts)
  { radius: 0, height: 0 }, // jetty (likewise: you walk the planks that are left)
  { radius: 0.45, height: 0.7 }, // flotsam
  { radius: 1.0, height: 1.5 }, // black rock
  { radius: 0, height: 0 }, // tide pool
  { radius: 0, height: 0 }, // hulk (stood on and walked into: see render/propSolids.ts)
  { radius: 0.42, height: 9 }, // beech
  { radius: 0.2, height: 8 }, // birch
  { radius: 1.5, height: 26 }, // giant
  { radius: 0.85, height: 12 }, // charm tree
  { radius: 0, height: 0 }, // log (stepped over)
  { radius: 0.4, height: 0.7 }, // stump
  { radius: 1.25, height: 1.7 }, // moss boulder
  { radius: 0, height: 0 }, // bramble
  { radius: 0, height: 0 }, // camp
  { radius: 0, height: 0 }, // fire ring
  { radius: 0, height: 0 }, // hide
  { radius: 0, height: 0 }, // snare
  { radius: 0.3, height: 1.1 }, // waymarker
  { radius: 0.5, height: 3 }, // standing stone
  { radius: 1.2, height: 1.9 }, // painted rock
  { radius: 0, height: 0 }, // forest pool
  { radius: 0, height: 0 }, // reed bed (pushed through)
  { radius: 0.25, height: 5 }, // drowned tree
  { radius: 0.35, height: 6 }, // willow
  { radius: 0, height: 0 }, // peat cutting
  { radius: 0, height: 0 }, // boardwalk (walked on: propSolids)
  { radius: 0, height: 0 }, // stilt hut (likewise)
  { radius: 0, height: 0 }, // eel trap
  { radius: 0, height: 0 }, // punt
  { radius: 0.12, height: 3 }, // marker pole
  { radius: 0, height: 0 }, // offering
  { radius: 0, height: 0 }, // pale growth
  { radius: 0, height: 0 }, // pod
  { radius: 0.3, height: 5 }, // veined tree
  { radius: 0.5, height: 8 }, // tendril
  { radius: 0, height: 0 }, // farmhouse (walls are solid: propSolids)
  { radius: 0, height: 0 }, // cart
  { radius: 0, height: 0 }, // carcass
  { radius: 0, height: 0 }, // fence
  { radius: 2.2, height: 5 }, // heart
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
  Kelp: 8,
  Pebbles: 9,
  Marram: 10,
  Fern: 11,
  /** Good to eat. */
  Mushroom: 12,
  /** Not good to eat. */
  PaleCap: 13,
  LeafLitter: 14,
} as const;
export const GRASS_TINTS = 15;

const TAG = {
  prop: 0xb1,
  grass: 0xb2,
  patch: 0xb3,
  glade: 0xb4,
  field: 0xb5,
  village: 0xb6,
  heart: 0xb7,
} as const;
/** Flowers grow in patches this wide (m). */
const PATCH = 8;
/** Props are tried on a 4 m grid, grass on a 1 m grid (jittered). */
const PROP_CELL = 4;
/** Continentalness below this is the sea's own shore (matches the sand rule in density.ts). */
const SHORE = 0.06;
/** Chance that a 4 m cell of flat shoal holds a ship aground. */
const HULK_CHANCE = 0.003;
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
  // Deep, dark and old: giants over a floor of logs, moss and boulders.
  [Biome.AncientForest]: {
    p: 0.38,
    mix: [
      [PropType.Ancient, 33],
      [PropType.Giant, 14],
      [PropType.Log, 12],
      [PropType.MossBoulder, 9],
      [PropType.Oak, 8],
      [PropType.Stump, 6],
      [PropType.Bramble, 6],
      [PropType.Dead, 6],
      [PropType.Rock, 3],
      [PropType.CharmTree, 3],
    ],
    grass: 0.22,
    tint: 1,
  },
  // Green and alive (user): broadleaf wood with birch, bramble and fallen timber.
  [Biome.Forest]: {
    p: 0.36,
    mix: [
      [PropType.Beech, 30],
      [PropType.Oak, 22],
      [PropType.Birch, 20],
      [PropType.Bramble, 9],
      [PropType.Log, 6],
      [PropType.Bush, 4],
      [PropType.Stump, 4],
      [PropType.MossBoulder, 3],
      [PropType.Dead, 2],
    ],
    grass: 0.8,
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

/**
 * A smooth 0..1 value that changes over `size` metres: random numbers on a square lattice,
 * blended between. Pure in (seed, x, z), so patches run unbroken across column borders. Used
 * for woodland glades and boulder fields.
 */
export function patch(seed: number, x: number, z: number, size: number, tag: number): number {
  const fx = x / size;
  const fz = z / size;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const sm = (t: number) => t * t * (3 - 2 * t);
  const tx = sm(fx - ix);
  const tz = sm(fz - iz);
  const v = (a: number, b: number) => h01(seed, a, b, tag, 0);
  const a = v(ix, iz) * (1 - tx) + v(ix + 1, iz) * tx;
  const b = v(ix, iz + 1) * (1 - tx) + v(ix + 1, iz + 1) * tx;
  return a * (1 - tz) + b * tz;
}
/** Above these, a spot in the woods is open glade, or strewn with boulders. */
export const GLADE = 0.7;
const BOULDERS = 0.72;

/** Is this spot in the woods an open glade? (The game lets more light in there.) */
export function isGlade(seed: number, x: number, z: number): boolean {
  return patch(seed, x, z, 46, TAG.glade) > GLADE;
}

/**
 * What stands at one spot in the woods (forest pass), or -1 for nothing. `roll` and `pick` are
 * the cell's own random numbers (0..1); the rest say what kind of ground it is.
 */
function woodland(
  ancient: boolean,
  roll: number,
  pick: number,
  rare: number,
  glade: number,
  boulders: number,
  track: number,
  crag: number,
  hollow: number,
  slope: number,
): number {
  // The old track is kept clear; a stone marks its edge now and then.
  if (track > 0.12) return track < 0.45 && rare < 0.03 ? PropType.Waymarker : -1;
  // Standing water in the bottom of a hollow.
  if (hollow > 0.75 && slope < 0.3) return roll < 0.3 ? PropType.ForestPool : -1;
  // Crags are strewn with mossed boulders.
  if (crag > 0.5 && roll < 0.1) return PropType.MossBoulder;
  if (glade > GLADE) {
    // Open ground: the heart of a glade is where a stone was raised or a fire kept.
    if (glade > GLADE + 0.14 && slope < 0.3) {
      if (rare < 0.012) return PropType.StandingStone;
      if (rare < 0.03) return PropType.FireRing;
      if (rare < 0.04) return PropType.Camp;
    }
    return roll < 0.03 ? (pick < 0.6 ? PropType.Bramble : PropType.Stump) : -1;
  }
  // Traces of people under the trees, thinly.
  if (slope < 0.35) {
    if (rare < 0.0016) return PropType.Camp;
    if (rare < 0.0032) return PropType.Hide;
    if (rare < 0.0062) return PropType.Snare;
    if (rare < 0.0074) return PropType.FireRing;
    if (rare < 0.0082) return PropType.StandingStone;
  }
  if (boulders > BOULDERS && roll < 0.5) return pick < 0.8 ? PropType.MossBoulder : PropType.Rock;
  return ancient ? -2 : -3;
}

/**
 * What stands at one spot in a marsh (marsh pass), or -1. The ground's height says what kind
 * of spot it is: open water, the wet margin, or firm ground.
 */
function marshland(h: number, slope: number, roll: number, pick: number): number {
  if (h < -2.8 || slope > 0.6) return -1;
  if (h < -0.2) {
    // Afloat: these ride the water whatever lies under it.
    if (roll < 0.012) return PropType.Punt;
    if (roll < 0.03) return PropType.EelTrap;
    // Things given to the water lie out in the pools.
    if (roll < 0.045 && h < -0.7) return PropType.Offering;
    // Standing in the water: piles and roots need the bed within reach.
    if (h < -1.5) return -1;
    if (roll < 0.057) return PropType.StiltHut;
    if (roll < 0.085) return PropType.Boardwalk;
    if (roll < 0.14) return PropType.DrownedTree;
    if (roll < 0.42 && h > -0.8) return PropType.ReedBed;
    return -1;
  }
  if (h < 0.9) {
    // The wet margin.
    if (roll < 0.012) return PropType.PeatCutting;
    if (roll < 0.045) return pick < 0.5 ? PropType.DrownedTree : PropType.Dead;
    if (roll < 0.4) return PropType.ReedBed;
    return -1;
  }
  // Firm ground and causeways.
  if (roll < 0.035 && h > 1.1) return PropType.MarkerPole;
  if (roll < 0.14) return PropType.Willow;
  if (roll < 0.2) return PropType.Bush;
  if (roll < 0.21) return PropType.PeatCutting;
  return -1;
}

/** Above this, a spot in the blight is part of an abandoned farm or village. */
const VILLAGE = 0.74;

/**
 * What stands at one spot in the blight (blight pass), or -1. `deep` is 0 at its edge and 1 in
 * its heart: growth thickens inward, and what people built is found in the outer part.
 */
function blightland(
  deep: number,
  slope: number,
  roll: number,
  pick: number,
  village: number,
): number {
  if (slope < 0.3 && deep < 0.75) {
    const v = village > VILLAGE;
    if (roll < (v ? 0.022 : 0.0012)) return PropType.Farmhouse;
    if (roll < (v ? 0.036 : 0.0032)) return PropType.Cart;
    if (roll < (v ? 0.06 : 0.0072)) return PropType.Carcass;
    if (roll < (v ? 0.13 : 0.0112)) return PropType.Fence;
  }
  // The growth, counted from the far end of the roll so it is independent of the farms.
  const g = 1 - roll;
  if (deep > 0.55 && g < 0.012 + 0.06 * (deep - 0.55)) return PropType.Tendril;
  if (g < 0.03 + 0.2 * deep) return pick < 0.14 + 0.1 * deep ? PropType.Pod : PropType.PaleGrowth;
  if (g < 0.1 + 0.2 * deep) return pick < 0.75 ? PropType.VeinedTree : PropType.Dead;
  if (g < 0.115 + 0.2 * deep) return PropType.Rock;
  return -1;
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
      const here = col.biome[s]!;
      if (here === Biome.Marsh || here === Biome.Blight) {
        // These two place by their own rules (water in the one, depth in the other).
        const pick = h01(seed, gx, gz, TAG.prop, 3);
        let t: number;
        if (here === Biome.Marsh) t = marshland(h, slope, roll, pick);
        else {
          if (h < 0.6) continue;
          // One heart to each 160 m cell of deep blight, at a spot of the cell's own.
          const HC = 160;
          const hx = Math.floor((wx + lx) / HC);
          const hz = Math.floor((wz + lz) / HC);
          const tx = (hx + 0.2 + 0.6 * h01(seed, hx, hz, TAG.heart, 0)) * HC;
          const tz = (hz + 0.2 + 0.6 * h01(seed, hx, hz, TAG.heart, 1)) * HC;
          const mine = Math.floor(tx / PROP_CELL) === gx && Math.floor(tz / PROP_CELL) === gz;
          t =
            mine && col.crag[s]! > 0.5 && slope < 0.5
              ? PropType.Heart
              : blightland(
                  col.crag[s]!,
                  slope,
                  roll,
                  pick,
                  patch(seed, wx + lx, wz + lz, 90, TAG.village),
                );
        }
        if (t < 0) continue;
        const size = h01(seed, gx, gz, TAG.prop, 5);
        const yaw = h01(seed, gx, gz, TAG.prop, 4) * Math.PI * 2;
        // Things built on the water stand to the water's level, not the bed's.
        const afloat =
          t === PropType.Boardwalk ||
          t === PropType.StiltHut ||
          t === PropType.Punt ||
          t === PropType.EelTrap;
        const fixed =
          afloat ||
          t === PropType.Farmhouse ||
          t === PropType.Cart ||
          t === PropType.Fence ||
          t === PropType.Heart ||
          t === PropType.PeatCutting ||
          t === PropType.Offering;
        props.push(
          lx,
          afloat ? 0 : heightAt(col, lx, lz) - 0.25,
          lz,
          // Buildings and fences sit square to each other.
          t === PropType.Farmhouse || t === PropType.Fence
            ? Math.floor(yaw / (Math.PI / 2)) * (Math.PI / 2)
            : yaw,
          fixed ? 1 : 0.8 + 0.55 * size,
          t,
        );
        continue;
      }
      let type = -1;
      let ordinary = true;
      // Which way the ground falls: a jetty runs out that way, towards the sea.
      let seaward = 0;
      const salt = col.continentalness[s]! < SHORE;
      if (h < 0.4) {
        if (!salt || h < -1.6 || slope > 1.3) continue;
        // Once in a long way: a ship aground on a flat shoal.
        if (h > -1.3 && slope < 0.3 && h01(seed, gx, gz, TAG.prop, 6) < HULK_CHANCE)
          type = PropType.Hulk;
        // Skerries: black rock standing in the shallows of the sea.
        else if (roll < 0.045) type = PropType.BlackRock;
        else continue;
      } else if (h < 2.4) {
        if (!salt) {
          // An inland bank: the odd bit of driftwood, as before.
          if (slope < 0.5 && roll < 0.05) type = roll < 0.036 ? PropType.Driftwood : PropType.Rock;
        } else if (slope < 0.5) {
          // The strand: things the tide brought, and things people left.
          if (roll < 0.11) {
            const pick = h01(seed, gx, gz, TAG.prop, 3);
            if (pick < 0.3) type = PropType.Driftwood;
            else if (pick < 0.55) type = PropType.BlackRock;
            else if (pick < 0.74) type = PropType.Flotsam;
            else if (pick < 0.88) type = h < 1.4 ? PropType.TidePool : PropType.Driftwood;
            else if (pick < 0.95) type = PropType.Wreck;
            else if (h > 0.7 && h < 1.7) {
              // The fall of the beach over a few metres, not the bump underfoot.
              const i = Math.round(lx) + PAD_LO;
              const k = Math.round(lz) + PAD_LO;
              const d = Math.min(4, i, k, N - 1 - i, N - 1 - k);
              const gxh = col.height[s + d]! - col.height[s - d]!;
              const gzh = col.height[s + d * N]! - col.height[s - d * N]!;
              const fall = Math.hypot(gxh, gzh);
              if (d > 0 && fall > 0.25 * d) {
                // And it must still be going down further out, where the deck ends.
                const oi = Math.round(i - (gxh / fall) * 8);
                const ok = Math.round(k - (gzh / fall) * 8);
                const inside = oi >= 0 && ok >= 0 && oi < N && ok < N;
                if (!inside || col.height[oi + ok * N]! < h - 0.8) {
                  type = PropType.Jetty;
                  seaward = Math.atan2(-gxh, -gzh);
                }
              }
            }
          }
        } else if (slope < 1.3 && roll < 0.14) type = PropType.BlackRock;
      } else if (slope > 0.75) {
        if (salt && h < 7) {
          if (slope < 1.3 && roll < 0.1) type = PropType.BlackRock;
        } else if (slope < 1.3 && roll < 0.04) type = PropType.Rock;
      } else {
        const biome = col.biome[s]!;
        const wood = biome === Biome.Forest || biome === Biome.AncientForest;
        if (wood) {
          type = woodland(
            biome === Biome.AncientForest,
            roll,
            h01(seed, gx, gz, TAG.prop, 3),
            h01(seed, gx, gz, TAG.prop, 6),
            patch(seed, wx + lx, wz + lz, 46, TAG.glade),
            patch(seed, wx + lx, wz + lz, 34, TAG.field),
            col.track[s]!,
            col.crag[s]!,
            col.hollow[s]!,
            slope,
          );
        }
        const t = TABLE[biome];
        // -2 and -3 mean "ordinary woodland": fall through to the biome's own mix of trees.
        if (type < -1) type = -1;
        else if (wood) ordinary = false;
        if (ordinary && t && roll < t.p) {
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
      if (type === PropType.Jetty) {
        // Built to the sea's level, not the sand's, and always the same size.
        props.push(lx, 0, lz, seaward, 1, type);
        continue;
      }
      if (type === PropType.Hulk) {
        props.push(
          lx,
          heightAt(col, lx, lz),
          lz,
          h01(seed, gx, gz, TAG.prop, 4) * Math.PI * 2,
          1,
          type,
        );
        continue;
      }
      const size = h01(seed, gx, gz, TAG.prop, 5);
      if (type === PropType.Giant || type === PropType.MossBoulder || type >= PropType.Camp) {
        // Giants and boulders vary a good deal; things people made, and pools, hardly at all.
        const k =
          type === PropType.Giant
            ? 0.85 + 0.5 * size
            : type === PropType.MossBoulder
              ? 0.8 + 1.1 * size * size
              : 0.92 + 0.16 * size;
        const sink = type === PropType.ForestPool ? 0.32 : 0.25;
        props.push(
          lx,
          heightAt(col, lx, lz) - sink,
          lz,
          h01(seed, gx, gz, TAG.prop, 4) * Math.PI * 2,
          k,
          type,
        );
        continue;
      }
      props.push(
        lx,
        heightAt(col, lx, lz) - 0.25,
        lz,
        h01(seed, gx, gz, TAG.prop, 4) * Math.PI * 2,
        // Wrecks run from a ship's boat to a small fishing smack; pools vary little.
        type === PropType.Wreck
          ? 1.2 + 0.4 * size
          : type === PropType.TidePool
            ? 0.9 + 0.25 * size
            : 0.78 + 0.6 * size,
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
      const salt = col.continentalness[s]! < SHORE;
      const yaw = h01(seed, gx, gz, TAG.grass, 3) * Math.PI * 2;
      const size = 0.7 + 0.7 * h01(seed, gx, gz, TAG.grass, 4);
      const small = h01(seed, gx, gz, TAG.grass, 5);
      // Fresh water within a metre: reeds crowd the bank (and dot the marsh).
      // Open water: the surface stands above the ground there.
      const wet = (i: number) => (col.water[i] ?? NO_WATER) > (col.height[i] ?? 0);
      const bank = wet(s - 1) || wet(s + 1) || wet(s - N) || wet(s + N);
      let kind = -1;
      if (h < 2.4) {
        // The strand line: shells, kelp and pebbles (thickest low down where the tide turns).
        if (small < 0.014) kind = GroundCover.Shells;
        else if (bank && h > 0.8 && small < 0.5) kind = GroundCover.Reeds;
        else if (salt && small < 0.04) kind = GroundCover.Shells;
        else if (salt && small < (h < 1.3 ? 0.1 : 0.055)) kind = GroundCover.Kelp;
        else if (salt && small < (h < 1.3 ? 0.24 : 0.14)) kind = GroundCover.Pebbles;
      } else if (salt && h < 5 && !bank && biome !== Biome.Desert && small < 0.42) {
        // Dune grass along the back of the beach.
        kind = GroundCover.Marram;
      } else if (bank ? small < 0.6 : biome === Biome.Marsh && small < 0.07) {
        kind = GroundCover.Reeds;
      } else if (
        (biome === Biome.Grassland ||
          biome === Biome.Moor ||
          biome === Biome.AncientForest ||
          biome === Biome.Forest) &&
        small < 0.3 &&
        h01(seed, Math.floor((wx + lx) / PATCH), Math.floor((wz + lz) / PATCH), TAG.patch, 0) <
          (biome === Biome.Moor ? 0.3 : 0.16)
      ) {
        kind = biome === Biome.Moor ? GroundCover.Heather : GroundCover.Flowers;
      }
      if (kind < 0 && biome === Biome.Marsh && h > 0.3) {
        // Rank growth on everything above the water.
        const u = h01(seed, gx, gz, TAG.grass, 6);
        if (u < 0.16) kind = GroundCover.Reeds;
        else if (u < 0.21) kind = GroundCover.Flowers;
        else if (u < 0.8) kind = 1;
      }
      if (kind < 0 && (biome === Biome.Forest || biome === Biome.AncientForest)) {
        if (col.track[s]! > 0.2) continue;
        const old = biome === Biome.AncientForest;
        const u = h01(seed, gx, gz, TAG.grass, 6);
        const open = patch(seed, wx + lx, wz + lz, 46, TAG.glade) > GLADE;
        if (!open) {
          if (u < (old ? 0.2 : 0.12)) kind = GroundCover.Fern;
          else if (u < (old ? 0.33 : 0.18)) kind = GroundCover.LeafLitter;
          else if (u < (old ? 0.352 : 0.191)) kind = GroundCover.Mushroom;
          else if (u < (old ? 0.366 : 0.196)) kind = GroundCover.PaleCap;
        }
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
