/**
 * What the dark does on the title screen (feel pass C; user, 2026-12-10: "hella eerie ... it
 * flickers and something appears and then disappears when it flickers again", "something
 * different every time"). Pure timing and choices, no drawing, so it can be tested: the lantern
 * gutters now and then, and each time the light comes back the scene may have changed.
 */
export type Apparition = 'figure' | 'eyes' | 'hanging' | 'hand' | 'title';
export const APPARITIONS: readonly Apparition[] = ['figure', 'eyes', 'hanging', 'hand', 'title'];
/** How many times the figure can come nearer before the light dies and it starts over. */
export const FIGURE_STEPS = 4;
/** What the title reads for one flicker. Original lines; none is another work's name. */
export const WHISPERS = [
  'STAY IN THE LIGHT',
  'IT IS CLOSER NOW',
  'LET ME IN',
  'DO NOT SLEEP',
  'COUNT THE LAMPS',
] as const;

export interface TitleTick {
  /** The lantern guttered this tick. */
  flicker: boolean;
  /** Something came into view this tick. */
  appeared: Apparition | null;
}

export class TitleDirector {
  /** Lantern brightness 0..1 right now. */
  light = 0;
  shown: Apparition | null = null;
  /** How near the figure is: 0 far .. FIGURE_STEPS - 1 at arm's length. */
  closeness = -1;
  /** What the title reads while `shown` is 'title'. */
  whisper: string = WHISPERS[0];
  /** A number that changes with every apparition, for the drawing to vary itself by. */
  variant = 0;
  flickers = 0;
  time = 0;
  private next: number;
  /** Seconds of darkness left, and a queued second gutter. */
  private dark = 0;
  private again = 0;
  private last: Apparition | null = null;
  /** The lantern is being lit for the first time. */
  private wake = 0;

  constructor(private readonly rand: () => number = Math.random) {
    this.next = 4 + rand() * 3;
  }

  get isDark(): boolean {
    return this.dark > 0;
  }

  /** Gutter now and show this (tests and screenshots). */
  force(a: Apparition | null): void {
    this.shown = null;
    this.gutter(a ?? undefined, a === null);
    this.dark = 0;
    this.again = 0;
  }

  update(dt: number): TitleTick {
    const out: TitleTick = { flicker: false, appeared: null };
    this.time += dt;
    this.wake = Math.min(1, this.wake + dt / 1.6);
    if (this.dark > 0) {
      this.dark -= dt;
      if (this.dark <= 0 && this.again > 0) {
        // A stutter: a blink of light, then dark once more.
        this.again -= dt;
        if (this.again <= 0) this.dark = 0.07 + this.rand() * 0.08;
        else this.dark = 0;
      }
    } else if (this.again > 0) {
      this.again -= dt;
      if (this.again <= 0) this.dark = 0.07 + this.rand() * 0.08;
    } else {
      this.next -= dt;
      if (this.next <= 0) {
        const before = this.shown;
        this.gutter();
        out.flicker = true;
        if (this.shown && this.shown !== before) out.appeared = this.shown;
      }
    }
    // A living flame: never quite steady.
    const t = this.time;
    const wobble =
      0.06 * Math.sin(t * 11.3) + 0.04 * Math.sin(t * 23.7 + 1.3) + 0.03 * Math.sin(t * 5.1 + 0.4);
    const lit = 0.84 + wobble;
    this.light = Math.max(0, Math.min(1, (this.dark > 0 ? 0.035 : lit) * this.wake));
    return out;
  }

  /** The light goes; when it returns the scene has changed. */
  private gutter(want?: Apparition, clear = false): void {
    this.flickers++;
    this.dark = 0.09 + this.rand() * 0.13;
    this.again = this.rand() < 0.3 ? 0.06 + this.rand() * 0.05 : 0;
    if (this.shown || clear) {
      // Whatever was there is gone.
      const was = this.shown;
      this.shown = null;
      if (was === 'figure' && this.closeness >= FIGURE_STEPS - 1) {
        // It was right there. The light stays out a long moment, and then: nothing.
        this.dark = 1.3 + this.rand() * 0.6;
        this.again = 0;
        this.closeness = -1;
      }
      this.next = 5 + this.rand() * 6;
      return;
    }
    // Sometimes a flicker is only a flicker.
    if (want === undefined && this.rand() < 0.2) {
      this.next = 3 + this.rand() * 5;
      return;
    }
    let pick = want;
    while (pick === undefined) {
      const a = APPARITIONS[Math.floor(this.rand() * APPARITIONS.length)]!;
      if (a !== this.last) pick = a;
    }
    this.shown = pick;
    this.last = pick;
    this.variant++;
    if (pick === 'figure') this.closeness = Math.min(FIGURE_STEPS - 1, this.closeness + 1);
    if (pick === 'title') this.whisper = WHISPERS[Math.floor(this.rand() * WHISPERS.length)]!;
    // It does not stay long.
    this.next = 1.2 + this.rand() * 2.3;
  }
}
