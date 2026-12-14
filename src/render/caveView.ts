import { BufferAttribute, type BufferGeometry, Group, Mesh, type Vector3 } from 'three';
import type { CaveSite } from '../world/caves';
import { createLitMaterial } from './edenLit';
import {
  boneScatterGeometry,
  brambleGeometry,
  caveCacheGeometry,
  caveHearthGeometry,
  caveMarkGeometry,
  caveWallGeometry,
  waymarkerGeometry,
} from './forestModels';

/**
 * Give a painted geometry a fourth colour channel: the share of sun and sky that reaches it
 * (the lit shader reads colour alpha as that). Things deep in a cave get almost none, so they
 * are seen by lamp or torch light only.
 */
export function underRock(g: BufferGeometry, sky: number): BufferGeometry {
  const c = g.getAttribute('color');
  const out = new Float32Array(c.count * 4);
  for (let i = 0; i < c.count; i++) {
    out[i * 4] = c.getX(i);
    out[i * 4 + 1] = c.getY(i);
    out[i * 4 + 2] = c.getZ(i);
    out[i * 4 + 3] = sky;
  }
  g.setAttribute('color', new BufferAttribute(out, 4));
  return g;
}

/** What in a cave can be looked at and used. */
export type CaveThingKind = 'wall' | 'cache' | 'hearth';
export interface CaveThing {
  kind: CaveThingKind;
  site: CaveSite;
  /** Where it is (for the highlight and for remembering it was used). */
  x: number;
  y: number;
  z: number;
}

/** How near the eye's ray must pass to each kind of thing to be looking at it (m). */
const REACH: Record<CaveThingKind, number> = { wall: 1.7, cache: 0.7, hearth: 0.8 };

/** The things of one cave that can be used, with where each is. */
export function caveThings(site: CaveSite): CaveThing[] {
  return [
    { kind: 'wall', site, x: site.wall.x, y: site.wall.y, z: site.wall.z },
    { kind: 'cache', site, x: site.cache.x, y: site.cache.y + 0.35, z: site.cache.z },
    { kind: 'hearth', site, x: site.hearth.x, y: site.hearth.y + 0.3, z: site.hearth.z },
  ];
}

/**
 * The thing a ray from (ox, oy, oz) along the unit direction (dx, dy, dz) passes nearest to
 * within `reach`, or null. Pure, so it can be tested.
 */
export function pickCaveThing(
  things: readonly CaveThing[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  reach: number,
): (CaveThing & { t: number }) | null {
  let best: (CaveThing & { t: number }) | null = null;
  for (const th of things) {
    const along = (th.x - ox) * dx + (th.y - oy) * dy + (th.z - oz) * dz;
    if (along < 0 || along > reach + REACH[th.kind]) continue;
    const miss = Math.hypot(ox + dx * along - th.x, oy + dy * along - th.y, oz + dz * along - th.z);
    if (miss > REACH[th.kind]) continue;
    const t = Math.max(0, along - REACH[th.kind]);
    if (t > reach || (best && t >= best.t)) continue;
    best = { ...th, t };
  }
  return best;
}

/** How far off a cave's things are drawn from (m). */
const SHOW = 120;

/**
 * What is in and round the caves near the player (2026-12-11): the painted wall, hands along
 * the way in, the old hearth and its bones, a cache, bones in the back room; and outside, the
 * signs that give a cave away: a marker stone, old bones, brush across the mouth.
 */
export class CaveView {
  readonly group = new Group();
  private readonly material = createLitMaterial({ name: 'EdenCave' });
  private readonly dark = {
    wall: underRock(caveWallGeometry(), 0.03),
    mark: underRock(caveMarkGeometry(), 0.35),
    hearth: underRock(caveHearthGeometry(), 0.03),
    cache: underRock(caveCacheGeometry(), 0.03),
    bones: underRock(boneScatterGeometry(), 0.03),
  };
  private readonly open = {
    marker: waymarkerGeometry(),
    bones: boneScatterGeometry(),
    brush: brambleGeometry(),
  };
  private readonly shown = new Map<number, { group: Group; things: CaveThing[] }>();
  private clock = 0;

  /**
   * `near(x, z, r)`: the caves within reach of a point. `ground(x, z)`: height of the land.
   * `taken(x, y, z)`: has this thing been used up (the cache emptied)?
   */
  constructor(
    private readonly near: (x: number, z: number, r: number) => CaveSite[],
    private readonly ground: (x: number, z: number) => number,
    private readonly taken: (x: number, y: number, z: number) => boolean,
  ) {
    this.group.name = 'caves';
  }

  /** Caves whose things are being drawn. */
  get count(): number {
    return this.shown.size;
  }

  /** The caves being drawn (tests and the map read this). */
  sites(): CaveSite[] {
    return [...this.shown.values()].map((s) => s.things[0]!.site);
  }

  update(dt: number, player: Vector3): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 1.5;
    const want = new Map<number, CaveSite>();
    for (const c of this.near(player.x, player.z, SHOW)) want.set(c.id, c);
    for (const [id, s] of this.shown)
      if (!want.has(id)) {
        this.group.remove(s.group);
        this.shown.delete(id);
      }
    for (const [id, c] of want) if (!this.shown.has(id)) this.shown.set(id, this.build(c));
    // An emptied cache is not drawn.
    for (const s of this.shown.values()) {
      const cache = s.things[1]!;
      const mesh = s.group.getObjectByName('cache');
      if (mesh) mesh.visible = !this.taken(cache.x, cache.y, cache.z);
    }
  }

  private build(c: CaveSite): { group: Group; things: CaveThing[] } {
    const group = new Group();
    const add = (g: BufferGeometry, x: number, y: number, z: number, yaw: number, name = '') => {
      const m = new Mesh(g, this.material);
      m.position.set(x, y, z);
      m.rotation.y = yaw;
      m.name = name;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
      return m;
    };
    // Facing along (nx, nz): three.js turns +Z towards +X.
    const face = (nx: number, nz: number) => Math.atan2(nx, nz);
    add(this.dark.wall, c.wall.x, c.wall.y, c.wall.z, face(c.wall.nx, c.wall.nz), 'wall');
    for (const m of c.marks) add(this.dark.mark, m.x, m.y, m.z, face(m.nx, m.nz));
    // Floor things are modelled 0.27 above their origin, like the props they came from.
    add(this.dark.hearth, c.hearth.x, c.hearth.y - 0.27, c.hearth.z, c.id % 6, 'hearth');
    add(this.dark.cache, c.cache.x, c.cache.y - 0.27, c.cache.z, (c.id >> 3) % 6, 'cache');
    add(this.dark.bones, c.den.x, c.den.y - 0.27, c.den.z, (c.id >> 5) % 6);
    // Outside: a marker stone to one side of the mouth, bones before it, brush across it.
    const px = -c.inZ;
    const pz = c.inX;
    const out = (along: number, across: number) => {
      const x = c.mouth.x - c.inX * along + px * across;
      const z = c.mouth.z - c.inZ * along + pz * across;
      return [x, this.ground(x, z), z] as const;
    };
    const [mx, my, mz] = out(4.5, 3.2);
    add(this.open.marker, mx, my - 0.25, mz, face(-c.inX, -c.inZ));
    const [bx, by, bz] = out(3.5, -1.2);
    add(this.open.bones, bx, by - 0.27, bz, c.id % 5);
    for (const side of [-1, 1]) {
      const [x, y, z] = out(1.2, side * 2.1);
      add(this.open.brush, x, y - 0.1, z, side + (c.id % 3)).scale.setScalar(1.25);
    }
    for (const m of group.children) m.updateMatrix();
    this.group.add(group);
    return { group, things: caveThings(c) };
  }

  /** The cave thing the eye's ray meets first within `reach`, or null. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): (CaveThing & { t: number }) | null {
    let best: (CaveThing & { t: number }) | null = null;
    for (const s of this.shown.values()) {
      const p = pickCaveThing(s.things, ox, oy, oz, dx, dy, dz, reach);
      if (p && (!best || p.t < best.t)) best = p;
    }
    return best;
  }

  dispose(): void {
    for (const g of [...Object.values(this.dark), ...Object.values(this.open)]) g.dispose();
    this.material.dispose();
  }
}
