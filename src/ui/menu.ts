import { QUALITIES, type SettingsStore, UI_STYLES } from '../core/settings';

const STYLE_NAMES = { ledger: 'Ledger and typewriter', restraint: 'Restraint' } as const;
const QUALITY_NAMES = { high: 'High', medium: 'Medium', low: 'Low' } as const;

/**
 * The pause menu: resume and the settings, among them the UI style (user, 2026-12-10: "in the
 * actual game settings"). Opens when the mouse is let go with Esc, with P, or from the Menu
 * button on a phone. While it is open the whole world stands still (feel pass C).
 */
export class GameMenu {
  readonly el = document.createElement('div');
  private readonly rows = document.createElement('div');
  open = false;

  constructor(
    private readonly settings: SettingsStore,
    private readonly onChange: () => void,
    private readonly onResume: () => void,
    /** Third-person view: read and flip. Null on the title screen, where there is no view yet. */
    private readonly view: { get(): boolean; flip(): void } | null,
    /** Save and go back to the title screen. Null on the title screen itself. */
    private readonly quit: (() => void) | null = null,
  ) {
    this.el.className = 'eden-menu eden-hidden';
    const panel = document.createElement('div');
    panel.className = 'eden-menu-panel';
    const title = document.createElement('div');
    title.className = 'eden-menu-title';
    title.textContent = view ? 'Lanternfall' : 'Settings';
    const sub = document.createElement('div');
    sub.className = 'eden-menu-sub';
    sub.textContent = view ? 'Paused. The world saves by itself.' : 'Kept for every world.';
    this.rows.className = 'eden-menu-rows';
    panel.append(title, this.rows, sub);
    this.el.append(panel);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.render();
  }

  private row(label: string, value: string, act: () => void): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'eden-menu-row';
    const l = document.createElement('span');
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'eden-menu-value';
    v.textContent = value;
    b.append(l, v);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      act();
      this.render();
    });
    this.rows.append(b);
  }

  /** A slider row, 0..100%. */
  private slider(label: string, value: number, set: (v: number) => void): void {
    const row = document.createElement('label');
    row.className = 'eden-menu-row eden-menu-slider';
    const l = document.createElement('span');
    l.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.value = String(Math.round(value * 100));
    const v = document.createElement('span');
    v.className = 'eden-menu-value';
    v.textContent = `${input.value}%`;
    input.addEventListener('input', () => {
      v.textContent = `${input.value}%`;
      set(Number(input.value) / 100);
      this.onChange();
    });
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
    row.append(l, input, v);
    this.rows.append(row);
  }

  private cycle<T>(list: readonly T[], current: T): T {
    return list[(list.indexOf(current) + 1) % list.length]!;
  }

  render(): void {
    const s = this.settings.get();
    this.rows.replaceChildren();
    this.row(this.view ? 'Resume' : 'Back', '', () => this.toggle(false));
    this.row('UI style', STYLE_NAMES[s.uiStyle], () => {
      this.settings.set('uiStyle', this.cycle(UI_STYLES, s.uiStyle));
      this.onChange();
    });
    this.row('Quality', QUALITY_NAMES[s.quality], () => {
      this.settings.set('quality', this.cycle(QUALITIES, s.quality));
      this.onChange();
    });
    this.row('Look speed', `${Math.round(s.mouseSensitivity * 100)}%`, () => {
      const next =
        s.mouseSensitivity >= 1.95 ? 0.5 : Math.round((s.mouseSensitivity + 0.25) * 100) / 100;
      this.settings.set('mouseSensitivity', next);
      this.onChange();
    });
    const view = this.view;
    if (view)
      this.row('View', view.get() ? 'Over the shoulder' : 'First person', () => view.flip());
    this.row('Invert look up/down', s.invertY ? 'On' : 'Off', () => {
      this.settings.set('invertY', !s.invertY);
      this.onChange();
    });
    this.slider('Volume', s.masterVolume, (v) => this.settings.set('masterVolume', v));
    this.slider('Effects', s.effectsVolume, (v) => this.settings.set('effectsVolume', v));
    this.slider('Ambience', s.ambienceVolume, (v) => this.settings.set('ambienceVolume', v));
    this.slider('Interface', s.uiVolume, (v) => this.settings.set('uiVolume', v));
    const quit = this.quit;
    if (quit) this.row('Quit to title', '', quit);
  }

  toggle(open = !this.open): void {
    if (open === this.open) return;
    this.open = open;
    this.el.classList.toggle('eden-hidden', !open);
    if (open) this.render();
    else this.onResume();
  }

  dispose(): void {
    this.el.remove();
  }
}
