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
  /**
   * Bump whenever world generation changes shape (M4: rivers and lakes, then islands), so saves made on an
   * older world are ignored instead of being applied to terrain that no longer matches.
   */
  worldVersion: 5,
} as const;
