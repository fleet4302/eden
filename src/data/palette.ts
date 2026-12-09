/**
 * ALL colours live here (AGENTS rule). Values are measured, sourced from
 * taste/dredge-world, taste/dredge-ui and docs/02_ART_DIRECTION.md (taste overrides 02).
 * Shaders and materials must import from here — no scattered hex literals.
 * M2 will extend this with the full time-of-day table in timeOfDay.ts.
 */
export const PALETTE = {
  world: {
    /** Measured night charcoal ground / night fog (taste --taste-ground). */
    nightGround: '#29282c',
    fogNoon: '#bbc0c3',
    fogDusk: '#8c8686',
    fogNight: '#29282c',
    skyDay: '#4b8db0',
    seaDay: '#557e90',
    seaNight: '#172727',
    beaconCream: '#fafaef',
    amber: '#fedda7',
    panic: '#b34a58',
    lampPoolTeal: '#3f6654',
    moon: '#b9bcc4',
  },
  terrain: {
    coastalRock: '#545158',
    basalt: '#414141',
    turf: '#7d5c3b',
    moor: '#88745a',
    shingle: '#9e927e',
    mud: '#4d3f36',
    /** Not measured in 02; uses the driftwood/timber brown for exposed soil. */
    dirt: '#6c533f',
    snow: '#d9dcd6',
    pine: '#35403a',
  },
  /** Noon keyframe (02 §2). M2 moves these into timeOfDay.ts. */
  noon: {
    sun: '#fff6e5',
    skyZenith: '#4b8db0',
    fog: '#bbc0c3',
    waterCoastal: '#557e90',
  },
  structure: {
    oxblood: '#6e2624',
    oxbloodNight: '#4a1b1b',
    stripeCream: '#d8d2c5',
    plaster: '#cfc6b8',
    timber: '#6c533f',
  },
  hemi: {
    noonSky: '#96a7b1',
    noonGround: '#4a433b',
    nightSky: '#2c2b30',
    nightGround: '#141618',
  },
  ui: {
    ground: '#171317',
    well: '#050507',
    panel: '#1d1b1e',
    crimson: '#482320',
    ink: '#f2efe9',
    inkSoft: '#cababc',
    brass: '#8d7e73',
    line: 'rgba(202,186,188,.28)',
    cell: '#2e3132',
    parchment: '#d2c7b2',
    chartLine: '#73947b',
    ringHit: '#76d37c',
  },
} as const;

export const FONTS = {
  sans: '"Barlow Condensed", sans-serif',
  serif: '"Alegreya", serif',
} as const;
