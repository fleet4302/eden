/** Player body and movement tuning (M3). Distances in metres, speeds in m/s. */
export const PLAYER = {
  height: 1.8,
  radius: 0.35,
  eyeHeight: 1.62,
  /** Ledges up to this high are walked up without jumping. */
  stepHeight: 0.45,
  walkSpeed: 4.5,
  sprintSpeed: 7.5,
  swimSpeed: 3,
  swimVertical: 2.6,
  jumpSpeed: 7.2,
  gravity: 22,
  terminal: 50,
  groundAccel: 45,
  airAccel: 10,
  swimAccel: 12,
  /** Ground steeper than this (normal.y below it) cannot be stood on. */
  walkableNy: 0.55,
  /** Swimming starts when the water is this far above the feet. */
  swimDepth: 1.25,
  /** Feet height when floating, so the eyes sit just above the water. */
  floatFeetY: -1.45,
  /** How far the hands reach for digging and filling. */
  reach: 6,
  thirdPersonDistance: 4.2,
} as const;

/** Terraforming brush (user, M3: fixed 1.5 m, hold to carve smoothly). */
export const BRUSH = {
  radius: 1.5,
  /** How fast the surface moves while the button is held (m/s). */
  speed: 5,
} as const;
