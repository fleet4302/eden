/**
 * Body and needs (M8.3; user, 2026-12-09/10: "steady pressure": you eat and drink about twice a
 * game day, neglect hurts slowly, never an instant death). Pure numbers: the game feeds it the
 * surroundings each tick and reads the meters back.
 */
export const SURVIVAL = {
  /** Seconds for a full meter to empty at rest (a game day is 24 minutes). */
  foodSeconds: 30 * 60,
  waterSeconds: 21 * 60,
  /** Running costs this much more. */
  sprintCost: 1.6,
  /** Health lost per second with an empty meter. */
  starve: 1 / 8,
  parch: 1 / 6,
  freeze: 1 / 5,
  /** Health regained per second when fed, watered and warm. */
  mend: 1 / 6,
  /** Seconds of air, and health lost per second once it is gone. */
  breathSeconds: 25,
  drown: 9,
  /** Health lost per second per wound, and how long an untreated wound runs. */
  bleed: 0.5,
  bleedSeconds: 50,
  /** Falls: speed you can land at unhurt, damage per m/s beyond it, and what opens a wound. */
  safeFall: 12,
  fallDamage: 6,
  woundAt: 30,
  /** Warmth gained or lost per second at the extremes. */
  chill: 100 / 150,
  thaw: 100 / 40,
} as const;

export interface VitalsEnv {
  sprinting: boolean;
  /** Head below the surface. */
  under: boolean;
  /** 0 = mild, 1 = bitter. See `coldness`. */
  cold: number;
  /** By a lit furnace or fire. */
  fire: boolean;
}
export interface SavedVitals {
  health: number;
  food: number;
  water: number;
  warmth: number;
  wounds: number;
}
export type Cause =
  | 'hunger'
  | 'thirst'
  | 'cold'
  | 'drowning'
  | 'bleeding'
  | 'a fall'
  | 'the dark'
  | 'wolves'
  | 'leeches'
  | 'the blight'
  | 'an animal'
  | 'venom'
  | 'a trap'
  | 'a shark';

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** How cold it is where you stand, 0..1. Night, height, snow and being wet all bite. */
export function coldness(i: {
  daylight: number;
  altitude: number;
  snow: boolean;
  wet: boolean;
  sheltered: boolean;
}): number {
  let c = 0.1 + 0.45 * (1 - Math.min(1, Math.max(0, i.daylight)));
  c += 0.35 * Math.min(1, Math.max(0, (i.altitude - 40) / 80));
  if (i.snow) c += 0.3;
  if (i.wet) c += 0.3;
  if (i.sheltered) c -= 0.3;
  return Math.min(1, Math.max(0, c));
}

export class Vitals {
  health = 100;
  food = 100;
  water = 100;
  warmth = 100;
  /** What running costs this body, against an ordinary one (character creation). */
  effort = 1;
  breath = 100;
  /** Open wounds, each with seconds left to run. */
  wounds: number[] = [];
  dead = false;
  cause: Cause | null = null;
  /** Health lost in the last tick (for the red flash). */
  hurt = 0;

  update(dt: number, env: VitalsEnv): void {
    if (this.dead) return;
    const S = SURVIVAL;
    const before = this.health;
    const work = env.sprinting ? S.sprintCost * this.effort : 1;
    this.food = clamp(this.food - (100 / S.foodSeconds) * work * dt);
    this.water = clamp(this.water - (100 / S.waterSeconds) * work * dt);
    // Warmth settles toward what the surroundings allow: below 0.45 cold you stay warm.
    if (env.fire) this.warmth = clamp(this.warmth + S.thaw * dt);
    else if (env.cold > 0.45)
      this.warmth = clamp(this.warmth - S.chill * ((env.cold - 0.45) / 0.55) * dt);
    else this.warmth = clamp(this.warmth + S.thaw * 0.4 * (1 - env.cold / 0.45) * dt);
    this.breath = env.under
      ? clamp(this.breath - (100 / S.breathSeconds) * dt)
      : clamp(this.breath + 45 * dt);

    let cause: Cause | null = null;
    const lose = (perSecond: number, why: Cause) => {
      this.health -= perSecond * dt;
      cause = why;
    };
    if (this.food <= 0) lose(S.starve, 'hunger');
    if (this.water <= 0) lose(S.parch, 'thirst');
    if (this.warmth <= 0) lose(S.freeze, 'cold');
    if (this.wounds.length > 0) {
      lose(S.bleed * this.wounds.length, 'bleeding');
      this.wounds = this.wounds.map((w) => w - dt).filter((w) => w > 0);
    }
    if (env.under && this.breath <= 0) lose(S.drown, 'drowning');
    if (cause === null && this.food > 40 && this.water > 40 && this.warmth > 30)
      this.health = Math.min(100, this.health + S.mend * dt);
    this.hurt = Math.max(0, before - this.health);
    if (this.health <= 0) this.die(cause ?? 'hunger');
  }

  /** A blow. Hard ones open a wound. */
  damage(amount: number, cause: Cause): void {
    if (this.dead || amount <= 0) return;
    this.health -= amount;
    this.hurt += amount;
    if (amount >= SURVIVAL.woundAt) this.wounds.push(SURVIVAL.bleedSeconds);
    if (this.health <= 0) this.die(cause);
  }

  /** Landing at `speed` m/s downward. Returns the damage done. */
  land(speed: number): number {
    const d = Math.max(0, speed - SURVIVAL.safeFall) * SURVIVAL.fallDamage;
    this.damage(d, 'a fall');
    return d;
  }

  eat(food: number, water: number, health = 0): void {
    this.food = clamp(this.food + food);
    this.water = clamp(this.water + water);
    this.health = clamp(this.health + health);
  }

  /** Bind a wound. False if there was none. */
  bandage(): boolean {
    if (this.wounds.length === 0) return false;
    this.wounds.pop();
    return true;
  }

  private die(cause: Cause): void {
    this.health = 0;
    this.dead = true;
    this.cause = cause;
  }

  /** Wake again: whole, but hungry. */
  revive(): void {
    this.health = 100;
    this.food = 60;
    this.water = 60;
    this.warmth = 100;
    this.breath = 100;
    this.wounds = [];
    this.dead = false;
    this.cause = null;
    this.hurt = 0;
  }

  save(): SavedVitals {
    return {
      health: this.health,
      food: this.food,
      water: this.water,
      warmth: this.warmth,
      wounds: this.wounds.length,
    };
  }

  load(s: Partial<SavedVitals>): void {
    const n = (v: unknown, d: number) =>
      typeof v === 'number' && Number.isFinite(v) ? clamp(v) : d;
    this.health = Math.max(1, n(s.health, 100));
    this.food = n(s.food, 100);
    this.water = n(s.water, 100);
    this.warmth = n(s.warmth, 100);
    this.wounds = Array.from({ length: Math.min(5, n(s.wounds, 0)) }, () => SURVIVAL.bleedSeconds);
  }
}
