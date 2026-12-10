import { MOOD } from '../data/mood';
import { DAY_CYCLE, SUN, TIME_OF_DAY, type TodKeyframe } from '../data/timeOfDay';

export type Rgb = [number, number, number];

export interface TodState {
  zenith: Rgb;
  fog: Rgb;
  /** Key light colour × intensity (linear). */
  sun: Rgb;
  hemiSky: Rgb;
  hemiGround: Rgb;
  waterShoal: Rgb;
  waterCoastal: Rgb;
  waterDeep: Rgb;
  foam: Rgb;
  cloud: Rgb;
  fogCutoff: number;
  saturation: number;
  stars: number;
  beam: number;
  lamp: number;
  cloudCover: number;
  /** Unit vector pointing TO the key light (sun by day, moon by night). */
  lightDir: Rgb;
  /** Unit vector to the sun and the moon discs (either may be below the horizon). */
  sunDir: Rgb;
  moonDir: Rgb;
  /** 0 when the key light is at the horizon, 1 when well above it (fades shadows). */
  keyVisibility: number;
  isDay: boolean;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** '#rrggbb' → linear RGB. */
export function hexToLinear(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [
    srgbToLinear(((n >> 16) & 255) / 255),
    srgbToLinear(((n >> 8) & 255) / 255),
    srgbToLinear((n & 255) / 255),
  ];
}

const COLOR_KEYS = [
  'zenith',
  'fog',
  'key',
  'hemiSky',
  'hemiGround',
  'waterShoal',
  'waterCoastal',
  'waterDeep',
  'foam',
  'cloud',
] as const;
type ColorKey = (typeof COLOR_KEYS)[number];
type LinearKey = Record<ColorKey, Rgb> & Omit<TodKeyframe, ColorKey>;

const LINEAR: LinearKey[] = TIME_OF_DAY.map((k) => {
  const out = { ...k } as unknown as LinearKey;
  for (const c of COLOR_KEYS) out[c] = hexToLinear(k[c]);
  return out;
});

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const lerp3 = (a: Rgb, b: Rgb, f: number): Rgb => [
  lerp(a[0], b[0], f),
  lerp(a[1], b[1], f),
  lerp(a[2], b[2], f),
];
/** Scale a colour so its largest channel is 1 (keeps the tint, drops the brightness). */
const tint = (c: Rgb): Rgb => {
  const m = Math.max(c[0], c[1], c[2], 1e-5);
  return [c[0] / m, c[1] / m, c[2] / m];
};
const scale = (c: Rgb, s: number): Rgb => [c[0] * s, c[1] * s, c[2] * s];
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function wrap01(t: number): number {
  return ((t % 1) + 1) % 1;
}

/** Direction to a body that rises at `rise` and sets at `set` (fractions of a day). */
function arc(t: number, rise: number, set: number): Rgb {
  const span = wrap01(set - rise);
  const p = wrap01(t - rise) / span; // 0..1 while above the horizon, > 1 below
  const ang = p * Math.PI;
  const maxEl = (SUN.maxElevationDeg * Math.PI) / 180;
  const el = p <= 1 ? Math.sin(ang) * maxEl : -Math.sin(((p - 1) / (1 / span - 1)) * Math.PI) * 0.6;
  const az = (SUN.azimuthDeg * Math.PI) / 180;
  // Travels east → west, tilted by the azimuth so shadows are never axis-aligned.
  const h = Math.cos(el) * Math.cos(ang);
  const side = Math.cos(el) * Math.abs(Math.sin(ang)) * 0.45 + 0.25;
  const x = h * Math.cos(az) - side * Math.sin(az);
  const z = h * Math.sin(az) + side * Math.cos(az);
  const y = Math.sin(el);
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}

/** Pure sample of the whole atmosphere at day fraction t. Colours are linear RGB. */
export function sampleTimeOfDay(tIn: number): TodState {
  const t = wrap01(tIn);
  let i = 1;
  while (i < LINEAR.length - 1 && LINEAR[i]!.t < t) i++;
  const a = LINEAR[i - 1]!;
  const b = LINEAR[i]!;
  const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);

  const sunDir = arc(t, SUN.rise, SUN.set);
  const moonDir = arc(t, SUN.set + 0.03, SUN.rise - 0.03 + 1);
  const isDay = sunDir[1] > 0;
  let lightDir = isDay ? sunDir : moonDir;
  if (lightDir[1] < 0.02) {
    // Between sunset and moonrise neither is up: keep the (invisible) key light just above
    // the horizon so shadow projection stays valid.
    const l = Math.hypot(lightDir[0], 0.02, lightDir[2]);
    lightDir = [lightDir[0] / l, 0.02 / l, lightDir[2] / l];
  }
  // Fade the key light out as its source crosses the horizon so the sun→moon swap never pops.
  const keyVisibility = smooth(0.0, 0.14, lightDir[1]);

  const level = lerp(a.level, b.level, f);
  const keyShare = lerp(a.keyShare, b.keyShare, f) * keyVisibility;
  const fill = level * (1 - keyShare);
  const hemiSkyTint = tint(lerp3(a.hemiSky, b.hemiSky, f));
  const skyRaw = lerp3(a.hemiSky, b.hemiSky, f);
  const groundRaw = lerp3(a.hemiGround, b.hemiGround, f);
  const groundRatio = Math.max(...groundRaw) / Math.max(...skyRaw, 1e-5);

  return {
    zenith: lerp3(a.zenith, b.zenith, f),
    fog: lerp3(a.fog, b.fog, f),
    sun: scale(tint(lerp3(a.key, b.key, f)), level * keyShare),
    hemiSky: scale(hemiSkyTint, fill),
    hemiGround: scale(tint(groundRaw), fill * Math.min(1, groundRatio * 1.6)),
    waterShoal: lerp3(a.waterShoal, b.waterShoal, f),
    waterCoastal: lerp3(a.waterCoastal, b.waterCoastal, f),
    waterDeep: lerp3(a.waterDeep, b.waterDeep, f),
    foam: lerp3(a.foam, b.foam, f),
    cloud: lerp3(a.cloud, b.cloud, f),
    fogCutoff: lerp(a.fogCutoff, b.fogCutoff, f),
    saturation: lerp(a.saturation, b.saturation, f),
    stars: lerp(a.stars, b.stars, f),
    beam: lerp(a.beam, b.beam, f),
    lamp: lerp(a.lamp, b.lamp, f),
    cloudCover: lerp(a.cloudCover, b.cloudCover, f),
    lightDir,
    sunDir,
    moonDir,
    keyVisibility,
    isDay,
  };
}

/** Advance day fraction t by dt real seconds: day and night run at different speeds (07 Q3). */
const lum = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Drain a colour toward a cold grey of the same brightness; warm colours resist. */
function drain(c: Rgb, amount: number): Rgb {
  const l = lum(c);
  const m = Math.max(c[0], c[1], c[2], 1e-5);
  // 0 for greys and blues, toward 1 for reds and ambers.
  const warm = Math.min(1, Math.max(0, (c[0] - c[2]) / m));
  const f = amount * MOOD.drain * (1 - MOOD.warmKeep * warm);
  const t = MOOD.sickTint;
  const b = 1 - MOOD.blood * amount * warm;
  return [
    c[0] + (l * t[0] - c[0]) * f,
    (c[1] + (l * t[1] - c[1]) * f) * b,
    (c[2] + (l * t[2] - c[2]) * f) * b,
  ];
}

/**
 * Apply the gritty pass to a sampled atmosphere (see data/mood.ts). `dread` 0 returns the
 * state unchanged; 1 is the full look. Changes the state in place and returns it.
 */
export function applyMood(s: TodState, dread: number): TodState {
  const d = Math.min(1, Math.max(0, dread));
  if (d === 0) return s;
  const night = s.stars;
  const k = d * (1 - MOOD.nightSpare * night);
  s.zenith = scale(drain(s.zenith, d), 1 - MOOD.dimFog * k);
  // The horizon is the fog colour: both read s.fog, so they still match exactly.
  s.fog = scale(drain(s.fog, d), 1 - MOOD.dimFog * k);
  s.cloud = scale(drain(s.cloud, d), 1 - MOOD.dimCloud * k);
  s.cloudCover = Math.min(0.94, s.cloudCover + MOOD.cloudCover * d);
  s.sun = scale(drain(s.sun, d * 0.5), (1 - MOOD.dimKey * d) * (1 - MOOD.dimNight * d * night));
  s.hemiSky = scale(drain(s.hemiSky, d), 1 - MOOD.dimSky * k);
  s.hemiGround = scale(s.hemiGround, 1 - MOOD.dimGround * k);
  s.saturation *= 1 - MOOD.desaturate * d;
  s.fogCutoff = Math.max(
    Math.min(s.fogCutoff, MOOD.fogFloor),
    s.fogCutoff * (1 - MOOD.fogNear * d),
  );
  const ink = (c: Rgb): Rgb => {
    const l = lum(c);
    const f = MOOD.waterInk * d;
    return scale(
      [c[0] + (l * 0.5 - c[0]) * f, c[1] + (l * 0.78 - c[1]) * f, c[2] + (l * 0.7 - c[2]) * f],
      1 - MOOD.dimWater * d,
    );
  };
  s.waterShoal = ink(s.waterShoal);
  s.waterCoastal = ink(s.waterCoastal);
  s.waterDeep = ink(s.waterDeep);
  s.foam = scale(drain(s.foam, d), 1 - 0.18 * d);
  return s;
}

export function advanceTime(t: number, dt: number): number {
  const { dayStart, dayEnd, daySeconds, nightSeconds } = DAY_CYCLE;
  const tt = wrap01(t);
  const inDay = tt >= dayStart && tt < dayEnd;
  const rate = inDay ? (dayEnd - dayStart) / daySeconds : (1 - (dayEnd - dayStart)) / nightSeconds;
  return wrap01(tt + dt * rate);
}
