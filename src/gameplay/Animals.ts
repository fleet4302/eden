import { about, type AnimalKind, SPECIES } from '../data/species';

/**
 * Animals (M12; rebuilt in the animal pass, 2026-12-13). One list, one set of rules, driven by
 * the species table: prey that graze and bolt, small things that scatter, shy ones that slip
 * away, ones that leave you alone unless crowded (they warn, then they come), wolves, a big
 * cat, pests after your food, livestock you can win over, a dog, and what guards the caves.
 * Families keep together and mothers defend their young. Pure state: no drawing, no sound.
 */
export type { AnimalKind } from '../data/species';
export interface AnimalDef {
  kind: AnimalKind;
  hp: number;
  walk: number;
  run: number;
  /** How far it notices a walking player (running doubles it). */
  sense: number;
  drops: readonly (readonly [string, number])[];
  /** Shoulder height, for aiming. */
  height: number;
}
export const ANIMALS = {} as Record<AnimalKind, AnimalDef>;
for (const s of Object.values(SPECIES))
  ANIMALS[s.kind] = {
    kind: s.kind,
    hp: s.hp,
    walk: s.walk,
    run: s.run,
    sense: s.sense,
    drops: s.yields,
    height: s.height * 0.8,
  };

export type AnimalState =
  'graze' | 'walk' | 'flee' | 'stalk' | 'run' | 'still' | 'warn' | 'charge' | 'rest' | 'follow';
/** What is quietly wrong with one, if anything (rare; nothing ever points it out). */
export type Wrong = 'stare' | 'still' | 'noshadow' | 'follows';

export interface Animal {
  kind: AnimalKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  hp: number;
  state: AnimalState;
  timer: number;
  /** Which way round it circles (wolves, cats). */
  side: number;
  /** Given by the list the first time it is stepped. */
  id?: number;
  /** Times fed by hand; at enough it is yours. */
  fed?: number;
  pet?: boolean;
  /** Yours: keep at your heel, or stay about where it was told. */
  mode?: 'follow' | 'stay';
  hx?: number;
  hz?: number;
  /** Yours and kept: seconds until it next has something for you, and whether it has. */
  giveIn?: number;
  ready?: boolean;
  /** Being ridden: the rider moves it. */
  ridden?: boolean;
  /**
   * Blight-born (blight pass; user: "pale, wrong versions of ordinary animals"): bleached, and
   * it does not behave as its kind does. It does not run. It watches.
   */
  pale?: boolean;
  /** This year's young: smaller, keeps by its mother. */
  young?: boolean;
  mother?: number;
  /** A big one. */
  size?: number;
  wrong?: Wrong;
  /** Height off the ground (birds in flight). */
  alt?: number;
  /** Seconds it will go on bleeding (leaves a trail a dog can follow). */
  bleeding?: number;
  /** How far through a strike it is (seconds left), for the drawing. */
  strike?: number;
  /** It has made its bluff. Next time it means it. */
  bluffed?: boolean;
  /** Guardians: where they belong. They do not leave. */
  home?: { x: number; z: number; r: number };
  /** Metres walked since its last print. */
  trod?: number;
  /** Ground speed this step (for the drawing). */
  speed?: number;
  /** Stands where it was put and does nothing (tests, the zoo). */
  hold?: boolean;
}
export interface AnimalWorld {
  /** 0 day .. 1 night. */
  dark: number;
  px: number;
  pz: number;
  /** The player is running, and whether they stand in light. */
  loud: boolean;
  inLight: boolean;
  /** Ground height, or null where it is water or not loaded. */
  ground(x: number, z: number): number | null;
  /** Which wild kinds this ground supports, and whether wolves range here. */
  prey: readonly AnimalKind[];
  wolves: boolean;
  /** You are holding food and not running: small animals let you come close. */
  offering?: boolean;
  /** What that food is. */
  offer?: string;
  /** This is blighted ground: the prey that turns up here is the pale kind. */
  pale?: boolean;
  /** Food left out where something could get at it. */
  stores?: readonly { x: number; z: number }[];
  /** Things of the night near enough for a dog to know about. */
  threats?: readonly { x: number; z: number }[];
  /** Where a carcass lies (wolves and bears come to it). */
  carrion?: readonly { x: number; z: number }[];
  /** Whether stock standing here is penned in. */
  penned?(x: number, z: number): boolean;
}
const PALE_DROPS = {
  deer: [
    ['hide', 1],
    ['pale-resin', 2],
  ],
  rabbit: [['pale-resin', 1]],
} as const satisfies Record<string, readonly [string, number][]>;
/** How far off a pale animal keeps, by day and in the dark (m). */
export const PALE_KEEP = { day: 11, dark: 5 } as const;
export type AnimalEvent =
  | { type: 'bite'; damage: number; by?: AnimalKind; venom?: boolean }
  | { type: 'howl' }
  | { type: 'warn'; kind: AnimalKind; x: number; z: number }
  | { type: 'roar'; kind: AnimalKind; x: number; z: number }
  | { type: 'steal'; store: number; by: AnimalKind }
  | { type: 'growl'; x: number; z: number }
  | { type: 'flush'; kind: AnimalKind; x: number; z: number }
  | { type: 'killed'; victim: Animal; by: AnimalKind }
  | { type: 'worry'; x: number; z: number };

export const HERD = {
  cap: 7,
  near: 34,
  far: 52,
  gone: 95,
  bite: 12,
  small: 4,
  smallNear: 7,
  smallFar: 16,
  smallGone: 34,
} as const;
/** One mark an animal left: a print, droppings, a bed, or blood. */
export interface Track {
  x: number;
  z: number;
  heading: number;
  kind: AnimalKind;
  mark: 'print' | 'scat' | 'bed' | 'blood';
  /** Seconds since it was made. */
  age: number;
}
export const TRACKS = { every: 1.4, keep: 300, max: 500 } as const;
/** One animal in this many is quietly wrong. */
export const WRONG_ONE_IN = 60;
const WRONGS: readonly Wrong[] = ['stare', 'still', 'noshadow', 'follows'];
const SMALL = (k: AnimalKind) => SPECIES[k].temper === 'small';

export class Animals {
  readonly list: Animal[] = [];
  /** Marks on the ground, oldest first. */
  readonly tracks: Track[] = [];
  /** How long marks last (a hunter reads older ones). */
  trackLife: number = TRACKS.keep;
  /** How far off the player is noticed, against an ordinary body (a tall one shows). */
  seen = 1;
  private spawnIn = 4;
  private smallIn = 3;
  private fright = 0;
  private fx = 0;
  private fz = 0;
  private nextId = 1;

  constructor(private readonly rand: () => number = Math.random) {}

  /** A loud noise at a place: prey within earshot bolt, wolves take note. */
  hear(x: number, z: number, loudness: number): void {
    if (loudness < 0.5) return;
    this.fright = Math.max(this.fright, loudness * 18);
    this.fx = x;
    this.fz = z;
  }

  /** The animal a ray passes within its body of, nearest first. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): Animal | null {
    let best: Animal | null = null;
    for (const a of this.list) {
      const h = ANIMALS[a.kind].height * (a.young ? 0.55 : (a.size ?? 1));
      const vx = a.x - ox;
      const vy = a.y + h * 0.7 - oy;
      const vz = a.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > reach) continue;
      if (Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) > Math.max(0.3, h * 0.6))
        continue;
      best = a;
      reach = along;
    }
    return best;
  }

  /** The last animal killed by `hit` (the game leaves its carcass where it fell). */
  lastKilled: Animal | null = null;

  /** Hurt one. Returns what it drops if that killed it, otherwise null. */
  hit(a: Animal, damage: number): readonly (readonly [string, number])[] | null {
    a.hp -= damage;
    const sp = SPECIES[a.kind];
    if (a.hp > 0) {
      a.bleeding = 60;
      // A pale one does not run from a wound either.
      if (a.pale) return null;
      if (sp.temper === 'warns' || sp.temper === 'guardian' || sp.temper === 'stalker') {
        // Hurt, it stops warning. Badly hurt, it leaves (a guardian never does).
        if (sp.temper !== 'guardian' && a.hp < sp.hp * 0.3) {
          a.state = 'flee';
          a.timer = 12;
        } else {
          a.state = 'charge';
          a.timer = 6;
          a.bluffed = true;
        }
      } else if (!a.pet) {
        a.state = 'flee';
        a.timer = a.kind === 'wolf' ? 5 : 9;
      }
      // Touch the young and the mother comes.
      if (a.young && a.mother !== undefined) {
        const m = this.list.find((x) => x.id === a.mother);
        if (m && SPECIES[m.kind].bite) {
          m.state = 'charge';
          m.timer = 8;
          m.bluffed = true;
        }
      }
      return null;
    }
    const i = this.list.indexOf(a);
    if (i >= 0) this.list.splice(i, 1);
    this.lastKilled = a;
    // There is no meat on a pale one worth the name: hide, and what the blight put in it.
    if (a.pale) return a.kind === 'deer' ? PALE_DROPS.deer : PALE_DROPS.rabbit;
    if (a.young) return sp.yields.slice(0, 1).map(([item]) => [item, 1] as const);
    return sp.yields;
  }

  /** Put one in the world directly (strays at a farm, a guardian in its cave). */
  add(kind: AnimalKind, x: number, z: number, over: Partial<Animal> = {}): Animal {
    const sp = SPECIES[kind];
    const a: Animal = {
      kind,
      x,
      y: 0,
      z,
      heading: this.rand() * Math.PI * 2,
      hp: sp.hp,
      state: sp.temper === 'pack' || sp.temper === 'stalker' ? 'stalk' : 'graze',
      timer: this.rand() * 4,
      side: this.rand() < 0.5 ? 1 : -1,
      id: this.nextId++,
      ...over,
    };
    this.list.push(a);
    return a;
  }

  update(dt: number, w: AnimalWorld): AnimalEvent[] {
    const out: AnimalEvent[] = [];
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawnIn = 9 + this.rand() * 10;
      this.arrive(w, out);
    }
    this.smallIn -= dt;
    if (this.smallIn <= 0) {
      this.smallIn = 5 + this.rand() * 6;
      this.arriveSmall(w);
    }
    for (const t of this.tracks) t.age += dt;
    while (
      this.tracks.length > 0 &&
      (this.tracks[0]!.age > this.trackLife || this.tracks.length > TRACKS.max)
    )
      this.tracks.shift();
    for (const a of [...this.list]) {
      a.id ??= this.nextId++;
      const sp = SPECIES[a.kind];
      const d = Math.hypot(a.x - w.px, a.z - w.pz);
      const gone = SMALL(a.kind) ? HERD.smallGone : HERD.gone;
      if (d > gone && !a.pet && !a.home) {
        this.list.splice(this.list.indexOf(a), 1);
        continue;
      }
      const x0 = a.x;
      const z0 = a.z;
      if (a.strike !== undefined && (a.strike -= dt) <= 0) delete a.strike;
      if (a.ridden || a.hold) {
        // The rider moves it, or it has been told to stand.
      } else if (a.pet) this.owned(a, d, dt, w, out);
      else if (a.young && this.young(a, dt, w)) {
        // Keeping by its mother.
      } else if (a.wrong === 'follows') this.follows(a, d, dt, w);
      else if (a.pale) this.palely(a, d, dt, w);
      else
        switch (sp.temper) {
          case 'pack':
          case 'stalker':
            this.wolf(a, d, dt, w, out);
            break;
          case 'warns':
            this.warns(a, d, dt, w, out);
            break;
          case 'guardian':
            this.guardian(a, d, dt, w, out);
            break;
          case 'shy':
            this.shy(a, d, dt, w);
            break;
          case 'pest':
            this.pest(a, d, dt, w, out);
            break;
          default:
            this.prey(a, d, dt, w, out);
        }
      const g = w.ground(a.x, a.z);
      // Birds get up off the ground when put up, and come down again after.
      if (sp.flies)
        a.alt = Math.max(0, Math.min(14, (a.alt ?? 0) + (a.state === 'flee' ? 5 : -4) * dt));
      if (g !== null) a.y = g + (a.alt ?? 0);
      const moved = Math.hypot(a.x - x0, a.z - z0);
      a.speed = dt > 0 ? moved / dt : 0;
      this.tread(a, moved, dt);
    }
    this.fright = 0;
    return out;
  }

  /** Prints as it walks, blood while it bleeds, a bed where it lay. */
  private tread(a: Animal, moved: number, dt: number): void {
    if (SMALL(a.kind) || (a.alt ?? 0) > 0.2) return;
    a.trod = (a.trod ?? 0) + moved;
    if (a.bleeding !== undefined && (a.bleeding -= dt) <= 0) delete a.bleeding;
    if (a.trod < TRACKS.every) return;
    a.trod = 0;
    this.tracks.push({
      x: a.x,
      z: a.z,
      heading: a.heading,
      kind: a.kind,
      mark: a.bleeding ? 'blood' : 'print',
      age: 0,
    });
  }

  /** Lays the trail a group came in by, so there is something to find before the animal. */
  private trail(kind: AnimalKind, x: number, z: number, from: number, len: number): void {
    for (let i = len; i >= 1; i--) {
      const wob = Math.sin(i * 1.3) * 1.2;
      this.tracks.push({
        x: x + Math.cos(from) * i * TRACKS.every * 2 + Math.cos(from + 1.57) * wob,
        z: z + Math.sin(from) * i * TRACKS.every * 2 + Math.sin(from + 1.57) * wob,
        heading: from + Math.PI,
        kind,
        mark: i % 9 === 4 ? 'scat' : 'print',
        age: Math.min(this.trackLife * 0.8, i * 6),
      });
    }
  }

  private arrive(w: AnimalWorld, out: AnimalEvent[]): void {
    const big = this.list.filter((a) => !SMALL(a.kind) && !a.pet && !a.home).length;
    if (big >= HERD.cap) return;
    const wolfTime = w.wolves && w.dark > 0.45;
    const wolvesNow = this.list.filter((a) => a.kind === 'wolf').length;
    let kind: AnimalKind | null = null;
    const here = w.prey.filter((k) => !SMALL(k) && about(k, w.dark));
    if (wolfTime && wolvesNow === 0 && this.rand() < 0.5) kind = 'wolf';
    else if (here.length > 0) kind = here[Math.floor(this.rand() * here.length)]!;
    if (!kind) return;
    const sp = SPECIES[kind];
    // One of a kind that keeps to itself is enough.
    if (sp.herd[1] === 1 && sp.temper !== 'prey' && this.list.some((a) => a.kind === kind)) return;
    const family = sp.family !== undefined && !w.pale && this.rand() < sp.family;
    const n = family ? 1 : sp.herd[0] + Math.floor(this.rand() * (sp.herd[1] - sp.herd[0] + 1));
    const a0 = this.rand() * Math.PI * 2;
    const dist = HERD.near + this.rand() * (HERD.far - HERD.near);
    let made = 0;
    let first: Animal | null = null;
    for (let i = 0; i < Math.min(n, HERD.cap - big); i++) {
      const x = w.px + Math.cos(a0) * dist + (this.rand() - 0.5) * 7;
      const z = w.pz + Math.sin(a0) * dist + (this.rand() - 0.5) * 7;
      const g = w.ground(x, z);
      if (g === null) continue;
      const a = this.add(kind, x, z, { y: g });
      if (w.pale && sp.temper === 'prey') a.pale = true;
      else if (this.rand() < 1 / WRONG_ONE_IN)
        a.wrong = WRONGS[Math.floor(this.rand() * WRONGS.length)]!;
      if (!first) first = a;
      made++;
    }
    if (first && family) {
      const young = Math.min(HERD.cap - big - made, 1 + (this.rand() < 0.5 ? 1 : 0));
      for (let i = 0; i < young; i++) {
        const x = first.x + (this.rand() - 0.5) * 3;
        const z = first.z + (this.rand() - 0.5) * 3;
        if (w.ground(x, z) === null) continue;
        this.add(kind, x, z, { young: true, mother: first.id!, hp: Math.ceil(sp.hp * 0.3) });
      }
    }
    if (first && sp.temper !== 'pack')
      this.trail(kind, first.x, first.z, a0 + 0.6 * (this.rand() - 0.5), 14);
    if (kind === 'wolf' && made > 0) out.push({ type: 'howl' });
  }

  /** Mice, voles, snakes and lizards: close by, few, and gone as soon as you look. */
  private arriveSmall(w: AnimalWorld): void {
    if (this.list.filter((a) => SMALL(a.kind)).length >= HERD.small) return;
    const here = w.prey.filter((k) => SMALL(k) && about(k, w.dark));
    if (here.length === 0) return;
    const kind = here[Math.floor(this.rand() * here.length)]!;
    const a0 = this.rand() * Math.PI * 2;
    const dist = HERD.smallNear + this.rand() * (HERD.smallFar - HERD.smallNear);
    const x = w.px + Math.cos(a0) * dist;
    const z = w.pz + Math.sin(a0) * dist;
    const g = w.ground(x, z);
    if (g !== null) this.add(kind, x, z, { y: g });
  }

  private move(a: Animal, speed: number, dt: number, w: AnimalWorld): boolean {
    const nx = a.x + Math.cos(a.heading) * speed * dt;
    const nz = a.z + Math.sin(a.heading) * speed * dt;
    if (w.ground(nx, nz) === null) {
      // Water or the edge of the world: turn along it.
      a.heading += 1.2;
      return false;
    }
    a.x = nx;
    a.z = nz;
    return true;
  }

  /** Feed one by hand. True once it has had enough to trust you for good. */
  feed(a: Animal, item?: string): boolean {
    const t = SPECIES[a.kind].tame;
    if (!t || a.pet) return false;
    if (t.youngOnly && !a.young) return false;
    if (item !== undefined && !t.food.includes(item)) return false;
    a.fed = (a.fed ?? 0) + 1;
    a.state = 'graze';
    a.timer = 4;
    if (a.fed < t.feeds) return false;
    a.pet = true;
    delete a.mother;
    // A dog or a rabbit keeps at your heel; stock stays where you leave it.
    a.mode = a.kind === 'dog' || a.kind === 'rabbit' || a.kind === 'wolf' ? 'follow' : 'follow';
    if (t.gives) a.giveIn = t.every ?? 200;
    return true;
  }

  /** Whether this animal would take this from your hand. */
  wants(a: Animal, item: string): boolean {
    const t = SPECIES[a.kind].tame;
    return !!t && !a.pet && (!t.youngOnly || a.young === true) && t.food.includes(item);
  }

  /** Tell one of yours to stay here, or to come along. */
  bid(a: Animal, mode: 'follow' | 'stay'): void {
    if (!a.pet) return;
    a.mode = mode;
    a.hx = a.x;
    a.hz = a.z;
  }

  /** Take what a kept animal has for you (an egg, milk, wool). Null if it has nothing yet. */
  collect(a: Animal): string | null {
    const t = SPECIES[a.kind].tame;
    if (!a.pet || !a.ready || !t?.gives) return null;
    a.ready = false;
    a.giveIn = t.every ?? 200;
    return t.gives;
  }

  /** Pets are kept with the world. */
  savePets(): SavedPet[] {
    return this.list
      .filter((a) => a.pet)
      .map((a) => ({
        kind: a.kind,
        x: a.x,
        z: a.z,
        ...(a.mode === 'stay' ? { stay: [a.hx ?? a.x, a.hz ?? a.z] as [number, number] } : {}),
        ...(a.young ? { young: true } : {}),
        hp: a.hp,
      }));
  }

  loadPets(saved: readonly SavedPet[]): void {
    for (const s of saved)
      if (ANIMALS[s.kind] && Number.isFinite(s.x) && Number.isFinite(s.z)) {
        const t = SPECIES[s.kind].tame;
        this.add(s.kind, s.x, s.z, {
          heading: 0,
          hp: s.hp ?? ANIMALS[s.kind].hp,
          state: 'graze',
          timer: 1,
          side: 1,
          fed: 3,
          pet: true,
          mode: s.stay ? 'stay' : 'follow',
          ...(s.stay ? { hx: s.stay[0], hz: s.stay[1] } : {}),
          ...(s.young ? { young: true } : {}),
          ...(t?.gives ? { giveIn: t.every ?? 200 } : {}),
        });
      }
  }

  /** Yours. A dog guards and fights; stock grazes where it is put; all of them know you. */
  private owned(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    const sp = SPECIES[a.kind];
    a.timer -= dt;
    if (a.giveIn !== undefined && !a.ready && (a.giveIn -= dt) <= 0) a.ready = true;
    // Young grow up in your keeping.
    if (a.young && (a.fed = (a.fed ?? 0) + dt / 600) > 8) delete a.young;
    if (a.kind === 'dog' || a.kind === 'wolf') {
      // A threat near: say so. A wolf or worse within reach: go for it.
      let foe: Animal | null = null;
      let fd = 14;
      for (const o of this.list) {
        if (o === a || o.pet || !SPECIES[o.kind].bite) continue;
        const t = SPECIES[o.kind].temper;
        if (t !== 'pack' && t !== 'stalker' && !(o.state === 'charge')) continue;
        const od = Math.hypot(o.x - a.x, o.z - a.z);
        if (od < fd) {
          fd = od;
          foe = o;
        }
      }
      const near = w.threats?.some((t) => Math.hypot(t.x - a.x, t.z - a.z) < 32) ?? false;
      if ((near || foe) && a.timer <= 0) {
        out.push({ type: 'growl', x: a.x, z: a.z });
        a.timer = 6;
      }
      if (foe) {
        a.state = 'run';
        a.heading = Math.atan2(foe.z - a.z, foe.x - a.x);
        this.move(a, def.run, dt, w);
        if (fd < 1.4 && a.strike === undefined) {
          a.strike = 0.9;
          foe.hp -= sp.bite ?? 8;
          foe.bleeding = 40;
          if (foe.hp <= 0) {
            this.list.splice(this.list.indexOf(foe), 1);
            out.push({ type: 'killed', victim: foe, by: a.kind });
          } else if (this.rand() < 0.5) {
            // It bites back.
            a.hp -= (SPECIES[foe.kind].bite ?? 8) * 0.5;
            if (a.hp <= 0) {
              this.list.splice(this.list.indexOf(a), 1);
              out.push({ type: 'killed', victim: a, by: foe.kind });
            }
          }
        }
        return;
      }
      // A blood trail: lead the way along it when you are close behind.
      const hurt = this.list.find(
        (o) => o.bleeding && !o.pet && Math.hypot(o.x - a.x, o.z - a.z) < 90,
      );
      if (hurt && a.mode !== 'stay' && d < 9) {
        a.state = 'walk';
        a.heading = Math.atan2(hurt.z - a.z, hurt.x - a.x);
        this.move(a, def.walk * 2.4, dt, w);
        return;
      }
    } else if (w.dark > 0.5 && w.penned && !w.penned(a.x, a.z) && a.mode === 'stay') {
      // Stock left out at night is worried at by whatever is about.
      if (
        a.timer <= 0 &&
        this.list.some((o) => o.kind === 'wolf' && Math.hypot(o.x - a.x, o.z - a.z) < 16)
      ) {
        a.hp -= 10;
        a.timer = 5;
        out.push({ type: 'worry', x: a.x, z: a.z });
        if (a.hp <= 0) {
          this.list.splice(this.list.indexOf(a), 1);
          out.push({ type: 'killed', victim: a, by: 'wolf' });
          return;
        }
      }
    }
    if (a.mode === 'stay') {
      const hx = a.hx ?? a.x;
      const hz = a.hz ?? a.z;
      const hd = Math.hypot(a.x - hx, a.z - hz);
      if (hd > 5) {
        a.state = 'walk';
        a.heading = Math.atan2(hz - a.z, hx - a.x);
        this.move(a, def.walk * 1.5, dt, w);
      } else if (a.timer <= 0) {
        a.state = a.state === 'graze' ? 'walk' : w.dark > 0.7 ? 'rest' : 'graze';
        a.timer = 3 + this.rand() * 6;
        a.heading += (this.rand() - 0.5) * 3;
      } else if (a.state === 'walk') this.move(a, def.walk * 0.7, dt, w);
      return;
    }
    // Keeps near you and is afraid of nothing.
    if (d > 5) {
      a.state = 'walk';
      a.heading = Math.atan2(w.pz - a.z, w.px - a.x);
      this.move(a, d > 12 ? def.run : def.walk * 2.5, dt, w);
      if (d > 12) a.state = 'run';
    } else if (a.timer <= 0) {
      a.state = a.state === 'graze' ? 'walk' : 'graze';
      a.timer = 2 + this.rand() * 4;
      a.heading += (this.rand() - 0.5) * 3;
    } else if (a.state === 'walk') this.move(a, def.walk, dt, w);
  }

  /** Young keep by the mother and do as she does. False if she is gone (then it is on its own). */
  private young(a: Animal, dt: number, w: AnimalWorld): boolean {
    const m = a.mother !== undefined ? this.list.find((x) => x.id === a.mother) : undefined;
    if (!m) {
      delete a.mother;
      return false;
    }
    const d = Math.hypot(m.x - a.x, m.z - a.z);
    const def = ANIMALS[a.kind];
    if (m.state === 'flee' || d > 6) {
      a.state = m.state === 'flee' ? 'flee' : 'walk';
      a.heading = m.state === 'flee' && d < 4 ? m.heading : Math.atan2(m.z - a.z, m.x - a.x);
      this.move(a, m.state === 'flee' ? def.run * 0.9 : def.walk * 2, dt, w);
    } else if (d > 2.2) {
      a.state = 'walk';
      a.heading = Math.atan2(m.z - a.z, m.x - a.x) + 0.4 * a.side;
      this.move(a, def.walk * 1.2, dt, w);
    } else a.state = m.state === 'rest' ? 'rest' : 'graze';
    return true;
  }

  /** Wrong: it keeps a steady way behind you, wherever you go, and is never startled. */
  private follows(a: Animal, d: number, dt: number, w: AnimalWorld): void {
    const def = ANIMALS[a.kind];
    a.heading = Math.atan2(w.pz - a.z, w.px - a.x);
    a.state = 'still';
    if (d > 24) {
      if (this.move(a, def.walk * 2, dt, w)) a.state = 'walk';
    } else if (d < 15) {
      a.heading += Math.PI;
      if (this.move(a, def.walk * 2.4, dt, w)) a.state = 'walk';
      a.heading -= Math.PI;
    }
  }

  private palely(a: Animal, d: number, dt: number, w: AnimalWorld): void {
    const def = ANIMALS[a.kind];
    // Wrong: it does not graze and it does not bolt, at footsteps or at a shot. It turns to
    // face you and stands. Come on and it gives ground, step for step; fall back and it
    // follows. In the dark it stands closer.
    a.heading = Math.atan2(w.pz - a.z, w.px - a.x);
    const keep = w.dark > 0.5 ? PALE_KEEP.dark : PALE_KEEP.day;
    a.state = 'still';
    if (d < keep - 0.75) {
      a.heading += Math.PI;
      if (this.move(a, def.walk * 2.2, dt, w)) a.state = 'walk';
      a.heading = Math.atan2(w.pz - a.z, w.px - a.x);
    } else if (d > keep + 5) {
      if (this.move(a, def.walk * 1.3, dt, w)) a.state = 'walk';
    }
  }

  private prey(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    const sp = SPECIES[a.kind];
    a.timer -= dt;
    const heard = this.fright > 0 && Math.hypot(a.x - this.fx, a.z - this.fz) < this.fright * 3;
    const trusting =
      sp.tame !== undefined &&
      !w.loud &&
      (!sp.tame.youngOnly || a.young === true) &&
      (w.offer !== undefined ? sp.tame.food.includes(w.offer) : w.offering === true);
    // Strays have known people: they let you nearer than anything wild would.
    const sense = def.sense * this.seen * (sp.temper === 'tame' ? 0.5 : 1);
    const noticed = d < (trusting ? 0.6 : sense * (w.loud ? 2 : 1));
    if ((heard || noticed) && a.wrong !== 'still') {
      if (a.state !== 'flee' && sp.flies) out.push({ type: 'flush', kind: a.kind, x: a.x, z: a.z });
      a.state = 'flee';
      a.timer = 5 + this.rand() * 3;
      // Away from whatever it was, with a little jink.
      const fromX = heard && !noticed ? this.fx : w.px;
      const fromZ = heard && !noticed ? this.fz : w.pz;
      a.heading = Math.atan2(a.z - fromZ, a.x - fromX) + (this.rand() - 0.5) * 0.5;
    }
    if (a.state === 'flee') {
      this.move(a, def.run, dt, w);
      if (a.timer <= 0) a.state = 'graze';
      return;
    }
    if (a.wrong === 'still') {
      // Wrong: it has stopped, mid-step, and does not start again while you watch.
      a.state = 'still';
      return;
    }
    if (a.timer <= 0) {
      // Graze a while, amble a while; bed down once it is dark.
      const bed = w.dark > 0.75 && sp.hours === 'day';
      a.state = bed ? 'rest' : a.state === 'graze' ? 'walk' : 'graze';
      a.timer = bed ? 12 : 2 + this.rand() * 5;
      if (bed && this.rand() < 0.3)
        this.tracks.push({ x: a.x, z: a.z, heading: a.heading, kind: a.kind, mark: 'bed', age: 0 });
      if (a.state === 'walk') a.heading += (this.rand() - 0.5) * 2.4;
    }
    if (a.state === 'walk') this.move(a, def.walk, dt, w);
  }

  /** Foxes and lynx: they have seen you long before you see them, and they go. */
  private shy(a: Animal, d: number, dt: number, w: AnimalWorld): void {
    const def = ANIMALS[a.kind];
    a.timer -= dt;
    if (d < def.sense * (w.loud ? 1 : 0.6) && a.state !== 'flee') {
      a.state = 'flee';
      a.timer = 4 + this.rand() * 2;
      a.heading = Math.atan2(a.z - w.pz, a.x - w.px) + a.side * 0.7;
    }
    if (a.state === 'flee') {
      this.move(a, def.run * 0.8, dt, w);
      if (a.timer <= 0) a.state = 'still';
      return;
    }
    if (a.timer <= 0) {
      a.state = a.state === 'walk' ? 'still' : 'walk';
      a.timer = 2 + this.rand() * 4;
      a.heading += (this.rand() - 0.5) * 2;
    }
    if (a.state === 'walk') this.move(a, def.walk, dt, w);
  }

  /**
   * Boar, bear, elk, badger, adder: they leave you alone. Come too near and they warn: turn,
   * stand, stamp. Keep coming and they charge, and the first charge may be a bluff that stops
   * short. Back off and it is over.
   */
  private warns(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    const sp = SPECIES[a.kind];
    a.timer -= dt;
    const to = Math.atan2(w.pz - a.z, w.px - a.x);
    const withYoung = this.list.some((o) => o.mother === a.id);
    const warnAt = (sp.warnAt ?? 8) * (withYoung ? 1.5 : 1);
    const press = (sp.press ?? 4) * (withYoung ? 1.4 : 1);
    if (a.state === 'flee') {
      a.heading = to + Math.PI;
      this.move(a, def.run, dt, w);
      if (a.timer <= 0) a.state = 'graze';
      return;
    }
    if (a.state === 'charge') {
      a.heading = to;
      this.move(a, def.run, dt, w);
      if (!a.bluffed && d < 3.2) {
        // The bluff: it pulls up short, and now you know.
        a.bluffed = true;
        a.state = 'warn';
        a.timer = 2.5;
        a.strike = 0.8;
        out.push({ type: 'warn', kind: a.kind, x: a.x, z: a.z });
      } else if (d < (sp.height > 0.5 ? 1.7 : 1.1)) {
        a.strike = 0.9;
        out.push({
          type: 'bite',
          damage: sp.bite ?? 10,
          by: a.kind,
          ...(a.kind === 'adder' ? { venom: true } : {}),
        });
        a.state = 'warn';
        a.timer = 1.6;
      } else if (a.timer <= 0 || d > warnAt * 2.2) {
        a.state = 'graze';
        a.timer = 3;
      }
      return;
    }
    if (a.state === 'warn') {
      a.heading = to;
      if (d > warnAt * 1.3) {
        // You backed off. That is all it wanted.
        a.state = 'graze';
        a.timer = 4;
        a.bluffed = false;
      } else if (a.timer <= 0 && d < press) {
        a.state = 'charge';
        a.timer = 6;
      } else if (a.timer <= 0) a.timer = 0.5;
      return;
    }
    if (d < warnAt) {
      a.state = 'warn';
      a.timer = 2.2;
      a.heading = to;
      a.strike = 0.8;
      out.push({ type: 'warn', kind: a.kind, x: a.x, z: a.z });
      return;
    }
    // Carrion draws a bear.
    const meal =
      sp.kind === 'bear'
        ? w.carrion?.find((c) => Math.hypot(c.x - a.x, c.z - a.z) < 60)
        : undefined;
    if (meal && Math.hypot(meal.x - a.x, meal.z - a.z) > 2.5) {
      a.state = 'walk';
      a.heading = Math.atan2(meal.z - a.z, meal.x - a.x);
      this.move(a, def.walk * 1.3, dt, w);
      return;
    }
    if (a.timer <= 0) {
      const sleep = (sp.hours === 'night' && w.dark < 0.4) || (sp.kind === 'bear' && w.dark > 0.8);
      a.state = sleep ? 'rest' : a.state === 'graze' ? 'walk' : 'graze';
      a.timer = sleep ? 14 : 3 + this.rand() * 5;
      if (a.state === 'walk') a.heading += (this.rand() - 0.5) * 2.2;
      if (a.state === 'graze' && this.rand() < 0.15)
        this.tracks.push({
          x: a.x,
          z: a.z,
          heading: a.heading,
          kind: a.kind,
          mark: 'scat',
          age: 0,
        });
    }
    if (a.state === 'walk') this.move(a, def.walk, dt, w);
  }

  /** What guards a cave: it does not warn twice, and it does not leave. */
  private guardian(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    const sp = SPECIES[a.kind];
    const home = a.home ?? { x: a.x, z: a.z, r: 30 };
    a.timer -= dt;
    const playerFromHome = Math.hypot(w.px - home.x, w.pz - home.z);
    const to = Math.atan2(w.pz - a.z, w.px - a.x);
    if (a.state !== 'charge' && a.state !== 'warn') {
      if (playerFromHome < home.r && d < def.sense) {
        a.state = 'warn';
        a.timer = 1.8;
        a.heading = to;
        a.strike = 1.2;
        out.push({ type: 'roar', kind: a.kind, x: a.x, z: a.z });
      } else {
        const hd = Math.hypot(a.x - home.x, a.z - home.z);
        if (hd > 3) {
          a.state = 'walk';
          a.heading = Math.atan2(home.z - a.z, home.x - a.x);
          this.move(a, def.walk * 1.5, dt, w);
          // Home, it mends.
        } else {
          a.state = 'rest';
          a.hp = Math.min(sp.hp, a.hp + dt * 2);
        }
      }
      return;
    }
    a.heading = to;
    if (playerFromHome > home.r * 1.4) {
      a.state = 'walk';
      return;
    }
    if (a.state === 'warn') {
      if (a.timer <= 0) {
        a.state = 'charge';
        a.timer = 4;
      }
      return;
    }
    this.move(a, def.run, dt, w);
    if (d < sp.height * 0.9 + 0.6 && a.strike === undefined) {
      a.strike = 1;
      out.push({ type: 'bite', damage: sp.bite ?? 30, by: a.kind });
      a.state = 'warn';
      a.timer = 1.1;
    }
  }

  /** Raccoons: after whatever you left out. They go for it, take it, and are gone. */
  private pest(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    a.timer -= dt;
    if (d < def.sense * (w.loud ? 1.6 : 1) && a.state !== 'flee') {
      a.state = 'flee';
      a.timer = 5;
      a.heading = Math.atan2(a.z - w.pz, a.x - w.px);
    }
    if (a.state === 'flee') {
      this.move(a, def.run, dt, w);
      if (a.timer <= 0) a.state = 'still';
      return;
    }
    let best = -1;
    let bd = 70;
    w.stores?.forEach((s, i) => {
      const sd = Math.hypot(s.x - a.x, s.z - a.z);
      if (sd < bd) {
        bd = sd;
        best = i;
      }
    });
    if (best >= 0) {
      const s = w.stores![best]!;
      a.state = 'walk';
      a.heading = Math.atan2(s.z - a.z, s.x - a.x);
      this.move(a, def.walk * 2, dt, w);
      if (bd < 0.9) {
        out.push({ type: 'steal', store: best, by: a.kind });
        a.state = 'flee';
        a.timer = 9;
        a.heading = Math.atan2(a.z - w.pz, a.x - w.px);
      }
      return;
    }
    if (a.timer <= 0) {
      a.state = a.state === 'walk' ? 'graze' : 'walk';
      a.timer = 2 + this.rand() * 4;
      a.heading += (this.rand() - 0.5) * 2.4;
    }
    if (a.state === 'walk') this.move(a, def.walk, dt, w);
  }

  /** Wolves, and the big cat: they circle outside the light and come in from the dark. */
  private wolf(a: Animal, d: number, dt: number, w: AnimalWorld, out: AnimalEvent[]): void {
    const def = ANIMALS[a.kind];
    const sp = SPECIES[a.kind];
    a.timer -= dt;
    const to = Math.atan2(w.pz - a.z, w.px - a.x);
    // Daylight sends them off.
    if (w.dark < (sp.temper === 'stalker' ? 0.12 : 0.3) && a.state !== 'flee') {
      a.state = 'flee';
      a.timer = 30;
    }
    if (a.state === 'flee') {
      a.heading = to + Math.PI;
      this.move(a, def.run, dt, w);
      if (a.timer <= 0) a.state = 'stalk';
      return;
    }
    // A kill lying out is easier than you are.
    const meal = w.carrion?.find((c) => Math.hypot(c.x - a.x, c.z - a.z) < 50);
    if (meal && d > 9) {
      const md = Math.hypot(meal.x - a.x, meal.z - a.z);
      a.state = md > 2 ? 'stalk' : 'still';
      a.heading = Math.atan2(meal.z - a.z, meal.x - a.x);
      if (md > 2) this.move(a, def.walk * 1.6, dt, w);
      return;
    }
    if (a.state === 'still') a.state = 'stalk';
    if (d > def.sense) {
      // Lost you: drift closer at a walk.
      a.heading = to + a.side * 0.5;
      this.move(a, def.walk, dt, w);
      return;
    }
    // Fire and lamplight: circle outside it and wait.
    const hold = w.inLight ? 11 : 0;
    if (a.state === 'stalk') {
      const ring = Math.max(hold, 7);
      a.heading =
        d > ring + 1.5 ? to + a.side * 0.35 : to + a.side * (Math.PI / 2 + (d < ring ? 0.5 : 0));
      this.move(a, d > ring + 6 ? def.run * 0.7 : def.walk * 1.8, dt, w);
      if (!w.inLight && d < ring + 3 && a.timer <= 0) {
        a.state = 'run';
        a.timer = 2.2;
      }
      return;
    }
    // The lunge.
    a.heading = to;
    this.move(a, def.run, dt, w);
    if (d < 1.5) {
      a.strike = 0.8;
      out.push({ type: 'bite', damage: sp.bite ?? HERD.bite, by: a.kind });
      a.state = 'stalk';
      a.timer = 2 + this.rand() * 2.5;
      a.side = -a.side;
    } else if (a.timer <= 0 || w.inLight) {
      a.state = 'stalk';
      a.timer = 1.5;
    }
  }
}

export interface SavedPet {
  kind: AnimalKind;
  x: number;
  z: number;
  stay?: [number, number];
  young?: boolean;
  hp?: number;
}
