import { events } from '../core/events';
import { itemDef } from '../data/items';
import type { Inventory } from '../gameplay/Inventory';
import { type Stack, stackH, stackW } from '../inventory/Grid';
import { iconUrl } from './itemIcons';

export interface InventoryUiOptions {
  /** Phone layout: a full-screen sheet with bigger squares. */
  touch: boolean;
}

/**
 * The hotbar (always shown) and the pack (M8, restyled in the feel pass). Drag a stack, or click
 * to lift and click to put down; right-click, R or the Turn button turns it; Sort tidies up.
 * With the pack open, hotbar slots take and give items too.
 */
export class InventoryUi {
  readonly el = document.createElement('div');
  private readonly bar = document.createElement('div');
  readonly panel = document.createElement('div');
  private readonly left = document.createElement('div');
  private readonly grid = document.createElement('div');
  private readonly cursor = document.createElement('div');
  private readonly tip = document.createElement('div');
  private readonly count = document.createElement('span');
  /** The stack lifted by the cursor. */
  held: Stack | null = null;
  /** Which square of the lifted item is under the pointer. */
  private grabX = 0;
  private grabY = 0;
  /** Where the press that lifted it began, while that press is still down (a drag). */
  private dragFrom: { x: number; y: number } | null = null;
  private readonly slots: HTMLButtonElement[] = [];
  /** Where the pointer was last seen (a finger lifting reports no position of its own). */
  private lastX = 0;
  private lastY = 0;
  /** The stack the tooltip is about. */
  private tipFor: Stack | null = null;
  open = false;
  /** Size of one pack square in CSS pixels. */
  cell: number;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly inv: Inventory,
    private readonly opts: InventoryUiOptions,
  ) {
    this.cell = 46;
    this.el.className = 'eden-inv';
    this.fitCell();
    this.bar.className = 'eden-hotbar';
    this.panel.className = 'eden-pack eden-hidden';
    this.left.className = 'eden-pack-left';
    this.grid.className = 'eden-pack-grid';
    this.cursor.className = 'eden-item eden-item-held eden-hidden';
    this.tip.className = 'eden-tip eden-tip-empty';
    const head = document.createElement('div');
    head.className = 'eden-pack-head';
    const title = document.createElement('span');
    title.className = 'eden-pack-title';
    title.textContent = 'Pack';
    this.count.className = 'eden-pack-count';
    const buttons = document.createElement('span');
    buttons.className = 'eden-pack-buttons';
    const button = (label: string, act: () => void, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `eden-btn ${cls}`;
      b.textContent = label;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        act();
      });
      buttons.append(b);
      return b;
    };
    button('Sort', () => {
      this.inv.pack.sort();
      this.inv.touch();
    });
    button('Turn', () => this.turn());
    button('Close', () => events.emit('inv:close', {}), 'eden-btn-close');
    head.append(title, this.count, buttons);
    this.left.append(head, this.grid, this.tip);
    this.panel.append(this.left);
    this.el.append(this.panel, this.bar, this.cursor);

    this.grid.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.button === 2) return this.turn();
      const had = this.held !== null;
      const c = this.cellAt(e.clientX, e.clientY);
      if (c) this.clickCell(c.x, c.y);
      // Lifted just now: keep following the finger, and drop where it lets go.
      this.dragFrom = !had && this.held ? { x: e.clientX, y: e.clientY } : null;
      this.place(e.clientX, e.clientY);
    });
    this.grid.addEventListener('pointermove', (e) => {
      if (this.held || this.opts.touch) return;
      const c = this.cellAt(e.clientX, e.clientY);
      this.showTip(c ? (this.inv.pack.at(c.x, c.y) ?? null) : null);
    });
    this.grid.addEventListener('pointerleave', () => {
      if (!this.opts.touch) this.showTip(null);
    });
    const drop = () => {
      const from = this.dragFrom;
      this.dragFrom = null;
      if (!from || !this.held) return;
      if (Math.hypot(this.lastX - from.x, this.lastY - from.y) < 14) return;
      this.dropAt(this.lastX, this.lastY);
    };
    window.addEventListener('pointerup', drop, true);
    window.addEventListener('pointercancel', drop, true);
    this.offs.push(() => window.removeEventListener('pointerup', drop, true));
    this.offs.push(() => window.removeEventListener('pointercancel', drop, true));
    // The hotbar slots are made once: replacing one under a finger would end the drag.
    for (let i = 0; i < this.inv.hotbar.length; i++) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'eden-slot';
      slot.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const had = this.held !== null;
        this.clickHotbar(i);
        this.dragFrom = !had && this.held ? { x: e.clientX, y: e.clientY } : null;
        this.place(e.clientX, e.clientY);
      });
      this.slots.push(slot);
      this.bar.append(slot);
    }
    this.grid.addEventListener('contextmenu', (e) => e.preventDefault());
    this.panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    const follow = (e: PointerEvent) => this.place(e.clientX, e.clientY);
    window.addEventListener('pointermove', follow, true);
    window.addEventListener('pointerdown', follow, true);
    this.offs.push(() => window.removeEventListener('pointermove', follow, true));
    this.offs.push(() => window.removeEventListener('pointerdown', follow, true));
    this.offs.push(events.on('inv:changed', () => this.render()));
    this.render();
  }

  /** The pack square under a screen point, or null outside the grid. */
  private cellAt(cx: number, cy: number): { x: number; y: number } | null {
    const r = this.grid.getBoundingClientRect();
    const x = Math.floor((cx - r.left) / this.cell);
    const y = Math.floor((cy - r.top) / this.cell);
    return x >= 0 && y >= 0 && x < this.inv.pack.w && y < this.inv.pack.h ? { x, y } : null;
  }

  /** Keep the lifted item under the pointer, held by the square it was grabbed at. */
  private place(cx: number, cy: number): void {
    this.lastX = cx;
    this.lastY = cy;
    this.cursor.style.left = `${cx - this.grabX * this.cell - this.cell / 2}px`;
    this.cursor.style.top = `${cy - this.grabY * this.cell - this.cell / 2}px`;
  }

  /**
   * Size of a pack square. On a phone it is as big as the screen allows (never under 44 px, the
   * smallest comfortable touch target) so the whole pack, its header and the hotbar all fit.
   */
  private fitCell(): void {
    if (this.opts.touch) {
      const room = window.innerHeight - 64 - 12 - 48 - 40;
      this.cell = Math.max(44, Math.min(54, Math.floor(room / this.inv.pack.h)));
    }
    this.el.style.setProperty('--cell', `${this.cell}px`);
  }

  /** Say what an item is, in the strip under the pack (nothing floats over the items). */
  private showTip(s: Stack | null): void {
    if (s === this.tipFor) return;
    this.tipFor = s;
    this.tip.classList.toggle('eden-tip-empty', s === null);
    if (!s) return;
    const d = itemDef(s.item);
    const name = document.createElement('div');
    name.className = 'eden-tip-name';
    name.textContent = d.name;
    const desc = document.createElement('div');
    desc.className = 'eden-tip-desc';
    desc.textContent = d.desc;
    this.tip.replaceChildren(name, desc);
    if (s.uses !== undefined && d.uses) {
      const wear = document.createElement('div');
      wear.className = 'eden-tip-key';
      wear.textContent = `${Math.ceil(s.uses)} of ${d.uses} uses left`;
      this.tip.append(wear);
    }
  }

  /** Let go of a dragged item at a screen point: onto the grid or a hotbar slot. */
  dropAt(cx: number, cy: number): void {
    const c = this.cellAt(cx, cy);
    if (c) return this.clickCell(c.x, c.y);
    const i = this.slots.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    });
    if (i >= 0 && this.open) this.clickHotbar(i);
  }

  /** Lift, put down or pour a stack at a pack square. */
  clickCell(x: number, y: number): void {
    const pack = this.inv.pack;
    if (this.held) {
      // The item goes down so the square it was grabbed by lands under the pointer.
      const under = pack.at(x, y);
      const pour = under !== undefined && under.item === this.held.item;
      this.held = pour
        ? pack.put(this.held, x, y, this.held.rot)
        : pack.put(this.held, x - this.grabX, y - this.grabY, this.held.rot);
    } else {
      const s = pack.at(x, y);
      if (s) {
        pack.remove(s);
        this.held = s;
        this.grabX = x - s.x;
        this.grabY = y - s.y;
      }
    }
    // On a phone the strip under the pack describes whatever was just touched.
    if (this.opts.touch) this.showTip(this.held ?? pack.at(x, y) ?? null);
    else this.showTip(null);
    this.inv.touch();
  }

  clickHotbar(i: number): void {
    if (!this.open) return this.inv.select(i);
    this.held = this.inv.swapHotbar(i, this.held);
    this.grabX = 0;
    this.grabY = 0;
    this.render();
  }

  /** Turn the lifted item a quarter. */
  turn(): void {
    if (!this.held) return;
    this.held.rot = !this.held.rot;
    this.grabX = 0;
    this.grabY = 0;
    this.render();
  }

  /** Open or close the pack. A lifted item goes back in; returns false if it will not fit. */
  toggle(): boolean {
    if (this.open && this.held) {
      const left = this.inv.add(this.held.item, this.held.n, this.held.uses);
      if (left > 0) {
        this.held.n = left;
        this.render();
        return false;
      }
      this.held = null;
    }
    this.open = !this.open;
    this.panel.classList.toggle('eden-hidden', !this.open);
    this.el.classList.toggle('eden-inv-open', this.open);
    this.showTip(null);
    this.render();
    return true;
  }

  private tile(s: Stack, inGrid: boolean): HTMLElement {
    const d = itemDef(s.item);
    const t = document.createElement('div');
    t.className = 'eden-item';
    const w = inGrid ? stackW(s) : 1;
    const h = inGrid ? stackH(s) : 1;
    t.style.width = `${w * this.cell - 4}px`;
    t.style.height = `${h * this.cell - 4}px`;
    t.title = d.name;
    const url = iconUrl(s.item, inGrid && s.rot);
    if (url) {
      const img = document.createElement('img');
      img.className = 'eden-item-icon';
      img.src = url;
      img.alt = '';
      img.draggable = false;
      t.append(img);
    } else {
      // No icon could be drawn (no WebGL): fall back to a coloured tile with letters.
      t.style.background = d.color;
      const g = document.createElement('span');
      g.className = 'eden-item-glyph';
      g.textContent = d.glyph;
      t.append(g);
    }
    if (s.n > 1) {
      const n = document.createElement('span');
      n.className = 'eden-item-n';
      n.textContent = String(s.n);
      t.append(n);
    }
    if (s.uses !== undefined && d.uses) {
      const u = document.createElement('span');
      u.className = 'eden-item-wear';
      const fill = document.createElement('i');
      fill.style.width = `${Math.max(4, Math.round((s.uses / d.uses) * 100))}%`;
      u.append(fill);
      t.append(u);
    }
    return t;
  }

  render(): void {
    this.fitCell();
    this.inv.hotbar.forEach((st, i) => {
      const slot = this.slots[i]!;
      slot.classList.toggle('eden-slot-on', i === this.inv.selected);
      const key = document.createElement('span');
      key.className = 'eden-slot-key';
      key.textContent = String(i + 1);
      slot.replaceChildren(key);
      if (st) slot.append(this.tile(st, false));
    });
    const pack = this.inv.pack;
    this.grid.style.width = `${pack.w * this.cell}px`;
    this.grid.style.height = `${pack.h * this.cell}px`;
    this.grid.replaceChildren();
    if (this.open) {
      let used = 0;
      for (const s of pack.stacks) {
        used += stackW(s) * stackH(s);
        const t = this.tile(s, true);
        t.style.left = `${s.x * this.cell + 2}px`;
        t.style.top = `${s.y * this.cell + 2}px`;
        t.classList.add('eden-item-placed');
        this.grid.append(t);
      }
      this.count.textContent = `${used} / ${pack.w * pack.h}`;
    }
    this.cursor.classList.toggle('eden-hidden', !this.held);
    if (this.held) {
      const t = this.tile(this.held, true);
      this.cursor.replaceChildren(...t.childNodes);
      this.cursor.style.width = t.style.width;
      this.cursor.style.height = t.style.height;
      this.cursor.style.background = t.style.background;
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.el.remove();
  }
}
