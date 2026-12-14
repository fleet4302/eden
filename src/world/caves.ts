import { hash32 } from '../core/hash';

/**
 * Caves (2026-12-11; user: "cave paintings should be in caves"). A cave is a small system cut
 * into a steep face anywhere on land: a way in, a first chamber with an old hearth, a passage
 * on to a painted chamber, and a side passage to a low back room. It is found by trying a few
 * spots in each cell of a coarse grid, so the same seed always has the same caves, and it is
 * only kept where enough ground stands over every part of it.
 *
 * Everything here is pure and knows nothing of three.js: the generator carves with `caveOpen`,
 * the mesher darkens with `caveSky`, the game asks `CaveNet.near` what is where.
 */

/** One tube or room: from a to b along the floor, `r` wide, with a flat floor. */
export interface CaveSeg {
  ax: number;
  /** Floor height at a, and at b. */
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  r: number;
  /** How far in from the mouth a and b are, along the way you walk (m). */
  da: number;
  db: number;
}

export interface CavePoint {
  x: number;
  y: number;
  z: number;
}

export interface CaveSite {
  /** Stable id: the grid cell it belongs to. */
  id: number;
  /** Where you walk in: on the ground at the foot of the face, and the way in (unit, xz). */
  mouth: CavePoint;
  inX: number;
  inZ: number;
  segs: CaveSeg[];
  /** The painted wall: its middle, and the way it faces (unit, xz), back into the chamber. */
  wall: CavePoint & { nx: number; nz: number };
  /** The old hearth on the floor of the first chamber. */
  hearth: CavePoint;
  /** A cache of things left in the painted chamber. */
  cache: CavePoint;
  /** The floor of the back room, where something may have denned. */
  den: CavePoint;
  /** Hands and marks along the walls of the way in: place and the way each faces. */
  marks: (CavePoint & { nx: number; nz: number })[];
  /** Box round all of it, for quick rejection. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export const CAVES = {
  /** Size of the grid cell a cave is looked for in (m): at most one cave per cell. */
  cell: 640,
  /** Spots tried per cell, and how many of them may be worked out in full. */
  tries: 64,
  builds: 8,
  /** A face is ground this steep (rise per metre), at least this high above the sea. */
  slope: [0.55, 1.7] as const,
  minHeight: 8,
  maxHeight: 115,
  /** Ground that must stand over the roof of every part past the way in (m). */
  cover: 1.6,
  /** The floor sits this fraction of the radius below the middle of a tube. */
  floor: 0.55,
  /** Sky light is gone this far in from the mouth (m). */
  dark: 8,
  /** The furthest any part of a cave reaches from its mouth (m), for lookups. */
  reach: 60,
} as const;

export interface CaveGround {
  /** Ground height at a point. */
  height(x: number, z: number): number;
  /** Is there inland water (a river or lake) at a point? */
  wet(x: number, z: number): boolean;
  /** Is this land far enough from the sea's edge to hold a cave? */
  land(x: number, z: number): boolean;
  /** Chance (0..1) that a good face here is used: woods are likelier than open country. */
  chance(x: number, z: number): number;
}

const h01 = (seed: number, a: number, b: number, k: number) =>
  hash32(seed, a, b, 0xca7e, k) / 4294967296;

function seg(a: CavePoint, b: CavePoint, r: number, da: number): CaveSeg {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  return { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r, da, db: da + len };
}

const turn = (x: number, z: number, a: number): [number, number] => [
  x * Math.cos(a) - z * Math.sin(a),
  x * Math.sin(a) + z * Math.cos(a),
];

/**
 * Lay a cave out from a mouth at (x, z) on ground `g0`, going in along the unit direction
 * (ux, uz). `r` gives numbers in 0..1 that are the cave's own. No ground checks here.
 */
export function layoutCave(
  id: number,
  x: number,
  g0: number,
  z: number,
  ux: number,
  uz: number,
  r: (k: number) => number,
): CaveSite {
  const side = r(0) < 0.5 ? -1 : 1;
  // The way in: starts a little outside the face so it always breaks through, and goes down.
  const A: CavePoint = { x: x - ux * 2.5, y: g0 + 0.15, z: z - uz * 2.5 };
  const B: CavePoint = { x: x + ux * 11, y: g0 - 2.2, z: z + uz * 11 };
  // First chamber, a little to one side of the line of the way in.
  const [cx, cz] = turn(ux, uz, side * 0.35);
  const C: CavePoint = { x: B.x + cx * 4.5, y: B.y - 0.1, z: B.z + cz * 4.5 };
  // On to the painted chamber, turning the same way and going down again.
  const [vx, vz] = turn(ux, uz, side * (0.75 + 0.45 * r(1)));
  const D: CavePoint = { x: C.x + vx * 9.5, y: C.y - 1.4, z: C.z + vz * 9.5 };
  const E: CavePoint = { x: D.x + vx * 4.5, y: D.y - 0.1, z: D.z + vz * 4.5 };
  // The back room, off the first chamber the other way, up a little.
  const [wx, wz] = turn(ux, uz, -side * (1.0 + 0.4 * r(2)));
  const F: CavePoint = { x: C.x + wx * 7.5, y: C.y + 0.4, z: C.z + wz * 7.5 };
  const G: CavePoint = { x: F.x + wx * 2.5, y: F.y, z: F.z + wz * 2.5 };

  const way = seg(A, B, 1.55, -2.5);
  const room1 = seg(B, C, 3.1, way.db);
  const pass = seg(C, D, 1.4, room1.db);
  const room2 = seg(D, E, 3.7, pass.db);
  const sidePass = seg(C, F, 1.25, room1.db);
  const back = seg(F, G, 2.5, sidePass.db);
  const segs = [way, room1, pass, room2, sidePass, back];

  // Marks on the walls of the way in, alternating sides, from a few metres inside.
  const marks: CaveSite['marks'] = [];
  for (let i = 0; i < 4; i++) {
    const t = (5 + i * 1.7) / 13.5;
    const s = i % 2 === 0 ? 1 : -1;
    // The wall is one radius out, at right angles to the way in.
    marks.push({
      x: A.x + (B.x - A.x) * t + -uz * s * way.r * 0.93,
      y: A.y + (B.y - A.y) * t + 1.15 + 0.2 * r(10 + i),
      z: A.z + (B.z - A.z) * t + ux * s * way.r * 0.93,
      nx: uz * s,
      nz: -ux * s,
    });
  }
  const site: CaveSite = {
    id,
    mouth: { x, y: g0, z },
    inX: ux,
    inZ: uz,
    segs,
    // The far wall of the painted chamber, facing back the way you came.
    wall: {
      x: E.x + vx * (room2.r - 0.55),
      y: E.y + 1.55,
      z: E.z + vz * (room2.r - 0.55),
      nx: -vx,
      nz: -vz,
    },
    hearth: { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2, z: (B.z + C.z) / 2 },
    cache: { x: D.x - vz * side * 2.2, y: D.y, z: D.z + vx * side * 2.2 },
    den: { x: G.x, y: G.y, z: G.z },
    marks,
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };
  for (const s of segs) {
    const pad = s.r * 1.25 + 0.5;
    site.minX = Math.min(site.minX, s.ax - pad, s.bx - pad);
    site.maxX = Math.max(site.maxX, s.ax + pad, s.bx + pad);
    site.minZ = Math.min(site.minZ, s.az - pad, s.bz - pad);
    site.maxZ = Math.max(site.maxZ, s.az + pad, s.bz + pad);
    site.minY = Math.min(site.minY, s.ay - 0.5, s.by - 0.5);
    site.maxY = Math.max(site.maxY, s.ay + s.r * 2.1, s.by + s.r * 2.1);
  }
  return site;
}

/** Does enough ground stand over every part of the cave, and is it dry and above the sea? */
export function caveFits(site: CaveSite, ground: CaveGround): boolean {
  if (site.minY < 0.9) return false;
  for (const s of site.segs) {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const steps = Math.max(1, Math.ceil(len / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const depth = s.da + (s.db - s.da) * t;
      // The first few metres of the way in are the mouth itself: open to the sky.
      if (depth < 4.5) continue;
      const x = s.ax + (s.bx - s.ax) * t;
      const z = s.az + (s.bz - s.az) * t;
      const roof = s.ay + (s.by - s.ay) * t + s.r * (1 + CAVES.floor) * 1.12;
      // The middle and both sides of a wide room.
      for (const o of s.r > 2 ? [0, s.r * 0.8, -s.r * 0.8] : [0]) {
        const px = x + o;
        const pz = z + o * 0.6;
        if (ground.wet(px, pz)) return false;
        if (ground.height(px, pz) < roof + CAVES.cover) return false;
      }
    }
  }
  return true;
}

/**
 * How open a point is to one tube: positive inside it, by how far (m). The floor is flat,
 * `floor` of a radius below the middle; `wobble` (-1..1) roughens the walls.
 */
function open(s: CaveSeg, x: number, y: number, z: number, wobble: number): number {
  const r = s.r * (1 + 0.13 * wobble);
  const k = CAVES.floor * s.r;
  // Work along the middle line of the tube, which runs `k` above the floor.
  const ex = s.bx - s.ax;
  const ey = s.by - s.ay;
  const ez = s.bz - s.az;
  const px = x - s.ax;
  const py = y - (s.ay + k);
  const pz = z - s.az;
  const l2 = ex * ex + ey * ey + ez * ez;
  let t = l2 > 0 ? (px * ex + py * ey + pz * ez) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - ex * t;
  const dy = py - ey * t;
  const dz = pz - ez * t;
  const round = r - Math.sqrt(dx * dx + dy * dy + dz * dz);
  const above = y - (s.ay + ey * t);
  return round < above ? round : above;
}

/**
 * How open a point is to any of these tubes (the generator takes the larger of this and the
 * ground's own density, so positive means cave air). -Infinity when there are none in reach.
 */
export function caveOpen(
  segs: readonly CaveSeg[],
  x: number,
  y: number,
  z: number,
  wobble: number,
): number {
  let best = -Infinity;
  for (const s of segs) {
    const o = open(s, x, y, z, wobble);
    if (o > best) best = o;
  }
  return best;
}

/**
 * How much of the sky's light reaches a point in or beside a cave: 1 outside and at the mouth,
 * falling to nearly nothing `CAVES.dark` metres in. Points not near any tube get 1.
 */
export function caveSky(segs: readonly CaveSeg[], x: number, y: number, z: number): number {
  let sky = 1;
  for (const s of segs) {
    const ex = s.bx - s.ax;
    const ey = s.by - s.ay;
    const ez = s.bz - s.az;
    const px = x - s.ax;
    const py = y - (s.ay + CAVES.floor * s.r);
    const pz = z - s.az;
    const l2 = ex * ex + ey * ey + ez * ez;
    let t = l2 > 0 ? (px * ex + py * ey + pz * ez) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(px - ex * t, py - ey * t, pz - ez * t);
    // Only rock that is the wall, floor or roof of this tube.
    if (d > s.r * 1.3 + 1.6) continue;
    const depth = s.da + (s.db - s.da) * t;
    const k = 1 - depth / CAVES.dark;
    const v = k < 0.03 ? 0.03 : k > 1 ? 1 : k;
    if (v < sky) sky = v;
  }
  return sky;
}

/** How far in from the mouth a point inside a cave is (m), or -1 if it is not in one. */
export function caveDepth(segs: readonly CaveSeg[], x: number, y: number, z: number): number {
  let best = -1;
  let bestOpen = 0;
  for (const s of segs) {
    const o = open(s, x, y, z, 0);
    // A little slack so standing against a rough wall still counts.
    if (o < -0.4 || o < bestOpen - 0.5) continue;
    const ex = s.bx - s.ax;
    const ey = s.by - s.ay;
    const ez = s.bz - s.az;
    const l2 = ex * ex + ey * ey + ez * ez;
    let t =
      l2 > 0 ? ((x - s.ax) * ex + (y - s.ay - CAVES.floor * s.r) * ey + (z - s.az) * ez) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    best = s.da + (s.db - s.da) * t;
    bestOpen = o;
  }
  return best < 0 ? -1 : best;
}

/** Finds and remembers the caves of a world. */
export class CaveNet {
  private readonly cells = new Map<string, CaveSite | null>();

  constructor(
    private readonly seed: number,
    private readonly ground: CaveGround,
  ) {}

  /** The cave of one grid cell, if it has one. */
  site(cx: number, cz: number): CaveSite | null {
    const key = `${cx},${cz}`;
    const had = this.cells.get(key);
    if (had !== undefined) return had;
    const found = this.find(cx, cz);
    this.cells.set(key, found);
    return found;
  }

  private find(cx: number, cz: number): CaveSite | null {
    const g = this.ground;
    const C = CAVES.cell;
    // Keep clear of the cell's edge so a cave never straddles more than its own cell's reach.
    const inner = C - 2 * CAVES.reach;
    let builds = 0;
    for (let i = 0; i < CAVES.tries && builds < CAVES.builds; i++) {
      const x = Math.round(cx * C + CAVES.reach + h01(this.seed, cx, cz, i * 3) * inner);
      const z = Math.round(cz * C + CAVES.reach + h01(this.seed, cx, cz, i * 3 + 1) * inner);
      if (!g.land(x, z)) continue;
      const h = g.height(x, z);
      if (h < CAVES.minHeight || h > CAVES.maxHeight) continue;
      // Which way the ground rises, and how steeply.
      const gx = (g.height(x + 2, z) - g.height(x - 2, z)) / 4;
      const gz = (g.height(x, z + 2) - g.height(x, z - 2)) / 4;
      const slope = Math.hypot(gx, gz);
      if (slope < CAVES.slope[0] || slope > CAVES.slope[1]) continue;
      if (h01(this.seed, cx, cz, i * 3 + 2) > g.chance(x, z)) continue;
      const ux = gx / slope;
      const uz = gz / slope;
      // The mouth is at the foot of the face: a few metres back down the slope.
      const mx = x - ux * 2;
      const mz = z - uz * 2;
      const g0 = g.height(mx, mz);
      if (g0 < CAVES.minHeight - 2 || g.wet(mx, mz)) continue;
      builds++;
      const id = (cx * 73856093) ^ (cz * 19349663);
      const site = layoutCave(id, mx, g0, mz, ux, uz, (k) => h01(this.seed, cx, cz, 200 + k));
      if (caveFits(site, g)) return site;
    }
    return null;
  }

  /** Every cave that could reach into the box from (x0, z0) to (x1, z1). */
  near(x0: number, z0: number, x1: number, z1: number): CaveSite[] {
    const C = CAVES.cell;
    const out: CaveSite[] = [];
    for (let cz = Math.floor(z0 / C); cz <= Math.floor(z1 / C); cz++)
      for (let cx = Math.floor(x0 / C); cx <= Math.floor(x1 / C); cx++) {
        const s = this.site(cx, cz);
        if (s && s.maxX >= x0 && s.minX <= x1 && s.maxZ >= z0 && s.minZ <= z1) out.push(s);
      }
    return out;
  }
}
