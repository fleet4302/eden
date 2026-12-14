import { QUALITIES, type SettingsStore, UI_STYLES } from '../core/settings';

const STYLE_NAMES = { ledger: 'Ledger and typewriter', restraint: 'Restraint' } as const;
const QUALITY_NAMES = { high: 'High', medium: 'Medium', low: 'Low' } as const;

/** The game in a page: what there is to do and which key does it. Keys in brackets are dropped on phones. */
const HELP: readonly [string, readonly string[]][] = [
  [
    'Getting about',
    [
      'Walk (W A S D), run (Shift), jump (Space). On a phone: left stick, push it to the rim to run.',
      'Whatever you can use gets an amber outline and says what it does: press (E) or tap it.',
      'The pack (Tab) holds what you carry; the six slots under it are your hands (1 to 6).',
    ],
  ],
  [
    'Staying alive',
    [
      'Food, water, warmth and health show only when they are low. Eat by holding food and pressing (left click).',
      'Berries come from bushes, roots from reeds. Drink by looking at fresh water. The sea is salt.',
      'Cold comes with night, height, snow, rain and being wet. A roof helps; a fire cures it.',
      'Bandages (4 fibre) stop bleeding. If you die, everything you carried waits in a bag where you fell.',
    ],
  ],
  [
    'Making things',
    [
      'Pick something up once and the things made from it appear in the pack. Some need a workbench or a fire.',
      'Dig with your hands or a spade (hold left click); fill with (right click). Build with (B) and the wheel.',
      'A campfire (4 sticks, 3 stones) cooks, warms and keeps the dark back. Set it down by looking at the ground.',
    ],
  ],
  [
    'The night',
    [
      'Without a light, tall things come. They only move when you are not looking. Light holds them at its edge.',
      'Noise carries: chopping, digging, running and above all gunshots call fast things that hunt by sound.',
      'Do not stay in deep water after dark. A torch is 1 stick and 2 fibre.',
    ],
  ],
  [
    'Water',
    [
      'A raft is 3 logs and 3 cord: hold it, look at deep water, launch, board, row with the movement keys.',
      'A rod is 2 sticks, 2 cord and a shell: cast at water, swim the lure, strike on a nibble, then hold to reel and ease off when the fish runs.',
    ],
  ],
  [
    'Land',
    [
      'Deer and rabbits bolt if you come close or run. Wolves come at dusk in the woods and fear fire.',
      'A rabbit will take food from your hand if you hold it out and keep still. Three feeds and it is yours.',
      'A kill lies where it fell: work at it with (E). Hands tear off meat; a knife takes the hide, the bones and the head.',
      'Boar and bear warn before they come: back off when they huff. A carcass left lying draws ravens, then worse.',
      'Strays (hens, sheep, goats, horses, dogs) are won with the food they like. A horse of yours can be ridden.',
      'A mirror lets you change your hair and clothes. More clothes open as you survive, sail, tame and hunt.',
      'Seeds from berries and cuttings from roots grow in about two days. Nothing grows in winter.',
      'Guns are made from parts at a workbench. Rounds are dear. Every shot is heard a long way off.',
      'The bicycle is a frame and two wheels: stand it up, get on, pedal. Mind the hills.',
    ],
  ],
];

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
    private readonly touch = false,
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

  private helpOpen = false;
  /** How to play: every system in a few lines each. Shown in place of the settings. */
  private help(): void {
    const box = document.createElement('div');
    box.className = 'eden-help';
    for (const [title, lines] of HELP) {
      const h = document.createElement('h3');
      h.textContent = title;
      box.append(h);
      for (const line of lines) {
        const p = document.createElement('p');
        p.textContent = this.touch ? line.replace(/ \([^)]*\)/g, '') : line;
        box.append(p);
      }
    }
    this.rows.append(box);
  }

  private cycle<T>(list: readonly T[], current: T): T {
    return list[(list.indexOf(current) + 1) % list.length]!;
  }

  render(): void {
    const s = this.settings.get();
    this.rows.replaceChildren();
    if (this.helpOpen) {
      this.row('Back to the menu', '', () => {
        this.helpOpen = false;
        this.render();
      });
      this.help();
      return;
    }
    this.row(this.view ? 'Resume' : 'Back', '', () => this.toggle(false));
    this.row('How to play', '', () => {
      this.helpOpen = true;
      this.render();
    });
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
