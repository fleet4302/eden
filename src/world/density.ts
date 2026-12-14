import { hash32 } from '../core/hash';
import { Biome, TerrainMat, type BiomeId, type TerrainMatId } from '../data/terrain';
import { BEACH_SPLINE, CLIFF_SPLINE, GEN, MOUNTAIN_SPLINE, SNOW_LINE, STEEP_SLOPE } from './biomes';
import { CHUNK_SIZE, PAD_LO, SAMPLES } from './coords';
import { Simplex, smoothstep, spline } from './noise';
import { CaveNet, caveOpen, type CaveSeg } from './caves';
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
  /** Sea-arch strength 0..1: how much of a waterline tunnel is cut here. */
  arch: Float32Array;
  /** Old cart track through the woods, 0..1 (1 on its middle line). */
  track: Float32Array;
  /** Woodland crag and hollow strength, 0..1 (what stands on or in them is placed by these). */
  crag: Float32Array;
  hollow: Float32Array;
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
  /** Cave tubes that reach into this column (null for nearly every column), and their span. */
  caves: CaveSeg[] | null;
  caveMinY: number;
  caveMaxY: number;
  hMin: number;
  hMax: number;
  maskMax: number;
  archMax: number;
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
  arch: 18,
  ravine: 19,
  crag: 20,
  hollow: 21,
  track: 22,
  pool: 23,
  channel: 24,
  sink: 25,
  causeway: 26,
  vein: 27,
} as const;

/**
 * Pure, deterministic world generator: every value is a function of (seed, x, y, z) only,
 * so any worker can generate any chunk (and its padding) with no neighbour data.
 */
/** Continentalness above which warm wet lowland is marsh, not shore. */
const MARSH_INLAND = 0.045;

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
  private readonly nArch: Simplex;
  private readonly nRavine: Simplex;
  private readonly nCrag: Simplex;
  private readonly nHollow: Simplex;
  private readonly nTrack: Simplex;
  private readonly nPool: Simplex;
  private readonly nChannel: Simplex;
  private readonly nSink: Simplex;
  private readonly nCauseway: Simplex;
  private readonly nVein: Simplex;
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
  readonly caves: CaveNet;
  /** Separate scratch for the cave finder's ground lookups. */
  private readonly caveClimate = blankClimate();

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
    this.nArch = s(FIELD2.arch);
    this.nRavine = s(FIELD2.ravine);
    this.nCrag = s(FIELD2.crag);
    this.nHollow = s(FIELD2.hollow);
    this.nTrack = s(FIELD2.track);
    this.nPool = s(FIELD2.pool);
    this.nChannel = s(FIELD2.channel);
    this.nSink = s(FIELD2.sink);
    this.nCauseway = s(FIELD2.causeway);
    this.nVein = s(FIELD2.vein);
    this.rivers = new RiverNet(seed, (x, z) => this.baseClimate(x, z, this.riverClimate).height);
    // Caves are found on the finished ground (rivers and all); they never change its height.
    const at = (x: number, z: number): Climate => {
      const c = this.sampleClimate(x, z);
      Object.assign(this.caveClimate, c);
      return this.caveClimate;
    };
    this.caves = new CaveNet(seed, {
      height: (x, z) => at(x, z).height,
      wet: (x, z) => at(x, z).water !== NO_WATER,
      land: (x, z) => this.continentalness(x, z) > 0.012,
      chance: (x, z) => {
        const c = at(x, z);
        const b = WorldGen.biome(c.temperature, c.humidity, c.height, c.blight, c.continentalness);
        // The woods and the high ground are cave country; marsh and dead land hardly at all.
        return b === Biome.Forest || b === Biome.AncientForest
          ? 1
          : b === Biome.PineHighland || b === Biome.Alpine || b === Biome.Moor
            ? 0.6
            : b === Biome.Marsh || b === Biome.Blight
              ? 0.25
              : 0.45;
      },
    });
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
    return smoothstep(GEN.stacks.lo, GEN.stacks.hi, n) * zone;
  }

  /**
   * How much of a sea arch or cave is cut at this point (0..1): only along the coast, only where
   * enough rock stands above the waterline to tunnel through.
   */
  private archAmount(x: number, z: number, c: number, h: number, slope: number): number {
    const a = GEN.arches;
    // Tall rock, or the steep flank of it: never a gentle beach or the open sea bed.
    const rock = Math.max(
      smoothstep(a.rock[0], a.rock[1], h),
      h > a.floor ? smoothstep(a.steep[0], a.steep[1], slope) : 0,
    );
    if (rock <= 0) return 0;
    const zone = smoothstep(-0.13, -0.07, c) * (1 - smoothstep(0.02, 0.05, c));
    if (zone <= 0) return 0;
    // Two families of lines (the same noise read far apart), so stacks are crossed more often.
    const n = Math.min(
      Math.abs(this.nArch.noise2(x / a.wavelength, z / a.wavelength)),
      Math.abs(this.nArch.noise2(z / a.wavelength + 311.7, x / a.wavelength - 173.3)),
    );
    if (n >= a.width) return 0;
    return Math.fround((1 - n / a.width) * zone * rock);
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

    // Woodland country (forest pass): ravines, crags and hollows, only where it is wooded,
    // well inland and below the pine line.
    const humid = this.nHumid.fbm2(x / GEN.humidity.wavelength, z / GEN.humidity.wavelength, 3);
    const W = GEN.woods;
    const wooded =
      smoothstep(W.humid[0], W.humid[1], humid) * smoothstep(0.07, 0.14, c) * (h < 44 ? 1 : 0);
    if (wooded > 0) {
      const rn = Math.abs(this.nRavine.noise2(x / W.ravine.wavelength, z / W.ravine.wavelength));
      if (rn < W.ravine.width) {
        const k = 1 - rn / W.ravine.width;
        // Never cut down to the sea: the floor of a ravine stays a few metres up.
        h -= wooded * k * k * (3 - 2 * k) * W.ravine.depth * smoothstep(5, 11, h);
      }
      const crag = smoothstep(
        W.crag.lo,
        W.crag.hi,
        this.nCrag.noise2(x / W.crag.wavelength, z / W.crag.wavelength),
      );
      if (crag > 0)
        h += wooded * crag * (W.crag.height[0] + (W.crag.height[1] - W.crag.height[0]) * crag);
      const hollow = smoothstep(
        W.hollow.lo,
        W.hollow.hi,
        this.nHollow.noise2(x / W.hollow.wavelength, z / W.hollow.wavelength),
      );
      if (hollow > 0) h -= wooded * hollow * W.hollow.depth * smoothstep(3, 6, h);
    }

    // Marsh: warm wet lowland becomes flat, wet country with real water in it.
    const temp = this.nTemp.fbm2(x / GEN.temperature.wavelength, z / GEN.temperature.wavelength, 3);
    const M = GEN.marsh;
    const marsh =
      smoothstep(M.temp[0], M.temp[1], temp) *
      smoothstep(M.humid[0], M.humid[1], humid) *
      smoothstep(0.03, 0.08, c) *
      (1 - smoothstep(M.low, M.high, h));
    if (marsh > 0) {
      let m = M.level + 0.45 * this.nDetail.noise2(x / 6.5, z / 6.5);
      const pool = smoothstep(
        M.pool.lo,
        M.pool.hi,
        this.nPool.noise2(x / M.pool.wavelength, z / M.pool.wavelength),
      );
      m -= pool * M.pool.depth;
      const cn = Math.abs(this.nChannel.noise2(x / M.channel.wavelength, z / M.channel.wavelength));
      if (cn < M.channel.width) {
        const k = 1 - cn / M.channel.width;
        m = Math.min(m, M.level - k * k * (3 - 2 * k) * M.channel.depth);
      }
      // A sinkhole: only inside a pool, narrow, and far deeper than the water round it looks.
      if (pool > 0.6) {
        const sk = this.nSink.noise2(x / M.sink.wavelength, z / M.sink.wavelength);
        if (sk > M.sink.lo) m -= smoothstep(M.sink.lo, M.sink.lo + 0.1, sk) * M.sink.depth;
      }
      // Firm ground: causeways wind through the wet, standing clear of it.
      const wn = Math.abs(
        this.nCauseway.noise2(x / M.causeway.wavelength, z / M.causeway.wavelength),
      );
      if (wn < M.causeway.width) {
        const k = 1 - wn / M.causeway.width;
        m = Math.max(m, m + (M.causeway.height - m) * Math.min(1, k * 2.2));
      }
      h += (m - h) * marsh;
    }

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
    out.temperature = temp;
    out.humidity = humid;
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
    const here = this.sampleClimate(x, z);
    const h = Math.fround(here.height);
    const c = Math.fround(here.continentalness);
    const hx0 = Math.fround(this.height(x - 1, z));
    const hx1 = Math.fround(this.height(x + 1, z));
    const hz0 = Math.fround(this.height(x, z - 1));
    const hz1 = Math.fround(this.height(x, z + 1));
    const slope = Math.fround(Math.hypot(hx1 - hx0, hz1 - hz0) * 0.5);
    // A marsh has no cliffs: its sinkholes are steep, and must stay holes.
    const marsh =
      WorldGen.biome(here.temperature, here.humidity, here.height, here.blight, c) === Biome.Marsh;
    const mask = marsh ? 0 : Math.fround(WorldGen.overhangMask(slope, h));
    const arch = this.archAmount(x, z, c, h, slope);
    const caves = this.caves.near(x - 1, z - 1, x + 1, z + 1);
    return this.densityAt(h, mask, arch, WorldGen.segsOf(caves), x, y, z);
  }

  /** All the tubes of some caves as one list (null when there are none). */
  private static segsOf(sites: readonly { segs: CaveSeg[] }[]): CaveSeg[] | null {
    if (sites.length === 0) return null;
    return sites.length === 1 ? sites[0]!.segs : sites.flatMap((c) => c.segs);
  }

  private densityAt(
    h: number,
    mask: number,
    arch: number,
    caves: CaveSeg[] | null,
    x: number,
    y: number,
    z: number,
  ): number {
    let d = y - h;
    if (mask > 0 && Math.abs(d) < DENSITY_CLAMP + GEN.overhang.amplitude) {
      d += this.overhang(x, y, z) * GEN.overhang.amplitude * mask;
    }
    if (arch > 0) {
      // A tunnel at the waterline: open between its floor and a roof that rises with strength.
      const a = GEN.arches;
      const roof = a.floor + (a.roof - a.floor) * arch * (2 - arch);
      const open = Math.min(roof - y, y - a.floor);
      if (open > d) d = open;
    }
    if (caves) {
      // A cave: open wherever a tube is, with walls roughened by a small noise.
      let o = caveOpen(caves, x, y, z, 0);
      if (o > -1.5) {
        o = caveOpen(caves, x, y, z, this.nOverhang.noise3(x / 3.3, y / 3.3, z / 3.3));
        if (o > d) d = o;
      }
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
      col.arch[c]!,
      col.caves,
      col.cx * CHUNK_SIZE - PAD_LO + i,
      y,
      col.cz * CHUNK_SIZE - PAD_LO + k,
    );
  }

  /**
   * Which biome a point is (M5). Temperature and humidity vary over a few kilometres, so a
   * small island is usually one biome and a large one has several.
   */
  static biome(temp: number, humid: number, height: number, blight: number, cont = 1): BiomeId {
    if (height > SNOW_LINE - 14) return Biome.Alpine;
    if (blight > GEN.blight.threshold) return Biome.Blight;
    if (height > 46) return Biome.PineHighland;
    if (humid < -0.16 && temp > 0.02) return Biome.Desert;
    // Marsh is land (a little way in from the sea's edge): the same climate offshore is just sea.
    if (temp > GEN.marsh.temp[1] && humid > GEN.marsh.humid[1] && height < 4 && cont > MARSH_INLAND)
      return Biome.Marsh;
    if (humid > GEN.woods.ancient) return Biome.AncientForest;
    if (humid > GEN.woods.forest) return Biome.Forest;
    if (humid < -0.08) return Biome.Moor;
    return Biome.Grassland;
  }

  /** Biome at any point (probes, tests, the debug panel). */
  biomeAt(x: number, z: number): BiomeId {
    const c = this.sampleClimate(x, z);
    return WorldGen.biome(c.temperature, c.humidity, c.height, c.blight, c.continentalness);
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
      arch: new Float32Array(N2),
      track: new Float32Array(N2),
      crag: new Float32Array(N2),
      hollow: new Float32Array(N2),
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
      caves: null,
      caveMinY: 0,
      caveMaxY: 0,
      hMin: Infinity,
      hMax: -Infinity,
      maskMax: 0,
      archMax: 0,
    };
    // Caves first: finding them looks the ground up, which uses the same scratch as below.
    const sites = this.caves.near(x0, z0, x0 + N - 1, z0 + N - 1);
    if (sites.length > 0) {
      col.caves = WorldGen.segsOf(sites);
      col.caveMinY = Math.min(...sites.map((c) => c.minY));
      col.caveMaxY = Math.max(...sites.map((c) => c.maxY));
    }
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
          col.biome[k] = WorldGen.biome(
            cl.temperature,
            cl.humidity,
            cl.height,
            cl.blight,
            cl.continentalness,
          );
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
        // A marsh has no cliffs: its sinkholes are steep, and must stay holes.
        const mask =
          col.biome[k] === Biome.Marsh ? 0 : Math.fround(WorldGen.overhangMask(slope, h));
        col.height[k] = h;
        col.slope[k] = slope;
        col.mask[k] = mask;
        if (h < col.hMin) col.hMin = h;
        if (h > col.hMax) col.hMax = h;
        if (mask > col.maskMax) col.maskMax = mask;
        const arch = this.archAmount(x0 + i, z0 + j, col.continentalness[k]!, h, slope);
        col.arch[k] = arch;
        if (arch > col.archMax) col.archMax = arch;
        const biome = col.biome[k]!;
        if ((biome === Biome.Forest || biome === Biome.AncientForest) && slope < 0.55 && h > 2.6) {
          const T = GEN.woods.track;
          const tn = Math.abs(this.nTrack.noise2((x0 + i) / T.wavelength, (z0 + j) / T.wavelength));
          if (tn < T.width) col.track[k] = 1 - tn / T.width;
        }
        if (biome === Biome.Blight) {
          // Blight borrows two of the woodland fields (it is never woodland): `crag` holds how
          // deep in the blight this is (0 at its edge, 1 in its heart), `track` its pale veins.
          const B = GEN.blightLook;
          const cl = this.sampleClimate(x0 + i, z0 + j);
          const deep = Math.min(1, Math.max(0, (cl.blight - GEN.blight.threshold) / B.deep));
          col.crag[k] = deep;
          const vn = Math.abs(
            this.nVein.noise2((x0 + i) / B.vein.wavelength, (z0 + j) / B.vein.wavelength),
          );
          const width = B.vein.width * (0.35 + 0.9 * deep);
          if (vn < width) col.track[k] = 1 - vn / width;
        }
        if (biome === Biome.Forest || biome === Biome.AncientForest) {
          const W = GEN.woods;
          col.crag[k] = smoothstep(
            W.crag.lo,
            W.crag.hi,
            this.nCrag.noise2((x0 + i) / W.crag.wavelength, (z0 + j) / W.crag.wavelength),
          );
          col.hollow[k] = smoothstep(
            W.hollow.lo,
            W.hollow.hi,
            this.nHollow.noise2((x0 + i) / W.hollow.wavelength, (z0 + j) / W.hollow.wavelength),
          );
        }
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
    if (col.caves && yHi >= col.caveMinY - 1 && yLo <= col.caveMaxY + 1) return 'mixed';
    // A sea arch can hollow out rock that the height range alone would call solid.
    if (col.archMax > 0 && yHi >= GEN.arches.floor - 1 && yLo <= GEN.arches.roof + 1)
      return 'mixed';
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
        const arch = col.arch[c]!;
        const x = x0 + i;
        const z = z0 + k;
        let o = i + k * N2;
        for (let j = 0; j < N; j++, o += N) {
          const d = this.densityAt(h, mask, arch, col.caves, x, y0 + j, z);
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
    if (col.height[c]! < -0.6) {
      if (depth > 2) return TerrainMat.Rock;
      // The bed of a marsh pool is mud; the sea's is sand.
      return col.biome[c] === Biome.Marsh ? TerrainMat.Mud : TerrainMat.Sand;
    }
    if (h + n * 7 > SNOW_LINE) return TerrainMat.Snow;
    const temp = col.temperature[c]! + n * 0.04;
    const humid = col.humidity[c]! + n * 0.05;
    const marsh =
      temp > GEN.marsh.temp[1] && humid > GEN.marsh.humid[1] && h < 2.6 && cont > MARSH_INLAND;
    if (depth > 1.2) return marsh ? TerrainMat.Mud : TerrainMat.Dirt;
    if (marsh) return TerrainMat.Mud;
    const biome = col.biome[c]!;
    if (biome === Biome.Desert) return TerrainMat.DesertSand;
    if (h < 3.4 && cont < 0.06) return TerrainMat.Sand;
    if (biome === Biome.Blight) return TerrainMat.Ash;
    // An old cart track through the woods is beaten earth.
    if (col.track[c]! + n * 0.12 > 0.42) return TerrainMat.Dirt;
    if (biome === Biome.AncientForest) return TerrainMat.ForestFloor;
    if (biome === Biome.PineHighland) return TerrainMat.PineFloor;
    if (humid < -0.08 && h < 70) return TerrainMat.MoorGrass;
    return TerrainMat.Grass;
  }
}

/** Tag used when hashing per-face colour jitter, so it never collides with vertex jitter. */
export const HASH_TAG = { vertex: 0x56, face: 0xfa } as const;
