import {
  beginSlot,
  eraseSlot,
  newSeed,
  playedText,
  SLOT_COUNT,
  SLOT_NUMERALS,
  type SlotTable,
} from '../save/slots';
import { FIGURE_STEPS, TitleDirector, type TitleTick } from './titleDirector';

export interface TitleOptions {
  table: SlotTable;
  /** Persist the slot table after it changes. */
  store(t: SlotTable): void;
  /** Delete a world's saved data. */
  wipe(seed: number): Promise<void>;
  /** Open the settings panel. */
  settings(): void;
  /** A new world uses this seed instead of a random one (tests). */
  fixedSeed?: number | null;
  /** The lantern guttered / something appeared: for the sounds. */
  onTick?(tick: TitleTick): void;
  /** Every drawn frame, with the seconds since the last (for the sound beds). */
  onFrame?(dt: number): void;
  touch: boolean;
}

const TITLE = 'LANTERNFALL';
const fract = (v: number) => v - Math.floor(v);
/** A steady pseudo-random number 0..1 for apparition `variant`, detail `k`. */
const pick = (variant: number, k: number) =>
  fract(Math.sin(variant * 127.1 + k * 311.7) * 43758.5453);

/**
 * The title screen (feel pass C): black, one lantern, and whatever the dark does when the flame
 * gutters. Drawn on a 2D canvas with original shapes; the menu is ordinary buttons on top.
 * `run()` resolves with the seed of the world to load.
 */
export class TitleScreen {
  readonly el = document.createElement('div');
  readonly director = new TitleDirector();
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly heading = document.createElement('h1');
  private readonly rows = document.createElement('div');
  private readonly foot = document.createElement('div');
  private table: SlotTable;
  private raf = 0;
  private last = 0;
  private armed = -1;
  private armedAt = 0;
  private done: ((seed: number) => void) | null = null;
  private chosen = false;
  /** Freeze the flame (screenshots). */
  frozen = false;

  constructor(private readonly opts: TitleOptions) {
    this.table = opts.table;
    this.el.className = 'eden-title';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.canvas.className = 'eden-title-canvas';
    this.heading.className = 'eden-title-name';
    this.heading.textContent = TITLE;
    const side = document.createElement('div');
    side.className = 'eden-title-side';
    this.rows.className = 'eden-title-rows';
    this.foot.className = 'eden-title-foot';
    side.append(this.heading, this.rows, this.foot);
    this.el.append(this.canvas, side);
    this.render();
    window.addEventListener('keydown', this.key);
  }

  /** Show the screen; resolves once a world is chosen (the screen stays up until `finish`). */
  run(): Promise<number> {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    return new Promise((resolve) => (this.done = resolve));
  }

  private key = (e: KeyboardEvent): void => {
    if (this.chosen || this.el.classList.contains('eden-title-behind')) return;
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0) this.choose(n);
    else if (e.code === 'Enter' && this.table.last >= 0) this.choose(this.table.last);
  };

  /** Let something else (the settings panel) take the keys and clicks for a while. */
  setBehind(on: boolean): void {
    this.el.classList.toggle('eden-title-behind', on);
  }

  private button(cls: string, act: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      act();
    });
    return b;
  }

  private render(): void {
    this.rows.replaceChildren();
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = this.table.slots[i] ?? null;
      const row = document.createElement('div');
      row.className = 'eden-title-row';
      const go = this.button('eden-title-slot', () => this.choose(i));
      const numeral = document.createElement('span');
      numeral.className = 'eden-title-numeral';
      numeral.textContent = SLOT_NUMERALS[i] ?? String(i + 1);
      const what = document.createElement('span');
      what.className = 'eden-title-what';
      const verb = document.createElement('span');
      verb.className = 'eden-title-verb';
      if (s) {
        what.textContent = playedText(s.played);
        verb.textContent = i === this.table.last ? 'Continue' : 'Return';
        if (i === this.table.last) go.classList.add('eden-title-latest');
      } else {
        what.textContent = 'Unlit';
        verb.textContent = 'Begin';
        go.classList.add('eden-title-empty');
      }
      go.append(numeral, what, verb);
      row.append(go);
      if (s) {
        const armed = this.armed === i;
        const x = this.button(`eden-title-erase${armed ? ' eden-title-armed' : ''}`, () =>
          this.erase(i),
        );
        x.textContent = armed ? 'Erase for good?' : 'Erase';
        x.setAttribute('aria-label', `Erase world ${i + 1}`);
        row.append(x);
      }
      this.rows.append(row);
    }
    const set = this.button('eden-title-slot eden-title-settings', () => this.opts.settings());
    set.textContent = 'Settings';
    this.rows.append(set);
    this.foot.textContent = this.opts.touch
      ? 'Tap a lamp to begin'
      : 'Keys 1 2 3 pick a world · Enter continues';
  }

  private erase(i: number): void {
    const s = this.table.slots[i];
    if (!s) return;
    const now = performance.now();
    // First press asks, the second (within a few seconds) does it.
    if (this.armed !== i || now - this.armedAt > 4000) {
      this.armed = i;
      this.armedAt = now;
      this.render();
      return;
    }
    this.armed = -1;
    this.table = eraseSlot(this.table, i);
    this.opts.store(this.table);
    void this.opts.wipe(s.seed);
    this.render();
  }

  private choose(i: number): void {
    if (this.chosen) return;
    let s = this.table.slots[i] ?? null;
    if (!s) {
      const seed = this.opts.fixedSeed ?? newSeed(this.table);
      this.table = beginSlot(this.table, i, seed, Date.now());
      s = this.table.slots[i]!;
    } else this.table = { ...this.table, last: i };
    this.opts.store(this.table);
    this.chosen = true;
    this.el.classList.add('eden-title-loading');
    this.foot.textContent = 'The island wakes';
    this.done?.(s.seed);
  }

  /** The world is ready: fade away and go. */
  finish(): void {
    window.removeEventListener('keydown', this.key);
    this.el.classList.add('eden-title-out');
    window.setTimeout(() => this.dispose(), 900);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.key);
    this.el.remove();
  }

  private frame = (now: number): void => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.frozen) {
      const tick = this.director.update(dt);
      if (tick.flicker) this.opts.onTick?.(tick);
    }
    this.opts.onFrame?.(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Draw one frame now (also used by screenshots after `director.force`). */
  draw(): void {
    const d = this.director;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const whisper = d.shown === 'title' && d.light > 0.2;
    const text = whisper ? d.whisper : TITLE;
    if (this.heading.textContent !== text) this.heading.textContent = text;
    this.heading.classList.toggle('eden-title-whisper', whisper);
    this.el.style.setProperty('--lamp', d.light.toFixed(3));
    paint(this.ctx, w, h, d);
  }
}

/** Everything on the canvas. Sizes are fractions of the height so it holds on any screen. */
function paint(c: CanvasRenderingContext2D, w: number, h: number, d: TitleDirector): void {
  const L = d.light;
  const t = d.time;
  const u = h / 100;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#020202';
  c.fillRect(0, 0, w, h);

  // The lantern hangs from an iron arm on a post, right of centre, and sways a little.
  const wide = w / h > 1.25;
  const postX = wide ? w * 0.74 : w * 0.8;
  const armY = h * 0.2;
  const hookX = postX - 13 * u;
  const sway = Math.sin(t * 0.9) * 0.05 + Math.sin(t * 2.3) * 0.012;
  const chain = 9 * u;
  const lx = hookX + Math.sin(sway) * chain;
  const ly = armY + Math.cos(sway) * chain + 5 * u;
  const groundY = h * 0.84;

  // The pool of light.
  const reach = 62 * u * (0.75 + 0.25 * L);
  const glow = c.createRadialGradient(lx, ly, 0, lx, ly, reach);
  glow.addColorStop(0, `rgba(255, 176, 84, ${0.5 * L})`);
  glow.addColorStop(0.18, `rgba(214, 120, 44, ${0.24 * L})`);
  glow.addColorStop(0.5, `rgba(120, 58, 20, ${0.09 * L})`);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, h);
  // Lit ground beneath it.
  c.save();
  c.translate(lx, groundY + 3 * u);
  c.scale(1, 0.16);
  const pool = c.createRadialGradient(0, 0, 0, 0, 0, 46 * u);
  pool.addColorStop(0, `rgba(150, 96, 50, ${0.5 * L})`);
  pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = pool;
  c.beginPath();
  c.arc(0, 0, 46 * u, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // How well lit a point is (0..1), for things standing at the edge of the light.
  const lit = (x: number, y: number) =>
    L * Math.max(0, 1 - Math.hypot(x - lx, y - ly) / (reach * 1.05));

  if (L > 0.1) {
    if (d.shown === 'eyes') eyes(c, w, u, d, groundY);
    if (d.shown === 'hanging') hanging(c, w, u, d, lit);
    if (d.shown === 'figure') figure(c, w, u, d, groundY, lx, lit);
  }

  // Grass along the ground, black against the lit patch.
  c.strokeStyle = '#000';
  c.lineWidth = Math.max(1, 0.28 * u);
  c.beginPath();
  for (let i = 0; i < 90; i++) {
    const gx = lx + (pick(1, i) - 0.5) * 100 * u;
    const gh = (1.2 + pick(2, i) * 3.4) * u;
    const lean = (pick(3, i) - 0.5) * 2.2 * u + Math.sin(t * 1.1 + i) * 0.25 * u;
    const gy = groundY + 2.2 * u + pick(4, i) * 3 * u;
    c.moveTo(gx, gy);
    c.quadraticCurveTo(gx + lean * 0.3, gy - gh * 0.6, gx + lean, gy - gh);
  }
  c.stroke();

  // Post, arm and brace.
  c.fillStyle = '#000';
  c.fillRect(postX - 1.1 * u, armY - 3 * u, 2.2 * u, h);
  c.fillRect(hookX - 0.4 * u, armY - 0.5 * u, postX - hookX, 1 * u);
  c.strokeStyle = '#000';
  c.lineWidth = 0.7 * u;
  c.beginPath();
  c.moveTo(postX, armY + 8 * u);
  c.quadraticCurveTo(postX - 6 * u, armY + 6 * u, postX - 9 * u, armY + 0.4 * u);
  c.stroke();
  // A little rim light down the lantern side of the post.
  c.fillStyle = `rgba(190, 110, 46, ${0.5 * L})`;
  c.fillRect(postX - 1.1 * u, armY + 4 * u, 0.3 * u, 40 * u);

  if (L > 0.1 && d.shown === 'hand') hand(c, u, d, postX, ly + 9 * u, L);

  // Chain and lantern.
  c.strokeStyle = '#000';
  c.lineWidth = 0.35 * u;
  c.beginPath();
  c.moveTo(hookX, armY);
  c.lineTo(lx, ly - 5 * u);
  c.stroke();
  c.save();
  c.translate(lx, ly);
  c.rotate(-sway * 0.8);
  c.fillStyle = '#000';
  // Cap, cage and base.
  c.beginPath();
  c.moveTo(-3.4 * u, -3.6 * u);
  c.lineTo(-1 * u, -5.6 * u);
  c.lineTo(1 * u, -5.6 * u);
  c.lineTo(3.4 * u, -3.6 * u);
  c.closePath();
  c.fill();
  c.fillRect(-3 * u, 3.6 * u, 6 * u, 1.3 * u);
  // Glass: amber when lit, a dull ember when not.
  const glass = c.createRadialGradient(0, 0.6 * u, 0, 0, 0, 4.4 * u);
  glass.addColorStop(
    0,
    `rgba(255, ${Math.round(190 + 50 * L)}, ${Math.round(120 + 60 * L)}, ${0.25 + 0.75 * L})`,
  );
  glass.addColorStop(0.55, `rgba(232, 128, 40, ${0.12 + 0.8 * L})`);
  glass.addColorStop(1, `rgba(120, 50, 12, ${0.1 + 0.5 * L})`);
  c.fillStyle = glass;
  c.fillRect(-2.6 * u, -3.6 * u, 5.2 * u, 7.2 * u);
  c.fillStyle = '#000';
  for (const bx of [-2.8, -0.2, 2.4]) c.fillRect(bx * u, -3.6 * u, 0.4 * u, 7.2 * u);
  c.restore();

  // Dust in the light.
  c.fillStyle = `rgba(255, 200, 140, ${0.22 * L})`;
  for (let i = 0; i < 26; i++) {
    const a = pick(9, i) * 6.283 + t * (0.02 + pick(10, i) * 0.05);
    const r = (6 + pick(11, i) * 34) * u;
    const px = lx + Math.cos(a) * r;
    const py = ly + Math.sin(a * 1.3) * r * 0.7 + Math.sin(t * 0.3 + i) * u;
    c.fillRect(px, py, 0.22 * u, 0.22 * u);
  }
  // The dark presses in at the edges.
  const vig = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);
}

type Lit = (x: number, y: number) => number;

/** Pale pairs of eyes, low, out where the light does not reach. */
function eyes(
  c: CanvasRenderingContext2D,
  w: number,
  u: number,
  d: TitleDirector,
  groundY: number,
): void {
  const n = 2 + Math.floor(pick(d.variant, 1) * 4);
  for (let i = 0; i < n; i++) {
    // Out past the menu, or beyond the post: never where the words are.
    const side = pick(d.variant, 70 + i);
    const x =
      side < 0.7
        ? w * (0.47 + pick(d.variant, 10 + i) * 0.14)
        : w * (0.84 + pick(d.variant, 10 + i) * 0.13);
    const y = groundY - (1 + pick(d.variant, 20 + i) * 11) * u;
    const gap = (0.9 + pick(d.variant, 30 + i) * 0.7) * u;
    const r = (0.26 + pick(d.variant, 40 + i) * 0.14) * u;
    // They blink, never together.
    if (fract(d.time * 0.23 + pick(d.variant, 50 + i)) > 0.93) continue;
    c.fillStyle = `rgba(226, 222, 196, ${0.55 + 0.4 * pick(d.variant, 60 + i)})`;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + s * gap, y, r * 1.15, r, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** Something long, hung from above, turning slowly. */
function hanging(
  c: CanvasRenderingContext2D,
  w: number,
  u: number,
  d: TitleDirector,
  lit: Lit,
): void {
  const x0 = w * (0.5 + pick(d.variant, 2) * 0.1);
  const swing = Math.sin(d.time * 0.7) * 0.04;
  const len = (30 + pick(d.variant, 3) * 10) * u;
  c.save();
  c.translate(x0, 0);
  c.rotate(swing);
  const v = 26 + 70 * lit(x0, len);
  c.strokeStyle = `rgb(${v * 0.9}, ${v * 0.7}, ${v * 0.5})`;
  c.lineWidth = 0.3 * u;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, len);
  c.stroke();
  // A bound, narrow bundle, longer than it should be.
  c.fillStyle = `rgb(${v}, ${v * 0.74}, ${v * 0.52})`;
  c.beginPath();
  c.moveTo(-1.2 * u, len);
  c.bezierCurveTo(-3.4 * u, len + 6 * u, -3 * u, len + 20 * u, -1 * u, len + 27 * u);
  c.lineTo(1 * u, len + 27 * u);
  c.bezierCurveTo(3 * u, len + 20 * u, 3.4 * u, len + 6 * u, 1.2 * u, len);
  c.closePath();
  c.fill();
  c.strokeStyle = '#000';
  c.lineWidth = 0.25 * u;
  for (const k of [5, 11, 18, 23]) {
    c.beginPath();
    c.moveTo(-3 * u, len + k * u);
    c.lineTo(3 * u, len + (k + 0.8) * u);
    c.stroke();
  }
  c.restore();
}

/** A tall still figure at the edge of the light. Nearer every time it is seen. */
function figure(
  c: CanvasRenderingContext2D,
  w: number,
  u: number,
  d: TitleDirector,
  groundY: number,
  lx: number,
  lit: Lit,
): void {
  const k = Math.max(0, d.closeness) / (FIGURE_STEPS - 1);
  // Far: small and off in the dark. Near: towering, almost at the lantern.
  const tall = (24 + 46 * k * k) * u;
  const x = w * 0.5 + (lx - 20 * u - w * 0.5) * k;
  const feet = groundY + (2 + 16 * k * k) * u;
  const s = tall / 100;
  const b = 30 + 95 * lit(x, feet - tall * 0.6) * (0.5 + 0.5 * k);
  c.save();
  c.translate(x, feet);
  c.scale(s, s);
  c.fillStyle = `rgb(${b * 0.42}, ${b * 0.3}, ${b * 0.2})`;
  c.beginPath();
  // Head, a little too small and tipped to one side.
  c.ellipse(1.2, -96, 3.6, 4.8, 0.22, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  // Narrow shoulders, a long coat, arms that reach past the knees.
  c.moveTo(-1.2, -91);
  c.lineTo(-7.5, -87);
  c.lineTo(-10.5, -52);
  c.lineTo(-11.2, -24);
  c.lineTo(-9.6, -23);
  c.lineTo(-7.2, -52);
  c.lineTo(-6, -70);
  c.lineTo(-6.6, -18);
  c.lineTo(-5.4, 0);
  c.lineTo(-1, 0);
  c.lineTo(-0.2, -40);
  c.lineTo(0.8, 0);
  c.lineTo(5.2, 0);
  c.lineTo(6.2, -18);
  c.lineTo(6.2, -70);
  c.lineTo(7.4, -52);
  c.lineTo(9.8, -22);
  c.lineTo(11.4, -23.5);
  c.lineTo(10.6, -52);
  c.lineTo(8, -87);
  c.lineTo(2.6, -91);
  c.closePath();
  c.fill();
  // The lantern catches one edge of it.
  c.strokeStyle = `rgba(214, 132, 60, ${Math.min(0.85, 0.3 + lit(x, feet - tall * 0.6) * 1.4)})`;
  c.lineWidth = 0.55;
  c.beginPath();
  c.moveTo(4.6, -99);
  c.quadraticCurveTo(5.4, -95, 3.4, -91.4);
  c.lineTo(8, -87);
  c.lineTo(10.6, -52);
  c.lineTo(11.4, -23.5);
  c.stroke();
  c.restore();
}

/** Long fingers round the post, just under the lantern. */
function hand(
  c: CanvasRenderingContext2D,
  u: number,
  d: TitleDirector,
  postX: number,
  y: number,
  L: number,
): void {
  const v = 30 + 110 * L;
  c.strokeStyle = `rgb(${v * 0.62}, ${v * 0.52}, ${v * 0.42})`;
  c.lineCap = 'round';
  c.lineWidth = 0.62 * u;
  const base = y + pick(d.variant, 5) * 10 * u;
  for (let i = 0; i < 4; i++) {
    const fy = base + i * 1.25 * u;
    const long = (4.2 - Math.abs(i - 1.2) * 0.7) * u;
    c.beginPath();
    // From behind the post, over its edge, across the front.
    c.moveTo(postX + 1.2 * u, fy + 0.5 * u);
    c.quadraticCurveTo(postX + 0.2 * u, fy - 0.5 * u, postX - long * 0.45, fy + 0.2 * u);
    c.lineTo(postX - long, fy + 1.1 * u);
    c.stroke();
  }
  // A thumb, lower, on the near side.
  c.beginPath();
  c.moveTo(postX + 1.2 * u, base + 6 * u);
  c.quadraticCurveTo(postX, base + 6.2 * u, postX - 1.6 * u, base + 5 * u);
  c.stroke();
  c.lineCap = 'butt';
}
