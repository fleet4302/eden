/**
 * Fishing (M10, first cut): you cast, and then you are the hook. You swim the lure through the
 * water; fish notice it, come to look, nibble; you set the hook at the nibble and fight the fish
 * in by keeping the line tight but not too tight. Pure state: no drawing, no input devices.
 */
export type Water = 'sea' | 'shore' | 'lake' | 'river';
export interface Species {
  id: string;
  name: string;
  waters: readonly Water[];
  /** Depth it keeps to below the surface (m). */
  depth: readonly [number, number];
  when: 'day' | 'night' | 'any';
  /** 1 common .. 4 rare. Rarer fish are warier, stronger and feed you better. */
  rarity: 1 | 2 | 3 | 4;
  /** Seconds a well-played fight lasts. */
  fight: number;
  /** Length in metres (for the model) and pack size in squares. */
  length: number;
  size: readonly [number, number];
  color: string;
  food: number;
}

export const SPECIES: readonly Species[] = [
  {
    id: 'sprat',
    name: 'Sprat',
    waters: ['sea', 'shore'],
    depth: [0.4, 4],
    when: 'any',
    rarity: 1,
    fight: 18,
    length: 0.22,
    size: [1, 1],
    color: '#9aa7ad',
    food: 14,
  },
  {
    id: 'greyling',
    name: 'Greyling',
    waters: ['shore', 'sea'],
    depth: [1, 6],
    when: 'day',
    rarity: 1,
    fight: 25,
    length: 0.4,
    size: [2, 1],
    color: '#7d8a8c',
    food: 24,
  },
  {
    id: 'rockcod',
    name: 'Rock cod',
    waters: ['shore'],
    depth: [2, 9],
    when: 'any',
    rarity: 2,
    fight: 38,
    length: 0.55,
    size: [2, 1],
    color: '#6b5a48',
    food: 34,
  },
  {
    id: 'saltbream',
    name: 'Salt bream',
    waters: ['sea'],
    depth: [3, 12],
    when: 'day',
    rarity: 2,
    fight: 42,
    length: 0.5,
    size: [2, 1],
    color: '#a89a78',
    food: 32,
  },
  {
    id: 'lanternfish',
    name: 'Lantern fish',
    waters: ['sea'],
    depth: [5, 20],
    when: 'night',
    rarity: 3,
    fight: 70,
    length: 0.45,
    size: [2, 1],
    color: '#c9a25a',
    food: 30,
  },
  {
    id: 'deepeel',
    name: 'Deep eel',
    waters: ['sea'],
    depth: [8, 30],
    when: 'night',
    rarity: 4,
    fight: 115,
    length: 1.3,
    size: [3, 1],
    color: '#2e3a3c',
    food: 50,
  },
  {
    id: 'palewhiting',
    name: 'Pale whiting',
    waters: ['sea', 'shore'],
    depth: [1.5, 8],
    when: 'night',
    rarity: 2,
    fight: 35,
    length: 0.42,
    size: [2, 1],
    color: '#cfd3cf',
    food: 26,
  },
  {
    id: 'minnow',
    name: 'Minnow',
    waters: ['lake', 'river'],
    depth: [0.3, 2],
    when: 'any',
    rarity: 1,
    fight: 14,
    length: 0.14,
    size: [1, 1],
    color: '#8f9a80',
    food: 8,
  },
  {
    id: 'mudperch',
    name: 'Mud perch',
    waters: ['lake'],
    depth: [0.8, 5],
    when: 'day',
    rarity: 1,
    fight: 26,
    length: 0.36,
    size: [2, 1],
    color: '#6e7046',
    food: 24,
  },
  {
    id: 'reedpike',
    name: 'Reed pike',
    waters: ['lake', 'river'],
    depth: [1, 6],
    when: 'any',
    rarity: 3,
    fight: 80,
    length: 0.9,
    size: [3, 1],
    color: '#56603c',
    food: 44,
  },
  {
    id: 'brooktrout',
    name: 'Brook trout',
    waters: ['river'],
    depth: [0.4, 3],
    when: 'day',
    rarity: 2,
    fight: 40,
    length: 0.45,
    size: [2, 1],
    color: '#9a7b52',
    food: 32,
  },
  {
    id: 'nighteel',
    name: 'Night eel',
    waters: ['river', 'lake'],
    depth: [0.6, 5],
    when: 'night',
    rarity: 2,
    fight: 45,
    length: 0.8,
    size: [3, 1],
    color: '#3a3a34',
    food: 36,
  },
  {
    id: 'oldscale',
    name: 'Old Scale',
    waters: ['lake'],
    depth: [3, 10],
    when: 'night',
    rarity: 4,
    fight: 120,
    length: 1.2,
    size: [3, 2],
    color: '#7a6a3a',
    food: 60,
  },
];
export const speciesById = (id: string): Species | undefined => SPECIES.find((s) => s.id === id);
export const fishItem = (id: string) => `fish-${id}`;

/** What could be swimming here: by water, depth of the bed and time of day. */
export function speciesHere(water: Water, bedDepth: number, night: boolean): Species[] {
  return SPECIES.filter(
    (s) =>
      s.waters.includes(water) &&
      s.depth[0] < bedDepth &&
      (s.when === 'any' || (s.when === 'night') === night),
  );
}

/** Pick one, commoner fish far more often. */
export function pickSpecies(list: readonly Species[], rand: () => number): Species | null {
  if (list.length === 0) return null;
  const weight = (s: Species) => [0, 10, 5, 2, 0.8][s.rarity]!;
  let total = 0;
  for (const s of list) total += weight(s);
  let r = rand() * total;
  for (const s of list) {
    r -= weight(s);
    if (r <= 0) return s;
  }
  return list[list.length - 1]!;
}

export type FishState = 'cruise' | 'curious' | 'nibble' | 'hooked' | 'spooked';
export interface Fish {
  species: Species;
  x: number;
  y: number;
  z: number;
  heading: number;
  state: FishState;
  /** 0..1: how much it wants the lure. */
  interest: number;
  /** Seconds left in the current nibble, or until it forgets a fright. */
  timer: number;
  /** Cruising: where it is idly heading, re-chosen now and then. */
  turnIn: number;
}

export interface LureInput {
  /** Wished movement of the lure, each -1..1 (already turned into world axes). */
  mx: number;
  my: number;
  mz: number;
  /** The button went down this tick / is held. */
  pressed: boolean;
  held: boolean;
}
export type FishingEvent =
  | { type: 'nibble'; fish: Fish }
  | { type: 'hooked'; fish: Fish }
  | { type: 'spooked'; fish: Fish }
  | { type: 'snapped' }
  | { type: 'slipped' }
  | { type: 'landed'; species: Species };

export const FISHING = {
  lureSpeed: 1.5,
  /** How far the lure may stray from where it was cast, sideways. */
  leash: 14,
  sight: 6,
  /** Tension the line holds, and the band a fight should stay in. */
  slackBelow: 0.12,
  slackSeconds: 3.5,
  snapSeconds: 0.45,
} as const;

/** One cast: the lure, the fish around it, and the fight if there is one. */
export class FishingSession {
  readonly fish: Fish[] = [];
  lx: number;
  ly: number;
  lz: number;
  /** The fish on the line, how tired it is (1 fresh .. 0 spent), and the line's tension 0..1+. */
  hooked: Fish | null = null;
  stamina = 1;
  /** How quickly fish take an interest (a fisher's hands: above 1). */
  keen = 1;
  tension = 0.4;
  /** Is the fish making a run right now? */
  surging = false;
  private surgeIn = 2;
  private slack = 0;
  private over = 0;
  /** Seconds the fight has lasted. */
  fought = 0;
  done = false;
  /** How lively the lure has been lately (twitches attract). */
  private flash = 0;
  time = 0;

  constructor(
    readonly castX: number,
    readonly surface: number,
    readonly castZ: number,
    /** Depth of the bed below the surface at the cast. */
    readonly bed: number,
    pool: readonly Species[],
    private readonly rand: () => number = Math.random,
    count = 5,
  ) {
    this.lx = castX;
    this.ly = surface - Math.min(1, bed * 0.4);
    this.lz = castZ;
    for (let i = 0; i < count; i++) {
      const s = pickSpecies(pool, rand);
      if (!s) break;
      const a = rand() * Math.PI * 2;
      const r = 5 + rand() * 7;
      const lo = Math.min(s.depth[0], bed - 0.2);
      const hi = Math.min(s.depth[1], bed - 0.15);
      this.fish.push({
        species: s,
        x: castX + Math.cos(a) * r,
        y: surface - (lo + rand() * Math.max(0, hi - lo)),
        z: castZ + Math.sin(a) * r,
        heading: rand() * Math.PI * 2,
        state: 'cruise',
        interest: 0,
        timer: 0,
        turnIn: rand() * 3,
      });
    }
  }

  update(dt: number, input: LureInput): FishingEvent[] {
    const out: FishingEvent[] = [];
    if (this.done) return out;
    this.time += dt;
    if (this.hooked) {
      this.fight(dt, input, out);
      return out;
    }
    // Swim the lure, inside the leash and between the surface and the bed.
    const F = FISHING;
    this.lx += input.mx * F.lureSpeed * dt;
    this.lz += input.mz * F.lureSpeed * dt;
    this.ly += input.my * F.lureSpeed * 0.8 * dt;
    const dx = this.lx - this.castX;
    const dz = this.lz - this.castZ;
    const d = Math.hypot(dx, dz);
    if (d > F.leash) {
      this.lx = this.castX + (dx / d) * F.leash;
      this.lz = this.castZ + (dz / d) * F.leash;
    }
    this.ly = Math.min(this.surface - 0.15, Math.max(this.surface - this.bed + 0.15, this.ly));
    const moving = Math.hypot(input.mx, input.my, input.mz);
    if (input.pressed) this.flash = Math.min(1.5, this.flash + 0.7);
    this.flash = Math.max(0, this.flash - dt * 0.5);

    // A press with a fish nibbling sets the hook.
    if (input.pressed) {
      const taker = this.fish.find((f) => f.state === 'nibble');
      if (taker) {
        taker.state = 'hooked';
        this.hooked = taker;
        this.stamina = 1;
        this.tension = 0.45;
        this.fought = 0;
        out.push({ type: 'hooked', fish: taker });
        return out;
      }
    }
    for (const f of this.fish) this.think(f, dt, moving, input.pressed, out);
    return out;
  }

  private think(f: Fish, dt: number, moving: number, twitch: boolean, out: FishingEvent[]): void {
    const wary = f.species.rarity;
    const dx = this.lx - f.x;
    const dy = this.ly - f.y;
    const dz = this.lz - f.z;
    const d = Math.hypot(dx, dy, dz);
    const speed = 0.5 + f.species.length;
    if (f.state === 'spooked') {
      f.timer -= dt;
      // Away from the lure, fast.
      f.heading = Math.atan2(-dz, -dx);
      f.x += Math.cos(f.heading) * speed * 2.2 * dt;
      f.z += Math.sin(f.heading) * speed * 2.2 * dt;
      if (f.timer <= 0) {
        f.state = 'cruise';
        f.interest = 0;
      }
      return;
    }
    if (f.state === 'nibble') {
      f.timer -= dt;
      if (f.timer <= 0) {
        // You missed it. It may come back.
        f.state = 'curious';
        f.interest = 0.45;
      }
      return;
    }
    // A twitch right in a wary fish's face frightens it; so does dragging the lure past fast.
    if (d < 1.2 && ((twitch && wary >= 3) || moving > 0.9 * (5 - wary) * 0.5)) {
      f.state = 'spooked';
      f.timer = 4 + wary * 2;
      out.push({ type: 'spooked', fish: f });
      return;
    }
    if (d < FISHING.sight) {
      // It notices: a lively lure draws it, a dead one slowly bores it.
      const draw = (0.08 + this.flash * 0.5 + Math.min(moving, 0.6) * 0.25) / (0.6 + wary * 0.4);
      f.interest = Math.min(1, Math.max(0, f.interest + (draw * this.keen - 0.04) * dt));
    } else f.interest = Math.max(0, f.interest - 0.1 * dt);
    f.state = f.interest > 0.3 ? 'curious' : 'cruise';
    if (f.state === 'curious') {
      // Come in, slower the nearer it gets, and hang just off the lure.
      f.heading = Math.atan2(dz, dx);
      const step = Math.min(d - 0.35, speed * (0.4 + f.interest) * dt);
      if (d > 0.36) {
        f.x += (dx / d) * step;
        f.y += (dy / d) * step;
        f.z += (dz / d) * step;
      }
      if (d < 0.6 && f.interest >= 1) {
        f.state = 'nibble';
        f.timer = 1.5 - wary * 0.2;
        out.push({ type: 'nibble', fish: f });
      }
      return;
    }
    // Cruise: wander at its own depth.
    f.turnIn -= dt;
    if (f.turnIn <= 0) {
      f.turnIn = 2 + this.rand() * 4;
      f.heading += (this.rand() - 0.5) * 2;
      // Do not wander off for good.
      if (Math.hypot(f.x - this.castX, f.z - this.castZ) > 16)
        f.heading = Math.atan2(this.castZ - f.z, this.castX - f.x);
    }
    f.x += Math.cos(f.heading) * speed * 0.5 * dt;
    f.z += Math.sin(f.heading) * speed * 0.5 * dt;
  }

  /** Hold to reel. Reeling tires the fish and tightens the line; a surging fish tightens it more. */
  private fight(dt: number, input: LureInput, out: FishingEvent[]): void {
    const f = this.hooked!;
    const s = f.species;
    this.fought += dt;
    this.surgeIn -= dt;
    if (this.surgeIn <= 0) {
      this.surging = !this.surging;
      // Runs are short; rests between them get shorter as it tires less... and longer as it tires.
      this.surgeIn = this.surging
        ? 1 + this.rand() * 1.2
        : 1.6 + this.rand() * 2 + (1 - this.stamina) * 1.5;
    }
    const pull = this.surging ? 0.3 + 0.05 * s.rarity : -0.25;
    const reel = input.held ? 0.5 : -0.45;
    this.tension = Math.max(0, this.tension + (pull + reel) * dt);
    // Only a tight line wears it down.
    if (input.held && this.tension > FISHING.slackBelow) this.stamina -= dt / (s.fight * 0.55);
    if (this.tension > 1) {
      this.over += dt;
      if (this.over > FISHING.snapSeconds) return this.end({ type: 'snapped' }, out);
    } else this.over = 0;
    if (this.tension < FISHING.slackBelow) {
      this.slack += dt;
      if (this.slack > FISHING.slackSeconds) return this.end({ type: 'slipped' }, out);
    } else this.slack = 0;
    // The fish thrashes about the lure, closer as it tires.
    const r = 0.6 + this.stamina * 2.2;
    f.heading += dt * (this.surging ? 3 : 1.2);
    f.x = this.lx + Math.cos(f.heading) * r;
    f.z = this.lz + Math.sin(f.heading) * r;
    f.y = Math.min(this.surface - 0.2, this.ly + Math.sin(this.time * 2.1) * 0.3 * this.stamina);
    if (this.stamina <= 0) this.end({ type: 'landed', species: s }, out);
  }

  private end(e: FishingEvent, out: FishingEvent[]): void {
    out.push(e);
    if (e.type === 'landed') this.done = true;
    else {
      // The fish is gone; the cast goes on.
      const f = this.hooked!;
      f.state = 'spooked';
      f.timer = 12;
      this.hooked = null;
      this.slack = 0;
      this.over = 0;
    }
  }
}
