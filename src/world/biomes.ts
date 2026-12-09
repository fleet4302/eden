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
  stacks: { wavelength: 58, minHeight: 10, maxHeight: 36 },
  overhang: { wavelengthXZ: 19, wavelengthY: 13, amplitude: 6 },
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
