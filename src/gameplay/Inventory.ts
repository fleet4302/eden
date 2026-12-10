import { events } from '../core/events';
import { PACK, itemDef } from '../data/items';
import { Grid, type SavedStack, type Stack } from '../inventory/Grid';

export interface SavedInventory {
  /** Pack size, and every item ever picked up (recipes are found that way). Absent in old saves. */
  size?: [number, number];
  seen?: string[];
  pack: SavedStack[];
  hotbar: (SavedStack | null)[];
  selected: number;
}

/**
 * What the player carries (M8): a small pack grid and a hotbar. The selected hotbar slot is what
 * is in hand. Tools wear out and break for good (user, 2026-12-09).
 */
export class Inventory {
  readonly pack = new Grid(PACK.w, PACK.h);
  readonly hotbar: (Stack | null)[] = new Array<Stack | null>(PACK.hotbar).fill(null);
  selected = 0;
  /** Every item ever picked up. */
  readonly seen = new Set<string>();
  /** Set when something worth telling the player happens (a tool broke, the pack is full). */
  note: string | null = null;

  private changed(): void {
    events.emit('inv:changed', {});
  }

  /** The stack in hand, or null for bare hands. */
  hand(): Stack | null {
    return this.hotbar[this.selected] ?? null;
  }

  select(i: number): void {
    if (i < 0 || i >= this.hotbar.length || i === this.selected) return;
    this.selected = i;
    this.changed();
  }

  count(item: string): number {
    let n = this.pack.count(item);
    for (const s of this.hotbar) if (s?.item === item) n += s.n;
    return n;
  }

  /** How many more of an item can be carried. */
  room(item: string): number {
    const d = itemDef(item);
    let n = this.pack.room(item);
    for (const s of this.hotbar) {
      if (!s) n += d.tool ? d.stack : 0;
      else if (s.item === item) n += d.stack - s.n;
    }
    return n;
  }

  /** Pick something up. Tools go to a free hotbar slot first. Returns how many did not fit. */
  add(item: string, n: number, uses?: number): number {
    const d = itemDef(item);
    if (n > 0) this.seen.add(item);
    for (const s of this.hotbar) {
      if (n <= 0) break;
      if (s?.item !== item || s.n >= d.stack) continue;
      const k = Math.min(n, d.stack - s.n);
      s.n += k;
      n -= k;
    }
    if (d.tool)
      for (let i = 0; i < this.hotbar.length && n > 0; i++)
        if (!this.hotbar[i]) {
          this.hotbar[i] = { item, n: 1, x: 0, y: 0, rot: false, uses: uses ?? d.uses };
          n--;
        }
    n = this.pack.add(item, n, uses);
    this.changed();
    return n;
  }

  /** Use up n of an item from anywhere. False, and nothing taken, if there is not enough. */
  take(item: string, n: number): boolean {
    if (this.count(item) < n) return false;
    const fromPack = Math.min(n, this.pack.count(item));
    this.pack.take(item, fromPack);
    n -= fromPack;
    for (let i = 0; i < this.hotbar.length && n > 0; i++) {
      const s = this.hotbar[i];
      if (s?.item !== item) continue;
      const k = Math.min(n, s.n);
      s.n -= k;
      n -= k;
      if (s.n === 0) this.hotbar[i] = null;
    }
    this.changed();
    return true;
  }

  /** Is a tool of this kind anywhere on the player? */
  carriesTool(kind: string): boolean {
    const has = (s: Stack | null) => s !== null && itemDef(s.item).tool?.kind === kind;
    return this.hotbar.some(has) || this.pack.stacks.some(has);
  }

  /** Wear the tool in hand. It breaks for good at zero. */
  wear(amount = 1): void {
    const s = this.hand();
    if (!s || s.uses === undefined) return;
    s.uses -= amount;
    if (s.uses <= 0) {
      this.hotbar[this.selected] = null;
      this.note = `${itemDef(s.item).name} broke`;
    }
    this.changed();
  }

  /** Swap whatever is held by the cursor with a hotbar slot. Returns what comes back. */
  swapHotbar(i: number, held: Stack | null): Stack | null {
    const cur = this.hotbar[i] ?? null;
    if (held && cur && cur.item === held.item && itemDef(held.item).stack > 1) {
      const k = Math.min(held.n, itemDef(held.item).stack - cur.n);
      cur.n += k;
      held.n -= k;
      this.changed();
      return held.n > 0 ? held : null;
    }
    this.hotbar[i] = held;
    this.changed();
    return cur;
  }

  touch(): void {
    this.changed();
  }

  save(): SavedInventory {
    return {
      size: [this.pack.w, this.pack.h],
      seen: [...this.seen],
      pack: this.pack.save(),
      hotbar: this.hotbar.map((s) => (s ? [s.item, s.n, 0, 0, 0, s.uses ?? -1] : null)),
      selected: this.selected,
    };
  }

  load(saved: SavedInventory): void {
    if (saved.size) this.pack.resize(saved.size[0], saved.size[1]);
    this.pack.load(saved.pack);
    this.seen.clear();
    for (const id of saved.seen ?? []) this.seen.add(id);
    for (const s of this.pack.stacks) this.seen.add(s.item);
    for (let i = 0; i < this.hotbar.length; i++) {
      const s = saved.hotbar[i];
      this.hotbar[i] = null;
      if (!s) continue;
      try {
        itemDef(s[0]);
      } catch {
        continue;
      }
      this.hotbar[i] = {
        item: s[0],
        n: s[1],
        x: 0,
        y: 0,
        rot: false,
        uses: s[5] >= 0 ? s[5] : undefined,
      };
    }
    this.selected = Math.min(this.hotbar.length - 1, Math.max(0, Math.floor(saved.selected) || 0));
    this.changed();
  }
}
