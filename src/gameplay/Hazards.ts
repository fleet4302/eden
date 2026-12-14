/**
 * What the marsh and the blight do to a body (marsh and blight pass, 2026-12-11). Pure rules,
 * stepped by the game; the numbers live here so they can be tuned and tested in one place.
 */
export const MIRE = {
  /** Walking speed in sucking mud, against firm ground. */
  mudDrag: 0.5,
  /** Feet lower than this above the water table (m) are in the mud. */
  mudBelow: 0.3,
  /** Seconds in marsh water before the first leech finds you, and between bites after. */
  leechAfter: 5,
  leechEvery: 6,
  leechBite: 2,
} as const;

/**
 * How much of your pace the ground lets you keep: 1 on firm ground, less in marsh mud.
 * `feet` is metres above the water table (negative when wading). Swimming is its own pace.
 */
export function mudDrag(
  marsh: boolean,
  feet: number,
  grounded: boolean,
  swimming: boolean,
): number {
  if (!marsh || swimming || !grounded || feet > MIRE.mudBelow) return 1;
  return MIRE.mudDrag;
}

/** Leeches: stand or swim in marsh water for long and they find you. */
export class Leeches {
  /** Seconds in the water this time. */
  soak = 0;
  private next: number = MIRE.leechAfter;

  /** Returns the damage done this step (0 mostly). `inWater`: in marsh water to the knee. */
  step(dt: number, inWater: boolean): number {
    if (!inWater) {
      // They drop off a while after you are out.
      this.soak = Math.max(0, this.soak - dt * 2);
      if (this.soak === 0) this.next = MIRE.leechAfter;
      return 0;
    }
    this.soak += dt;
    if (this.soak < this.next) return 0;
    this.next = this.soak + MIRE.leechEvery;
    return MIRE.leechBite;
  }
}

export const BLIGHT = {
  /** Seconds in the blight for dread to reach its ceiling, and that ceiling (0..1). */
  dreadOver: 200,
  dreadMax: 0.8,
  /** Dread drains this many times faster once you are out than it built. */
  dreadEase: 3,
  /** Deeper than this (0..1) the air itself does harm, unless you carry a flame. */
  harmDeep: 0.5,
  harmEvery: 5,
  harm: 1,
  /** A light holds the night's things off at only this share of its usual reach. */
  lightReach: 0.6,
} as const;

/** What staying in the blight does: dread that builds with time, and slow harm in the deep. */
export class BlightBody {
  /** Seconds' worth of blight in you (builds inside, drains outside). */
  stay = 0;
  private harmIn: number = BLIGHT.harmEvery;

  /** Dread the blight alone puts in you, 0..dreadMax. Deeper builds faster. */
  get dread(): number {
    return Math.min(BLIGHT.dreadMax, (this.stay / BLIGHT.dreadOver) * BLIGHT.dreadMax);
  }

  /**
   * `deep`: 0 outside the blight, up to 1 at its heart. `lit`: you are carrying a burning
   * light. Returns the harm done this step.
   */
  step(dt: number, deep: number, lit: boolean): number {
    if (deep <= 0) {
      this.stay = Math.max(0, this.stay - dt * BLIGHT.dreadEase);
      this.harmIn = BLIGHT.harmEvery;
      return 0;
    }
    this.stay = Math.min(BLIGHT.dreadOver, this.stay + dt * (0.5 + deep));
    if (deep < BLIGHT.harmDeep || lit) {
      this.harmIn = BLIGHT.harmEvery;
      return 0;
    }
    this.harmIn -= dt;
    if (this.harmIn > 0) return 0;
    this.harmIn = BLIGHT.harmEvery;
    return BLIGHT.harm;
  }
}

export const VENOM = {
  /** An adder's bite goes on hurting: this much, this often, for this long, unless treated. */
  every: 5,
  harm: 1,
  lasts: 150,
} as const;

/** Snakebite (animal pass; user: "bite causes poison you treat"). A poultice ends it. */
export class Venom {
  /** Seconds of it left in you. */
  left = 0;
  private next: number = VENOM.every;

  bitten(): void {
    this.left = VENOM.lasts;
    this.next = VENOM.every;
  }

  treat(): boolean {
    const had = this.left > 0;
    this.left = 0;
    return had;
  }

  /** Returns the harm done this step. */
  step(dt: number): number {
    if (this.left <= 0) return 0;
    this.left = Math.max(0, this.left - dt);
    this.next -= dt;
    if (this.next > 0) return 0;
    this.next = VENOM.every;
    return VENOM.harm;
  }
}
