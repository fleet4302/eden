import { CHUNK_SIZE, CY_MAX, CY_MIN, SEA_LEVEL, chunkKey } from './coords';

/**
 * Cell water (M4 checkpoint 2, user choice). Water is tracked per cubic metre: cell (x, y, z) is
 * the cube centred on the density sample at that point and holds 0..1 of water.
 *
 * Nothing is stored for untouched water. A cell's default comes from the generated world: it is
 * filled up to the water level at (x, z) — sea level everywhere, or the river or lake level
 * inside a channel. The sea and flowing rivers are endless: their cells always hold the default
 * and feed anything next to them. Lakes and ponds are finite: once disturbed their cells become
 * ordinary stored cells and can drain.
 *
 * Only "awake" cells are simulated. Digging or filling wakes the cells around the brush; a cell
 * that changes wakes its neighbours and one that stays still goes back to sleep.
 */

const S = CHUNK_SIZE;
const S3 = S * S * S;
/** Amounts below this are treated as dry. */
export const WET = 0.02;
/** Smallest flow worth moving; smaller differences are left alone so water can settle. */
const EPS = 0.004;
/** Ticks a cell must be still before it sleeps. */
const SLEEP_TICKS = 24;
/** Most water that can enter a cell from an endless source per tick. */
const SOURCE_RATE = 0.34;
/** Most cells that can be awake at once. */
export const MAX_AWAKE = 40000;

/** What the simulation needs to know about the terrain and the generated water. */
export interface WaterWorld {
  /** Is the cell open (not solid ground) right now? */
  open(x: number, y: number, z: number): boolean;
  /** Was the cell open in the generated world, before any digging or filling? */
  natural(x: number, y: number, z: number): boolean;
  /** Surface height of the generated river or lake at (x, z), or -Infinity where there is none. */
  level(x: number, z: number): number;
  /** Is the generated inland water at (x, z) a flowing river (endless) rather than a lake? */
  endless(x: number, z: number): boolean;
}

export interface WaterChunk {
  cx: number;
  cy: number;
  cz: number;
  /** 32³ amounts, index = x + 32·(y + 32·z). NaN = the generated default. */
  amount: Float32Array;
  /** Cached lowest and highest stored height (not saved). */
  span?: [number, number];
}

function spanOf(amount: Float32Array, cy: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = 0; y < S; y++) {
    let any = false;
    for (let z = 0; z < S && !any; z++)
      for (let x = 0; x < S; x++) {
        const v = amount[x + S * (y + S * z)]!;
        if (v === v) {
          any = true;
          break;
        }
      }
    if (any) {
      if (y < lo) lo = y;
      hi = y;
    }
  }
  return [cy * S + lo, cy * S + hi];
}

function mod(v: number): number {
  return ((v % S) + S) % S;
}

function pack(x: number, y: number, z: number): number {
  return ((x + 1048576) * 2097152 + (z + 1048576)) * 512 + (y + 128);
}

export class WaterSim {
  readonly chunks = new Map<string, WaterChunk>();
  /** Chunk keys changed since the last save. */
  readonly unsaved = new Set<string>();
  /** Columns ("cx,cz") whose drawn surface is out of date. */
  readonly dirtyColumns = new Set<string>();
  /** Awake cells: packed position → ticks spent still. */
  private awake = new Map<number, number>();
  private queue: number[] = [];
  private cursor = 0;
  /** Cells simulated in the last tick (perf panel). */
  lastTickCells = 0;

  constructor(private readonly world: WaterWorld) {}

  get awakeCount(): number {
    return this.awake.size;
  }

  /**
   * Lowest and highest stored cell height in a column, or null when nothing is stored there.
   */
  columnSpan(cx: number, cz: number): [number, number] | null {
    let lo = Infinity;
    let hi = -Infinity;
    for (let cy = CY_MIN; cy <= CY_MAX; cy++) {
      const c = this.chunks.get(chunkKey(cx, cy, cz));
      if (!c) continue;
      c.span ??= spanOf(c.amount, cy);
      if (c.span[0] < lo) lo = c.span[0];
      if (c.span[1] > hi) hi = c.span[1];
    }
    return lo <= hi ? [lo, hi] : null;
  }

  private stored(x: number, y: number, z: number): number {
    const c = this.chunks.get(chunkKey(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S)));
    return c ? c.amount[mod(x) + S * (mod(y) + S * mod(z))]! : NaN;
  }

  /**
   * Generated amount for a cell, ignoring anything stored. Two things put water in a cell:
   * the sea, which soaks any open cell below sea level (so a pit dug below the tide line is
   * wet, matching the sea surface drawn over it), and a river or lake, which fills only the
   * cells that were open in the generated world: a hole dug next to one starts dry and has to
   * fill from it.
   */
  private fallback(x: number, y: number, z: number): number {
    const sea = SEA_LEVEL - (y - 0.5);
    const lvl = this.world.level(x, z);
    const inland = lvl > SEA_LEVEL ? lvl - (y - 0.5) : 0;
    if (sea <= 0 && inland <= 0) return 0;
    if (!this.world.open(x, y, z)) return 0;
    let a = sea > 0 ? sea : 0;
    if (inland > a && this.world.natural(x, y, z)) a = inland;
    return a > 1 ? 1 : a;
  }

  /** An untouched cell of the sea or a flowing river: always full to its level, never stored. */
  private isSource(x: number, y: number, z: number): boolean {
    const s = this.stored(x, y, z);
    if (s === s) return false;
    if (y - 0.5 < SEA_LEVEL) return this.world.open(x, y, z);
    return this.world.endless(x, z) && this.fallback(x, y, z) > 0;
  }

  /** Water in a cell, 0..1. */
  amount(x: number, y: number, z: number): number {
    const s = this.stored(x, y, z);
    return s === s ? s : this.fallback(x, y, z);
  }

  private set(x: number, y: number, z: number, v: number): void {
    const cx = Math.floor(x / S);
    const cy = Math.floor(y / S);
    const cz = Math.floor(z / S);
    if (cy < CY_MIN || cy > CY_MAX) return;
    const key = chunkKey(cx, cy, cz);
    let c = this.chunks.get(key);
    if (!c) {
      c = { cx, cy, cz, amount: new Float32Array(S3).fill(NaN) };
      this.chunks.set(key, c);
    }
    c.amount[mod(x) + S * (mod(y) + S * mod(z))] = v < 0 ? 0 : v > 1 ? 1 : v;
    if (c.span) {
      if (y < c.span[0]) c.span[0] = y;
      if (y > c.span[1]) c.span[1] = y;
    }
    this.unsaved.add(key);
    this.markDirty(x, z);
  }

  /** The surface mesh of the column holding (x, z), and of a neighbour if on its edge, is stale. */
  private markDirty(x: number, z: number): void {
    const cx = Math.floor(x / S);
    const cz = Math.floor(z / S);
    const lx = mod(x);
    const lz = mod(z);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx < 0 && lx > 1) || (dx > 0 && lx < S - 2)) continue;
        if ((dz < 0 && lz > 1) || (dz > 0 && lz < S - 2)) continue;
        this.dirtyColumns.add(`${cx + dx},${cz + dz}`);
      }
  }

  load(c: WaterChunk): void {
    if (c.amount.length !== S3) return;
    this.chunks.set(chunkKey(c.cx, c.cy, c.cz), c);
    this.dirtyColumns.add(`${c.cx},${c.cz}`);
  }

  /** Wake every stored wet cell, so water that was still moving when it was saved carries on. */
  wakeStored(): void {
    for (const c of this.chunks.values()) {
      const x0 = c.cx * S;
      const y0 = c.cy * S;
      const z0 = c.cz * S;
      for (let i = 0; i < S3; i++) {
        const v = c.amount[i]!;
        if (!(v > 0)) continue;
        this.wakeCell(x0 + (i % S), y0 + (Math.floor(i / S) % S), z0 + Math.floor(i / (S * S)));
      }
    }
  }

  clear(): void {
    this.chunks.clear();
    this.unsaved.clear();
    this.awake.clear();
    this.queue = [];
  }

  private wakeCell(x: number, y: number, z: number): void {
    const k = pack(x, y, z);
    // A runaway flood (say, a breached lake pouring to the sea) is held to a fixed amount of
    // work: past the cap, water further out simply waits its turn.
    if (this.awake.size >= MAX_AWAKE && !this.awake.has(k)) return;
    if (this.isSource(x, y, z)) return;
    if (!this.awake.has(k)) this.queue.push(k);
    this.awake.set(k, 0);
  }

  /** Wake every cell in a box (inclusive). Call after terrain changes there. */
  wake(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.wakeCell(x, y, z);
  }

  private wakeAround(x: number, y: number, z: number): void {
    this.wakeCell(x + 1, y, z);
    this.wakeCell(x - 1, y, z);
    this.wakeCell(x, y + 1, z);
    this.wakeCell(x, y - 1, z);
    this.wakeCell(x, y, z + 1);
    this.wakeCell(x, y, z - 1);
  }

  /**
   * Simulate awake cells until `budgetMs` is spent or every awake cell has had a turn.
   * Returns the number of cells processed.
   */
  tick(budgetMs = 1.5, maxCells = 6000): number {
    if (this.awake.size === 0) {
      this.lastTickCells = 0;
      return 0;
    }
    const start = performance.now();
    if (this.cursor >= this.queue.length) {
      // New pass: drop cells that went to sleep.
      this.queue = [...this.awake.keys()];
      this.cursor = 0;
    }
    let n = 0;
    const end = Math.min(this.queue.length, this.cursor + maxCells);
    while (this.cursor < end) {
      const k = this.queue[this.cursor++]!;
      if (this.awake.has(k)) this.step(k);
      if ((++n & 63) === 0 && performance.now() - start > budgetMs) break;
    }
    this.lastTickCells = n;
    return n;
  }

  /** Run until everything is asleep (tests and saves). Returns ticks used. */
  settle(maxTicks = 4000): number {
    let t = 0;
    while (this.awake.size > 0 && t < maxTicks) {
      this.tick(Infinity, Infinity);
      t++;
    }
    return t;
  }

  private step(k: number): void {
    const y = (k % 512) - 128;
    const xz = Math.floor(k / 512);
    const z = (xz % 2097152) - 1048576;
    const x = Math.floor(xz / 2097152) - 1048576;

    if (this.isSource(x, y, z)) {
      this.awake.delete(k);
      return;
    }
    const before = this.amount(x, y, z);
    if (!this.world.open(x, y, z)) {
      // Filled in with ground: the water here is gone.
      if (before > 0) this.set(x, y, z, 0);
      this.awake.delete(k);
      if (before > 0) this.wakeAround(x, y, z);
      return;
    }
    let w = before;

    // 1. Fall.
    if (w > 0 && this.world.open(x, y - 1, z) && !this.isSource(x, y - 1, z)) {
      const b = this.amount(x, y - 1, z);
      const f = Math.min(w, 1 - b);
      if (f > EPS || (f > 0 && w < WET)) {
        this.set(x, y - 1, z, b + f);
        this.wakeCell(x, y - 1, z);
        w -= f;
      }
    }

    // 2. Level out with the four neighbours.
    for (let i = 0; i < 4; i++) {
      const nx = x + (i === 0 ? 1 : i === 1 ? -1 : 0);
      const nz = z + (i === 2 ? 1 : i === 3 ? -1 : 0);
      if (!this.world.open(nx, y, nz)) continue;
      const a = this.amount(nx, y, nz);
      if (this.isSource(nx, y, nz)) {
        // Endless water: it tops this cell up, or swallows the excess, without changing itself.
        const d = a - w;
        if (d > EPS) w += Math.min(SOURCE_RATE, d);
        else if (d < -EPS) w += d * 0.5;
        continue;
      }
      const d = w - a;
      if (d <= EPS) continue;
      const f = d * 0.25;
      this.set(nx, y, nz, a + f);
      this.wakeCell(nx, y, nz);
      w -= f;
    }

    // A film too thin to matter dries up, so puddles end instead of creeping forever.
    if (w > 0 && w < EPS) w = 0;

    // Only cells that actually changed are stored; an untouched lake cell stays implicit.
    if (w !== before) this.set(x, y, z, w);
    if (Math.abs(w - before) > EPS) {
      this.awake.set(k, 0);
      this.wakeAround(x, y, z);
    } else {
      const still = (this.awake.get(k) ?? 0) + 1;
      if (still >= SLEEP_TICKS) this.awake.delete(k);
      else this.awake.set(k, still);
    }
  }

  /**
   * Height of the water surface a body with its feet at `feetY` is standing or floating in,
   * or -Infinity when there is no water there. Looks from just below the feet to above the head.
   */
  surfaceAt(x: number, feetY: number, z: number): number {
    const cx = Math.round(x);
    const cz = Math.round(z);
    let top = -Infinity;
    const y0 = Math.round(feetY) - 1;
    let seen = false;
    for (let y = y0; y <= y0 + 5; y++) {
      const a = this.amount(cx, y, cz);
      if (a > WET) {
        seen = true;
        top = y - 0.5 + a;
        if (a < 1 - WET) break;
      } else if (seen) break;
    }
    return top;
  }
}
