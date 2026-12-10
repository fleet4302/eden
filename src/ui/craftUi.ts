import { events } from '../core/events';
import { itemDef } from '../data/items';
import type { Recipe } from '../data/recipes';
import type { Crafting } from '../gameplay/Crafting';
import type { Inventory } from '../gameplay/Inventory';
import { iconUrl } from './itemIcons';

type Filter = 'can' | 'missing' | 'all';
const FILTERS: readonly [Filter, string][] = [
  ['can', 'Can make'],
  ['missing', 'Missing'],
  ['all', 'All'],
];

/**
 * The crafting list beside the pack (M8.2, restyled in the feel pass): every recipe found so
 * far with what you have against what it takes, filters, a mark on new ones and a bar on the one
 * being made. Tap a recipe to make it.
 */
export class CraftUi {
  readonly el = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly chips: HTMLButtonElement[] = [];
  private readonly near = document.createElement('span');
  private readonly off: () => void;
  private shown = '';
  filter: Filter = 'all';

  constructor(
    private readonly crafting: Crafting,
    private readonly inv: Inventory,
  ) {
    this.el.className = 'eden-craft';
    const head = document.createElement('div');
    head.className = 'eden-pack-head';
    const title = document.createElement('span');
    title.className = 'eden-pack-title';
    title.textContent = 'Make';
    this.near.className = 'eden-pack-count';
    head.append(title, this.near);
    const filters = document.createElement('div');
    filters.className = 'eden-craft-filters';
    for (const [id, label] of FILTERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'eden-chip2';
      b.textContent = label;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.filter = id;
        this.shown = '';
      });
      this.chips.push(b);
      filters.append(b);
    }
    this.list.className = 'eden-craft-list';
    this.el.append(head, filters, this.list);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.off = events.on('inv:changed', () => (this.shown = ''));
  }

  static label(r: Recipe): string {
    return r.name ?? `${itemDef(r.out[0]).name}${r.out[1] > 1 ? ` x${r.out[1]}` : ''}`;
  }

  /** Recipes to list under the current filter, the ones you can make first. */
  visible(): Recipe[] {
    const c = this.crafting;
    const rank = (r: Recipe) => (r === c.current ? -1 : c.blocked(r) === null ? 0 : 1);
    const all = c.known().sort((a, b) => rank(a) - rank(b));
    if (this.filter === 'all') return all;
    return all.filter((r) => {
      const can = r === c.current || c.blocked(r) === null || c.blocked(r) === 'Busy';
      return this.filter === 'can' ? can : !can;
    });
  }

  /** Call every frame while the pack is open. */
  update(): void {
    const c = this.crafting;
    const fill = this.list.querySelector<HTMLElement>('.eden-recipe-prog');
    if (fill) fill.style.width = `${Math.round(c.progress * 100)}%`;
    const rows = this.visible();
    const state = `${this.filter}|${c.current?.id ?? ''}|${[...c.stations].join()}|${rows
      .map((r) => `${r.id}:${c.blocked(r) ?? ''}`)
      .join('|')}`;
    if (state === this.shown) return;
    this.shown = state;
    this.near.textContent = c.stations.size
      ? `${[...c.stations].join(' and ')} near`
      : 'no station near';
    FILTERS.forEach(([id], i) =>
      this.chips[i]!.classList.toggle('eden-chip2-on', id === this.filter),
    );
    this.list.replaceChildren();
    if (rows.length === 0) {
      const none = document.createElement('div');
      none.className = 'eden-craft-none';
      none.textContent =
        c.known().length === 0
          ? 'Pick things up to find out what they make.'
          : 'Nothing here. Try another list.';
      this.list.append(none);
    }
    for (const r of rows) {
      const why = r === c.current ? null : c.blocked(r);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'eden-recipe';
      b.classList.toggle('eden-recipe-off', why !== null && why !== 'Busy');
      const icon = document.createElement('span');
      icon.className = 'eden-recipe-icon';
      const url = iconUrl(r.effect ? r.needs[0]![0] : r.out[0]);
      if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        icon.append(img);
      }
      const name = document.createElement('span');
      name.className = 'eden-recipe-name';
      name.textContent = CraftUi.label(r);
      const needs = document.createElement('span');
      needs.className = 'eden-recipe-needs';
      r.needs.forEach(([item, n], i) => {
        const have = this.inv.count(item);
        const part = document.createElement('span');
        part.className = have >= n || r === c.current ? 'eden-need-ok' : 'eden-need-short';
        part.textContent = `${have}/${n} ${itemDef(item).name.toLowerCase()}`;
        if (i > 0) needs.append(' · ');
        needs.append(part);
      });
      b.append(icon, name, needs);
      const tag = r.station ?? (r.tool ? `needs ${r.tool}` : '');
      if (tag) {
        const t = document.createElement('span');
        t.className = 'eden-recipe-tag';
        t.textContent = tag;
        b.append(t);
      }
      if (c.fresh(r)) {
        const n = document.createElement('span');
        n.className = 'eden-recipe-new';
        n.textContent = 'NEW';
        b.append(n);
      }
      if (r === c.current) {
        const p = document.createElement('span');
        p.className = 'eden-recipe-prog';
        b.append(p);
      }
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!c.start(r)) c.note = c.blocked(r);
        this.shown = '';
      });
      this.list.append(b);
    }
  }

  dispose(): void {
    this.off();
    this.el.remove();
  }
}
