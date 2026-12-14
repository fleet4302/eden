import type { SplineTable } from './noise';

/**
 * Worldgen tuning tables (04 §1–3). Everything a designer would tweak lives here.
 * Wavelengths are in metres.
 */
export const GEN = {
  /**
   * Islands (user, 2026-12-09: smaller land, wide seas). Land is where a warped fBm rises above
   * `threshold`, so the world is open sea dotted with islands mostly 400 m to 1.5 km across.
   * `mainland` lowers the threshold over rare large areas, which gives the few big land masses
   * (room for mountains, long rivers and deep forest).
   */
  continent: { wavelength: 1700, octaves: 4, gain: 1.35, threshold: 0.3 },
  mainland: { wavelength: 7000, lo: 0.22, hi: 0.62, boost: 0.5, gain: 1.3 },
  islands: { wavelength: 420, amount: 0.05 },
  warp: { wavelength: 1100, strength: 230 },
  erosion: { wavelength: 3500, octaves: 4, gain: 2.0 },
  ridges: { wavelength: 800, octaves: 3 },
  temperature: { wavelength: 3000, octaves: 3 },
  humidity: { wavelength: 2500, octaves: 3 },
  cliffiness: { wavelength: 1300 },
  hills: { wavelength: 320, amplitude: 7 },
  detail: { wavelength: 42, octaves: 3, amplitude: 3 },
  mountains: { amplitude: 128, sharpness: 1.7 },
  /** Sea stacks (coast pass: more of them, taller; `lo`/`hi` are the noise band that makes one). */
  stacks: { wavelength: 58, minHeight: 9, maxHeight: 44, lo: 0.36, hi: 0.54 },
  /**
   * Sea arches and caves (coast pass): tunnels at the waterline through stacks and cliff feet,
   * following the zero lines of a slow noise. `width` is the half-band of that noise (wider =
   * wider tunnel), `floor`/`roof` the height range carved (m), `rock` how much ground must stand
   * above for a tunnel to be cut at all, and `steep` the slope that counts as the flank of such
   * rock (so the tunnel's mouths are cut open too, while a gentle beach is never trenched).
   */
  arches: {
    wavelength: 120,
    width: 0.14,
    floor: -3.5,
    roof: 8.5,
    rock: [5, 10],
    steep: [0.6, 1.1],
  },
  overhang: { wavelengthXZ: 19, wavelengthY: 13, amplitude: 6 },
  /**
   * Woodland shapes (forest pass, 2026-12-11), all in metres. Ravines are cut along the zero
   * lines of a slow noise (`width` is the half-band, as for arches), crags are thrown up where
   * another noise peaks, hollows are scooped where a third does, and old cart tracks follow the
   * zero lines of a fourth. `humid` is the humidity over which land counts as wooded for these.
   */
  woods: {
    humid: [0.0, 0.08],
    /** Humidity above which the forest is the ancient one. */
    ancient: 0.2,
    forest: 0.03,
    ravine: { wavelength: 230, width: 0.045, depth: 8 },
    crag: { wavelength: 85, lo: 0.5, hi: 0.72, height: [4, 12] },
    hollow: { wavelength: 60, lo: 0.45, hi: 0.68, depth: 2.4 },
    track: { wavelength: 150, width: 0.028 },
  },
  /**
   * Marsh (marsh pass, 2026-12-11): warm, wet, low land is pressed nearly flat just above the
   * water table (which is the sea's level), then pools and winding channels are sunk below it
   * so they fill, a few narrow sinkholes are dropped deep inside pools, and firm causeways are
   * raised along the zero lines of a noise. All in metres.
   */
  marsh: {
    /**
     * Warmth and wetness: the land starts to sink at the first value and is wholly marsh (and
     * counts as the marsh biome) from the second.
     */
    // A narrow band: pools must not lie far outside what counts as marsh.
    temp: [0.045, 0.06],
    humid: [0.105, 0.12],
    /** Land above `high` is not marsh at all; below `low` it is wholly marsh. */
    low: 8,
    high: 15,
    level: 0.55,
    pool: { wavelength: 38, lo: -0.15, hi: 0.2, depth: 2.3 },
    channel: { wavelength: 125, width: 0.06, depth: 2.6 },
    sink: { wavelength: 9, lo: 0.5, depth: 4.5 },
    causeway: { wavelength: 78, width: 0.055, height: 1.35 },
  },
  /**
   * Blight (blight pass): how far past the threshold the blight field must be for the land to
   * count as its heart (`deep`), and the pale veins that run over its ground.
   */
  blightLook: { deep: 0.2, vein: { wavelength: 27, width: 0.07 } },
  /** Dead land: a slow field; above the threshold nothing lives. */
  blight: { wavelength: 2600, threshold: 0.34 },
  /** Lowest terrain height; keeps the sea floor inside the vertical chunk range. */
  floor: -60,
} as const;

/** continentalness → base height for gentle (beach) coasts. */
export const BEACH_SPLINE: SplineTable = [
  [-1.0, -46],
  [-0.45, -40],
  [-0.2, -27],
  [-0.08, -12],
  [-0.025, -3.5],
  [0.0, 0],
  [0.03, 2.2],
  [0.1, 6],
  [0.3, 14],
  [1.0, 22],
];

/** continentalness → base height where the coast is a cliff. */
export const CLIFF_SPLINE: SplineTable = [
  [-1.0, -46],
  [-0.45, -40],
  [-0.2, -27],
  [-0.06, -13],
  [-0.008, -6],
  [0.004, 2],
  [0.016, 17],
  [0.06, 23],
  [0.3, 27],
  [1.0, 30],
];

/** erosion → mountain amount (low erosion = jagged highlands, high = flat moor). */
export const MOUNTAIN_SPLINE: SplineTable = [
  [-1.0, 1],
  [-0.6, 1],
  [-0.38, 0.55],
  [-0.2, 0.12],
  [-0.05, 0],
  [1.0, 0],
];

export const SNOW_LINE = 120;
/** tan(40°): steeper than this is always rock/basalt (04 §3). */
export const STEEP_SLOPE = 0.84;
