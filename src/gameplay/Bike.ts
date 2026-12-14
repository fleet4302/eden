/**
 * The off-road bicycle (M15, first cut): fat tyres, a plank frame, built from parts. It is fast
 * on flat firm ground, slow in sand and up hills, quick downhill, and stops at deep water or a
 * wall. A small vehicle layer: where it is, where it points, how fast; the game supplies the
 * ground. Carts can reuse `stepBike` later.
 */
export interface Bike {
  x: number;
  y: number;
  z: number;
  /** Heading like the player's: forward is (-sin yaw, -cos yaw). */
  yaw: number;
  speed: number;
}
export interface BikeInput {
  /** -1 brake/back .. 1 pedal, and -1 left .. 1 right. */
  pedal: number;
  steer: number;
}
export interface BikeGround {
  /** Ground height, or null where it is not loaded. */
  height(x: number, z: number): number | null;
  /** Metres of water standing on it. */
  water(x: number, z: number): number;
  /** 1 firm .. 0.45 sand or snow. */
  grip(x: number, z: number): number;
}
export const BIKE = {
  speed: 9.5,
  accel: 4.5,
  brake: 9,
  coast: 0.6,
  turn: 1.9,
  /** Rise over run it can still climb, and the depth of water it can ford. */
  maxSlope: 0.75,
  ford: 0.6,
  /** Riding makes you this much hungrier than walking. */
  effort: 1.3,
} as const;

export interface BikeStep {
  /** Hit something it cannot cross, at this speed. */
  stopped: number;
  /** Slope under the wheels along the heading (rise over run, + is uphill). */
  slope: number;
}

const approach = (v: number, to: number, by: number) =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

export function stepBike(b: Bike, input: BikeInput, dt: number, g: BikeGround): BikeStep {
  const fx = -Math.sin(b.yaw);
  const fz = -Math.cos(b.yaw);
  const here = g.height(b.x, b.z) ?? b.y;
  const ahead = g.height(b.x + fx * 1.2, b.z + fz * 1.2);
  const slope = ahead === null ? 0 : (ahead - here) / 1.2;
  const grip = g.grip(b.x, b.z);
  // Hills: up costs speed, down gives it; soft ground costs it too. Water drags.
  const wet = Math.min(1, g.water(b.x, b.z) / BIKE.ford);
  const top = BIKE.speed * grip * (1 - 0.55 * wet) * Math.max(0.15, 1 - Math.max(0, slope) * 1.25);
  if (input.pedal > 0) b.speed = approach(b.speed, top * input.pedal, BIKE.accel * dt);
  else if (input.pedal < 0) b.speed = approach(b.speed, b.speed > 0.3 ? 0 : -2, BIKE.brake * dt);
  else b.speed = approach(b.speed, 0, BIKE.coast * dt);
  // Gravity along the slope: you roll downhill and lose way uphill, pedalling or not.
  b.speed -= slope * 9 * dt;
  b.speed = Math.min(BIKE.speed * 1.5, Math.max(-3, b.speed));
  const way = Math.min(1, Math.abs(b.speed) / 3);
  b.yaw -= input.steer * BIKE.turn * way * dt * (b.speed < 0 ? -1 : 1);
  const nx = b.x - Math.sin(b.yaw) * b.speed * dt;
  const nz = b.z - Math.cos(b.yaw) * b.speed * dt;
  const ny = g.height(nx, nz);
  const rise = ny === null ? Infinity : (ny - here) / Math.max(0.05, Math.abs(b.speed) * dt);
  if (ny === null || rise > BIKE.maxSlope * 1.6 || g.water(nx, nz) > BIKE.ford) {
    const stopped = Math.abs(b.speed);
    b.speed = 0;
    b.y = here;
    return { stopped, slope };
  }
  b.x = nx;
  b.z = nz;
  b.y = ny;
  return { stopped: 0, slope };
}
