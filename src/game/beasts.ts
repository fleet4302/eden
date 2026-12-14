import { Group, Mesh, type Vector3 } from 'three';
import { itemDef } from '../data/items';
import { type AnimalKind, type Pose, SPECIES } from '../data/species';
import { type Animal, type AnimalEvent, type Animals } from '../gameplay/Animals';
import { BUTCHER, type Carcass, Carcasses, TRAP, type Trap, Traps } from '../gameplay/Carcass';
import { Venom } from '../gameplay/Hazards';
import { type AnimalShown, AnimalView } from '../render/animalView';
import { createLitMaterial } from '../render/edenLit';
import { itemModel } from '../render/itemModels';
import type { ModelLibrary } from '../render/models';
import { TracksView } from '../render/tracksView';
import type { CaveSite } from '../world/caves';
import type { GameCtx } from './context';

export interface BeastHooks {
  models: ModelLibrary;
  /** Crops standing in the open, and what happens when something eats one. */
  crops(): { x: number; z: number }[];
  eatCrop(i: number): void;
  /** Lit fires (pests keep clear of them). */
  fires(): { x: number; z: number; r: number }[];
  /** Things of the night that are about. */
  threats(): { x: number; z: number }[];
  /** How quick the player is with a knife (1, more for a hunter). */
  butcherSpeed(): number;
  /** A clothing pattern was read: unlock something. Returns what, or null if nothing is left. */
  learnPattern(): string | null;
  /** Something was done that counts towards an unlock. */
  milestone(what: 'guardian' | 'tamed' | 'trophy'): void;
  /** The mirror was used. */
  mirror(): void;
  /** Built pieces near a point (a pen is fence and wall enough round the animal). */
  piecesNear(x: number, z: number, r: number): number;
  /** One more row in the pack (panniers). */
  growPack(): void;
}

/** Something to do with what you are looking at. */
export interface BeastAim {
  label: string;
  warn?: boolean;
  act(): void;
}
/** A thing put up or laid down: a trophy on the wall, a rug, a mirror. */
export interface Decor {
  item: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wall: boolean;
}
export interface BeastSave {
  decor: Decor[];
  traps: { x: number; y: number; z: number; armed: boolean }[];
  slain: number[];
  caches: number[];
  panniers: boolean;
}

/** What a guarded cave holds: one in this many caves has a guardian; one in this many of those is the old one. */
export const GUARDED = { oneIn: 3, oldOneIn: 5, wake: 70, leash: 34 } as const;
export function guardianOf(cave: CaveSite): AnimalKind | null {
  const h = (Math.imul(cave.id ^ 0x9e3779b9, 2654435761) >>> 0) % 1000;
  if (h % GUARDED.oneIn !== 0) return null;
  if (Math.floor(h / GUARDED.oneIn) % GUARDED.oldOneIn === 0) return 'oldone';
  // A bear where the cave is low and wooded, the cat where it is high and bare.
  return cave.mouth.y > 55 ? 'greatcat' : 'greatbear';
}

const POSE: Record<Animal['state'], Pose> = {
  graze: 'graze',
  walk: 'walk',
  stalk: 'walk',
  follow: 'walk',
  flee: 'run',
  run: 'run',
  charge: 'run',
  still: 'idle',
  warn: 'idle',
  rest: 'rest',
};

/**
 * The animals as things you deal with (animal pass, 2026-12-13): their carcasses and the
 * butchering, traps, snakebite, taming and keeping, riding, the guardians of caves and what they
 * keep, trophies on the wall, and the marks they leave. The rules of how they move are in
 * gameplay/Animals.ts; this is where those meet the player.
 */
export class Beasts {
  readonly view: AnimalView;
  readonly tracks: TracksView;
  readonly carcasses = new Carcasses();
  readonly traps = new Traps();
  readonly venom = new Venom();
  readonly decor: Decor[] = [];
  readonly decorGroup = new Group();
  /** Guardians killed and caches taken, by cave id. */
  readonly slain = new Set<number>();
  readonly caches = new Set<number>();
  /** The horse or mule you are on. */
  mount: Animal | null = null;
  private readonly material = createLitMaterial({ name: 'EdenDecor' });
  private readonly decorMeshes: Mesh[] = [];
  private readonly trapMeshes: Mesh[] = [];
  private readonly shown: AnimalShown[] = [];
  private readonly guards = new Map<number, Animal>();
  private caves: CaveSite[] = [];
  private cavesIn = 0;
  private trapIn = 0;
  private raidIn = 90;
  private bolt = 0;
  private hungry = 0;
  private panniers = false;
  private cutSound = 0;
  private readonly died = new Map<number, number>();

  constructor(
    private readonly g: GameCtx,
    private readonly animals: Animals,
    private readonly hooks: BeastHooks,
  ) {
    this.view = new AnimalView(hooks.models);
    this.view.preload();
    for (const n of ['beartrap', 'beartrap-shut']) void hooks.models.load(n);
    this.tracks = new TracksView(
      (x, z) => g.collider.raycast(x, g.player.pos.y + 14, z, 0, -1, 0, 30)?.y ?? null,
    );
    this.decorGroup.name = 'decor';
  }

  // --- What the animal rules need to know about the world -------------------------------

  /** Food left where something could get at it: crops, away from any lit fire. */
  stores(): { x: number; z: number }[] {
    const fires = this.hooks.fires();
    return this.hooks
      .crops()
      .filter((c) => !fires.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 9));
  }

  carrion(): { x: number; z: number }[] {
    return this.carcasses.smelling();
  }

  /** Stock is penned where there is enough built round it. */
  penned(x: number, z: number): boolean {
    return this.hooks.piecesNear(x, z, 6) >= 6;
  }

  // --- Events from the animal rules -----------------------------------------------------

  handle(e: AnimalEvent): void {
    const { vitals, params } = this.g;
    if (e.type === 'bite') {
      const by = e.by ?? 'wolf';
      if (!params.god) vitals.damage(e.damage, by === 'wolf' ? 'wolves' : 'an animal');
      this.g.play('thud', 1.2, 0.7);
      if (e.venom) {
        this.venom.bitten();
        this.g.flash('Snakebite. It will go on hurting until it is drawn', true);
      } else
        this.g.flash(
          by === 'wolf'
            ? 'A wolf has your arm'
            : by === 'boar'
              ? 'Tusks. You are thrown'
              : by === 'bear' || by === 'greatbear'
                ? 'The bear is on you'
                : by === 'lion' || by === 'greatcat' || by === 'lynx'
                  ? 'Claws'
                  : by === 'oldone'
                    ? 'It strikes, and the cave rings'
                    : `The ${SPECIES[by].name.toLowerCase()} has you`,
          true,
        );
    } else if (e.type === 'warn') {
      this.g.audio.voice(e.kind === 'adder' ? 'hiss' : e.kind === 'badger' ? 'hiss' : 'huff');
      this.g.flash(
        e.kind === 'adder'
          ? 'A hiss by your foot. Step back'
          : e.kind === 'boar'
            ? 'The boar stamps. Back off'
            : e.kind === 'bear'
              ? 'The bear stands and huffs. Back off, slowly'
              : `The ${SPECIES[e.kind].name.toLowerCase()} wants you gone`,
        true,
      );
    } else if (e.type === 'roar') {
      this.g.audio.voice('roar');
      this.g.flash(
        e.kind === 'oldone' ? 'Something very old has noticed you' : 'It was asleep. It is not now',
        true,
      );
    } else if (e.type === 'steal') {
      this.hooks.eatCrop(e.store);
      this.g.flash('Something has been at your crops', true);
    } else if (e.type === 'growl') {
      this.g.audio.voice('growl');
      this.g.flash('The dog growls at the dark');
    } else if (e.type === 'flush') this.g.audio.voice('flush');
    else if (e.type === 'worry') this.g.flash('Something is at your stock', true);
    else if (e.type === 'killed') {
      this.carcasses.fall(e.victim, SPECIES[e.victim.kind].yields);
      if (e.victim.pet)
        this.g.flash(`Your ${SPECIES[e.victim.kind].name.toLowerCase()} is dead`, true);
      if (e.victim === this.mount) this.mount = null;
    }
  }

  /** An animal was killed by the player's hand or gun: it lies where it fell. */
  killed(a: Animal, yields: readonly (readonly [string, number])[]): Carcass {
    const c = this.carcasses.fall({ ...a, size: a.young ? 0.55 : (a.size ?? 1) }, yields);
    if (a.id !== undefined) this.died.set(c.id, a.id);
    if (a === this.mount) this.mount = null;
    if (a.home) {
      const cave = [...this.guards].find(([, g]) => g === a)?.[0];
      if (cave !== undefined) {
        this.slain.add(cave);
        this.guards.delete(cave);
        this.hooks.milestone('guardian');
        this.g.flash('It is down. Whatever it kept is yours');
      }
    }
    return c;
  }

  // --- Every tick ------------------------------------------------------------------------

  tick(dt: number): void {
    const { player, vitals, params, generated } = this.g;
    const p = player.pos;
    // Carcasses age; whatever is at one eats.
    this.carcasses.update(dt, (c) =>
      this.animals.list.some(
        (a) => SPECIES[a.kind].bite && !a.pet && Math.hypot(a.x - c.x, a.z - c.z) < 3,
      ),
    );
    // Snakebite.
    const harm = this.venom.step(dt);
    if (harm > 0 && !params.god) vitals.damage(harm, 'venom');
    // Traps: whatever steps in one.
    this.trapIn -= dt;
    if (this.trapIn <= 0 && this.traps.list.length > 0) {
      this.trapIn = 0.2;
      for (const a of this.animals.list) {
        if (a.pet || SPECIES[a.kind].height < 0.3 || (a.alt ?? 0) > 0.3) continue;
        const t = this.traps.spring(a.x, a.z);
        if (!t) continue;
        this.g.play('knock', 1.2, 0.6);
        const drops = this.animals.hit(a, TRAP.damage);
        if (drops) this.killed(a, drops);
        else {
          // Held fast.
          a.state = 'still';
          a.timer = TRAP.hold;
          a.home = { x: t.x, z: t.z, r: 0 };
          t.holds = a.id!;
        }
      }
      if (player.grounded && this.traps.spring(p.x, p.z)) {
        if (!params.god) vitals.damage(TRAP.self, 'a trap');
        this.g.play('knock', 1.3, 0.6);
        this.g.flash('Your own trap. That was your leg', true);
      }
      // Whatever a trap holds stays in it.
      for (const t of this.traps.list) {
        if (t.holds === undefined) continue;
        const a = this.animals.list.find((x) => x.id === t.holds);
        if (!a) delete t.holds;
        else {
          a.x = t.x;
          a.z = t.z;
          a.state = 'still';
        }
      }
    }
    // Guardians wake when you come near their cave.
    this.cavesIn -= dt;
    if (this.cavesIn <= 0) {
      this.cavesIn = 2;
      this.caves = generated.cavesNear(p.x, p.z, GUARDED.wake);
      for (const cave of this.caves) {
        const kind = guardianOf(cave);
        if (!kind || this.slain.has(cave.id) || this.guards.has(cave.id)) continue;
        const a = this.animals.add(kind, cave.den.x, cave.den.z, {
          y: cave.den.y,
          state: 'rest',
          home: { x: cave.den.x, z: cave.den.z, r: GUARDED.leash },
          size: 1,
        });
        this.guards.set(cave.id, a);
      }
      for (const [id, a] of this.guards) if (!this.animals.list.includes(a)) this.guards.delete(id);
    }
    // Crows by day, at crops nobody is standing by.
    this.raidIn -= dt;
    if (this.raidIn <= 0) {
      this.raidIn = 70 + Math.random() * 60;
      const open = this.stores();
      if (open.length > 0 && this.g.tod.state.stars < 0.3) {
        const i = Math.floor(Math.random() * open.length);
        const c = open[i]!;
        if (Math.hypot(c.x - p.x, c.z - p.z) > 22) {
          this.hooks.eatCrop(this.hooks.crops().findIndex((k) => k.x === c.x && k.z === c.z));
          this.g.flash('Crows have been at your crops', true);
        }
      }
    }
    this.cutSound = Math.max(0, this.cutSound - dt);
  }

  // --- Looking at things -----------------------------------------------------------------

  /** What can be done with whatever the player is looking at, if it is one of ours. */
  aim(eye: Vector3, f: Vector3, held: string | null): BeastAim | null {
    const hand = held ? itemDef(held) : null;
    // A cache a guardian kept.
    for (const cave of this.caves) {
      if (!guardianOf(cave) || this.caches.has(cave.id)) continue;
      const c = cave.cache;
      const vx = c.x - eye.x;
      const vy = c.y + 0.3 - eye.y;
      const vz = c.z - eye.z;
      const along = vx * f.x + vy * f.y + vz * f.z;
      if (
        along < 0 ||
        along > 3 ||
        Math.hypot(vx - f.x * along, vy - f.y * along, vz - f.z * along) > 0.7
      )
        continue;
      return {
        label: 'Take what it kept',
        act: () => {
          this.caches.add(cave.id);
          this.g.collect([
            ['old-relic', 1],
            ['pattern', 1],
            ['bar-copper', 2],
          ]);
        },
      };
    }
    const body = this.carcasses.pick(eye.x, eye.y, eye.z, f.x, f.y, f.z, 2.8);
    if (body) {
      const whole = this.carcasses.whole(body);
      const knife = hand?.knife === true;
      const next = this.carcasses.next(body, knife);
      const name = SPECIES[body.kind].name.toLowerCase();
      if (whole && !knife)
        return {
          label: `Take the ${name} whole`,
          act: () => {
            this.carcasses.take(body);
            this.g.collect([[whole, 1]]);
          },
        };
      if (!next)
        return {
          label: knife ? `Nothing left on the ${name}` : `The rest of the ${name} needs a knife`,
          warn: true,
          act: () => undefined,
        };
      return {
        label: knife
          ? `Butcher the ${name} (${itemDef(next).name.toLowerCase()})`
          : `Tear meat from the ${name} (a knife does better)`,
        act: () => this.butcher(body, knife),
      };
    }
    const a = this.animals.pick(eye.x, eye.y, eye.z, f.x, f.y, f.z, 3);
    if (a) {
      const sp = SPECIES[a.kind];
      const name = (a.young ? 'young ' : '') + sp.name.toLowerCase();
      if (a.pet) {
        const got = sp.tame?.gives;
        if (a.ready && got)
          return {
            label:
              got === 'egg'
                ? 'Take the egg'
                : got === 'milk'
                  ? `Milk the ${name}`
                  : `Shear the ${name}`,
            act: () => {
              const item = this.animals.collect(a);
              if (item) this.g.collect([[item, got === 'wool' ? 2 : 1]]);
            },
          };
        if ((a.kind === 'horse' || a.kind === 'mule') && !a.young && !hand?.food)
          return { label: `Ride the ${name}`, act: () => this.mountUp(a) };
        if (hand?.food && a.hp < sp.hp)
          return {
            label: `Feed the ${name}`,
            act: () => {
              if (this.g.inventory.take(held!, 1)) {
                a.hp = Math.min(sp.hp, a.hp + 12);
                this.hungry = 0;
                this.g.play('cloth', 0.6, 1.3);
              }
            },
          };
        return a.mode === 'stay'
          ? {
              label: `Call the ${name} to heel`,
              act: () => (this.animals.bid(a, 'follow'), this.g.flash('It comes')),
            }
          : {
              label: `Tell the ${name} to stay`,
              act: () => (this.animals.bid(a, 'stay'), this.g.flash('It will stay about here')),
            };
      }
      if (held && this.animals.wants(a, held))
        return {
          label: `Offer it to the ${name} (${a.fed ?? 0} of ${sp.tame!.feeds})`,
          act: () => {
            if (!this.g.inventory.take(held, 1)) return;
            this.g.play('cloth', 0.6, 1.3);
            if (this.animals.feed(a, held)) {
              this.hooks.milestone('tamed');
              if ((a.kind === 'horse' || a.kind === 'mule') && !this.panniers) {
                this.panniers = true;
                this.hooks.growPack();
                this.g.flash('It is yours now. With panniers on it you can carry more');
              } else
                this.g.flash(
                  a.kind === 'dog' || a.kind === 'wolf'
                    ? 'It is yours now. It will follow, and it will fight'
                    : 'It is yours now. It will follow you',
                );
            } else this.g.flash('It eats from your hand');
          },
        };
    }
    // A trap of yours: take it up again.
    for (let t = 0.6; t <= 2.6; t += 0.4) {
      const trap = this.traps.pick(eye.x + f.x * t, eye.y + f.y * t, eye.z + f.z * t, 0.7);
      if (trap)
        return {
          label: trap.armed ? 'Take up the trap (carefully)' : 'Take up the sprung trap',
          act: () => {
            this.traps.remove(trap);
            this.syncTraps();
            this.g.collect([['beartrap', 1]]);
          },
        };
      const d = this.decorAt(eye.x + f.x * t, eye.y + f.y * t, eye.z + f.z * t);
      if (d)
        return d.item === 'mirror' && !this.g.input.isDown('sprint')
          ? { label: 'Look in the mirror', act: () => this.hooks.mirror() }
          : {
              label: `Take down the ${itemDef(d.item).name.toLowerCase()}`,
              act: () => {
                this.decor.splice(this.decor.indexOf(d), 1);
                this.syncDecor();
                this.g.collect([[d.item, 1]]);
              },
            };
    }
    return null;
  }

  private butcher(c: Carcass, knife: boolean): void {
    // One press is one stroke of work; the piece comes off when enough has been done.
    const stroke = 0.5;
    const item = this.carcasses.cut(c, stroke, knife, knife ? this.hooks.butcherSpeed() : 1);
    this.g.viewmodel.swing('chop', 0.3);
    if (this.cutSound <= 0) {
      this.g.play('cloth', 0.8, 0.8);
      this.cutSound = 0.25;
    }
    this.g.chips.burst(c.x, c.y + 0.3, c.z, '#6b1f1a', 3, 0, 1, 0, 1);
    if (knife) this.g.inventory.wear(1);
    if (!item) return;
    this.g.collect([[item, 1]]);
    if (item.startsWith('trophy-')) this.hooks.milestone('trophy');
  }

  /** Use the thing in the hand on yourself, if it is one of ours. True if it was. */
  useHeld(item: string): boolean {
    const def = itemDef(item);
    if (def.cure) {
      if (!this.venom.treat()) {
        this.g.flash('Nothing to draw', true);
        return true;
      }
      this.g.inventory.take(item, 1);
      this.g.flash('The burning eases');
      return true;
    }
    if (def.pattern) {
      const what = this.hooks.learnPattern();
      if (!what) this.g.flash('You know every cut there is', true);
      else {
        this.g.inventory.take(item, 1);
        this.g.flash(`Learned: ${what}. Make it at a mirror`);
      }
      return true;
    }
    return false;
  }

  // --- Putting things down ---------------------------------------------------------------

  /** Put down a trap, or put up a trophy, rug or mirror. */
  put(item: string, x: number, y: number, z: number): void {
    const def = itemDef(item);
    if (!this.g.inventory.take(item, 1)) return;
    if (def.place === 'trap') {
      this.traps.set(x, y, z);
      this.syncTraps();
      this.g.play('knock', 0.8, 0.7);
      this.g.flash('Set. Mind where you tread');
      return;
    }
    const p = this.g.player;
    // On a wall if you are looking at something upright (the spot is well off the floor).
    const wall = y > p.pos.y + 0.7 && !item.startsWith('rug-') && !item.startsWith('pelt-');
    this.decor.push({
      item,
      x,
      y,
      z,
      yaw: Math.atan2(p.pos.x - x, p.pos.z - z),
      wall: wall || item === 'mirror',
    });
    this.syncDecor();
    this.g.play('knock', 0.7, 0.9);
  }

  private decorAt(x: number, y: number, z: number): Decor | null {
    return (
      this.decor.find(
        (d) => Math.hypot(d.x - x, d.z - z) < 0.6 && Math.abs(d.y + (d.wall ? 0 : 0.1) - y) < 0.7,
      ) ?? null
    );
  }

  private syncDecor(): void {
    for (const m of this.decorMeshes) this.decorGroup.remove(m);
    this.decorMeshes.length = 0;
    for (const d of this.decor) {
      const g = itemModel(d.item);
      if (!g) continue;
      const m = new Mesh(g, this.material);
      const flat = !d.wall;
      const rug = d.item.startsWith('rug-') || d.item.startsWith('pelt-');
      m.scale.setScalar(rug ? 1.5 : d.item === 'mirror' ? 1.2 : 1.1);
      m.position.set(d.x, d.y + (flat ? (rug ? 0.03 : 0.5) : 0), d.z);
      m.rotation.set(flat && rug ? -Math.PI / 2 : 0, d.yaw, 0, 'YXZ');
      m.castShadow = true;
      this.decorGroup.add(m);
      this.decorMeshes.push(m);
    }
  }

  private syncTraps(): void {
    for (const m of this.trapMeshes) this.decorGroup.remove(m);
    this.trapMeshes.length = 0;
    for (const t of this.traps.list) {
      const model = this.hooks.models.get(t.armed ? 'beartrap' : 'beartrap-shut');
      const m = new Mesh(model?.geometry ?? itemModel('beartrap')!, this.material);
      const k = model ? 0.9 / Math.max(model.size.x, model.size.z) : 0.8;
      m.scale.setScalar(k);
      m.position.set(t.x, t.y + (model ? -model.floor * k : 0.05), t.z);
      if (!model) m.rotation.x = -Math.PI / 2;
      m.userData.armed = t.armed;
      m.userData.trap = t;
      this.decorGroup.add(m);
      this.trapMeshes.push(m);
    }
  }

  // --- Riding ----------------------------------------------------------------------------

  private mountUp(a: Animal): void {
    this.mount = a;
    a.ridden = true;
    this.g.flash('Up. Sprint to gallop, jump to get down');
    this.g.play('cloth', 0.8, 0.7);
  }

  dismount(): void {
    const a = this.mount;
    if (!a) return;
    a.ridden = false;
    this.animals.bid(a, 'stay');
    this.mount = null;
    const p = this.g.player;
    p.setPose(
      a.x + Math.cos(a.heading + 1.57) * 1.2,
      a.y + 0.3,
      a.z + Math.sin(a.heading + 1.57) * 1.2,
    );
  }

  /** In the saddle: it goes where you look, at the pace you ask, and it has opinions. */
  ride(dt: number): void {
    const a = this.mount;
    if (!a) return;
    const { player, intent, input, collider } = this.g;
    const sp = SPECIES[a.kind];
    if (input.pressed('jump') || !this.animals.list.includes(a)) {
      this.dismount();
      return;
    }
    // It comes round to where you are looking, not at once.
    const want = Math.atan2(player.forward.z, player.forward.x);
    let turn = Math.atan2(Math.sin(want - a.heading), Math.cos(want - a.heading));
    const threats = this.hooks.threats();
    const fear = threats.find((t) => Math.hypot(t.x - a.x, t.z - a.z) < 15);
    if (fear && this.bolt <= 0) {
      // It has seen something you have not.
      this.bolt = 4;
      this.g.audio.voice('neigh');
      this.g.flash('It shies and bolts', true);
    }
    this.bolt = Math.max(0, this.bolt - dt);
    this.hungry += dt;
    const spent = this.hungry > 900;
    let speed = 0;
    if (this.bolt > 0 && fear) {
      turn = Math.atan2(
        Math.sin(Math.atan2(a.z - fear.z, a.x - fear.x) - a.heading),
        Math.cos(Math.atan2(a.z - fear.z, a.x - fear.x) - a.heading),
      );
      speed = sp.run;
    } else if (this.bolt > 0) speed = sp.run;
    else if (intent.forward > 0) speed = input.isDown('sprint') && !spent ? sp.run : sp.walk * 2.4;
    else if (intent.forward < 0) speed = -sp.walk;
    a.heading += Math.max(-2.4 * dt, Math.min(2.4 * dt, turn));
    const nx = a.x + Math.cos(a.heading) * speed * dt;
    const nz = a.z + Math.sin(a.heading) * speed * dt;
    const hit = collider.raycast(nx, a.y + 3, nz, 0, -1, 0, 9);
    // Not into deep water, not off a drop, not up a wall.
    if (hit && this.g.levelAt(nx, nz) - hit.y < 0.9 && Math.abs(hit.y - a.y) < 1.3) {
      a.x = nx;
      a.z = nz;
      a.y = hit.y;
    } else speed = 0;
    a.speed = Math.abs(speed);
    a.state = Math.abs(speed) > sp.walk * 3 ? 'run' : Math.abs(speed) > 0.1 ? 'walk' : 'still';
    if (spent && input.isDown('sprint') && intent.forward > 0 && Math.floor(this.hungry) % 8 === 0)
      this.g.flash('It will not gallop until it is fed', true);
    player.setPose(a.x, a.y + sp.height * 0.52, a.z);
    player.grounded = true;
    player.swimming = false;
    player.vel.set(0, 0, 0);
  }

  // --- Drawing ---------------------------------------------------------------------------

  draw(dt: number, time: number, cam: Vector3): void {
    const out = this.shown;
    out.length = 0;
    for (const a of this.animals.list) {
      if (a.id === undefined) continue;
      const strike = a.strike !== undefined;
      out.push({
        id: a.id,
        kind: a.kind,
        x: a.x,
        y: a.y,
        z: a.z,
        heading: a.heading,
        pose: strike ? 'attack' : POSE[a.state],
        speed: a.speed ?? 0,
        act: strike ? 1 - Math.max(0, a.strike!) / 0.9 : 0,
        size: a.young ? 0.55 : (a.size ?? 1),
        ...(a.pale ? { pale: true } : {}),
        ...(a.wrong === 'stare' ? { stare: true } : {}),
        ...(a.wrong === 'noshadow' ? { noShadow: true } : {}),
        ...(a.wrong === 'still' ? { frozen: true } : {}),
      });
    }
    for (const c of this.carcasses.list)
      out.push({
        // The body keeps the model it had alive, so the fall is one motion.
        id: this.died.get(c.id) ?? 1e6 + c.id,
        kind: c.kind,
        x: c.x,
        y: c.y,
        z: c.z,
        heading: c.heading,
        pose: 'die',
        speed: 0,
        act: Math.min(1, c.age / 0.9),
        size: c.size,
        ...(c.pale ? { pale: true } : {}),
      });
    this.view.update(out, dt, time, cam, this.g.player.pos);
    this.tracks.update(this.animals.tracks, this.animals.trackLife, cam.x, cam.z);
    // Traps close when they are sprung.
    if (this.trapMeshes.some((m) => m.userData.armed !== (m.userData.trap as Trap).armed))
      this.syncTraps();
  }

  /** Stands one of every kind in rows by a point, held still (for looking at them all). */
  zoo(
    x: number,
    z: number,
    ground: (x: number, z: number) => number | null,
    pose: Animal['state'] = 'still',
  ): Animal[] {
    const kinds = Object.keys(SPECIES) as AnimalKind[];
    const made: Animal[] = [];
    kinds.forEach((kind, i) => {
      const ax = x + (i % 8) * 3.2;
      const az = z + Math.floor(i / 8) * 4;
      made.push(
        this.animals.add(kind, ax, az, {
          y: ground(ax, az) ?? 0,
          hold: true,
          heading: Math.PI / 2 + 0.5,
          state: pose,
        }),
      );
    });
    return made;
  }

  // --- Keeping ---------------------------------------------------------------------------

  save(): BeastSave {
    return {
      decor: this.decor.map((d) => ({ ...d })),
      traps: this.traps.list.map((t) => ({ x: t.x, y: t.y, z: t.z, armed: t.armed })),
      slain: [...this.slain],
      caches: [...this.caches],
      panniers: this.panniers,
    };
  }

  load(s: Partial<BeastSave>): void {
    for (const d of s.decor ?? [])
      if (typeof d.item === 'string' && Number.isFinite(d.x)) this.decor.push({ ...d });
    for (const t of s.traps ?? []) this.traps.list.push({ x: t.x, y: t.y, z: t.z, armed: t.armed });
    for (const id of s.slain ?? []) this.slain.add(id);
    for (const id of s.caches ?? []) this.caches.add(id);
    this.panniers = s.panniers === true;
    this.syncDecor();
    this.syncTraps();
  }

  dispose(): void {
    this.view.dispose();
    this.tracks.dispose();
    this.material.dispose();
  }
}
export { BUTCHER };
