import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Matrix4,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { type Deed, People, PersonBody, poseFor } from '../character/body';
import {
  BACKGROUNDS,
  type Character,
  type Effects,
  effectsOf,
  learn,
  loadProfile,
  type Milestone,
  MIRROR_TABS,
  outfitName,
  type Profile,
  randomCharacter,
  reach,
  repair,
  saveProfile,
  SKIN_TONES,
} from '../character/character';
import { TRACKS, type Animals } from '../gameplay/Animals';
import type { Builder } from '../gameplay/Builder';
import { createLitMaterial } from '../render/edenLit';
import { CharacterScreen } from '../ui/characterScreen';
import { PropType } from '../world/props';
import type { Angling } from './angling';
import type { GameCtx } from './context';
import type { Vehicles } from './vehicles';

export interface PersonaHooks {
  animals: Animals;
  builder: Builder;
  vehicles: Vehicles;
  angling: Angling;
  growPack(rows: number): void;
  /** Props of a type near a point, as flat [x, y, z, …] runs of five. */
  near(type: number, x: number, z: number, r: number, out: number[]): number[];
  /** The item in the hand, or null. */
  held(): string | null;
  /** Other things worth finding that the game knows of near the player (hives, dams). */
  sites(): { key: string; name: string; x: number; z: number }[];
}

interface Mark {
  key: string;
  name: string;
  x: number;
  z: number;
}
/** In first person the body stands this far behind the eyes (m), so the chest is not in the lens. */
export const FIRST = { back: 0.21, arms: 1.45, wrist: 0.12, drop: -0.01 } as const;
const basis = (
  x: [number, number, number],
  y: [number, number, number],
  z: [number, number, number],
) =>
  new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)),
  );
/**
 * How the body's rest axes sit in a viewmodel hand's frame. At rest the right arm lies along
 * -x with the back of the hand up (+y) and the thumb forward (+z); the left is its mirror. A
 * viewmodel fist has the haft along y, the back of the hand outward and the forearm behind it
 * (+z); an open hand lies palm down with the fingers away from you (-z).
 */
const PALM = {
  rightFist: basis([0, 0, 1], [1, 0, 0], [0, 1, 0]),
  rightOpen: basis([0, 0, 1], [0, 1, 0], [-1, 0, 0]),
  leftOpen: basis([0, 0, -1], [0, 1, 0], [1, 0, 0]),
  leftFist: basis([0, 0, -1], [-1, 0, 0], [0, 1, 0]),
};
export const MAP = { caves: 2000, props: 420, found: 14 } as const;
const COMPASS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
];
/** Which way a point lies, in words. North is -z. */
export function bearing(dx: number, dz: number): string {
  const a = Math.atan2(dx, -dz);
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]!;
}

const PLAIN: Effects = effectsOf({ height: 1, weight: 1, background: 'medic' } as Character);

/**
 * You, in the game (character creation, 2026-12-13): the screen that asks who you are when a
 * new world begins, the body that is drawn for it (seen in third person, a shadow in first),
 * what your build and past change, the mirror, the clothes you unlock, and the Drifter's map.
 */
export class Persona {
  readonly people = new People();
  readonly profile: Profile = loadProfile();
  readonly person: PersonBody;
  readonly group = new Group();
  character: Character | null = null;
  /** The player made (or loaded) this person; false for the stand-in a test is given. */
  chosen = false;
  effects: Effects = { ...PLAIN, heal: 1 };
  /** The creation screen or a mirror is up: the world waits. */
  open = false;
  screen: CharacterScreen | null = null;
  readonly mapFound = new Set<string>();
  /** What the map marks now. */
  mark: Mark | null = null;
  private readonly beacon: Mesh;
  private shownDirt = 0;
  private dirtIn = 5;
  private markIn = 0;
  private readonly scratch: number[] = [];

  constructor(
    private readonly g: GameCtx,
    private readonly hooks: PersonaHooks,
  ) {
    this.person = new PersonBody(this.people, (tint: Color) =>
      createLitMaterial({ name: 'EdenPerson', tint }),
    );
    this.person.root.visible = false;
    // The mark the map leads to: a faint pale thread of light, seen only with the map in hand.
    const geo = new CylinderGeometry(0.35, 0.35, 90, 6, 1, true);
    geo.translate(0, 45, 0);
    this.beacon = new Mesh(
      geo,
      new MeshBasicMaterial({
        color: '#d9cfae',
        transparent: true,
        opacity: 0.22,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.beacon.visible = false;
    this.beacon.frustumCulled = false;
    this.group.add(this.person.root, this.beacon);
    this.group.name = 'persona';
    void this.people.ready();
  }

  /**
   * Called once the world is loaded. A saved world brings its character back; a new one asks
   * (or, when `ask` is false, takes an ordinary survivor so tests need not click through).
   */
  async begin(saved: Partial<Character> | undefined, ask: boolean): Promise<void> {
    this.open = ask && !saved;
    const m = await this.people.ready();
    if (!m) {
      this.open = false;
      return;
    }
    if (saved) {
      this.set(repair(m, saved), false);
      return;
    }
    let c = repair(m, null);
    if (ask) {
      let seed = (Date.now() % 2147483646) + 1;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      c = await this.ask(randomCharacter(m, rand, new Set(this.profile.unlocked)), false);
    }
    // Driven by a test, nobody chose this person: it is a body to look at, with no past and
    // no edge, so every other test still starts from empty hands and ordinary numbers.
    if (ask) this.set(c, true);
    else {
      this.character = c;
      this.look();
    }
  }

  private async ask(start: Character, mirror: boolean): Promise<Character> {
    const m = this.people.manifest!;
    this.open = true;
    const screen = new CharacterScreen(this.people, m, {
      touch: this.g.touch,
      profile: this.profile,
      onProfile: () => saveProfile(this.profile),
      ...(mirror ? { tabs: MIRROR_TABS, heading: 'The mirror', begin: 'Done' } : {}),
    });
    this.screen = screen;
    document.body.append(screen.el);
    if (document.pointerLockElement) document.exitPointerLock();
    const c = await screen.open(start);
    screen.dispose();
    this.screen = null;
    this.open = false;
    return c;
  }

  /** Take this character on. `fresh`: a new life, so the past hands over what it brings. */
  private set(c: Character, fresh: boolean): void {
    const { g, hooks } = this;
    this.character = c;
    this.chosen = true;
    const e = (this.effects = effectsOf(c));
    g.player.stride = e.speed;
    g.vitals.effort = 1 / e.stamina;
    hooks.animals.trackLife = TRACKS.keep * e.tracks;
    hooks.animals.seen = e.seen;
    hooks.builder.thrift = e.wood;
    hooks.vehicles.pace = e.boats;
    hooks.angling.keen = 1 / e.bite;
    if (fresh) {
      if (e.packRows > 0) hooks.growPack(e.packRows);
      g.collect(BACKGROUNDS[c.background].items);
    }
    this.look();
  }

  /** Redraw the body and the first-person hands from the record. */
  private look(): void {
    const c = this.character;
    const m = this.people.manifest;
    if (!c || !m) return;
    this.shownDirt = c.dirt;
    void this.person.show(c);
    const top = m[c.body].pieces.top?.[c.worn.top];
    const skin = new Color(SKIN_TONES[c.skin] ?? SKIN_TONES[2]).lerp(
      new Color('#3a3026'),
      c.dirt * 0.4,
    );
    // Bare-armed tops leave the sleeve as skin would look odd on the blocky forearm: keep cloth.
    this.g.viewmodel.setLook(`#${skin.getHexString()}`, c.dyes.top || top?.dye || '#3f3a34');
  }

  /** A mirror on the wall: hair, beard, marks, dirt and clothes. */
  mirror(): void {
    const c = this.character;
    if (!c || this.open || !this.people.manifest) return;
    void this.ask(c, true).then((next) => {
      this.character = next;
      this.look();
    });
  }

  /** Something worth remembering was done: it may open clothes in every world from now on. */
  milestone(m: Milestone): void {
    const fresh = reach(this.profile, m);
    if (!fresh.length) return;
    saveProfile(this.profile);
    this.g.flash(`New clothes to wear: ${fresh.map(outfitName).join(', ')}. Change at a mirror.`);
  }

  /** A pattern read: opens one outfit for good. Returns its name, or null if all are open. */
  learnPattern(): string | null {
    const got = learn(this.profile, Math.random);
    if (!got) return null;
    saveProfile(this.profile);
    return outfitName(got);
  }

  /** The nearest thing worth finding that the map has not already led to. */
  private nearest(): Mark | null {
    const { g, hooks } = this;
    const p = g.player.pos;
    const all: Mark[] = [];
    for (const c of g.generated.cavesNear(p.x, p.z, MAP.caves))
      all.push({ key: `cave:${c.id}`, name: 'a cave mouth', x: c.mouth.x, z: c.mouth.z });
    for (const [type, word, name] of [
      [PropType.Wreck, 'wreck', 'a wreck'],
      [PropType.Camp, 'camp', 'an old camp'],
      [PropType.StiltHut, 'hut', 'a hut on stilts'],
    ] as const) {
      const out = hooks.near(type, p.x, p.z, MAP.props, this.scratch);
      for (let i = 0; i < out.length; i += 5)
        all.push({
          key: `${word}:${Math.round(out[i]!)}:${Math.round(out[i + 2]!)}`,
          name,
          x: out[i]!,
          z: out[i + 2]!,
        });
    }
    all.push(...hooks.sites());
    let best: Mark | null = null;
    let bestD = Infinity;
    for (const m of all) {
      if (this.mapFound.has(m.key)) continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      // Not the thing you are already standing on.
      if (d < MAP.found) {
        this.mapFound.add(m.key);
        continue;
      }
      if (d < bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  /** Use the map in the hand: it says where its mark is. */
  readMap(): void {
    this.mark = this.nearest();
    const p = this.g.player.pos;
    const m = this.mark;
    if (!m) {
      this.g.flash('The map shows nothing near that you have not already found.');
      return;
    }
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    this.g.flash(
      `The map marks ${m.name}, about ${Math.round(d / 10) * 10} m to the ${bearing(m.x - p.x, m.z - p.z)}.`,
    );
  }

  /** Every fixed tick. */
  tick(dt: number): void {
    const { g } = this;
    const c = this.character;
    if (!c) return;
    const p = g.player.pos;
    // Dirt comes with hard going and goes in water.
    if (g.player.swimming) c.dirt = Math.max(0, c.dirt - dt / 40);
    else if (g.intent.sprint) c.dirt = Math.min(1, c.dirt + dt / 1800);
    if ((this.dirtIn -= dt) <= 0) {
      this.dirtIn = 5;
      if (Math.abs(c.dirt - this.shownDirt) > 0.08) {
        if (c.dirt < this.shownDirt) g.flash('The water takes the dirt off you.');
        this.look();
      }
      if (this.hooks.vehicles.riding) this.milestone('boat');
    }
    // The map: reaching its mark moves it on to the next.
    if ((this.markIn -= dt) <= 0) {
      this.markIn = 1;
      const holding = this.hooks.held() === 'map-hand';
      if (holding && !this.mark) this.mark = this.nearest();
      const m = this.mark;
      if (m && Math.hypot(m.x - p.x, m.z - p.z) < MAP.found) {
        this.mapFound.add(m.key);
        this.mark = this.nearest();
        g.flash(
          this.mark
            ? `Found. The map's next mark is ${this.mark.name}, to the ${bearing(this.mark.x - p.x, this.mark.z - p.z)}.`
            : 'Found. The map has nothing more to show near here.',
        );
      }
      this.beacon.visible = holding && this.mark !== null;
      if (this.mark)
        this.beacon.position.set(
          this.mark.x,
          g.generated.heightAt(this.mark.x, this.mark.z),
          this.mark.z,
        );
    }
  }

  private deed: Deed | null = null;
  private tool: Object3D | null = null;
  /** A one-shot move for the body: a swing, a reach, a flinch. */
  act(d: Deed): void {
    this.deed = d;
  }

  private readonly at: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly turn: [Quaternion, Quaternion] = [new Quaternion(), new Quaternion()];
  /** Put a hand where the viewmodel holds one: the wrist a palm's length behind it, turned to match. */
  private place(side: 'L' | 'R', g: Object3D, palm: Quaternion): void {
    const i = side === 'R' ? 0 : 1;
    const p = g.localToWorld(this.at[i].set(0, FIRST.drop, FIRST.wrist));
    this.person.reach(side, p, g.getWorldQuaternion(this.turn[i]).multiply(palm));
  }

  /** The body is standing in for the old hands this frame. */
  get embodied(): boolean {
    return this.person.root.visible;
  }

  /**
   * Every frame: stand the body where the player is, in the pose they are in, with what they
   * hold in its hand. In first person it stands a little behind the eyes, headless to the
   * camera, leaning with the look so its arms come into view.
   */
  frame(
    dt: number,
    feetX: number,
    feetY: number,
    feetZ: number,
    thirdPerson: boolean,
    show: boolean,
    held: string | null,
    tool: Object3D | null,
  ): void {
    const root = this.person.root;
    root.visible = show && this.character !== null && this.person.shown !== null;
    if (!root.visible) return;
    const { player, vitals } = this.g;
    const f = player.forward;
    const h = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / h;
    const fz = f.z / h;
    const back = thirdPerson ? 0 : FIRST.back;
    root.position.set(feetX - fx * back, feetY, feetZ - fz * back);
    // The models face +z; the player looks down -z.
    root.rotation.y = player.yaw + Math.PI;
    this.person.firstPerson(!thirdPerson);
    // From outside the trunk leans a little with the look; from inside it would put your
    // chest in your eyes, so it stays upright and you look down along yourself.
    this.person.look(thirdPerson ? player.pitch * 0.5 : 0);
    this.person.carry(
      held === 'pistol' || held === 'rifle' ? 'gun' : held ? 'tool' : 'none',
      tool !== null,
    );
    // In first person your arms reach to where the hands are held in view (the placing and the
    // swings stay the viewmodel's); seen from outside, the pack's own clips move them.
    const vm = this.g.viewmodel;
    vm.ownArms(true);
    const first = !thirdPerson && vm.group.visible;
    this.person.armLength(first ? FIRST.arms : 1);
    if (first) {
      vm.group.updateWorldMatrix(true, true);
      const bare = vm.leftHand === vm.leftOpen;
      this.place('R', vm.rightHand, bare ? PALM.rightOpen : PALM.rightFist);
      const left = vm.leftHand;
      if (left) this.place('L', left, bare ? PALM.leftOpen : PALM.leftFist);
      else this.person.reach('L', null);
    } else {
      this.person.reach('R', null);
      this.person.reach('L', null);
    }
    // The thing held: in the viewmodel's hand in first person, in the body's own from outside.
    const home = first || !tool ? vm.holder : this.person.grip;
    if (tool !== this.tool) {
      if (this.tool && this.tool.parent !== vm.holder) this.tool.removeFromParent();
      this.tool = tool;
    }
    if (tool && tool.parent !== home) home.add(tool);
    const forward = player.vel.x * fx + player.vel.z * fz;
    const side = player.vel.x * -fz + player.vel.z * fx;
    const pose = poseFor({ forward, side, swimming: player.swimming, dead: vitals.dead });
    const speed = Math.hypot(forward, side);
    const pace = pose === 'walk' ? speed / 1.7 : pose === 'idle' ? 1 : speed / 5.2;
    this.person.pose(pose, Math.min(1.6, Math.max(0.6, pace)));
    if (this.deed) {
      this.person.act(this.deed);
      this.deed = null;
    }
    this.person.update(dt);
  }

  dispose(): void {
    this.person.dispose();
    this.beacon.geometry.dispose();
    (this.beacon.material as MeshBasicMaterial).dispose();
  }
}
