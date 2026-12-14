import './character.css';
import type { Color } from 'three';
import {
  CircleGeometry,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { PersonBody, type People } from '../character/body';
import {
  BACKGROUND_IDS,
  BACKGROUNDS,
  type Character,
  choices,
  DYES,
  HAIR_COLOURS,
  HEIGHT,
  howToUnlock,
  isOpen,
  MARK_NAMES,
  MARKS,
  NONE,
  outfitName,
  type PeopleManifest,
  type Profile,
  randomCharacter,
  SKIN_TONES,
  type Slot,
  type Tab,
  TABS,
  tradeOffs,
  WEIGHT,
  WORN_SLOTS,
  type WornSlot,
} from '../character/character';

const TAB_NAMES: Record<Tab, string> = {
  body: 'Body',
  face: 'Face',
  hair: 'Hair',
  marks: 'Marks',
  clothes: 'Clothes',
  background: 'Past',
  name: 'Name',
};
const SLOT_NAMES: Record<WornSlot, string> = {
  hat: 'Head',
  top: 'Top',
  legs: 'Legs',
  feet: 'Feet',
  back: 'Back',
};

/** A lamp-lit surface for the preview: the converted pieces carry sRGB vertex colours. */
function lampMaterial(tint: Color): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    color: tint,
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
    metalness: 0,
  });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n#ifdef USE_COLOR\n vColor.rgb = pow(vColor.rgb, vec3(2.2));\n#endif',
    );
  };
  return m;
}

export interface CharacterScreenOptions {
  touch: boolean;
  profile: Profile;
  /** Which tabs to offer (a mirror offers fewer). */
  tabs?: readonly Tab[];
  heading?: string;
  begin?: string;
  /** Called when a look is saved, so the profile can be written. */
  onProfile?: () => void;
}

/**
 * The character screen (character creation, 2026-12-13): a dark room, one lantern, you turning
 * slowly in it, and beside you everything you can change. It is its own small renderer over
 * the paused world. `open()` resolves with the finished character.
 */
export class CharacterScreen {
  readonly el = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly panel = document.createElement('div');
  private readonly content = document.createElement('div');
  private readonly tabBar = document.createElement('div');
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, 0.1, 30);
  private readonly lamp = new PointLight('#ffb466', 26, 12, 1.5);
  private readonly person: PersonBody;
  private readonly tabs: readonly Tab[];
  private readonly locks = new Set<Tab>();
  private readonly target = new Vector3(0, 1, 0);
  private readonly want = new Vector3(0, 1, 0);
  private dist = 4.6;
  private wantDist = 4.6;
  private turn = 0.5;
  private dragging = false;
  private idle = 0;
  private raf = 0;
  private last = 0;
  private done: ((c: Character) => void) | null = null;
  private seed = (Date.now() % 2147483646) + 1;
  private look = 0;
  tab: Tab;
  character!: Character;
  /** How many frames the preview has drawn (for tests). */
  frames = 0;

  constructor(
    people: People,
    private readonly manifest: PeopleManifest,
    private readonly opts: CharacterScreenOptions,
  ) {
    this.tabs = opts.tabs ?? TABS;
    this.tab = this.tabs[0]!;
    this.el.className = `eden-char eden-hidden${opts.touch ? ' eden-char-touch' : ''}`;
    this.canvas.className = 'eden-char-view';
    this.panel.className = 'eden-char-panel';
    const title = document.createElement('div');
    title.className = 'eden-char-title';
    title.textContent = opts.heading ?? 'Who are you';
    this.tabBar.className = 'eden-char-tabs';
    this.content.className = 'eden-char-content';
    const bar = document.createElement('div');
    bar.className = 'eden-char-bar';
    const full = this.tabs.length === TABS.length;
    bar.append(
      this.button('Randomise', () => this.randomise(), 'eden-char-random'),
      ...(full
        ? [
            this.button('Save look', () => this.saveLook(), 'eden-char-save'),
            this.button('Next saved look', () => this.loadLook(), 'eden-char-load'),
          ]
        : []),
      this.button(opts.begin ?? 'Begin', () => this.finish(), 'eden-char-begin'),
    );
    this.panel.append(title, this.tabBar, this.content, bar);
    this.el.append(this.canvas, this.panel);
    for (const type of ['pointerdown', 'mousedown', 'click', 'keydown', 'keyup', 'wheel'] as const)
      this.el.addEventListener(type, (e) => e.stopPropagation());

    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setClearColor('#070605');
    this.scene.add(new HemisphereLight('#56616c', '#1c140e', 1.5));
    this.lamp.position.set(1.3, 2.1, 2.2);
    this.scene.add(this.lamp);
    const floor = new Mesh(
      new CircleGeometry(2.6, 24),
      new MeshStandardMaterial({ color: '#1b1612', roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    this.person = new PersonBody(people, lampMaterial, false);
    this.scene.add(this.person.root);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.idle = 0;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.dragging) this.turn += e.movementX * 0.012;
    });
    const up = () => (this.dragging = false);
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  private rand = (): number => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;

  private button(text: string, act: () => void, cls = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `eden-char-btn ${cls}`.trim();
    b.textContent = text;
    b.addEventListener('click', act);
    return b;
  }

  private get unlocked(): ReadonlySet<string> {
    return new Set(this.opts.profile.unlocked);
  }

  /** Show the screen and wait for Begin. */
  open(start: Character): Promise<Character> {
    this.character = structuredClone(start);
    this.el.classList.remove('eden-hidden');
    document.body.classList.add('eden-char-open');
    this.render();
    void this.person.show(this.character);
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.draw(Math.min(0.1, (now - this.last) / 1000), now / 1000);
      this.last = now;
    };
    this.raf = requestAnimationFrame(loop);
    return new Promise((resolve) => (this.done = resolve));
  }

  get isOpen(): boolean {
    return this.done !== null;
  }

  private finish(): void {
    const c = this.character;
    c.name = c.name.trim() || 'Nobody';
    cancelAnimationFrame(this.raf);
    this.el.classList.add('eden-hidden');
    document.body.classList.remove('eden-char-open');
    const done = this.done;
    this.done = null;
    done?.(c);
  }

  /** One frame of the preview. Public so a test can step it. */
  draw(dt: number, time: number): void {
    const w = this.canvas.clientWidth || 640;
    const h = this.canvas.clientHeight || 720;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (
      this.canvas.width !== Math.floor(w * ratio) ||
      this.canvas.height !== Math.floor(h * ratio)
    ) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    // Turns slowly by itself until you take hold of it.
    this.idle += dt;
    if (!this.dragging && this.idle > 2.5) this.turn += dt * 0.25;
    this.person.root.rotation.y = this.turn;
    this.person.update(dt);
    // The lantern breathes.
    this.lamp.intensity = 26 + Math.sin(time * 9.1) * 1.4 + Math.sin(time * 23.7) * 0.8;
    const close = this.tab === 'face' || this.tab === 'hair' || this.tab === 'marks';
    const tall = (this.character?.height ?? 1) * 1.8;
    this.want.set(0, close ? tall * 0.9 : tall * 0.52, 0);
    this.wantDist = close ? 1.7 : h > w * 1.2 ? 5.4 : 4.4;
    const k = Math.min(1, dt * 4);
    this.target.lerp(this.want, k);
    this.dist += (this.wantDist - this.dist) * k;
    this.camera.position.set(0, this.target.y + 0.12, this.dist);
    this.camera.lookAt(this.target);
    this.renderer.render(this.scene, this.camera);
    this.frames++;
  }

  private changed(rebuild = false): void {
    void this.person.show(this.character);
    if (rebuild) this.render();
  }

  private randomise(): void {
    this.character = randomCharacter(
      this.manifest,
      this.rand,
      this.unlocked,
      // A mirror only rolls what it offers.
      new Set([...this.locks, ...TABS.filter((t) => !this.tabs.includes(t))]),
      this.character,
    );
    this.changed(true);
  }

  private saveLook(): void {
    const looks = this.opts.profile.looks;
    looks.unshift({ name: this.character.name, character: structuredClone(this.character) });
    looks.length = Math.min(looks.length, 12);
    this.opts.onProfile?.();
    this.note(`Saved “${this.character.name}”. It will be here in every new world.`);
  }

  private loadLook(): void {
    const looks = this.opts.profile.looks;
    if (!looks.length) return this.note('No saved looks yet.');
    const l = looks[this.look++ % looks.length]!;
    this.character = structuredClone(l.character);
    this.changed(true);
    this.note(`Loaded “${l.name}”.`);
  }

  private note(text: string): void {
    let n = this.panel.querySelector('.eden-char-note');
    if (!n) {
      n = document.createElement('div');
      n.className = 'eden-char-note';
      this.panel.append(n);
    }
    n.textContent = text;
  }

  // Building blocks for the tabs.
  private heading(text: string): void {
    const h = document.createElement('div');
    h.className = 'eden-char-h';
    h.textContent = text;
    this.content.append(h);
  }

  private options(
    list: readonly { label: string; on: boolean; act?: () => void; sub?: string; key?: string }[],
    cls = '',
  ): void {
    const wrap = document.createElement('div');
    wrap.className = `eden-char-opts ${cls}`.trim();
    for (const o of list) {
      const b = this.button(o.label, () => o.act?.(), `eden-char-opt${o.on ? ' on' : ''}`);
      if (!o.act) b.disabled = true;
      if (o.key) b.dataset.key = o.key;
      if (o.sub) {
        const s = document.createElement('small');
        s.textContent = o.sub;
        b.append(s);
      }
      wrap.append(b);
    }
    this.content.append(wrap);
  }

  private swatches(
    colours: readonly string[],
    on: number | string,
    pick: (i: number) => void,
  ): void {
    const wrap = document.createElement('div');
    wrap.className = 'eden-char-swatches';
    colours.forEach((hex, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `eden-char-swatch${on === i || on === hex ? ' on' : ''}`;
      b.style.background = hex;
      b.title = hex;
      b.addEventListener('click', () => pick(i));
      wrap.append(b);
    });
    this.content.append(wrap);
  }

  private slider(
    label: string,
    range: readonly [number, number],
    value: number,
    set: (v: number) => void,
  ): void {
    const row = document.createElement('label');
    row.className = 'eden-char-slider';
    const l = document.createElement('span');
    l.textContent = label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.value = String(Math.round(((value - range[0]) / (range[1] - range[0])) * 100));
    input.addEventListener('input', () => {
      set(range[0] + (Number(input.value) / 100) * (range[1] - range[0]));
      this.changed();
      this.lines();
    });
    row.append(l, input);
    this.content.append(row);
  }

  /** The trade-off lines under the body sliders. */
  private lines(): void {
    const box = this.content.querySelector('.eden-char-lines');
    if (!box) return;
    box.replaceChildren(
      ...tradeOffs(this.character).map((t) => {
        const d = document.createElement('div');
        d.textContent = t;
        return d;
      }),
    );
  }

  private render(): void {
    const c = this.character;
    const m = this.manifest;
    this.tabBar.replaceChildren(
      ...this.tabs.map((t) => {
        const b = this.button(
          TAB_NAMES[t],
          () => {
            this.tab = t;
            this.render();
          },
          `eden-char-tab${t === this.tab ? ' on' : ''}`,
        );
        b.dataset.tab = t;
        return b;
      }),
    );
    this.content.replaceChildren();
    const set = <K extends keyof Character>(k: K, v: Character[K]) => {
      c[k] = v;
      this.changed(true);
    };
    const tab = this.tab;
    if (tab === 'body') {
      this.options([
        { label: 'Man', on: c.body === 'man', act: () => this.swapBody('man') },
        { label: 'Woman', on: c.body === 'woman', act: () => this.swapBody('woman') },
      ]);
      this.heading('Skin');
      this.swatches(SKIN_TONES, c.skin, (i) => set('skin', i));
      this.heading('Build');
      this.slider('Height', HEIGHT, c.height, (v) => (c.height = v));
      this.slider('Weight', WEIGHT, c.weight, (v) => (c.weight = v));
      const lines = document.createElement('div');
      lines.className = 'eden-char-lines';
      this.content.append(lines);
      this.lines();
    } else if (tab === 'face') {
      this.options(
        choices(m, c.body, 'face').map((f, i) => ({
          label: `Face ${i + 1}`,
          on: c.face === f,
          act: () => set('face', f),
        })),
      );
    } else if (tab === 'hair') {
      this.options(
        choices(m, c.body, 'hair').map((f, i) => ({
          label: f === NONE ? 'Shaved' : `Hair ${i}`,
          on: c.hair === f,
          act: () => set('hair', f),
        })),
      );
      this.heading('Colour');
      this.swatches(HAIR_COLOURS, c.hairColour, (i) => set('hairColour', i));
      if (c.body === 'man') {
        this.heading('Beard');
        this.options(
          choices(m, c.body, 'beard').map((f) => ({
            label: f === NONE ? 'None' : f.charAt(0).toUpperCase() + f.slice(1),
            on: c.beard === f,
            act: () => set('beard', f),
          })),
        );
      }
      if (c.worn.hat !== NONE)
        this.heading('Your hat covers your hair. Take it off under Clothes to see.');
    } else if (tab === 'marks') {
      this.options(
        MARKS.map((k) => ({
          label: MARK_NAMES[k],
          on: c.marks.includes(k),
          act: () =>
            set('marks', c.marks.includes(k) ? c.marks.filter((x) => x !== k) : [...c.marks, k]),
        })),
        'eden-char-col',
      );
      this.heading('Dirt');
      this.slider('Clean to filthy', [0, 1], c.dirt, (v) => (c.dirt = v));
    } else if (tab === 'clothes') {
      for (const slot of WORN_SLOTS) {
        this.heading(SLOT_NAMES[slot]);
        this.options(
          choices(m, c.body, slot as Slot).map((p) => {
            const open = isOpen(c.body, p, this.unlocked);
            return {
              label: outfitName(p),
              on: c.worn[slot] === p,
              key: `${slot}:${p}`,
              ...(open
                ? {
                    act: () => {
                      c.worn[slot] = p;
                      this.changed(true);
                    },
                  }
                : { sub: howToUnlock(p) }),
            };
          }),
        );
        const piece = m[c.body].pieces[slot]?.[c.worn[slot]];
        if (piece?.dye)
          this.swatches([piece.dye, ...DYES], c.dyes[slot] || piece.dye, (i) => {
            c.dyes[slot] = i === 0 ? '' : DYES[i - 1]!;
            this.changed(true);
          });
      }
    } else if (tab === 'background') {
      this.options(
        BACKGROUND_IDS.map((id) => ({
          label: BACKGROUNDS[id].name,
          on: c.background === id,
          sub: `${BACKGROUNDS[id].brings}. ${BACKGROUNDS[id].edge}`,
          act: () => set('background', id),
        })),
        'eden-char-col',
      );
    } else {
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 18;
      input.value = c.name;
      input.className = 'eden-char-name';
      input.placeholder = 'Your name';
      input.addEventListener('input', () => (c.name = input.value));
      this.content.append(input);
      this.heading('It goes on the bag you leave behind when you die.');
    }
    if (this.tabs.length > 1) {
      const keep = document.createElement('label');
      keep.className = 'eden-char-keep';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = this.locks.has(tab);
      box.addEventListener('change', () => {
        if (box.checked) this.locks.add(tab);
        else this.locks.delete(tab);
      });
      keep.append(box, ` Keep ${TAB_NAMES[tab].toLowerCase()} when randomising`);
      this.content.append(keep);
    }
  }

  /** The other body has its own faces, hair and clothes: carry over what has a match. */
  private swapBody(body: 'man' | 'woman'): void {
    const c = this.character;
    if (c.body === body) return;
    const fresh = randomCharacter(this.manifest, this.rand, this.unlocked);
    const next = randomCharacter(this.manifest, this.rand, this.unlocked, new Set(['body']), {
      ...fresh,
      body,
    });
    this.character = {
      ...next,
      name: c.name,
      background: c.background,
      skin: c.skin,
      hairColour: c.hairColour,
      height: c.height,
      weight: c.weight,
      marks: c.marks,
      dirt: c.dirt,
      dyes: c.dyes,
    };
    this.changed(true);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.person.dispose();
    this.renderer.dispose();
    this.el.remove();
  }
}
