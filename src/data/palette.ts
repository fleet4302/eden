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
    // M6: a sicklier moon (was #b9bcc4).
    moon: '#b4c2ad',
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
    /** M5 biome ground colours (not measured; chosen to sit with the 02 palette). */
    desertSand: '#b39a6c',
    forestFloor: '#4d4a31',
    pineFloor: '#5a4b3a',
    ash: '#595657',
  },
  /** M5 plants and props (not measured; muted to match the terrain). */
  flora: {
    bark: '#4f4136',
    barkPale: '#7a7068',
    oak: '#565a36',
    oakRust: '#8a5630',
    ancient: '#2f3b2c',
    pine: '#33403a',
    bush: '#5f5c3a',
    thorn: '#7d7350',
    grass: '#7a6640',
    grassGreen: '#5c5a35',
    grassDry: '#8f7d53',
    grassAsh: '#5e5b59',
    flowerPale: '#cfc8b4',
    heather: '#6f5670',
    reed: '#5a5a38',
    reedHead: '#4a3626',
    shell: '#c9c1b0',
    kelp: '#2e3328',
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
