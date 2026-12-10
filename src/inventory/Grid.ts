import { itemDef } from '../data/items';

/** Some of one item lying on the grid. */
export interface Stack {
  item: string;
  n: number;
  x: number;
  y: number;
  /** Turned a quarter: width and height swap. */
  rot: boolean;
  /** Uses left, for tools. */
  uses?: number | undefined;
}

export type SavedStack = [string, number, number, number, number, number];

export const stackW = (s: Pick<Stack, 'item' | 'rot'>) =>
  s.rot ? itemDef(s.item).h : itemDef(s.item).w;
export const stackH = (s: Pick<Stack, 'item' | 'rot'>) =>
  s.rot ? itemDef(s.item).w : itemDef(s.item).h;

/**
 * A pack grid (M8): items are rectangles that may be turned, nothing overlaps, like things stack.
 * Pure data, no DOM.
 */
export class Grid {
  readonly stacks: Stack[] = [];

  constructor(
    public w: number,
    public h: number,
  ) {}

  /** Make the grid bigger (a better pack). What is in it stays where it is. */
  resize(w: number, h: number): void {
    this.w = Math.max(this.w, w);
    this.h = Math.max(this.h, h);
  }

  /** The stack covering a square, if any. */
  at(x: number, y: number): Stack | undefined {
    return this.stacks.find(
      (s) => x >= s.x && x < s.x + stackW(s) && y >= s.y && y < s.y + stackH(s),
    );
  }

  /** Would this item fit with its corner at (x, y)? `ignore` is a stack being moved. */
  fits(item: string, x: number, y: number, rot: boolean, ignore?: Stack): boolean {
    const w = stackW({ item, rot });
    const h = stackH({ item, rot });
    if (x < 0 || y < 0 || x + w > this.w || y + h > this.h) return false;
    for (const s of this.stacks) {
      if (s === ignore) continue;
      if (x < s.x + stackW(s) && s.x < x + w && y < s.y + stackH(s) && s.y < y + h) return false;
    }
    return true;
  }

  /** First free place for an item, trying it upright then turned. */
  findSpace(item: string): { x: number; y: number; rot: boolean } | null {
    const d = itemDef(item);
    for (const rot of d.w === d.h ? [false] : [false, true])
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) if (this.fits(item, x, y, rot)) return { x, y, rot };
    return null;
  }

  /** Add items, topping up stacks first. Returns how many did not fit. */
  add(item: string, n: number, uses?: number): number {
    const d = itemDef(item);
    if (d.stack > 1)
      for (const s of this.stacks) {
        if (n <= 0) break;
        if (s.item !== item || s.n >= d.stack) continue;
        const k = Math.min(n, d.stack - s.n);
        s.n += k;
        n -= k;
      }
    while (n > 0) {
      const at = this.findSpace(item);
      if (!at) break;
      const k = Math.min(n, d.stack);
      this.stacks.push({ item, n: k, x: at.x, y: at.y, rot: at.rot, uses: uses ?? d.uses });
      n -= k;
    }
    return n;
  }

  /** How many more of an item could be added right now. */
  room(item: string): number {
    const copy = new Grid(this.w, this.h);
    for (const s of this.stacks) copy.stacks.push({ ...s });
    const big = 9999;
    return big - copy.add(item, big);
  }

  count(item: string): number {
    let n = 0;
    for (const s of this.stacks) if (s.item === item) n += s.n;
    return n;
  }

  /** Take n of an item out (from the smallest stacks first). False, and nothing taken, if short. */
  take(item: string, n: number): boolean {
    if (this.count(item) < n) return false;
    const list = this.stacks.filter((s) => s.item === item).sort((a, b) => a.n - b.n);
    for (const s of list) {
      const k = Math.min(n, s.n);
      s.n -= k;
      n -= k;
      if (s.n === 0) this.remove(s);
      if (n === 0) break;
    }
    return true;
  }

  remove(s: Stack): void {
    const i = this.stacks.indexOf(s);
    if (i >= 0) this.stacks.splice(i, 1);
  }

  /**
   * Put a stack down at (x, y): moves it if there is room, or pours it onto a like stack there.
   * The stack may come from this grid or from outside (the hand, the hotbar). Returns what is
   * left over outside the grid: null when all of it went in.
   */
  put(s: Stack, x: number, y: number, rot: boolean): Stack | null {
    const inside = this.stacks.includes(s);
    const under = this.at(x, y);
    const d = itemDef(s.item);
    if (under && under !== s && under.item === s.item && d.stack > 1) {
      const k = Math.min(s.n, d.stack - under.n);
      under.n += k;
      s.n -= k;
      if (s.n === 0) {
        if (inside) this.remove(s);
        return null;
      }
      return inside ? null : s;
    }
    if (!this.fits(s.item, x, y, rot, inside ? s : undefined)) return inside ? null : s;
    s.x = x;
    s.y = y;
    s.rot = rot;
    if (!inside) this.stacks.push(s);
    return null;
  }

  /**
   * Tidy the pack: like stacks are poured together and everything is packed again, biggest first.
   * If it somehow would not all fit, nothing changes.
   */
  sort(): void {
    const before = this.stacks.map((s) => ({ ...s }));
    const merged: Stack[] = [];
    for (const s of this.stacks.map((q) => ({ ...q }))) {
      const max = itemDef(s.item).stack;
      if (max > 1)
        for (const m of merged) {
          if (m.item !== s.item || m.n >= max) continue;
          const k = Math.min(s.n, max - m.n);
          m.n += k;
          s.n -= k;
          if (s.n === 0) break;
        }
      if (s.n > 0) merged.push(s);
    }
    const area = (s: Stack) => itemDef(s.item).w * itemDef(s.item).h;
    merged.sort((a, b) => area(b) - area(a) || a.item.localeCompare(b.item) || b.n - a.n);
    this.stacks.length = 0;
    for (const s of merged) {
      const at = this.findSpace(s.item);
      if (!at) {
        this.stacks.length = 0;
        this.stacks.push(...before);
        return;
      }
      this.stacks.push({ ...s, x: at.x, y: at.y, rot: at.rot });
    }
  }

  save(): SavedStack[] {
    return this.stacks.map((s) => [s.item, s.n, s.x, s.y, s.rot ? 1 : 0, s.uses ?? -1]);
  }

  load(saved: readonly SavedStack[]): void {
    this.stacks.length = 0;
    for (const [item, n, x, y, rot, uses] of saved) {
      try {
        itemDef(item);
      } catch {
        continue;
      }
      if (!(n > 0) || !this.fits(item, x, y, rot === 1)) continue;
      this.stacks.push({ item, n, x, y, rot: rot === 1, uses: uses >= 0 ? uses : undefined });
    }
  }
}
