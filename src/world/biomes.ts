import type { SplineTable } from './noise';

/**
 * Worldgen tuning tables (04 §1–3). Everything a designer would tweak lives here.
 * Wavelengths are in metres.
 */
export const GEN = {
  /**
   * Continents are the blobs of a warped fBm; seas are the bands where it is near zero, so land
   * masses are separated by winding channels. `openSea` widens the band over large areas.
   */
  continent: { wavelength: 9000, octaves: 5, gain: 3.2, channel: 0.085, round: 0.02 },
  openSea: { wavelength: 16000, extra: 0.2 },
  islands: { wavelength: 2200, amount: 0.07 },
  warp: { wavelength: 2600, strength: 700 },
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
