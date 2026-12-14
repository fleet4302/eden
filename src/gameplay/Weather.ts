/**
 * Weather and seasons (M14, first cut). Everything here is a pure function of the world's seed
 * and its clock, so a save needs only the clock and two players would see the same sky.
 */
export type Sky = 'clear' | 'overcast' | 'rain' | 'fog' | 'storm';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export const CLIMATE = {
  /** Seconds of world clock in a game day, days in a season. */
  day: 1440,
  seasonDays: 7,
  /** Weather is decided in spells this long, blending over the first part of each. */
  spell: 360,
  blend: 90,
} as const;

/** A steady pseudo-random number 0..1 from two integers. */
function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function dayOf(clock: number): number {
  return Math.floor(clock / CLIMATE.day);
}
export function seasonOf(clock: number): Season {
  return SEASONS[Math.floor(dayOf(clock) / CLIMATE.seasonDays) % 4]!;
}
/** How far through the year, 0..1. */
export function yearPhase(clock: number): number {
  const year = CLIMATE.day * CLIMATE.seasonDays * 4;
  return (((clock % year) + year) % year) / year;
}

/** Chances of each sky by season, in the order clear, overcast, rain, fog, storm. */
const ODDS: Record<Season, readonly number[]> = {
  spring: [0.34, 0.26, 0.24, 0.1, 0.06],
  summer: [0.5, 0.22, 0.12, 0.06, 0.1],
  autumn: [0.22, 0.28, 0.24, 0.18, 0.08],
  winter: [0.3, 0.32, 0.2, 0.12, 0.06],
};
const SKIES: readonly Sky[] = ['clear', 'overcast', 'rain', 'fog', 'storm'];

/** The sky for one spell of weather. The very first is always clear, so a new world starts kindly. */
export function skyOfSpell(seed: number, spell: number): Sky {
  if (spell <= 0) return 'clear';
  const odds = ODDS[seasonOf(spell * CLIMATE.spell)];
  let r = hash(seed, spell);
  for (let i = 0; i < SKIES.length; i++) {
    r -= odds[i]!;
    if (r < 0) return SKIES[i]!;
  }
  return 'clear';
}

export interface WeatherState {
  sky: Sky;
  season: Season;
  /** Each 0..1, blended between spells so nothing snaps. */
  rain: number;
  fog: number;
  wind: number;
  /** How much the daylight is dimmed by cloud. */
  gloom: number;
  storm: number;
  /** Falls as snow instead of rain. */
  snow: boolean;
  /** How fast crops grow (0 in winter). */
  growth: number;
  /** Added to how cold it is, about -0.1 (summer) .. +0.3 (winter). */
  chill: number;
}

const LOOK: Record<Sky, { rain: number; fog: number; wind: number; gloom: number; storm: number }> =
  {
    clear: { rain: 0, fog: 0, wind: 0.2, gloom: 0, storm: 0 },
    overcast: { rain: 0, fog: 0.15, wind: 0.35, gloom: 0.35, storm: 0 },
    rain: { rain: 0.7, fog: 0.3, wind: 0.5, gloom: 0.5, storm: 0 },
    fog: { rain: 0, fog: 1, wind: 0.08, gloom: 0.3, storm: 0 },
    storm: { rain: 1, fog: 0.4, wind: 1, gloom: 0.75, storm: 1 },
  };
const SEASONAL: Record<Season, { growth: number; chill: number }> = {
  spring: { growth: 1, chill: 0 },
  summer: { growth: 1.2, chill: -0.1 },
  autumn: { growth: 0.6, chill: 0.1 },
  winter: { growth: 0, chill: 0.3 },
};

export function weatherAt(seed: number, clock: number, cold = false): WeatherState {
  const C = CLIMATE;
  const spell = Math.floor(clock / C.spell);
  const into = clock - spell * C.spell;
  const now = LOOK[skyOfSpell(seed, spell)];
  const was = LOOK[skyOfSpell(seed, spell - 1)];
  const k = Math.min(1, Math.max(0, into / C.blend));
  const t = k * k * (3 - 2 * k);
  const mix = (a: number, b: number) => a + (b - a) * t;
  const season = seasonOf(clock);
  return {
    sky: skyOfSpell(seed, spell),
    season,
    rain: mix(was.rain, now.rain),
    fog: mix(was.fog, now.fog),
    wind: mix(was.wind, now.wind),
    gloom: mix(was.gloom, now.gloom),
    storm: mix(was.storm, now.storm),
    snow: season === 'winter' || cold,
    growth: SEASONAL[season].growth,
    chill: SEASONAL[season].chill,
  };
}

/**
 * Lightning: in a storm, a strike every so often at a moment fixed by the seed and clock.
 * Returns seconds since the last strike (large when there has been none lately).
 */
export function sinceLightning(seed: number, clock: number, storm: number): number {
  if (storm < 0.6) return 999;
  for (let back = 0; back < 3; back++) {
    const slot = Math.floor(clock / 14) - back;
    if (hash(seed ^ 0x51ed, slot) < 0.45) {
      const at = slot * 14 + hash(seed ^ 0x77, slot) * 14;
      if (at <= clock) return clock - at;
    }
  }
  return 999;
}
