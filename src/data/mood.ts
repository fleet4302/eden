/**
 * The gritty pass (M6, user 2026-12-09: "Dredge, just eviler"). One dial, `dread`, pushes the
 * measured M2 look toward unease: heavier overcast, a nearer and lower fog, weaker and sicklier
 * light, drained colour, ink-dark water. 0 is the M2 look exactly; 1 is the shipped look.
 * The dial is live in the debug Look folder. Post-processing and surface grime have their own
 * values in POST_LOOK and EDEN_LOOK.
 */
export const MOOD = {
  dread: 1,
  /** Colours lose this much saturation at full dread, except warm ones (see warmKeep). */
  drain: 0.5,
  /** How much of a warm (sunset, lamp) colour survives the drain: blood-orange dusks stay. */
  warmKeep: 0.9,
  /** Drained colours lean to this tint: a cold, slightly green grey. */
  sickTint: [0.86, 0.94, 0.87] as const,
  /** Light lost at full dread: the key light, the sky fill and the ground bounce. */
  dimKey: 0.3,
  dimSky: 0.16,
  dimGround: 0.32,
  /** Extra darkening of the key light at night. */
  dimNight: 0.1,
  /** The horizon and fog darken by this much (an overcast, lowering sky). */
  dimFog: 0.38,
  /** Cloud cover added, and how much the clouds darken. */
  cloudCover: 0.3,
  dimCloud: 0.36,
  /** Fog comes this much closer (fraction of the cutoff), never nearer than fogFloor metres. */
  fogNear: 0.22,
  fogFloor: 105,
  /** Surface colour saturation removed. */
  desaturate: 0.2,
  /** Water turns toward ink: mixed toward a dark green-black and dimmed. */
  waterInk: 0.45,
  dimWater: 0.25,
  /** Warm colours lose this much green and blue: dusk goes blood-red rather than peach. */
  blood: 0.16,
  /** At night the sky, fog and fill lose only this share of their daytime dimming (stay readable). */
  nightSpare: 0.75,
  /** Low mist over ground and sea (added to the sea-fog boost). */
  mist: 0.08,
} as const satisfies Record<string, number | readonly number[]>;

/** The live value (the debug slider writes here). */
export const moodState = { dread: MOOD.dread as number };
