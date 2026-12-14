import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { createLitMaterial } from '../render/edenLit';
import { Gulls, type Species } from '../render/gulls';
import type { ModelLibrary } from '../render/models';
import { Biome } from '../data/terrain';
import { SEA_LEVEL } from '../world/coords';
import { painted } from '../world/structures/placeholders';
import type { GameCtx } from './context';
import type { BeastAim } from './beasts';

/**
 * The small and far life of the animal pass (2026-12-13): ravens that come down to a kill,
 * ducks on fresh water, an owl in the night woods, seals on the strand, otters in the marsh,
 * beavers at their dams, wild hives with honey in them, bats out of cave mouths at dusk, a
 * whale far out, and the shark that finds you if you swim the open sea too long.
 */

const bird = (body: string, wing: string, beak: string): Species['colours'] => ({
  gull: body,
  gullWing: wing,
  gullTip: wing,
  gullBeak: beak,
});
export const RAVEN: Species = {
  name: 'ravens',
  colours: bird('#121214', '#0c0c0e', '#1a1a1c'),
  scale: 1.1,
  count: 4,
  band: [-50, 400],
  shy: 7,
};
export const DUCK: Species = {
  name: 'ducks',
  colours: bird('#5c4a38', '#3a4a3c', '#b08a3a'),
  scale: 0.8,
  count: 6,
  band: [-50, 400],
  shy: 9,
};
export const GOOSE: Species = {
  name: 'geese',
  colours: bird('#8a8578', '#4a463e', '#1c1b1a'),
  scale: 1.25,
  count: 4,
  band: [-50, 400],
  shy: 12,
};
export const OWL: Species = {
  name: 'owls',
  colours: bird('#8a7a62', '#5e5140', '#2a241c'),
  scale: 1.0,
  count: 1,
  band: [-50, 400],
  shy: 10,
};

export const SHARK = {
  /** Seconds in open sea before one comes, then seconds it circles before the first bite. */
  after: 20,
  circle: 14,
  bite: 18,
  every: 6,
  deep: 5,
} as const;
export const HIVE = { cell: 72, oneIn: 3, honey: 2, sting: 4, regrow: 600 } as const;
export const DAM = { cell: 110, oneIn: 2, sticks: 3, regrow: 900 } as const;
const WHALE_EVERY = 240;

type LoaferKind = 'seal' | 'otter' | 'beaver';
interface Loafer {
  kind: LoaferKind;
  mesh: Mesh;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Seconds since it took fright: it slides for the water and is gone. */
  gone: number;
}

function loaferGeometry(kind: LoaferKind): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, hex: string) => parts.push(painted(g, hex, parts.length + 3));
  if (kind === 'seal') {
    const b = new IcosahedronGeometry(0.34, 1);
    b.scale(0.8, 0.7, 2.1);
    b.translate(0, 0.24, 0);
    add(b, '#4c4a47');
    const h = new IcosahedronGeometry(0.19, 1);
    h.translate(0, 0.42, 0.72);
    add(h, '#3d3b39');
    const nose = new ConeGeometry(0.08, 0.16, 5);
    nose.rotateX(Math.PI / 2);
    nose.translate(0, 0.4, 0.92);
    add(nose, '#2a2827');
    for (const s of [-1, 1]) {
      const f = new BoxGeometry(0.3, 0.04, 0.18);
      f.rotateY(s * 0.5);
      f.translate(s * 0.34, 0.06, 0.25);
      add(f, '#343230');
    }
    const tail = new BoxGeometry(0.34, 0.04, 0.3);
    tail.translate(0, 0.1, -0.85);
    add(tail, '#343230');
  } else {
    const long = kind === 'otter';
    const b = new IcosahedronGeometry(0.2, 1);
    b.scale(long ? 0.75 : 1.05, long ? 0.7 : 0.95, long ? 2.2 : 1.6);
    b.translate(0, 0.19, 0);
    add(b, long ? '#3b2d22' : '#4a3626');
    const h = new IcosahedronGeometry(0.11, 1);
    h.translate(0, 0.26, long ? 0.46 : 0.36);
    add(h, long ? '#4a3a2c' : '#523c2a');
    const tail = long ? new ConeGeometry(0.06, 0.5, 5) : new BoxGeometry(0.2, 0.035, 0.34);
    if (long) tail.rotateX(-Math.PI / 2);
    tail.translate(0, 0.1, long ? -0.62 : -0.46);
    add(tail, long ? '#32261c' : '#1f1a16');
    for (const [sx, sz] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ] as const) {
      const leg = new BoxGeometry(0.06, 0.14, 0.07);
      leg.translate(sx * 0.11, 0.07, sz * 0.2);
      add(leg, '#2a2019');
    }
  }
  return mergeGeometries(parts);
}

function hiveGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // A dead stub with the comb hanging in its split.
  const stub = new CylinderGeometry(0.2, 0.28, 1.5, 6);
  stub.translate(0, 0.75, 0);
  parts.push(painted(stub, '#3a3028', 1));
  for (let i = 0; i < 4; i++) {
    const comb = new IcosahedronGeometry(0.2 - i * 0.03, 1);
    comb.scale(1, 0.55, 0.8);
    comb.translate(0.24, 1.2 - i * 0.16, 0);
    parts.push(painted(comb, i % 2 ? '#a8842e' : '#8c6a22', 5 + i));
  }
  return mergeGeometries(parts);
}

function damGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const r = (k: number) => hash32(i, k, 0xda3) / 4294967296;
    const stick = new CylinderGeometry(
      0.035 + r(0) * 0.04,
      0.05 + r(1) * 0.04,
      1.2 + r(2) * 1.6,
      5,
    );
    stick.rotateZ(Math.PI / 2 + (r(3) - 0.5) * 0.7);
    stick.rotateY(r(4) * Math.PI);
    stick.translate((r(5) - 0.5) * 2.6, 0.1 + r(6) * 0.5, (r(7) - 0.5) * 1.0);
    parts.push(painted(stick, r(8) < 0.5 ? '#4a3d30' : '#5a4c3a', 20 + i));
  }
  const mud = new IcosahedronGeometry(0.8, 1);
  mud.scale(1.9, 0.4, 0.8);
  mud.translate(0, 0.1, 0);
  parts.push(painted(mud, '#2f2a24', 9));
  return mergeGeometries(parts);
}

interface Site {
  kind: 'hive' | 'dam';
  key: string;
  x: number;
  y: number;
  z: number;
  mesh: Mesh;
}

export interface SmallLifeSave {
  /** Site key → seconds since it was last emptied. */
  taken: [string, number][];
}

export class SmallLife {
  readonly group = new Group();
  readonly ravens: Gulls;
  readonly ducks: Gulls;
  readonly geese: Gulls;
  readonly owl: Gulls;
  readonly loafers: Loafer[] = [];
  readonly sites = new Map<string, Site>();
  /** 0..1: how much the air by a cave mouth is full of bats; how near a hive's bees are. */
  bats = 0;
  bees = 0;
  /** The shark: null, or where its fin is. */
  shark: { x: number; z: number; t: number } | null = null;
  /** Seconds swum in open sea without a rest. */
  adrift = 0;
  whale: { x: number; z: number; t: number } | null = null;
  private readonly material = createLitMaterial({ name: 'EdenSmallLife' });
  private readonly geo = {
    seal: loaferGeometry('seal'),
    otter: loaferGeometry('otter'),
    beaver: loaferGeometry('beaver'),
    hive: hiveGeometry(),
    dam: damGeometry(),
  };
  private readonly taken = new Map<string, number>();
  private readonly dead = new Set<string>();
  private readonly finMesh: Mesh;
  private whaleMesh: Mesh | null = null;
  private sharkMesh: Mesh | null = null;
  private scanIn = 0;
  private biteIn = 0;
  private whaleIn = 90;
  private hootIn = 40;
  private quackIn = 12;
  private batsIn = 0;
  private buzzIn = 0;

  constructor(
    private readonly g: GameCtx,
    private readonly models: ModelLibrary,
    private readonly carrion: () => { x: number; z: number }[],
    private readonly caveMouths: (x: number, z: number) => { x: number; y: number; z: number }[],
  ) {
    const { collider, player } = g;
    const ground = (x: number, z: number): number | null =>
      collider.raycast(x, player.pos.y + 9, z, 0, -1, 0, 22)?.y ?? null;
    // Ravens stand only where something lies dead and smelling.
    this.ravens = new Gulls((x, z) => {
      if (!this.carrion().some((c) => Math.hypot(c.x - x, c.z - z) < 5)) return null;
      const y = ground(x, z);
      return y === null || y < SEA_LEVEL + 0.2 ? null : y;
    }, RAVEN);
    // Ducks and geese sit on fresh water and marsh pools, never the sea.
    const fresh = (x: number, z: number): number | null => {
      if (g.depthAt(x, z) < 0.3) return null;
      const level = g.levelAt(x, z);
      const marsh = g.generated.biomeAt(x, z) === Biome.Marsh;
      if (!marsh && level < SEA_LEVEL + 0.5) return null;
      return level - 0.12;
    };
    this.ducks = new Gulls(fresh, DUCK);
    this.geese = new Gulls(fresh, GOOSE);
    this.owl = new Gulls((x, z) => {
      const b = g.generated.biomeAt(x, z);
      if (b !== Biome.Forest && b !== Biome.AncientForest && b !== Biome.PineHighland) return null;
      const y = ground(x, z);
      return y === null || y < SEA_LEVEL + 0.5 ? null : y;
    }, OWL);
    for (const kind of ['seal', 'seal', 'seal', 'otter', 'otter', 'beaver'] as const) {
      const mesh = new Mesh(this.geo[kind], this.material);
      mesh.visible = false;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.loafers.push({ kind, mesh, alive: false, x: 0, y: 0, z: 0, heading: 0, gone: 0 });
    }
    const fin = new ConeGeometry(0.22, 0.6, 3);
    fin.scale(0.25, 1, 1);
    this.finMesh = new Mesh(painted(fin, '#2a3034', 2), this.material);
    this.finMesh.visible = false;
    this.group.add(
      this.finMesh,
      this.ravens.group,
      this.ducks.group,
      this.geese.group,
      this.owl.group,
    );
    this.group.name = 'small life';
    void models.loadAll(['shark', 'whale']);
  }

  private get daylight(): number {
    return 1 - this.g.tod.state.stars;
  }

  private ground(x: number, z: number): number | null {
    return this.g.collider.raycast(x, this.g.player.pos.y + 12, z, 0, -1, 0, 30)?.y ?? null;
  }

  /** Is this a place one of them would lie? Returns the height to lie at. */
  private lie(kind: LoaferKind, x: number, z: number): number | null {
    const { g } = this;
    const y = this.ground(x, z);
    if (y === null) return null;
    const up = y - SEA_LEVEL;
    if (kind === 'seal') {
      if (up < 0.15 || up > 1.3 || g.generated.biomeAt(x, z) === Biome.Marsh) return null;
      // The sea within a few strokes.
      for (let a = 0; a < 6; a++)
        if (g.depthAt(x + Math.cos(a) * 7, z + Math.sin(a) * 7) > 0.6) return y;
      return null;
    }
    if (kind === 'otter') {
      if (g.generated.biomeAt(x, z) !== Biome.Marsh || up < -0.1 || up > 0.5) return null;
      return Math.max(y, SEA_LEVEL - 0.05);
    }
    // A beaver keeps to its dam.
    for (const s of this.sites.values())
      if (s.kind === 'dam' && Math.hypot(s.x - x, s.z - z) < 3.5) return s.y + 0.35;
    return null;
  }

  /** Look for the hives and dams of the cells around the player. */
  private scan(): void {
    const { g } = this;
    const p = g.player.pos;
    for (const [kind, cfg] of [
      ['hive', HIVE],
      ['dam', DAM],
    ] as const) {
      const cx = Math.floor(p.x / cfg.cell);
      const cz = Math.floor(p.z / cfg.cell);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          const ix = cx + dx;
          const iz = cz + dz;
          const key = `${kind}:${ix}:${iz}`;
          if (this.sites.has(key) || this.dead.has(key)) continue;
          const salt = kind === 'hive' ? 0x41e : 0xda4;
          if (hash32(ix, iz, salt) % cfg.oneIn !== 0) {
            this.dead.add(key);
            continue;
          }
          // A few tries inside the cell; an unloaded cell is asked again later.
          let unloaded = false;
          for (let t = 0; t < 5 && !this.sites.has(key); t++) {
            const x = (ix + 0.15 + 0.7 * (hash32(ix, iz, salt + 1 + t) / 4294967296)) * cfg.cell;
            const z = (iz + 0.15 + 0.7 * (hash32(ix, iz, salt + 9 + t) / 4294967296)) * cfg.cell;
            const y = this.ground(x, z);
            if (y === null) {
              unloaded = true;
              continue;
            }
            const b = g.generated.biomeAt(x, z);
            const up = y - SEA_LEVEL;
            const ok =
              kind === 'hive'
                ? up > 1.5 &&
                  (b === Biome.Forest || b === Biome.AncientForest || b === Biome.Grassland)
                : up > -0.8 &&
                  up < 0.25 &&
                  (b === Biome.Marsh ||
                    (g.depthAt(x, z) > 0.1 && g.levelAt(x, z) > SEA_LEVEL + 0.5));
            if (!ok) continue;
            const mesh = new Mesh(this.geo[kind], this.material);
            const top = kind === 'dam' ? Math.max(y, g.levelAt(x, z) - 0.25) : y;
            mesh.position.set(x, top, z);
            mesh.rotation.y = (hash32(ix, iz, salt + 20) / 4294967296) * Math.PI * 2;
            mesh.castShadow = true;
            this.group.add(mesh);
            this.sites.set(key, { kind, key, x, y: top, z, mesh });
          }
          if (!this.sites.has(key) && !unloaded) this.dead.add(key);
        }
    }
    // Let go of sites far behind.
    for (const [key, s] of this.sites)
      if (Math.hypot(s.x - p.x, s.z - p.z) > 400) {
        this.group.remove(s.mesh);
        this.sites.delete(key);
      }
  }

  /** Whether a site has anything in it now. */
  full(s: Site): boolean {
    const t = this.taken.get(s.key);
    return t === undefined || this.g.simTime() - t > (s.kind === 'hive' ? HIVE : DAM).regrow;
  }

  aim(eye: Vector3, f: Vector3, held: string | null): BeastAim | null {
    for (const s of this.sites.values()) {
      const vx = s.x - eye.x;
      const vy = s.y + (s.kind === 'hive' ? 1.0 : 0.3) - eye.y;
      const vz = s.z - eye.z;
      const along = vx * f.x + vy * f.y + vz * f.z;
      if (along < 0 || along > 3) continue;
      if (Math.hypot(vx - f.x * along, vy - f.y * along, vz - f.z * along) > 0.75) continue;
      if (!this.full(s))
        return { label: s.kind === 'hive' ? 'Empty comb' : 'Bare dam', act: () => {} };
      if (s.kind === 'dam')
        return {
          label: 'Pull sticks from the dam',
          act: () => {
            this.taken.set(s.key, this.g.simTime());
            this.g.collect([['stick', DAM.sticks]]);
          },
        };
      // Smoke from a flame in the hand, or the cold of night, keeps the bees quiet.
      const calm = held === 'torch' || this.daylight < 0.25;
      return {
        label: calm ? 'Take honey' : 'Take honey (they will sting)',
        ...(calm ? {} : { warn: true }),
        act: () => {
          this.taken.set(s.key, this.g.simTime());
          this.g.collect([['honey', HIVE.honey]]);
          if (!calm) {
            if (!this.g.params.god) this.g.vitals.damage(HIVE.sting, 'an animal');
            this.g.audio.voice('buzz');
            this.g.flash('Stung.', true);
          }
        },
      };
    }
    return null;
  }

  /** Every fixed tick. */
  tick(dt: number): void {
    const { g } = this;
    const p = g.player.pos;
    this.scanIn -= dt;
    if (this.scanIn <= 0) {
      this.scanIn = 1.5;
      this.scan();
      // Bats: dusk, by a cave mouth.
      const dusk = 1 - Math.abs(this.daylight * 2 - 0.7) * 1.6;
      let near = 0;
      for (const m of this.caveMouths(p.x, p.z))
        near = Math.max(near, 1 - Math.hypot(m.x - p.x, m.z - p.z) / 45);
      this.bats = Math.max(0, Math.min(1, dusk)) * Math.max(0, near);
      let bee = 0;
      if (this.daylight > 0.3)
        for (const s of this.sites.values())
          if (s.kind === 'hive') bee = Math.max(bee, 1 - Math.hypot(s.x - p.x, s.z - p.z) / 14);
      this.bees = Math.max(0, bee);
    }
    if (this.bats > 0.3 && (this.batsIn -= dt) <= 0) {
      this.batsIn = 5 + 6 * Math.random();
      g.audio.voice('bats');
    }
    if (this.bees > 0.4 && (this.buzzIn -= dt) <= 0) {
      this.buzzIn = 4 + 4 * Math.random();
      g.audio.voice('buzz');
    }
    const night = this.daylight < 0.2;
    if (night && this.owl.count > 0 && (this.hootIn -= dt) <= 0) {
      this.hootIn = 35 + 50 * Math.random();
      g.audio.voice('hoot');
    }
    if (this.ducks.standing + this.geese.standing > 0 && (this.quackIn -= dt) <= 0) {
      this.quackIn = 14 + 20 * Math.random();
      g.audio.voice(this.geese.standing > this.ducks.standing ? 'honk' : 'quack');
    }
    for (const flock of [this.ducks, this.geese])
      if (flock.startled) {
        flock.startled = false;
        g.audio.voice('flush');
      }
    this.ravens.startled = this.owl.startled = false;

    // The open sea.
    const sea =
      g.player.swimming &&
      g.depthAt(p.x, p.z) > SHARK.deep &&
      g.levelAt(p.x, p.z) < SEA_LEVEL + 0.5;
    if (sea) this.adrift += dt;
    else this.adrift = Math.max(0, this.adrift - dt * 3);
    if (!this.shark && this.adrift > SHARK.after) {
      const a = Math.random() * Math.PI * 2;
      this.shark = { x: p.x + Math.cos(a) * 24, z: p.z + Math.sin(a) * 24, t: 0 };
      this.biteIn = SHARK.circle;
      g.flash('Something is circling you.', true);
    }
    if (this.shark) {
      const s = this.shark;
      s.t += dt;
      // It circles, closing; once it has closed it comes straight in.
      const r = Math.max(2.2, 24 - (s.t / SHARK.circle) * 20);
      const a = s.t * 0.55;
      s.x = p.x + Math.cos(a) * r;
      s.z = p.z + Math.sin(a) * r;
      if (sea && (this.biteIn -= dt) <= 0) {
        this.biteIn = SHARK.every;
        if (!g.params.god) g.vitals.damage(SHARK.bite, 'a shark');
        g.play('thud', 1.2, 0.7);
        g.flash('It has you. Get out of the water.', true);
      }
      if (this.adrift <= 0) this.shark = null;
    }
    // A whale, far out, now and then by day.
    this.whaleIn -= dt;
    if (!this.whale && this.whaleIn <= 0 && this.daylight > 0.4) {
      this.whaleIn = WHALE_EVERY * (0.6 + Math.random());
      for (let i = 0; i < 8 && !this.whale; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.random();
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        if (
          g.depthAt(p.x + dx * 50, p.z + dz * 50) > 4 &&
          g.depthAt(p.x + dx * 90, p.z + dz * 90) > 6
        )
          this.whale = { x: p.x + dx * 130, z: p.z + dz * 130, t: 0 };
      }
      if (this.whale) g.audio.voice('blow');
    }
    if (this.whale && (this.whale.t += dt) > 16) this.whale = null;
  }

  /** Every frame. */
  draw(dt: number, time: number, playing: boolean): void {
    const { g } = this;
    const p = g.player.pos;
    const day = this.daylight > 0.3;
    const loud = g.intent.sprint;
    this.ravens.update(dt, time, p, playing && day, loud);
    this.ducks.update(dt, time, p, playing && day, loud);
    this.geese.update(dt, time, p, playing && day, loud);
    this.owl.update(dt, time, p, playing && this.daylight < 0.2, loud);
    // Loafers: one try a frame for an empty slot.
    for (let i = 0; i < this.loafers.length; i++) {
      const l = this.loafers[i]!;
      if (!l.alive) {
        if (!playing || !day || Math.random() > 0.2) continue;
        const a = Math.random() * Math.PI * 2;
        const r = 22 + Math.random() * 40;
        const x = p.x + Math.cos(a) * r;
        const z = p.z + Math.sin(a) * r;
        const y = this.lie(l.kind, x, z);
        if (y === null) continue;
        Object.assign(l, { alive: true, x, y, z, heading: Math.random() * 6.28, gone: 0 });
        l.mesh.visible = true;
      }
      const far = Math.hypot(l.x - p.x, l.z - p.z);
      if (far > 90 || l.gone > 2.5) {
        l.alive = false;
        l.mesh.visible = false;
        continue;
      }
      const shy = l.kind === 'seal' ? 11 : 9;
      if (l.gone === 0 && far < (loud ? shy * 1.8 : shy)) {
        l.gone = 0.001;
        l.heading = Math.atan2(l.x - p.x, l.z - p.z);
        if (l.kind === 'beaver') g.audio.voice('slap');
      }
      if (l.gone > 0) {
        // Off, low and fast, and under.
        l.gone += dt;
        l.x += Math.sin(l.heading) * 4.2 * dt;
        l.z += Math.cos(l.heading) * 4.2 * dt;
        l.y -= dt * 0.45;
      }
      l.mesh.position.set(l.x, l.y, l.z);
      l.mesh.rotation.set(
        l.gone > 0 ? 0.2 : Math.sin(time * 0.5 + i) > 0.8 ? -0.18 : 0,
        l.heading,
        0,
      );
    }
    // The shark shows as a fin until it comes in.
    this.finMesh.visible = this.shark !== null;
    if (this.shark) {
      const s = this.shark;
      const level = g.levelAt(s.x, s.z);
      this.finMesh.position.set(s.x, level + 0.12, s.z);
      this.finMesh.rotation.y = -s.t * 0.55;
      const body = this.models.get('shark');
      if (body && !this.sharkMesh) {
        this.sharkMesh = new Mesh(body.geometry, this.material);
        this.sharkMesh.scale.setScalar(3.2 / Math.max(0.01, body.info.length));
        this.group.add(this.sharkMesh);
      }
      if (this.sharkMesh && body) {
        const [fx, fz] = body.info.forward;
        this.sharkMesh.visible = true;
        this.sharkMesh.position.set(s.x, level - 0.75, s.z);
        this.sharkMesh.rotation.y = -s.t * 0.55 - Math.atan2(fx, fz);
      }
    } else if (this.sharkMesh) this.sharkMesh.visible = false;
    if (this.whale) {
      const w = this.whale;
      const body = this.models.get('whale');
      if (body && !this.whaleMesh) {
        this.whaleMesh = new Mesh(body.geometry, this.material);
        this.whaleMesh.scale.setScalar(14 / Math.max(0.01, body.info.length));
        this.group.add(this.whaleMesh);
      }
      if (this.whaleMesh) {
        // It rolls up through the surface and goes down again.
        const k = Math.sin((w.t / 16) * Math.PI);
        this.whaleMesh.visible = true;
        this.whaleMesh.position.set(w.x + w.t * 0.8, SEA_LEVEL - 3.4 + k * 2.6, w.z);
        this.whaleMesh.rotation.z = 0.5 - k;
      }
    } else if (this.whaleMesh) this.whaleMesh.visible = false;
  }

  save(): SmallLifeSave {
    const now = this.g.simTime();
    return { taken: [...this.taken].map(([k, t]) => [k, now - t]) };
  }

  load(s: Partial<SmallLifeSave>): void {
    this.taken.clear();
    for (const [k, since] of s.taken ?? []) this.taken.set(k, this.g.simTime() - since);
  }

  dispose(): void {
    for (const flock of [this.ravens, this.ducks, this.geese, this.owl]) flock.dispose();
    for (const geo of Object.values(this.geo)) geo.dispose();
    this.finMesh.geometry.dispose();
    this.material.dispose();
  }
}
