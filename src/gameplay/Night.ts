/**
 * What the night does (M11, first cut; user, 2026-12-10: "tall watchers that only move unseen",
 * "fast things that hunt by sound", "something in the water"). Pure state: the game tells it where
 * the player is, which way they look, how dark it is, where the lights are and what noise was
 * made; it moves the creatures and reports what they did.
 */
export interface Light {
  x: number;
  z: number;
  r: number;
}
export interface NightWorld {
  /** 1 = full night, 0 = day. */
  dark: number;
  px: number;
  py: number;
  pz: number;
  /** Unit view direction, flattened to the ground plane. */
  fx: number;
  fz: number;
  lights: readonly Light[];
  /** Height of the ground at a point, or null if nothing is loaded there. */
  ground(x: number, z: number): number | null;
  /** Metres of water under the player (0 on land) and whether they are in a boat. */
  depth: number;
  afloat: boolean;
  swimming: boolean;
}
export type NightEvent =
  | { type: 'watcher-near' }
  | { type: 'struck'; by: 'watcher' | 'hunter' | 'below'; damage: number }
  | { type: 'hunters-come' }
  | { type: 'below-stirs' }
  | { type: 'hull'; damage: number };

export interface Creature {
  kind: 'watcher' | 'hunter';
  x: number;
  y: number;
  z: number;
  heading: number;
  hp: number;
  /** Watcher: frozen because you are looking. Hunter: what it is doing. */
  state: 'still' | 'stalk' | 'run' | 'search' | 'flee';
  timer: number;
  /** Hunter: where it last heard something. */
  tx: number;
  tz: number;
}

export const NIGHT = {
  /** Darkness above which things come out. */
  rise: 0.6,
  watchers: 3,
  watcherSpeed: 2.3,
  /** Half-angle of what you can see, as a cosine: within it a watcher does not move. */
  viewCos: Math.cos((58 * Math.PI) / 180),
  watcherHit: 34,
  hunterSpeed: 6.2,
  hunterBite: 16,
  hunterHp: 30,
  /** Noise that calls hunters, how fast it fades, how far they hear the player moving. */
  callAt: 3,
  noiseFade: 0.35,
  /** Seconds in deep water at night before it stirs, then before it strikes. */
  belowStir: 18,
  belowStrike: 10,
  belowDepth: 4,
} as const;

const lit = (lights: readonly Light[], x: number, z: number, pad = 0): Light | null => {
  for (const l of lights) if (Math.hypot(l.x - x, l.z - z) < l.r + pad) return l;
  return null;
};

/** Is the player standing in light? */
export function inLight(lights: readonly Light[], x: number, z: number): boolean {
  return lit(lights, x, z) !== null;
}

/**
 * Dread, 0..1: climbs in the dark away from any light, faster with something near; drains in
 * light and by day.
 */
export function panicStep(
  panic: number,
  dt: number,
  dark: number,
  inLight: boolean,
  threat: number,
): number {
  const rise = dark > 0.5 && !inLight ? 0.012 + 0.05 * threat : 0;
  const fall = inLight ? 0.08 : dark < 0.3 ? 0.05 : 0.004;
  return Math.min(1, Math.max(0, panic + (rise - (rise > 0 ? 0 : fall)) * dt));
}

export class Night {
  readonly creatures: Creature[] = [];
  /** Recent noise, as a level and the place it came from. */
  noise = 0;
  private nx = 0;
  private nz = 0;
  private spawnIn = 6;
  private below = 0;
  private stirred = false;
  panic = 0;

  constructor(private readonly rand: () => number = Math.random) {}

  /** Something loud happened at a place (a chop, a scoop, a shot, running feet). */
  hear(x: number, z: number, loudness: number): void {
    this.noise += loudness;
    this.nx = x;
    this.nz = z;
  }

  /** A blow landed on a creature. Returns true if it died. */
  hit(c: Creature, damage: number): boolean {
    c.hp -= damage;
    if (c.hp > 0) {
      if (c.kind === 'hunter') {
        c.state = 'flee';
        c.timer = 3;
      }
      return false;
    }
    const i = this.creatures.indexOf(c);
    if (i >= 0) this.creatures.splice(i, 1);
    return true;
  }

  /** The creature a ray from the eyes passes within `r` of, nearest first. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    r = 0.8,
  ): Creature | null {
    let best: Creature | null = null;
    for (const c of this.creatures) {
      const vx = c.x - ox;
      const vy = c.y + 0.9 - oy;
      const vz = c.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > reach) continue;
      if (Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) > r) continue;
      best = c;
      reach = along;
    }
    return best;
  }

  update(dt: number, w: NightWorld): NightEvent[] {
    const out: NightEvent[] = [];
    const N = NIGHT;
    this.noise = Math.max(0, this.noise - N.noiseFade * dt);
    const night = w.dark >= N.rise;
    // Dawn: they are simply not there any more.
    if (!night) {
      if (w.dark < 0.35) this.creatures.length = 0;
      this.below = 0;
      this.stirred = false;
      this.panic = panicStep(this.panic, dt, w.dark, true, 0);
      return out;
    }
    const safe = inLight(w.lights, w.px, w.pz);
    // Arrivals.
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawnIn = 14 + this.rand() * 16;
      if (!safe && this.count('watcher') < N.watchers)
        this.spawn('watcher', w, 26 + this.rand() * 12, true);
    }
    if (this.noise >= N.callAt && this.count('hunter') === 0) {
      this.noise = 0;
      const n = 1 + (this.rand() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) this.spawn('hunter', w, 32 + this.rand() * 10, false);
      if (this.count('hunter') > 0) out.push({ type: 'hunters-come' });
    }
    let threat = 0;
    for (const c of [...this.creatures]) {
      const d = Math.hypot(c.x - w.px, c.z - w.pz);
      threat = Math.max(threat, Math.max(0, 1 - d / 25));
      if (c.kind === 'watcher') this.watcher(c, d, dt, w, out);
      else this.hunter(c, d, dt, w, out);
      const g = w.ground(c.x, c.z);
      if (g !== null) c.y = g;
    }
    this.panic = panicStep(this.panic, dt, w.dark, safe, threat);
    this.deep(dt, w, out);
    return out;
  }

  private count(kind: Creature['kind']): number {
    return this.creatures.filter((c) => c.kind === kind).length;
  }

  private spawn(kind: Creature['kind'], w: NightWorld, dist: number, behind: boolean): void {
    for (let tries = 0; tries < 8; tries++) {
      // Watchers arrive where you are not looking.
      const back = Math.atan2(-w.fz, -w.fx);
      const a = behind ? back + (this.rand() - 0.5) * 2.2 : this.rand() * Math.PI * 2;
      const x = w.px + Math.cos(a) * dist;
      const z = w.pz + Math.sin(a) * dist;
      const g = w.ground(x, z);
      if (g === null || lit(w.lights, x, z, 2)) continue;
      this.creatures.push({
        kind,
        x,
        y: g,
        z,
        heading: Math.atan2(w.pz - z, w.px - x),
        hp: kind === 'hunter' ? NIGHT.hunterHp : 9999,
        state: kind === 'hunter' ? 'run' : 'stalk',
        timer: 0,
        tx: kind === 'hunter' ? this.nx : w.px,
        tz: kind === 'hunter' ? this.nz : w.pz,
      });
      return;
    }
  }

  private watcher(c: Creature, d: number, dt: number, w: NightWorld, out: NightEvent[]): void {
    const N = NIGHT;
    const tx = (c.x - w.px) / Math.max(d, 0.001);
    const tz = (c.z - w.pz) / Math.max(d, 0.001);
    const seen = tx * w.fx + tz * w.fz > N.viewCos && d < 60;
    c.heading = Math.atan2(w.pz - c.z, w.px - c.x);
    if (seen) {
      c.state = 'still';
      return;
    }
    c.state = 'stalk';
    const step = N.watcherSpeed * dt;
    const nx = c.x - tx * step;
    const nz = c.z - tz * step;
    // Light holds it at the edge.
    if (lit(w.lights, nx, nz, 0.5)) return;
    if (w.ground(nx, nz) === null) return;
    const before = d;
    c.x = nx;
    c.z = nz;
    const now = Math.hypot(c.x - w.px, c.z - w.pz);
    if (before >= 8 && now < 8) out.push({ type: 'watcher-near' });
    if (now < 1.5) {
      out.push({ type: 'struck', by: 'watcher', damage: N.watcherHit });
      // It has had its touch. It is somewhere else now.
      const i = this.creatures.indexOf(c);
      if (i >= 0) this.creatures.splice(i, 1);
      this.panic = Math.min(1, this.panic + 0.4);
    }
  }

  private hunter(c: Creature, d: number, dt: number, w: NightWorld, out: NightEvent[]): void {
    const N = NIGHT;
    c.timer -= dt;
    // Fresh noise re-aims it; close up it needs no sound to find you.
    if (this.noise > 0.4 && c.state !== 'flee') {
      c.tx = this.nx;
      c.tz = this.nz;
      c.state = 'run';
    }
    if (d < 7 && c.state !== 'flee' && !lit(w.lights, w.px, w.pz, -1.5)) {
      c.tx = w.px;
      c.tz = w.pz;
      c.state = 'run';
    }
    let gx = c.tx - c.x;
    let gz = c.tz - c.z;
    let gd = Math.hypot(gx, gz);
    let speed: number = N.hunterSpeed;
    if (c.state === 'flee') {
      gx = c.x - w.px;
      gz = c.z - w.pz;
      gd = Math.hypot(gx, gz);
      if (c.timer <= 0) c.state = 'search';
    } else if (c.state === 'search') {
      speed = 2;
      if (c.timer <= 0) {
        // Nothing to hear: it gives up after a while and goes.
        if (this.rand() < 0.25) {
          const i = this.creatures.indexOf(c);
          if (i >= 0) this.creatures.splice(i, 1);
          return;
        }
        const a = this.rand() * Math.PI * 2;
        c.tx = c.x + Math.cos(a) * 9;
        c.tz = c.z + Math.sin(a) * 9;
        c.timer = 3 + this.rand() * 3;
      }
    } else if (gd < 1.2) {
      c.state = 'search';
      c.timer = 2;
    }
    if (gd > 0.05) {
      const nx = c.x + (gx / gd) * speed * dt;
      const nz = c.z + (gz / gd) * speed * dt;
      // A fire keeps it circling just outside.
      const fire = lit(w.lights, nx, nz, -1.5);
      if (fire) {
        // It will not come into the light: it prowls the edge instead.
        if (c.state === 'run') {
          c.state = 'search';
          c.timer = 1.5;
        }
      } else if (w.ground(nx, nz) !== null) {
        c.x = nx;
        c.z = nz;
      }
      c.heading = Math.atan2(gz, gx);
    }
    if (d < 1.6 && c.state !== 'flee' && c.timer <= 0) {
      out.push({ type: 'struck', by: 'hunter', damage: N.hunterBite });
      c.timer = 1.3;
    }
  }

  /** Deep water at night: it notices, then it comes up. */
  private deep(dt: number, w: NightWorld, out: NightEvent[]): void {
    const N = NIGHT;
    const over = (w.swimming || w.afloat) && w.depth >= N.belowDepth;
    if (!over) {
      this.below = Math.max(0, this.below - dt * 2);
      if (this.below === 0) this.stirred = false;
      return;
    }
    this.below += dt;
    if (!this.stirred && this.below >= N.belowStir) {
      this.stirred = true;
      out.push({ type: 'below-stirs' });
    }
    if (this.below >= N.belowStir + N.belowStrike) {
      this.below = N.belowStir;
      if (w.afloat) out.push({ type: 'hull', damage: 14 });
      else out.push({ type: 'struck', by: 'below', damage: 38 });
    }
  }
}
