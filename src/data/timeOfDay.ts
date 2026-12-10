/**
 * Time-of-day keyframe table (02 §2, measured; per-mode cloud / beam / lamp values from
 * taste/dredge-world). t is the fraction of a day: 0 = midnight, 0.5 = noon.
 * `level`, `keyShare` and `saturation` are tuned so lit terrain lands on the measured
 * per-mode surface colours in the taste canvas (e.g. turf #7d5c3b noon → #2d2a26 night).
 */
export interface TodKeyframe {
  t: number;
  zenith: string;
  /** Horizon colour == fog colour, always (locked decision). */
  fog: string;
  /** Sun or moon key light tint. */
  key: string;
  hemiSky: string;
  hemiGround: string;
  waterShoal: string;
  waterCoastal: string;
  waterDeep: string;
  foam: string;
  cloud: string;
  /** Distance (m) at which fog reaches 99%. */
  fogCutoff: number;
  /** Overall light level on a sunlit, up-facing surface (1 = albedo as measured at noon). */
  level: number;
  /** Fraction of that light that comes from the key light (the rest is hemisphere fill). */
  keyShare: number;
  /** Surface colour saturation (night flattens towards grey). */
  saturation: number;
  stars: number;
  /** Lighthouse beam visibility 0..1. */
  beam: number;
  /** Lantern / point light strength 0..1. */
  lamp: number;
  /** Cloud cover 0..1. */
  cloudCover: number;
}

const NIGHT = {
  zenith: '#29282c',
  fog: '#29282c',
  key: '#656a75',
  hemiSky: '#2c2b30',
  hemiGround: '#141618',
  waterShoal: '#294240',
  waterCoastal: '#172727',
  waterDeep: '#0d1416',
  foam: '#5b6e74',
  cloud: '#222126',
  // 02 lists ~65 m, but at that range the lighthouse shot (02 §5 #4) is a blank wall.
  fogCutoff: 120,
  // M6: darker nights (was 0.58); lamps and the beam are the only comfort.
  level: 0.56,
  keyShare: 0.2,
  saturation: 0.28,
  stars: 1,
  beam: 1,
  lamp: 1,
  cloudCover: 0.45,
} as const;

const NOON = {
  zenith: '#4b8db0',
  fog: '#bbc0c3',
  key: '#fff6e5',
  hemiSky: '#96a7b1',
  hemiGround: '#4a433b',
  waterShoal: '#6596a7',
  waterCoastal: '#557e90',
  waterDeep: '#26414d',
  foam: '#e6e8dc',
  cloud: '#dfded8',
  fogCutoff: 520,
  level: 1,
  keyShare: 0.66,
  saturation: 1,
  stars: 0,
  beam: 0.06,
  lamp: 0.15,
  cloudCover: 0.4,
} as const;

export const TIME_OF_DAY: readonly TodKeyframe[] = [
  { t: 0.0, ...NIGHT },
  { t: 0.2, ...NIGHT },
  {
    t: 0.26, // dawn 06:15
    zenith: '#477279',
    fog: '#c9af91',
    key: '#f5d1b4',
    hemiSky: '#9b8b7e',
    hemiGround: '#3b332e',
    waterShoal: '#5a6c6d',
    waterCoastal: '#3b4546',
    waterDeep: '#242629',
    foam: '#e8d9c3',
    cloud: '#d9c2a8',
    fogCutoff: 380,
    level: 0.82,
    keyShare: 0.5,
    saturation: 0.8,
    stars: 0,
    beam: 0.5,
    lamp: 0.6,
    cloudCover: 0.55,
  },
  { t: 0.34, ...NOON },
  { t: 0.66, ...NOON },
  {
    t: 0.74, // crimson sunset 17:45
    zenith: '#9d6043',
    fog: '#fedda7',
    key: '#fedda7',
    hemiSky: '#b27857',
    hemiGround: '#3e2822',
    waterShoal: '#6a5646',
    waterCoastal: '#4d3f36',
    waterDeep: '#2a2622',
    foam: '#f0d2bc',
    cloud: '#c98d6a',
    fogCutoff: 340,
    level: 0.86,
    keyShare: 0.55,
    saturation: 0.85,
    stars: 0,
    beam: 0.5,
    lamp: 0.6,
    cloudCover: 0.55,
  },
  {
    t: 0.778, // gloam 18:40
    zenith: '#664b44',
    fog: '#8c8686',
    key: '#cfa38e',
    hemiSky: '#7a6e6d',
    hemiGround: '#2f2a2c',
    waterShoal: '#45494b',
    waterCoastal: '#2a2a2c',
    waterDeep: '#1c1b21',
    foam: '#cfc8be',
    cloud: '#81675d',
    fogCutoff: 190,
    level: 0.7,
    keyShare: 0.3,
    saturation: 0.6,
    stars: 0.15,
    beam: 0.75,
    lamp: 0.85,
    cloudCover: 0.5,
  },
  { t: 0.84, ...NIGHT },
  { t: 1.0, ...NIGHT },
];

/** Real seconds for one full day (07 Q3): 16 min of day + dusk, 8 min of night. */
export const DAY_CYCLE = { daySeconds: 16 * 60, nightSeconds: 8 * 60, dayStart: 0.2, dayEnd: 0.84 };
/** Sun is above the horizon between these times. */
export const SUN = { rise: 0.235, set: 0.765, maxElevationDeg: 58, azimuthDeg: 35 };
