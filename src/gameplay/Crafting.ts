import { PACK_BIG, itemDef } from '../data/items';
import { RECIPES, type Recipe } from '../data/recipes';
import type { Inventory } from './Inventory';

/**
 * Crafting (M8.2): which recipes are known, whether one can be made here and now, and the one
 * being made. One thing at a time; it takes the materials at the start and hands over the result
 * when the timer runs out.
 */
export class Crafting {
  /** The recipe in progress and seconds left. */
  current: Recipe | null = null;
  left = 0;
  /** Stations within reach right now (the game sets this). */
  readonly stations = new Set<string>();
  note: string | null = null;
  /** Recipes the player has already looked at; the rest are marked new in the list. */
  readonly viewed = new Set<string>();

  constructor(private readonly inv: Inventory) {}

  /** Recipes the player has found: everything they are made from has been picked up once. */
  known(): Recipe[] {
    return RECIPES.filter((r) => r.needs.every(([item]) => this.inv.seen.has(item)));
  }

  /** Has this recipe turned up since the list was last looked at? */
  fresh(r: Recipe): boolean {
    return !this.viewed.has(r.id);
  }

  /** Call when the list is closed: everything known now has been seen. */
  markViewed(): void {
    for (const r of this.known()) this.viewed.add(r.id);
  }

  /** Why a recipe cannot be made now, or null if it can. */
  blocked(r: Recipe): string | null {
    if (this.current) return 'Busy';
    if (r.effect === 'bigger-pack' && this.inv.pack.w >= PACK_BIG.w) return 'Already made';
    if (r.station && !this.stations.has(r.station)) return `Needs a ${r.station} nearby`;
    if (r.tool && !this.inv.carriesTool(r.tool))
      return `Needs ${r.tool === 'axe' ? 'an axe' : 'a pick'}`;
    for (const [item, n] of r.needs)
      if (this.inv.count(item) < n) return `Needs ${itemDef(item).name.toLowerCase()} x${n}`;
    return null;
  }

  start(r: Recipe): boolean {
    if (this.blocked(r)) return false;
    for (const [item, n] of r.needs) this.inv.take(item, n);
    this.current = r;
    this.left = r.time;
    return true;
  }

  /** 0..1 through the current craft. */
  get progress(): number {
    return this.current ? 1 - this.left / this.current.time : 0;
  }

  update(dt: number): void {
    const r = this.current;
    if (!r) return;
    this.left -= dt;
    if (this.left > 0) return;
    this.current = null;
    if (r.effect === 'bigger-pack') {
      this.inv.pack.resize(PACK_BIG.w, PACK_BIG.h);
      this.inv.touch();
      this.note = 'The pack is bigger';
      return;
    }
    const over = this.inv.add(r.out[0], r.out[1]);
    // No room for it: the materials come back rather than the work being lost.
    if (over > 0) {
      this.inv.take(r.out[0], r.out[1] - over);
      for (const [item, n] of r.needs) this.inv.add(item, n);
      this.note = 'No room for it: materials returned';
    } else this.note = `Made ${r.out[1] > 1 ? `${r.out[1]} ` : ''}${itemDef(r.out[0]).name}`;
  }
}
