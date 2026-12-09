import type { WebGLRenderer } from 'three';
import { FONTS, PALETTE } from '../data/palette';

interface PerfRow {
  label: string;
  value: () => string;
}

/**
 * Custom perf panel: frame ms, fps, draw calls, triangles, geometries/textures, JS heap.
 * M1 adds chunk/worker rows via addRow(). Updates 4×/s to stay cheap.
 */
export class PerfOverlay {
  readonly el: HTMLDivElement;
  private rows: PerfRow[] = [];
  private cells = new Map<string, HTMLSpanElement>();
  private lastUpdate = 0;
  private frames = 0;
  private frameMsSum = 0;
  private fps = 0;
  private frameMs = 0;

  constructor(renderer: WebGLRenderer) {
    this.el = document.createElement('div');
    this.el.className = 'eden-perf';
    Object.assign(this.el.style, {
      position: 'fixed',
      top: '8px',
      right: '8px',
      minWidth: '168px',
      padding: '6px 10px 8px',
      background: PALETTE.ui.well,
      border: `1px solid ${PALETTE.ui.brass}`,
      borderRadius: '2px',
      color: PALETTE.ui.ink,
      font: `500 14px/18px ${FONTS.sans}`,
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      pointerEvents: 'none',
      zIndex: '20',
    } satisfies Partial<CSSStyleDeclaration>);
    const header = document.createElement('div');
    header.textContent = 'Perf';
    Object.assign(header.style, {
      margin: '-6px -10px 6px',
      padding: '2px 10px',
      background: PALETTE.ui.crimson,
      fontWeight: '700',
    });
    this.el.appendChild(header);

    const info = renderer.info;
    this.addRow('fps', () => this.fps.toFixed(0));
    this.addRow('frame', () => `${this.frameMs.toFixed(2)} ms`);
    this.addRow('draws', () => String(info.render.calls));
    this.addRow('tris', () => info.render.triangles.toLocaleString());
    this.addRow('geo / tex', () => `${info.memory.geometries} / ${info.memory.textures}`);
    this.addRow('heap', () => {
      const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      return m ? `${(m.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'n/a';
    });
  }

  addRow(label: string, value: () => string): void {
    this.rows.push({ label, value });
    const row = document.createElement('div');
    Object.assign(row.style, { display: 'flex', justifyContent: 'space-between', gap: '12px' });
    const l = document.createElement('span');
    l.textContent = label;
    l.style.color = PALETTE.ui.inkSoft;
    const v = document.createElement('span');
    v.style.fontVariantNumeric = 'tabular-nums';
    row.append(l, v);
    this.el.appendChild(row);
    this.cells.set(label, v);
  }

  /** Call once per rendered frame, after render. */
  frame(frameDtSeconds: number, now = performance.now()): void {
    this.frames++;
    this.frameMsSum += frameDtSeconds * 1000;
    const elapsed = now - this.lastUpdate;
    if (elapsed < 250) return;
    this.fps = (this.frames * 1000) / elapsed;
    this.frameMs = this.frameMsSum / this.frames;
    this.frames = 0;
    this.frameMsSum = 0;
    this.lastUpdate = now;
    for (const r of this.rows) {
      const cell = this.cells.get(r.label);
      if (cell) cell.textContent = r.value();
    }
  }

  setVisible(v: boolean): void {
    this.el.style.display = v ? '' : 'none';
  }

  dispose(): void {
    this.el.remove();
  }
}
