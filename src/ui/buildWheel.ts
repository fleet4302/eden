import { CATALOG, KIND_NAMES } from '../building/pieces';
import { itemDef } from '../data/items';
import { buildCost } from '../data/recipes';
import { events } from '../core/events';
import type { Builder } from '../gameplay/Builder';

const N = CATALOG.length;

/**
 * The build wheel and status line (M7). Hold the wheel button and push the mouse toward a
 * group, or tap a group on a touch screen. The status line shows what is in hand.
 */
export class BuildWheel {
  readonly el = document.createElement('div');
  private readonly wheel = document.createElement('div');
  private readonly status = document.createElement('div');
  private readonly sectors: HTMLButtonElement[] = [];
  private px = 0;
  private py = 0;
  private choice = -1;
  open = false;
  private off: () => void;

  constructor(private readonly builder: Builder) {
    this.el.className = 'eden-build eden-hidden';
    this.wheel.className = 'eden-wheel eden-hidden';
    this.status.className = 'eden-build-status';
    for (let i = 0; i < N; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'eden-wheel-item';
      b.textContent = CATALOG[i]!.name;
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      b.style.left = `${50 + Math.cos(a) * 38}%`;
      b.style.top = `${50 + Math.sin(a) * 38}%`;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.builder.select(i);
        this.hide();
      });
      this.sectors.push(b);
      this.wheel.append(b);
    }
    this.el.append(this.wheel, this.status);
    this.off = events.on('build:changed', () => this.render());
    this.render();
  }

  show(): void {
    this.open = true;
    this.px = 0;
    this.py = 0;
    this.choice = -1;
    this.wheel.classList.remove('eden-hidden');
    this.describe();
    this.mark();
  }

  /** Mouse movement while the wheel is open picks the group it points at. */
  point(dx: number, dy: number): void {
    this.px = Math.max(-140, Math.min(140, this.px + dx));
    this.py = Math.max(-140, Math.min(140, this.py + dy));
    if (Math.hypot(this.px, this.py) < 28) this.choice = -1;
    else {
      const a = Math.atan2(this.py, this.px) + Math.PI / 2;
      this.choice = ((Math.round((a / (Math.PI * 2)) * N) % N) + N) % N;
    }
    this.mark();
  }

  /** Close the wheel, taking whatever was pointed at. */
  commit(): void {
    if (this.choice >= 0) this.builder.select(this.choice);
    this.hide();
  }

  hide(): void {
    this.open = false;
    this.wheel.classList.add('eden-hidden');
  }

  private mark(): void {
    const on = this.choice >= 0 ? this.choice : this.builder.group;
    this.sectors.forEach((b, i) => b.classList.toggle('eden-wheel-on', i === on));
  }

  /** Each group names the piece it would give and what that costs; greyed if you cannot pay. */
  private describe(): void {
    this.sectors.forEach((b, i) => {
      const kind = this.builder.kindOf(i);
      const name = document.createElement('span');
      name.textContent = CATALOG[i]!.name;
      const cost = document.createElement('span');
      cost.className = 'eden-wheel-cost';
      if (kind === 'hammer' || kind === 'upgrade') {
        cost.textContent = kind === 'hammer' ? 'remove' : 'upgrade';
        b.classList.remove('eden-wheel-short');
      } else {
        const c = buildCost(kind);
        cost.textContent = `${KIND_NAMES[kind]} · ${c[1]} ${itemDef(c[0]).name.toLowerCase()}`;
        b.classList.toggle('eden-wheel-short', !this.builder.affords(c));
      }
      b.replaceChildren(name, cost);
    });
  }

  /** Call every frame: keeps the status line current. */
  update(touch: boolean): void {
    const b = this.builder;
    this.el.classList.toggle('eden-hidden', !b.active);
    if (!b.active) {
      if (this.open) this.hide();
      return;
    }
    let text = b.label;
    if (b.kind === 'hammer') text += b.aimed ? ' · press to remove' : '';
    else if (b.kind === 'upgrade')
      text += !b.aimed ? '' : b.reason ? ` · ${b.reason}` : ` · press: make it ${b.upgradeTo}`;
    else if (b.ghost) text += b.reason ? ` · ${b.reason}` : ` · holds ${Math.round(b.strength)}%`;
    if (!touch) text += '   [RMB wheel · F type · R turn · B close]';
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.classList.toggle('eden-build-bad', b.reason !== null && b.ghost !== null);
  }

  private render(): void {
    this.mark();
  }

  dispose(): void {
    this.off();
    this.el.remove();
  }
}
