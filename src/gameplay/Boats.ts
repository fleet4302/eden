/**
 * Boats (M9, first cut): a raft you lash together and a planked skiff. Arcade handling: push
 * forward, the bow comes round as you steer, the hull will not enter water shallower than its
 * draught and takes a knock when it runs aground hard. Pure state and arithmetic; the game
 * supplies the water depth.
 */
export interface BoatDef {
  id: string;
  name: string;
  /** Top speed (m/s), how fast it gets there, and turning (rad/s at full speed). */
  speed: number;
  accel: number;
  turn: number;
  /** Water it needs under it (m), and its half-length for feeling ahead. */
  draught: number;
  half: number;
  hp: number;
  /** Height of the deck above the water where you stand. */
  deck: number;
}
export const BOATS: Record<string, BoatDef> = {
  raft: {
    id: 'raft',
    name: 'Raft',
    speed: 3.2,
    accel: 1.1,
    turn: 0.75,
    draught: 0.35,
    half: 1.4,
    hp: 40,
    deck: 0.28,
  },
  skiff: {
    id: 'skiff',
    name: 'Skiff',
    speed: 6.2,
    accel: 2,
    turn: 1.05,
    draught: 0.55,
    half: 1.9,
    hp: 90,
    deck: 0.22,
  },
};

export interface Boat {
  kind: string;
  x: number;
  z: number;
  /** Heading: the bow points along (-sin yaw, -cos yaw), like the player. */
  yaw: number;
  speed: number;
  hp: number;
}
export interface Helm {
  /** -1 back .. 1 ahead, and -1 port .. 1 starboard. */
  thrust: number;
  steer: number;
}
export interface StepResult {
  /** Ran onto something this tick, at this speed (m/s). */
  struck: number;
}

const approach = (v: number, to: number, by: number) =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

/** Advance one boat. `depth(x, z)`: metres of water there (<= 0 on land). */
export function stepBoat(
  b: Boat,
  helm: Helm,
  dt: number,
  depth: (x: number, z: number) => number,
  /** How well it is handled: a sailor gets a little more out of any hull. */
  pace = 1,
): StepResult {
  const def = BOATS[b.kind] ?? BOATS.raft!;
  const want = (helm.thrust >= 0 ? helm.thrust * def.speed : helm.thrust * def.speed * 0.4) * pace;
  // Drifting to a stop takes longer than getting under way.
  b.speed = approach(b.speed, want, (helm.thrust === 0 ? def.accel * 0.5 : def.accel) * dt);
  // The rudder only bites when the hull is moving; a little turn at rest so you are never stuck.
  const way = Math.min(1, Math.abs(b.speed) / def.speed);
  b.yaw -= helm.steer * def.turn * (0.25 + 0.75 * way) * dt * (b.speed < -0.05 ? -1 : 1);
  const fx = -Math.sin(b.yaw);
  const fz = -Math.cos(b.yaw);
  const nx = b.x + fx * b.speed * dt;
  const nz = b.z + fz * b.speed * dt;
  // Feel ahead of the leading end.
  const lead = b.speed >= 0 ? def.half : -def.half;
  if (depth(nx + fx * lead, nz + fz * lead) < def.draught || depth(nx, nz) < def.draught) {
    const struck = Math.abs(b.speed);
    if (struck > def.speed * 0.6) b.hp = Math.max(0, b.hp - (struck - def.speed * 0.6) * 6);
    b.speed = -b.speed * 0.15;
    return { struck };
  }
  b.x = nx;
  b.z = nz;
  return { struck: 0 };
}

export class Boats {
  readonly list: Boat[] = [];

  add(kind: string, x: number, z: number, yaw: number): Boat {
    const b: Boat = { kind, x, z, yaw, speed: 0, hp: (BOATS[kind] ?? BOATS.raft!).hp };
    this.list.push(b);
    return b;
  }

  remove(b: Boat): void {
    const i = this.list.indexOf(b);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** The boat nearest to a point, within `r` metres of its middle. */
  near(x: number, z: number, r: number): Boat | null {
    let best: Boat | null = null;
    for (const b of this.list) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d <= r) {
        best = b;
        r = d;
      }
    }
    return best;
  }

  save(): Boat[] {
    return this.list.map((b) => ({ ...b, speed: 0 }));
  }

  load(saved: readonly Partial<Boat>[]): void {
    this.list.length = 0;
    for (const s of saved) {
      if (typeof s.kind !== 'string' || !BOATS[s.kind]) continue;
      if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
      this.list.push({
        kind: s.kind,
        x: s.x!,
        z: s.z!,
        yaw: Number.isFinite(s.yaw) ? s.yaw! : 0,
        speed: 0,
        hp: Number.isFinite(s.hp) ? s.hp! : BOATS[s.kind]!.hp,
      });
    }
  }
}
