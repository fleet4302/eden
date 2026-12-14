/** The arithmetic of the sound mix, kept apart from Web Audio so it can be tested. */

/** A different take from last time, so repeats never machine-gun. */
export function pickTake(takes: number, last: number, rand: () => number = Math.random): number {
  if (takes <= 1) return 0;
  const i = Math.floor(rand() * (takes - 1));
  return i >= last && last >= 0 ? i + 1 : i;
}

/** A slider position 0..1 to loudness: squared, so the bottom half of the slider is usable. */
export function loudness(slider: number): number {
  const v = Math.min(1, Math.max(0, slider));
  return v * v;
}

/** Metres between footfalls at a given speed (longer strides when running). */
export function stride(speed: number): number {
  return speed > 5.5 ? 2.5 : 1.9;
}

export interface BedInput {
  /** 1 at noon, 0 in full night. */
  daylight: number;
  /** Metres above the sea. */
  altitude: number;
  /** Metres to the nearest open sea, sideways. */
  seaDistance: number;
  /** Nothing lives here to sing (desert, bare rock, snow). */
  barren: boolean;
  underwater: boolean;
}
export interface BedLevels {
  wind: number;
  sea: number;
  night: number;
  /** Rain on everything (M14). */
  rain?: number;
}

/** How loud each ambience bed should be (0..1) where the listener stands. */
export function bedLevels(i: BedInput): BedLevels {
  if (i.underwater) return { wind: 0, sea: 0.25, night: 0 };
  const high = Math.min(1, Math.max(0, i.altitude / 90));
  const dark = 1 - Math.min(1, Math.max(0, i.daylight));
  const sea = Math.min(1, Math.max(0, 1 - i.seaDistance / 140));
  return {
    // Always a little air; more up high and at night.
    wind: 0.22 + 0.5 * high + 0.12 * dark,
    sea: sea * sea * (1 - 0.6 * high),
    night: i.barren ? 0 : dark * dark * (1 - 0.7 * high) * (1 - 0.5 * sea),
  };
}

/** The sea's swell: a slow rise and a quicker fall, 0..1, about every seven seconds. */
export function swell(t: number): number {
  const p = (t / 7.3) % 1;
  const up = p < 0.62 ? p / 0.62 : 1 - (p - 0.62) / 0.38;
  return up * up * (3 - 2 * up);
}
