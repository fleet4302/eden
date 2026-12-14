import { events } from '../core/events';
import { TERRAIN_COLORS, TERRAIN_NAMES } from '../data/terrain';
import type { Terraform } from '../gameplay/Terraform';

/**
 * M3 HUD: crosshair, held materials (tap or scroll to choose what to fill with) and a short
 * "saved" note. Plain DOM; the full inventory UI replaces the material list in M4.
 */
export class Hud {
  readonly el = document.createElement('div');
  private readonly cross = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly note = document.createElement('div');
  private noteTimer = 0;
  private offs: (() => void)[] = [];

  constructor(private readonly terraform: Terraform) {
    this.el.className = 'eden-hud';
    this.cross.className = 'eden-cross';
    this.list.className = 'eden-stock';
    this.note.className = 'eden-note';
    this.el.append(this.cross, this.list, this.note);
    this.offs.push(events.on('stock:changed', () => this.renderStock()));
    this.offs.push(
      events.on('save:done', ({ ok }) => this.flash(ok ? 'Saved' : 'Save failed', !ok)),
    );
    this.renderStock();
  }

  /** Crosshair brightens when something is in reach. */
  setAim(inReach: boolean): void {
    this.cross.classList.toggle('eden-cross-on', inReach);
  }

  setVisible(on: boolean): void {
    this.el.classList.toggle('eden-hidden', !on);
  }

  private readingUntil = 0;

  /** A line on the screen. `ms` is how long it stays (longer for something to be read). */
  flash(text: string, warn = false, ms = 1800): void {
    // Something being read is not swept away by a passing remark (only by a warning).
    const now = performance.now();
    if (now < this.readingUntil && !warn && ms <= 3000) return;
    this.readingUntil = ms > 3000 ? now + ms : 0;
    this.note.textContent = text;
    this.note.classList.toggle('eden-note-warn', warn);
    this.note.classList.toggle('eden-note-long', ms > 3000);
    this.note.classList.add('eden-note-on');
    window.clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => this.note.classList.remove('eden-note-on'), ms);
  }

  private renderStock(): void {
    const t = this.terraform;
    this.list.replaceChildren();
    for (const m of t.held()) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'eden-chip';
      if (m === t.selected) chip.classList.add('eden-chip-on');
      const sw = document.createElement('span');
      sw.className = 'eden-swatch';
      sw.style.background = TERRAIN_COLORS[m] ?? '';
      const name = document.createElement('span');
      name.textContent = TERRAIN_NAMES[m] ?? '';
      const count = document.createElement('span');
      count.className = 'eden-count';
      count.textContent = String(t.stock[m]);
      chip.append(sw, name, count);
      chip.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        t.select(m);
      });
      this.list.append(chip);
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    window.clearTimeout(this.noteTimer);
    this.el.remove();
  }
}
