import { hash32 } from '../core/hash';
import { Biome, TerrainMat, type BiomeId, type TerrainMatId } from '../data/terrain';
import { BEACH_SPLINE, CLIFF_SPLINE, GEN, MOUNTAIN_SPLINE, SNOW_LINE, STEEP_SLOPE } from './biomes';
import { CHUNK_SIZE, PAD_LO, SAMPLES } from './coords';
import { Simplex, smoothstep, spline } from './noise';
import { NO_WATER, RiverNet, type RiverSample } from './rivers';

/** Density is clamped to ±this (metres) for storage/quantisation (04 §2). */
export const DENSITY_CLAMP = 8;

const N = SAMPLES;
const N2 = N * N;
/** Height grid has one extra sample on each side for slope (central differences). */
const HN = N + 2;

export type ChunkFill = 'empty' | 'solid' | 'mixed';

/** 2D climate values at one point. */
export interface Climate {
  continentalness: number;
  erosion: number;
  ridges: number;
  temperature: number;
  humidity: number;
  /** 0..1 how cliff-like the nearby coast is. */
  cliffiness: number;
  height: number;
  /** Blight field, -1..1; high values are dead land. */
  blight: number;
  /** Inland water surface height (river or lake), or NO_WATER. */
  water: number;
  /** Flow velocity of that water (m/s). */
  flowX: number;
  flowZ: number;
  /** That water never runs dry (a river, or a lake a stream runs through). */
  waterEndless: boolean;
}

function blankClimate(): Climate {
  return {
    continentalness: 0,
    erosion: 0,
    ridges: 0,
    temperature: 0,
    humidity: 0,
    cliffiness: 0,
    height: 0,
    blight: 0,
    water: NO_WATER,
    flowX: 0,
    flowZ: 0,
    waterEndless: false,
  };
}

/** Cached 2D fields for one chunk column footprint (34×34 samples, index = x + 34·z). */
export interface ColumnData {
  cx: number;
  cz: number;
  height: Float32Array;
  slope: Float32Array;
  /** Overhang strength 0..1 (cliffs and sea stacks only). */
  mask: Float32Array;
  continentalness: Float32Array;
  temperature: Float32Array;
  humidity: Float32Array;
  /** Noise in -1..1 that breaks up material borders so they follow a natural line. */
  border: Float32Array;
  /** Biome id per sample (data/terrain.ts Biome). */
  biome: Uint8Array;
  /** Inland water surface height per sample (NO_WATER where dry), and its flow (m/s). */
  water: Float32Array;
  flowX: Float32Array;
  flowZ: Float32Array;
  /** 1 where the inland water never runs dry. */
  endless: Uint8Array;
  /** True when any sample of the column has inland water. */
  hasWater: boolean;
  hMin: number;
  hMax: number;
  maskMax: number;
}

const FIELD = {
  continent: 1,
  warpX: 2,
  warpZ: 3,
  erosion: 4,
  ridges: 5,
  temp: 6,
  humid: 7,
} as const;
const FIELD2 = {
  cliff: 8,
  hills: 9,
  detail: 10,
  stacks: 11,
  stackH: 12,
  overhang: 13,
  openSea: 14,
  islands: 15,
  border: 16,
  blight: 17,
} as const;

/**
 * Pure, deterministic world generator: every value is a function of (seed, x, y, z) only,
 * so any worker can generate any chunk (and its padding) with no neighbour data.
 */
export class WorldGen {
  private readonly nContinent: Simplex;
  private readonly nWarpX: Simplex;
  private readonly nWarpZ: Simplex;
  private readonly nErosion: Simplex;
  private readonly nRidges: Simplex;
  private readonly nTemp: Simplex;
  private readonly nHumid: Simplex;
  private readonly nCliff: Simplex;
  private readonly nHills: Simplex;
  private readonly nDetail: Simplex;
  private readonly nStacks: Simplex;
  private readonly nStackH: Simplex;
  private readonly nOverhang: Simplex;
  private readonly nOpenSea: Simplex;
  private readonly nIslands: Simplex;
  private readonly nBorder: Simplex;
  private readonly nBlight: Simplex;
  private readonly heightScratch = new Float32Array(HN * HN);
  private readonly climate = blankClimate();
  /** Separate scratch for the river system's own ground lookups. */
  private readonly riverClimate = blankClimate();
  private readonly riverSample: RiverSample = {
    delta: 0,
    water: NO_WATER,
    flowX: 0,
    flowZ: 0,
    endless: false,
  };
  readonly rivers: RiverNet;

  constructor(readonly seed: number) {
    const s = (id: number) => new Simplex(hash32(seed, id));
    this.nContinent = s(FIELD.continent);
    this.nWarpX = s(FIELD.warpX);
    this.nWarpZ = s(FIELD.warpZ);
    this.nErosion = s(FIELD.erosion);
    this.nRidges = s(FIELD.ridges);
    this.nTemp = s(FIELD.temp);
    this.nHumid = s(FIELD.humid);
    this.nCliff = s(FIELD2.cliff);
    this.nHills = s(FIELD2.hills);
    this.nDetail = s(FIELD2.detail);
    this.nStacks = s(FIELD2.stacks);
    this.nStackH = s(FIELD2.stackH);
    this.nOverhang = s(FIELD2.overhang);
    this.nOpenSea = s(FIELD2.openSea);
    this.nIslands = s(FIELD2.islands);
    this.nBorder = s(FIELD2.border);
    this.nBlight = s(FIELD2.blight);
    this.rivers = new RiverNet(seed, (x, z) => this.baseClimate(x, z, this.riverClimate).height);
  }

  /** < 0 ocean, > 0 land. Domain-warped fBm (04 §1). */
  continentalness(x: number, z: number): number {
    const w = GEN.warp;
    const wx = x + w.strength * this.nWarpX.fbm2(x / w.wavelength, z / w.wavelength, 2);
    const wz = z + w.strength * this.nWarpZ.fbm2(x / w.wavelength, z / w.wavelength, 2);
    const c = GEN.continent;
    const n = this.nContinent.fbm2(wx / c.wavelength, wz / c.wavelength, c.octaves);
    const m = GEN.mainland;
    const big = smoothstep(m.lo, m.hi, this.nOpenSea.noise2(x / m.wavelength, z / m.wavelength));
    const isl = GEN.islands;
    const v =
      (n - c.threshold + m.boost * big) * c.gain * (1 + m.gain * big) +
      isl.amount * this.nIslands.fbm2(x / isl.wavelength, z / isl.wavelength, 3);
    return Math.max(-1, Math.min(1, v));
  }

  /** How much of a sea-stack pillar stands at this point (0..1). */
  private stackAmount(x: number, z: number, c: number): number {
    const zone = smoothstep(-0.12, -0.05, c) * (1 - smoothstep(-0.02, -0.004, c));
    if (zone <= 0) return 0;
    const wl = GEN.stacks.wavelength;
    const n = this.nStacks.noise2(x / wl, z / wl);
    return smoothstep(0.5, 0.66, n) * zone;
  }

  /** All 2D fields at a point. Returns a shared object: copy what you need. */
  sampleClimate(x: number, z: number): Climate {
    const out = this.baseClimate(x, z, this.climate);
    // Rivers and lakes carve their channels and valleys into the generated ground.
    const r = this.riverSample;
    this.rivers.sample(x, z, out.height, r);
    out.height = Math.max(GEN.floor, out.height + r.delta);
    out.water = r.water;
    out.flowX = r.flowX;
    out.flowZ = r.flowZ;
    out.waterEndless = r.endless;
    return out;
  }

  /** The generated fields before rivers and lakes are carved in. */
  private baseClimate(x: number, z: number, out: Climate): Climate {
    const c = this.continentalness(x, z);
    const e =
      this.nErosion.fbm2(x / GEN.erosion.wavelength, z / GEN.erosion.wavelength, 4) *
      GEN.erosion.gain;
    const r = this.nRidges.ridged2(x / GEN.ridges.wavelength, z / GEN.ridges.wavelength, 3);
    const cliff = smoothstep(
      -0.15,
      0.2,
      this.nCliff.noise2(x / GEN.cliffiness.wavelength, z / GEN.cliffiness.wavelength),
    );

    const beach = spline(BEACH_SPLINE, c);
    let h = beach + (spline(CLIFF_SPLINE, c) - beach) * cliff;

    const inland = smoothstep(0.05, 0.3, c);
    if (inland > 0) {
      const mount = spline(MOUNTAIN_SPLINE, e);
      const m = GEN.mountains;
      h += mount * inland * Math.pow(r, m.sharpness) * m.amplitude;
      h +=
        inland *
        GEN.hills.amplitude *
        this.nHills.fbm2(x / GEN.hills.wavelength, z / GEN.hills.wavelength, 2);
    }
    // Deep trenches: inverted ridges far out at sea.
    const deep = smoothstep(-0.5, -0.8, c);
    if (deep > 0) h -= deep * r * r * 22;

    const d = GEN.detail;
    h += d.amplitude * this.nDetail.fbm2(x / d.wavelength, z / d.wavelength, d.octaves);

    const stack = this.stackAmount(x, z, c);
    if (stack > 0) {
      const t = 0.5 + 0.5 * this.nStackH.noise2(x / 170, z / 170);
      const top = GEN.stacks.minHeight + (GEN.stacks.maxHeight - GEN.stacks.minHeight) * t;
      h += stack * (top - Math.min(h, 0));
    }

    out.continentalness = c;
    out.erosion = e;
    out.ridges = r;
    out.cliffiness = cliff;
    out.temperature = this.nTemp.fbm2(
      x / GEN.temperature.wavelength,
      z / GEN.temperature.wavelength,
      3,
    );
    out.humidity = this.nHumid.fbm2(x / GEN.humidity.wavelength, z / GEN.humidity.wavelength, 3);
    out.blight = this.nBlight.fbm2(x / GEN.blight.wavelength, z / GEN.blight.wavelength, 2);
    out.height = Math.max(GEN.floor, h);
    return out;
  }

  height(x: number, z: number): number {
    return this.sampleClimate(x, z).height;
  }

  /** Overhang strength from terrain slope and height (cliffs near the coast only). */
  private static overhangMask(slope: number, h: number): number {
    return smoothstep(0.75, 1.5, slope) * smoothstep(-34, -14, h) * (1 - smoothstep(48, 90, h));
  }

  private overhang(x: number, y: number, z: number): number {
    const o = GEN.overhang;
    return this.nOverhang.noise3(x / o.wavelengthXZ, y / o.wavelengthY, z / o.wavelengthXZ);
  }

  /** Reference density at any point: negative = solid. Matches fillDensity exactly on integers. */
  density(x: number, y: number, z: number): number {
    const h = Math.fround(this.height(x, z));
    const hx0 = Math.fround(this.height(x - 1, z));
    const hx1 = Math.fround(this.height(x + 1, z));
    const hz0 = Math.fround(this.height(x, z - 1));
    const hz1 = Math.fround(this.height(x, z + 1));
    const slope = Math.fround(Math.hypot(hx1 - hx0, hz1 - hz0) * 0.5);
    const mask = Math.fround(WorldGen.overhangMask(slope, h));
    return this.densityAt(h, mask, x, y, z);
  }

  private densityAt(h: number, mask: number, x: number, y: number, z: number): number {
    let d = y - h;
    if (mask > 0 && Math.abs(d) < DENSITY_CLAMP + GEN.overhang.amplitude) {
      d += this.overhang(x, y, z) * GEN.overhang.amplitude * mask;
    }
    return d < -DENSITY_CLAMP ? -DENSITY_CLAMP : d > DENSITY_CLAMP ? DENSITY_CLAMP : d;
  }

  /**
   * Generated density at padded column sample (i, k) and world height y. Same value as
   * fillDensity writes, for callers that need single samples (terrain edits on the main thread).
   */
  columnDensity(col: ColumnData, i: number, k: number, y: number): number {
    const c = i + k * N;
    return this.densityAt(
      col.height[c]!,
      col.mask[c]!,
      col.cx * CHUNK_SIZE - PAD_LO + i,
      y,
      col.cz * CHUNK_SIZE - PAD_LO + k,
    );
  }

  /**
   * Which biome a point is (M5). Temperature and humidity vary over a few kilometres, so a
   * small island is usually one biome and a large one has several.
   */
  static biome(temp: number, humid: number, height: number, blight: number): BiomeId {
    if (height > SNOW_LINE - 14) return Biome.Alpine;
    if (blight > GEN.blight.threshold) return Biome.Blight;
    if (height > 46) return Biome.PineHighland;
    if (humid < -0.16 && temp > 0.02) return Biome.Desert;
    if (temp > 0.1 && humid > 0.15 && height < 4) return Biome.Marsh;
    if (humid > 0.1) return Biome.AncientForest;
    if (humid < -0.08) return Biome.Moor;
    return Biome.Grassland;
  }

  /** Biome at any point (probes, tests, the debug panel). */
  biomeAt(x: number, z: number): BiomeId {
    const c = this.sampleClimate(x, z);
    return WorldGen.biome(c.temperature, c.humidity, c.height, c.blight);
  }

  /** Compute the 2D fields for a chunk column once; reused by every chunk in that column. */
  sampleColumn(cx: number, cz: number): ColumnData {
    const x0 = cx * CHUNK_SIZE - PAD_LO;
    const z0 = cz * CHUNK_SIZE - PAD_LO;
    const col: ColumnData = {
      cx,
      cz,
      height: new Float32Array(N2),
      slope: new Float32Array(N2),
      mask: new Float32Array(N2),
      continentalness: new Float32Array(N2),
      temperature: new Float32Array(N2),
      humidity: new Float32Array(N2),
      border: new Float32Array(N2),
      biome: new Uint8Array(N2),
      water: new Float32Array(N2),
      flowX: new Float32Array(N2),
      flowZ: new Float32Array(N2),
      endless: new Uint8Array(N2),
      hasWater: false,
      hMin: Infinity,
      hMax: -Infinity,
      maskMax: 0,
    };
    const hs = this.heightScratch;
    for (let j = 0; j < HN; j++) {
      for (let i = 0; i < HN; i++) {
        const cl = this.sampleClimate(x0 + i - 1, z0 + j - 1);
        hs[i + j * HN] = cl.height;
        if (i > 0 && j > 0 && i <= N && j <= N) {
          const k = i - 1 + (j - 1) * N;
          col.continentalness[k] = cl.continentalness;
          col.temperature[k] = cl.temperature;
          col.humidity[k] = cl.humidity;
          col.biome[k] = WorldGen.biome(cl.temperature, cl.humidity, cl.height, cl.blight);
          col.water[k] = cl.water;
          col.flowX[k] = cl.flowX;
          col.flowZ[k] = cl.flowZ;
          col.endless[k] = cl.waterEndless ? 1 : 0;
          if (cl.water !== NO_WATER) col.hasWater = true;
          const bx = x0 + i - 1;
          const bz = z0 + j - 1;
          col.border[k] =
            0.65 * this.nBorder.noise2(bx / 11, bz / 11) +
            0.35 * this.nBorder.noise2(bx / 3.7, bz / 3.7);
        }
      }
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = i + j * N;
        const p = i + 1 + (j + 1) * HN;
        const h = hs[p]!;
        const slope = Math.fround(
          Math.hypot(hs[p + 1]! - hs[p - 1]!, hs[p + HN]! - hs[p - HN]!) * 0.5,
        );
        const mask = Math.fround(WorldGen.overhangMask(slope, h));
        col.height[k] = h;
        col.slope[k] = slope;
        col.mask[k] = mask;
        if (h < col.hMin) col.hMin = h;
        if (h > col.hMax) col.hMax = h;
        if (mask > col.maskMax) col.maskMax = mask;
      }
    }
    return col;
  }

  /** Can chunk cy of this column contain any surface? Cheap test from the column's height range. */
  classify(col: ColumnData, cy: number): ChunkFill {
    const margin = col.maskMax > 0 ? GEN.overhang.amplitude : 0;
    const yLo = cy * CHUNK_SIZE - PAD_LO;
    const yHi = yLo + N - 1;
    if (yLo > col.hMax + margin) return 'empty';
    if (yHi < col.hMin - margin) return 'solid';
    return 'mixed';
  }

  /**
   * Fill a 34³ padded density buffer (index = x + 34·(y + 34·z)) for chunk (col.cx, cy, col.cz).
   * Returns whether the field actually crosses zero.
   */
  fillDensity(col: ColumnData, cy: number, out: Float32Array): ChunkFill {
    const x0 = col.cx * CHUNK_SIZE - PAD_LO;
    const y0 = cy * CHUNK_SIZE - PAD_LO;
    const z0 = col.cz * CHUNK_SIZE - PAD_LO;
    let anySolid = false;
    let anyAir = false;
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < N; i++) {
        const c = i + k * N;
        const h = col.height[c]!;
        const mask = col.mask[c]!;
        const x = x0 + i;
        const z = z0 + k;
        let o = i + k * N2;
        for (let j = 0; j < N; j++, o += N) {
          const d = this.densityAt(h, mask, x, y0 + j, z);
          out[o] = d;
          if (d < 0) anySolid = true;
          else anyAir = true;
        }
      }
    }
    return anySolid && anyAir ? 'mixed' : anySolid ? 'solid' : 'empty';
  }

  /** Material of the solid voxel at column sample index c (x + 34·z) and world height y. */
  material(col: ColumnData, c: number, y: number): TerrainMatId {
    // Every threshold is nudged by the border noise, so materials meet along a broken,
    // natural-looking line instead of following slope or height contours exactly.
    const n = col.border[c]!;
    const h = col.height[c]! + n * 1.4;
    const slope = col.slope[c]! + n * 0.3;
    const cont = col.continentalness[c]!;
    const depth = col.height[c]! - y;
    if (slope > STEEP_SLOPE || col.mask[c]! + n * 0.2 > 0.35 || depth < -1) {
      return cont < 0.12 || h < -45 ? TerrainMat.Basalt : TerrainMat.Rock;
    }
    if (depth > 4) return TerrainMat.Rock;
    if (h < -52) return TerrainMat.Basalt;
    // River and lake beds: shingle, or mud in warm wet country.
    if (col.water[c]! > col.height[c]!) {
      if (depth > 1.5) return TerrainMat.Rock;
      return col.temperature[c]! > 0.1 && col.humidity[c]! > 0.15
        ? TerrainMat.Mud
        : TerrainMat.Sand;
    }
    if (col.height[c]! < -0.6) return depth > 2 ? TerrainMat.Rock : TerrainMat.Sand;
    if (h + n * 7 > SNOW_LINE) return TerrainMat.Snow;
    const temp = col.temperature[c]! + n * 0.04;
    const humid = col.humidity[c]! + n * 0.05;
    const marsh = temp > 0.1 && humid > 0.15 && h < 2.6;
    if (depth > 1.2) return marsh ? TerrainMat.Mud : TerrainMat.Dirt;
    if (marsh) return TerrainMat.Mud;
    const biome = col.biome[c]!;
    if (biome === Biome.Desert) return TerrainMat.DesertSand;
    if (h < 3.4 && cont < 0.06) return TerrainMat.Sand;
    if (biome === Biome.Blight) return TerrainMat.Ash;
    if (biome === Biome.AncientForest) return TerrainMat.ForestFloor;
    if (biome === Biome.PineHighland) return TerrainMat.PineFloor;
    if (humid < -0.08 && h < 70) return TerrainMat.MoorGrass;
    return TerrainMat.Grass;
  }
}

/** Tag used when hashing per-face colour jitter, so it never collides with vertex jitter. */
export const HASH_TAG = { vertex: 0x56, face: 0xfa } as const;
