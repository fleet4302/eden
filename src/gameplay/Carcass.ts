import { type AnimalKind, SPECIES } from '../data/species';

/**
 * What is left when an animal dies (animal pass; user: "carcass you butcher where it fell",
 * "takes time, a knife does better, the smell draws ravens, wolves and bears", and small game
 * can be carried home whole). Pure state.
 */
export interface Carcass {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** What is still on it, in the order it comes off. */
  left: [string, number][];
  /** The head or rack, and the hide for a rug: a knife's work, taken last. */
  trophy?: string;
  rug?: string;
  young: boolean;
  pale: boolean;
  size: number;
  /** Seconds since it fell. */
  age: number;
  /** Work done towards the next cut (seconds). */
  work: number;
}
export const BUTCHER = {
  /** Seconds a cut takes by hand and with a knife (a hunter is quicker still). */
  hand: 2.4,
  knife: 1.0,
  /** By hand you tear off meat and nothing else. */
  handOnly: new Set(['meat', 'drumstick', 'feather']) as ReadonlySet<string>,
  /** It starts to draw things after this long, and is gone after this. */
  smellAfter: 25,
  rotAfter: 900,
  /** Scavengers take a piece this often once they are at it. */
  scavengeEvery: 20,
} as const;

export class Carcasses {
  readonly list: Carcass[] = [];
  private nextId = 1;

  /** An animal has died here. */
  fall(
    a: {
      kind: AnimalKind;
      x: number;
      y: number;
      z: number;
      heading: number;
      young?: boolean;
      pale?: boolean;
      size?: number;
    },
    yields: readonly (readonly [string, number])[],
  ): Carcass {
    const sp = SPECIES[a.kind];
    const c: Carcass = {
      id: this.nextId++,
      kind: a.kind,
      x: a.x,
      y: a.y,
      z: a.z,
      heading: a.heading,
      left: yields.map(([item, n]) => [item, n]),
      ...(sp.trophy && !a.young && !a.pale ? { trophy: sp.trophy } : {}),
      ...(sp.rug && !a.young && !a.pale ? { rug: sp.rug } : {}),
      young: a.young === true,
      pale: a.pale === true,
      size: a.size ?? 1,
      age: 0,
      work: 0,
    };
    this.list.push(c);
    return c;
  }

  /** What the next cut would take, with or without a knife (null: nothing you can get off it). */
  next(c: Carcass, knife: boolean): string | null {
    for (const [item] of c.left) if (knife || BUTCHER.handOnly.has(item)) return item;
    if (knife) return c.rug ?? c.trophy ?? null;
    return null;
  }

  /**
   * Work at it for `dt` seconds. Returns the piece that came off, if one did. `speed` is 1,
   * or more for someone who knows the work.
   */
  cut(c: Carcass, dt: number, knife: boolean, speed = 1): string | null {
    const item = this.next(c, knife);
    if (!item) return null;
    c.work += dt * speed;
    if (c.work < (knife ? BUTCHER.knife : BUTCHER.hand)) return null;
    c.work = 0;
    const i = c.left.findIndex(([it]) => it === item);
    if (i >= 0) {
      if (--c.left[i]![1] <= 0) c.left.splice(i, 1);
    } else if (c.rug === item) delete c.rug;
    else delete c.trophy;
    if (this.bare(c)) this.list.splice(this.list.indexOf(c), 1);
    return item;
  }

  /** Nothing left on it at all. */
  bare(c: Carcass): boolean {
    return c.left.length === 0 && !c.trophy && !c.rug;
  }

  /** Small game: the whole thing as one item for the pack, if this is small enough. */
  whole(c: Carcass): string | null {
    const w = SPECIES[c.kind].whole;
    return w && !c.pale ? w : null;
  }

  take(c: Carcass): void {
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** The carcass a ray passes over, nearest first. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): Carcass | null {
    let best: Carcass | null = null;
    for (const c of this.list) {
      const r = Math.max(0.35, SPECIES[c.kind].height * 0.55 * c.size);
      const vx = c.x - ox;
      const vy = c.y + r * 0.5 - oy;
      const vz = c.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > reach) continue;
      if (Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) > r) continue;
      best = c;
      reach = along;
    }
    return best;
  }

  /** Those that have begun to smell (what the scavengers come to). */
  smelling(): Carcass[] {
    return this.list.filter(
      (c) => c.age > BUTCHER.smellAfter && c.left.some(([item]) => item === 'meat'),
    );
  }

  /**
   * Time passes. `at(c)` says whether a scavenger is at this one; it loses meat while one is.
   * Returns the ids of those that rotted away or were eaten bare.
   */
  update(dt: number, at: (c: Carcass) => boolean): number[] {
    const gone: number[] = [];
    for (const c of [...this.list]) {
      const before = Math.floor(c.age / BUTCHER.scavengeEvery);
      c.age += dt;
      if (at(c) && Math.floor(c.age / BUTCHER.scavengeEvery) !== before) {
        const m = c.left.find(([item]) => item === 'meat');
        if (m && --m[1] <= 0) c.left.splice(c.left.indexOf(m), 1);
      }
      if (c.age > BUTCHER.rotAfter || this.bare(c)) {
        this.take(c);
        gone.push(c.id);
      }
    }
    return gone;
  }
}

/** A trap set on the ground (animal pass): it takes whatever steps in it, you included. */
export interface Trap {
  x: number;
  y: number;
  z: number;
  armed: boolean;
  /** What it holds, if it has caught something. */
  holds?: number;
}
export const TRAP = { reach: 0.85, damage: 22, self: 15, hold: 45 } as const;

export class Traps {
  readonly list: Trap[] = [];

  set(x: number, y: number, z: number): Trap {
    const t = { x, y, z, armed: true };
    this.list.push(t);
    return t;
  }

  /** The armed trap at this spot, sprung. Null if there is none. */
  spring(x: number, z: number): Trap | null {
    const t = this.list.find((t) => t.armed && Math.hypot(t.x - x, t.z - z) < TRAP.reach);
    if (!t) return null;
    t.armed = false;
    return t;
  }

  pick(x: number, y: number, z: number, r = 1): Trap | null {
    return (
      this.list.find((t) => Math.hypot(t.x - x, t.z - z) < r && Math.abs(t.y - y) < 1.2) ?? null
    );
  }

  remove(t: Trap): void {
    const i = this.list.indexOf(t);
    if (i >= 0) this.list.splice(i, 1);
  }
}
