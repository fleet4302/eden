/** Global game configuration. Display title is configurable (07 Q1). */
export const CONFIG = {
  displayTitle: 'LANTERNFALL',
  codename: 'EDEN',
  /** Fixed simulation step (seconds). */
  fixedStep: 1 / 60,
  /** Largest frame delta accepted before clamping (seconds) — avoids spiral of death. */
  maxFrameDelta: 0.25,
  /** Default world seed when no ?seed= is given. */
  defaultSeed: 1337,
} as const;
