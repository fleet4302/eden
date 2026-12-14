import type { Vitals } from '../gameplay/Vitals';

const METERS = [
  ['health', 'Health'],
  ['food', 'Food'],
  ['water', 'Water'],
  ['warmth', 'Warmth'],
] as const;

/**
 * The body's meters (M8.3; user: "minimal HUD that shows when it matters"). Each bar stays hidden
 * while it is comfortably full and fades in once it drops, changes fast, or the pack is open.
 * Breath shows only under water. A red edge flashes when you are hurt; the death card sits here too.
 */
export class VitalsHud {
  readonly el = document.createElement('div');
  private readonly bars = new Map<string, { row: HTMLElement; fill: HTMLElement; shown: number }>();
  private readonly breath = document.createElement('div');
  private readonly breathFill = document.createElement('div');
  private readonly hurt = document.createElement('div');
  private readonly wound = document.createElement('div');
  private readonly death = document.createElement('div');
  private pain = 0;

  constructor(private readonly vitals: Vitals) {
    this.el.className = 'eden-vitals';
    const list = document.createElement('div');
    list.className = 'eden-vitals-list';
    for (const [key, label] of METERS) {
      const row = document.createElement('div');
      row.className = `eden-vital eden-vital-${key}`;
      const name = document.createElement('span');
      name.textContent = label;
      const track = document.createElement('div');
      track.className = 'eden-vital-track';
      const fill = document.createElement('div');
      fill.className = 'eden-vital-fill';
      track.append(fill);
      row.append(name, track);
      list.append(row);
      this.bars.set(key, { row, fill, shown: -1 });
    }
    this.wound.className = 'eden-vital-wound eden-hidden';
    this.wound.textContent = 'Bleeding';
    list.append(this.wound);
    this.breath.className = 'eden-breath eden-hidden';
    this.breathFill.className = 'eden-breath-fill';
    this.breath.append(this.breathFill);
    this.hurt.className = 'eden-hurt';
    this.death.className = 'eden-death eden-hidden';
    this.el.append(this.hurt, list, this.breath, this.death);
  }

  /** `all`: show every meter (the pack is open). */
  update(dt: number, all: boolean, under: boolean): void {
    const v = this.vitals;
    for (const [key] of METERS) {
      const bar = this.bars.get(key)!;
      const value = v[key];
      const on = all || value < (key === 'health' ? 99.5 : 60);
      bar.row.classList.toggle('eden-vital-on', on);
      bar.row.classList.toggle('eden-vital-low', value < 25);
      const pct = Math.round(value);
      if (pct !== bar.shown) {
        bar.shown = pct;
        bar.fill.style.width = `${pct}%`;
      }
    }
    this.wound.classList.toggle('eden-hidden', v.wounds.length === 0);
    const air = under || v.breath < 99;
    this.breath.classList.toggle('eden-hidden', !air);
    if (air) this.breathFill.style.width = `${Math.round(v.breath)}%`;
    // Pain: jumps with a blow, drains away.
    this.pain = Math.min(1, Math.max(this.pain - dt * 1.2, v.hurt > 0.4 ? 0.3 + v.hurt / 25 : 0));
    const low = v.health < 30 ? (30 - v.health) / 60 : 0;
    this.hurt.style.opacity = String(Math.min(1, this.pain + low).toFixed(2));
  }

  showDeath(cause: string, day: number): void {
    this.death.replaceChildren();
    const a = document.createElement('div');
    a.className = 'eden-death-title';
    a.textContent = 'The lantern went out';
    const b = document.createElement('div');
    b.className = 'eden-death-sub';
    b.textContent = `Day ${day}. Taken by ${cause}. What you carried lies where you fell.`;
    this.death.append(a, b);
    this.death.classList.remove('eden-hidden');
  }

  hideDeath(): void {
    this.death.classList.add('eden-hidden');
  }

  dispose(): void {
    this.el.remove();
  }
}
