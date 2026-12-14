import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  Matrix4,
  Quaternion,
  Sphere,
  Vector3,
  BufferAttribute,
  BufferGeometry,
  type Object3D,
  type ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { PALETTE } from '../data/palette';
import { CHUNK_SIZE } from '../world/coords';
import {
  GRASS_STRIDE,
  GRASS_TINTS,
  PROP_SOLID,
  PROP_STRIDE,
  PROP_TYPES,
  PropType,
  type ColumnProps,
} from '../world/props';
import { painted } from '../world/structures/placeholders';
import {
  blackRockGeometry,
  flotsamGeometry,
  HULK_CARGO,
  hulkGeometry,
  jettyGeometry,
  kelpGeometry,
  marramGeometry,
  pebbleGeometry,
  tidePoolGeometry,
  wreckGeometry,
} from './coastModels';
import { createLitMaterial } from './edenLit';
import {
  beechGeometry,
  birchGeometry,
  brambleGeometry,
  campGeometry,
  charmTreeGeometry,
  fernGeometry,
  fireRingGeometry,
  forestPoolGeometry,
  giantGeometry,
  hideGeometry,
  leafLitterGeometry,
  logGeometry,
  mossBoulderGeometry,
  mushroomGeometry,
  paintedRockGeometry,
  paleCapGeometry,
  snareGeometry,
  standingStoneGeometry,
  stumpGeometry,
  waymarkerGeometry,
} from './forestModels';
import {
  boardwalkGeometry,
  drownedTreeGeometry,
  eelTrapGeometry,
  HUT_CHEST,
  markerPoleGeometry,
  offeringGeometry,
  peatCuttingGeometry,
  puntGeometry,
  reedBedGeometry,
  stiltHutGeometry,
  willowGeometry,
} from './marshModels';
import {
  carcassGeometry,
  cartGeometry,
  FARM_TABLE,
  farmhouseGeometry,
  fenceGeometry,
  heartGeometry,
  paleGrowthGeometry,
  podGeometry,
  tendrilGeometry,
  veinedTreeGeometry,
} from './blightModels';
import { modelToWorld, rayModelBox, solidModel, type SolidModel } from './propSolids';

const F = PALETTE.flora;
const UP = new Vector3(0, 1, 0);

/** A part: geometry moved into place and painted one colour. */
function part(
  geo: BufferGeometry,
  hex: string,
  salt: number,
  at: [number, number, number] = [0, 0, 0],
  squash: [number, number, number] = [1, 1, 1],
  tilt: [number, number] = [0, 0],
): BufferGeometry {
  geo.scale(...squash);
  if (tilt[0]) geo.rotateZ(tilt[0]);
  if (tilt[1]) geo.rotateY(tilt[1]);
  geo.translate(...at);
  return painted(geo, hex, salt);
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

/** A lumpy stone: an icosahedron with each corner pushed in or out a little. */
function rock(): BufferGeometry {
  const g = new IcosahedronGeometry(0.9, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // Corners are shared between faces of the non-indexed mesh: key the push on the position.
    const k = hash32(
      Math.round(p.getX(i) * 10),
      Math.round(p.getY(i) * 10),
      Math.round(p.getZ(i) * 10),
      0x70c,
    );
    const s = 0.8 + 0.4 * (k / 4294967296);
    p.setXYZ(i, p.getX(i) * s * 1.2, p.getY(i) * s * 0.7, p.getZ(i) * s);
  }
  g.translate(0, 0.25, 0);
  return painted(g, PALETTE.terrain.coastalRock, 505);
}

/** One geometry per prop type, origin at ground level. Faceted, original, built in code. */
function buildGeometries(): BufferGeometry[] {
  const g: BufferGeometry[] = [];
  const blob = (r: number) => new IcosahedronGeometry(r, 0);
  g[PropType.Oak] = merge([
    part(new CylinderGeometry(0.17, 0.3, 2.8, 6), F.bark, 11, [0, 1.4, 0]),
    part(blob(1.5), F.oak, 12, [0, 3.5, 0], [1.1, 0.85, 1.1]),
    part(blob(1.15), F.oakRust, 13, [0.95, 3.0, 0.3], [1, 0.8, 1]),
    part(blob(1.05), F.oak, 14, [-0.85, 3.05, -0.45], [1, 0.8, 1]),
  ]);
  g[PropType.Ancient] = merge([
    part(new CylinderGeometry(0.5, 0.95, 7.5, 7), F.bark, 21, [0, 3.75, 0]),
    part(new ConeGeometry(1.5, 1.6, 7), F.bark, 22, [0, 0.6, 0]),
    part(blob(3.4), F.ancient, 23, [0, 9.4, 0], [1.15, 0.7, 1.15]),
    part(blob(2.6), F.ancient, 24, [2.3, 8.2, 0.8], [1, 0.7, 1]),
    part(blob(2.4), F.ancient, 25, [-2.1, 8.4, -1.0], [1, 0.7, 1]),
    part(blob(2.2), F.oak, 26, [0.3, 8.0, -2.4], [1, 0.7, 1]),
    part(
      new CylinderGeometry(0.16, 0.24, 3.2, 5),
      F.bark,
      27,
      [1.5, 6.6, 0.4],
      [1, 1, 1],
      [-0.9, 0],
    ),
  ]);
  g[PropType.Pine] = merge([
    part(new CylinderGeometry(0.1, 0.22, 5.4, 5), F.bark, 31, [0, 2.7, 0]),
    part(new ConeGeometry(1.75, 2.7, 7), F.pine, 32, [0, 2.9, 0]),
    part(new ConeGeometry(1.3, 2.3, 7), F.pine, 33, [0, 4.4, 0]),
    part(new ConeGeometry(0.85, 2.0, 6), F.pine, 34, [0, 5.8, 0]),
  ]);
  g[PropType.Dead] = merge([
    part(new CylinderGeometry(0.07, 0.24, 4.4, 5), F.barkPale, 41, [0, 2.2, 0]),
    part(
      new CylinderGeometry(0.03, 0.08, 1.9, 4),
      F.barkPale,
      42,
      [0.6, 3.1, 0],
      [1, 1, 1],
      [-0.9, 0],
    ),
    part(
      new CylinderGeometry(0.03, 0.07, 1.5, 4),
      F.barkPale,
      43,
      [-0.45, 3.6, 0.2],
      [1, 1, 1],
      [0.8, 0.6],
    ),
    part(
      new CylinderGeometry(0.02, 0.06, 1.2, 4),
      F.barkPale,
      44,
      [0.1, 2.5, -0.45],
      [1, 1, 1],
      [0.9, 1.7],
    ),
  ]);
  g[PropType.Bush] = merge([
    part(blob(0.7), F.bush, 51, [0, 0.5, 0], [1.2, 0.8, 1.2]),
    part(blob(0.5), F.oak, 52, [0.55, 0.4, 0.2], [1, 0.8, 1]),
  ]);
  g[PropType.Rock] = rock();
  g[PropType.Thorn] = merge([
    part(new ConeGeometry(0.1, 1.3, 4), F.thorn, 61, [0, 0.65, 0]),
    part(new ConeGeometry(0.08, 1.1, 4), F.thorn, 62, [0.3, 0.5, 0.1], [1, 1, 1], [-0.6, 0]),
    part(new ConeGeometry(0.08, 1.0, 4), F.thorn, 63, [-0.25, 0.45, -0.15], [1, 1, 1], [0.7, 0.9]),
    part(new ConeGeometry(0.07, 0.9, 4), F.thorn, 64, [0.05, 0.4, 0.3], [1, 1, 1], [0.6, 2.2]),
  ]);
  g[PropType.Driftwood] = merge([
    part(
      new CylinderGeometry(0.11, 0.16, 2.3, 5),
      F.barkPale,
      71,
      [0, 0.3, 0],
      [1, 1, 1],
      [1.5, 0],
    ),
    part(
      new CylinderGeometry(0.03, 0.06, 0.7, 4),
      F.barkPale,
      72,
      [0.4, 0.5, 0],
      [1, 1, 1],
      [0.5, 0],
    ),
  ]);
  g[PropType.Wreck] = wreckGeometry();
  g[PropType.Jetty] = jettyGeometry();
  g[PropType.Flotsam] = flotsamGeometry();
  g[PropType.BlackRock] = blackRockGeometry();
  g[PropType.TidePool] = tidePoolGeometry();
  g[PropType.Hulk] = hulkGeometry();
  g[PropType.Beech] = beechGeometry();
  g[PropType.Birch] = birchGeometry();
  g[PropType.Giant] = giantGeometry();
  g[PropType.CharmTree] = charmTreeGeometry();
  g[PropType.Log] = logGeometry();
  g[PropType.Stump] = stumpGeometry();
  g[PropType.MossBoulder] = mossBoulderGeometry();
  g[PropType.Bramble] = brambleGeometry();
  g[PropType.Camp] = campGeometry();
  g[PropType.FireRing] = fireRingGeometry();
  g[PropType.Hide] = hideGeometry();
  g[PropType.Snare] = snareGeometry();
  g[PropType.Waymarker] = waymarkerGeometry();
  g[PropType.StandingStone] = standingStoneGeometry();
  g[PropType.PaintedRock] = paintedRockGeometry();
  g[PropType.ForestPool] = forestPoolGeometry();
  g[PropType.ReedBed] = reedBedGeometry();
  g[PropType.DrownedTree] = drownedTreeGeometry();
  g[PropType.Willow] = willowGeometry();
  g[PropType.PeatCutting] = peatCuttingGeometry();
  g[PropType.Boardwalk] = boardwalkGeometry();
  g[PropType.StiltHut] = stiltHutGeometry();
  g[PropType.EelTrap] = eelTrapGeometry();
  g[PropType.Punt] = puntGeometry();
  g[PropType.MarkerPole] = markerPoleGeometry();
  g[PropType.Offering] = offeringGeometry();
  g[PropType.PaleGrowth] = paleGrowthGeometry();
  g[PropType.Pod] = podGeometry();
  g[PropType.VeinedTree] = veinedTreeGeometry();
  g[PropType.Tendril] = tendrilGeometry();
  g[PropType.Farmhouse] = farmhouseGeometry();
  g[PropType.Cart] = cartGeometry();
  g[PropType.Carcass] = carcassGeometry();
  g[PropType.Fence] = fenceGeometry();
  g[PropType.Heart] = heartGeometry();
  return g;
}

/** Props that sway in the wind: living trees and bushes. Stone, timber and the dead stand still. */
const SWAYS: ReadonlySet<number> = new Set([
  PropType.Oak,
  PropType.Ancient,
  PropType.Pine,
  PropType.Dead,
  PropType.Bush,
  PropType.Thorn,
  PropType.Beech,
  PropType.Birch,
  PropType.Giant,
  PropType.CharmTree,
  PropType.Bramble,
  PropType.Willow,
  PropType.ReedBed,
]);
const STILL: readonly boolean[] = Array.from({ length: PROP_TYPES }, (_, t) => !SWAYS.has(t));

/**
 * A tuft: a clump of seven blades fanning out from one root. Drawn two-sided, with normals
 * pointing up so grass takes the same light as the ground it grows on.
 */
function tuft(hex: string, salt: number): BufferGeometry {
  const v: number[] = [];
  const BLADES = 7;
  for (let b = 0; b < BLADES; b++) {
    const r = (i: number) => hash32(salt, b, i) / 4294967296;
    const a = (b / BLADES) * Math.PI * 2 + r(0) * 0.8;
    const w = 0.05 + 0.04 * r(1);
    const h = 0.32 + 0.38 * r(2);
    const out = 0.05 + 0.22 * r(3);
    const lean = 0.1 + 0.25 * r(4);
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    v.push(
      cx * out - cz * w,
      0,
      cz * out + cx * w,
      cx * out + cz * w,
      0,
      cz * out - cx * w,
      cx * (out + lean),
      h,
      cz * (out + lean),
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  const out = painted(g, hex, salt);
  const n = out.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return out;
}

/** One thin upright triangle (a stem or blade) from the ground at (x, z), leaning outward. */
function blade(v: number[], x: number, z: number, a: number, w: number, h: number, lean: number) {
  const cx = Math.cos(a);
  const cz = Math.sin(a);
  v.push(x - cz * w, 0, z + cx * w, x + cz * w, 0, z - cx * w, x + cx * lean, h, z + cz * lean);
}

/** A flat-ish diamond (flower head, seed head) centred at a point. */
function head(v: number[], x: number, y: number, z: number, r: number, tall: number) {
  v.push(x - r, y, z, x + r, y, z, x, y + tall, z + r * 0.4);
  v.push(x, y, z - r, x, y, z + r, x + r * 0.4, y + tall, z);
}

function fromTriangles(v: number[], hex: string, salt: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return painted(g, hex, salt);
}

function upNormals(g: BufferGeometry): BufferGeometry {
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** A clump of small flowers on thin stems. */
function flowers(stemHex: string, headHex: string, salt: number, bushy: boolean): BufferGeometry {
  const stems: number[] = [];
  const heads: number[] = [];
  const n = bushy ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const r = (k: number) => hash32(salt, i, k) / 4294967296;
    const a = r(0) * Math.PI * 2;
    const d = 0.05 + 0.3 * r(1);
    const h = bushy ? 0.18 + 0.22 * r(2) : 0.28 + 0.3 * r(2);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    blade(stems, x, z, a, 0.02, h, 0.06);
    head(
      heads,
      x + Math.cos(a) * 0.06,
      h - 0.02,
      z + Math.sin(a) * 0.06,
      bushy ? 0.07 : 0.055,
      0.07,
    );
  }
  return upNormals(
    merge([fromTriangles(stems, stemHex, salt), fromTriangles(heads, headHex, salt + 1)]),
  );
}

/** A stand of reeds, a few with dark seed heads. */
function reeds(salt: number): BufferGeometry {
  const stems: number[] = [];
  const heads: number[] = [];
  for (let i = 0; i < 8; i++) {
    const r = (k: number) => hash32(salt, i, k) / 4294967296;
    const a = r(0) * Math.PI * 2;
    const d = 0.3 * r(1);
    const h = 1.0 + 0.9 * r(2);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const lean = 0.08 + 0.25 * r(3);
    blade(stems, x, z, a, 0.028, h, lean);
    if (i % 3 === 0)
      head(heads, x + Math.cos(a) * lean, h - 0.2, z + Math.sin(a) * lean, 0.035, 0.26);
  }
  return upNormals(
    merge([fromTriangles(stems, F.reed, salt), fromTriangles(heads, F.reedHead, salt + 1)]),
  );
}

/** Tide-line scraps: a few shells and a strand of kelp. */
function shells(salt: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const r = (k: number) => hash32(salt, i, k) / 4294967296;
    parts.push(
      part(
        new ConeGeometry(0.05 + 0.04 * r(0), 0.07, 5),
        F.shell,
        salt + i,
        [0.5 * (r(1) - 0.5), 0.09, 0.5 * (r(2) - 0.5)],
        [1.3, 1, 0.9],
        [0, r(3) * 6],
      ),
    );
  }
  parts.push(
    part(
      new ConeGeometry(0.06, 0.7, 4),
      F.kelp,
      salt + 9,
      [0.1, 0.085, -0.1],
      [1, 1, 0.3],
      [1.52, 0.8],
    ),
  );
  return merge(parts);
}

export interface PropQuality {
  /** Fraction of trees, rocks and bushes drawn. */
  props: number;
  /** Fraction of grass tufts drawn (0 = no grass). */
  grass: number;
  /** Grass is only drawn this close to the camera (m). */
  grassRange: number;
}

/** Props whose own timbers you stand on and bump into, and aim at anywhere on them. */
const WALKABLE: readonly boolean[] = Array.from(
  { length: PROP_TYPES },
  (_, t) =>
    t === PropType.Wreck ||
    t === PropType.Jetty ||
    t === PropType.Hulk ||
    t === PropType.Boardwalk ||
    t === PropType.StiltHut ||
    t === PropType.Farmhouse,
);
/**
 * Walkable props that are searched at one spot inside them (so you have to go in): the point,
 * in the model's own space, that the eye's ray must pass close to.
 */
const SEARCH_AT: Partial<Record<number, readonly [number, number, number]>> = {
  [PropType.Hulk]: HULK_CARGO,
  [PropType.StiltHut]: HUT_CHEST,
  [PropType.Farmhouse]: FARM_TABLE,
};
/** Props that stay standing once searched (only their yield is taken). */
const STAYS: readonly boolean[] = Array.from(
  { length: PROP_TYPES },
  (_, t) =>
    t === PropType.Hulk ||
    t === PropType.StandingStone ||
    t === PropType.PaintedRock ||
    t === PropType.StiltHut ||
    t === PropType.Farmhouse ||
    t === PropType.Heart,
);
/** Of those, the ones that can be used once only (the rest can be read again and again). */
const ONCE: readonly boolean[] = Array.from(
  { length: PROP_TYPES },
  (_, t) => STAYS[t]! && t !== PropType.StandingStone && t !== PropType.PaintedRock,
);
/** How close to the hulk's cargo the eye's ray must pass to be looking at it (m). */
const CARGO_RADIUS = 0.9;
type ChunkTris = { positions: Float32Array; vertexCount: number };

interface ColumnMeshes {
  cx: number;
  cz: number;
  /** World-space collision triangles of this column's walkable props, by chunk key. */
  solids?: Map<string, number[]>;
  data: ColumnProps;
  props: InstancedMesh[];
  grass: InstancedMesh[];
}

/**
 * Draws the plants and rocks the workers placed (M5): one instanced mesh per prop type per
 * column, plus grass that is only shown near the camera. Everything sways a little in the wind
 * except rocks and driftwood.
 */
export class PropManager {
  readonly group = new Group();
  private readonly geometries = buildGeometries();
  /** Collision and aiming shapes of the walkable props (null for the rest). */
  private readonly solidModels: (SolidModel | null)[] = this.geometries.map((g, t) =>
    WALKABLE[t] ? solidModel(g) : null,
  );
  /** Collision triangles per chunk, put together from the columns around it; rebuilt lazily. */
  private readonly merged = new Map<string, ChunkTris | null>();
  private readonly grassGeometries = [
    tuft(F.grass, 81),
    tuft(F.grassGreen, 82),
    tuft(F.grassDry, 83),
    tuft(F.grassAsh, 84),
    flowers(F.grassGreen, F.flowerPale, 85, false),
    reeds(86),
    shells(87),
    flowers(F.bark, F.heather, 88, true),
    kelpGeometry(89),
    pebbleGeometry(90),
    marramGeometry(91),
    fernGeometry(92),
    mushroomGeometry(93),
    paleCapGeometry(94),
    leafLitterGeometry(95),
  ];
  private readonly swaying: ShaderMaterial = createLitMaterial({
    name: 'EdenPlant',
    sway: [0.05, 1.3],
  });
  private readonly still: ShaderMaterial = createLitMaterial({ name: 'EdenRock' });
  private readonly grassMaterial: ShaderMaterial = createLitMaterial({
    name: 'EdenGrass',
    sway: [2.4, 2.1],
  });
  private readonly columns = new Map<string, ColumnMeshes>();
  private quality: PropQuality = { props: 1, grass: 1, grassRange: 90 };
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();

  /** Columns whose plants need rebuilding because the ground under them changed. */
  private readonly stale = new Set<string>();

  /**
   * `edited(x, y, z)`: has the player dug or filled the ground at this point? Plants standing
   * on changed ground are removed (the tree you dug out from under, the grass you buried).
   */
  constructor(private readonly edited?: (x: number, y: number, z: number) => boolean) {
    this.group.name = 'props';
    this.grassMaterial.side = DoubleSide;
  }

  setQuality(q: PropQuality): void {
    if (q.props === this.quality.props && q.grass === this.quality.grass) {
      this.quality = q;
      return;
    }
    this.quality = q;
    // Rebuild what is loaded at the new density.
    for (const col of [...this.columns.values()]) {
      this.clearMeshes(col);
      this.build(col);
    }
  }

  /** A column finished loading. */
  add(cx: number, cz: number, data: ColumnProps): void {
    this.remove(cx, cz);
    const col: ColumnMeshes = { cx, cz, data, props: [], grass: [] };
    this.columns.set(`${cx},${cz}`, col);
    // What stands here may be solid: chunks worked out before it arrived are stale.
    this.merged.clear();
    this.build(col);
  }

  remove(cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    const col = this.columns.get(key);
    if (!col) return;
    this.clearMeshes(col);
    this.columns.delete(key);
  }

  /**
   * Collision triangles of the walkable props near chunk (cx, cy, cz), local to it: the same
   * shape the terrain collider takes from buildings. A prop is bucketed by where each triangle
   * lies, not where the prop stands, so a jetty that runs into the next column is solid there.
   */
  chunkTriangles(cx: number, cy: number, cz: number): ChunkTris | null {
    const key = `${cx},${cy},${cz}`;
    const had = this.merged.get(key);
    if (had !== undefined) return had;
    const all: number[] = [];
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const col = this.columns.get(`${cx + dx},${cz + dz}`);
        if (!col) continue;
        const t = this.solidsOf(col).get(key);
        if (t) for (let i = 0; i < t.length; i++) all.push(t[i]!);
      }
    let out: ChunkTris | null = null;
    if (all.length > 0) {
      const positions = new Float32Array(all.length);
      for (let i = 0; i < all.length; i += 3) {
        positions[i] = all[i]! - cx * CHUNK_SIZE;
        positions[i + 1] = all[i + 1]! - cy * CHUNK_SIZE;
        positions[i + 2] = all[i + 2]! - cz * CHUNK_SIZE;
      }
      out = { positions, vertexCount: all.length / 3 };
    }
    this.merged.set(key, out);
    return out;
  }

  private solidsOf(col: ColumnMeshes): Map<string, number[]> {
    if (col.solids) return col.solids;
    const out = new Map<string, number[]>();
    col.solids = out;
    const d = col.data.props;
    const n = Math.ceil((d.length / PROP_STRIDE) * this.quality.props);
    const C = CHUNK_SIZE;
    for (let i = 0; i < n; i++) {
      const o = i * PROP_STRIDE;
      const type = d[o + 5]!;
      const model = this.solidModels[type];
      if (!model) continue;
      const px = col.cx * C + d[o]!;
      const py = d[o + 1]!;
      const pz = col.cz * C + d[o + 2]!;
      if (!STAYS[type] && this.edited?.(Math.round(px), Math.round(py), Math.round(pz))) continue;
      const sc = d[o + 4]!;
      const c = Math.cos(d[o + 3]!) * sc;
      const s = Math.sin(d[o + 3]!) * sc;
      const T = model.tris;
      for (let k = 0; k < T.length; k += 9) {
        const w: number[] = [];
        let mx = 0;
        let my = 0;
        let mz = 0;
        for (let v = 0; v < 9; v += 3) {
          const x = px + T[k + v]! * c + T[k + v + 2]! * s;
          const y = py + T[k + v + 1]! * sc;
          const z = pz - T[k + v]! * s + T[k + v + 2]! * c;
          w.push(x, y, z);
          mx += x / 3;
          my += y / 3;
          mz += z / 3;
        }
        const key = `${Math.floor(mx / C)},${Math.floor(my / C)},${Math.floor(mz / C)}`;
        let list = out.get(key);
        if (!list) out.set(key, (list = []));
        list.push(...w);
      }
    }
    return out;
  }

  /**
   * Every prop of one type within `r` of a point, as [x, y, z, yaw, scale] runs appended to
   * `out` (which is cleared first). For the small things that live on props, like pool fish.
   */
  near(type: number, x: number, z: number, r: number, out: number[]): number[] {
    out.length = 0;
    const C = CHUNK_SIZE;
    for (let cz = Math.floor((z - r) / C); cz <= Math.floor((z + r) / C); cz++)
      for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++) {
        const col = this.columns.get(`${cx},${cz}`);
        if (!col) continue;
        const d = col.data.props;
        const n = Math.ceil((d.length / PROP_STRIDE) * this.quality.props);
        for (let i = 0; i < n; i++) {
          const o = i * PROP_STRIDE;
          if (d[o + 5] !== type) continue;
          const px = cx * C + d[o]!;
          const pz = cz * C + d[o + 2]!;
          if (Math.hypot(px - x, pz - z) > r) continue;
          if (this.edited?.(Math.round(px), Math.round(d[o + 1]!), Math.round(pz))) continue;
          out.push(px, d[o + 1]!, pz, d[o + 3]!, d[o + 4]!);
        }
      }
    return out;
  }

  /**
   * The climbable trees within `r` of a point, as [x, y, z, trunk radius] runs appended to
   * `out` (cleared first). For squirrels.
   */
  trunksNear(x: number, z: number, r: number, out: number[]): number[] {
    out.length = 0;
    const C = CHUNK_SIZE;
    for (let cz = Math.floor((z - r) / C); cz <= Math.floor((z + r) / C); cz++)
      for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++) {
        const col = this.columns.get(`${cx},${cz}`);
        if (!col) continue;
        const d = col.data.props;
        const n = Math.ceil((d.length / PROP_STRIDE) * this.quality.props);
        for (let i = 0; i < n; i++) {
          const o = i * PROP_STRIDE;
          const type = d[o + 5]!;
          if (type !== PropType.Beech && type !== PropType.Oak && type !== PropType.Ancient)
            continue;
          const px = cx * C + d[o]!;
          const pz = cz * C + d[o + 2]!;
          if (Math.hypot(px - x, pz - z) > r) continue;
          if (this.edited?.(Math.round(px), Math.round(d[o + 1]!), Math.round(pz))) continue;
          out.push(px, d[o + 1]! + 0.25, pz, PROP_SOLID[type]!.radius * d[o + 4]! * 0.85);
        }
      }
    return out;
  }

  private clearMeshes(col: ColumnMeshes): void {
    // Whatever stood here may be gone or changed: its collision is worked out afresh.
    delete col.solids;
    this.merged.clear();
    for (const m of [...col.props, ...col.grass]) {
      this.group.remove(m);
      m.dispose();
    }
    col.props = [];
    col.grass = [];
  }

  private build(col: ColumnMeshes): void {
    const ox = col.cx * CHUNK_SIZE;
    const oz = col.cz * CHUNK_SIZE;
    col.props = this.instances(
      col.data.props,
      PROP_STRIDE,
      PROP_TYPES,
      this.quality.props,
      ox,
      oz,
      (t) => this.geometries[t]!,
      (t) => (STILL[t] ? this.still : this.swaying),
      true,
    );
    col.grass =
      this.quality.grass > 0
        ? this.instances(
            col.data.grass,
            GRASS_STRIDE,
            GRASS_TINTS,
            this.quality.grass,
            ox,
            oz,
            (t) => this.grassGeometries[t]!,
            () => this.grassMaterial,
            false,
          )
        : [];
    for (const m of col.grass) m.visible = false;
  }

  /** Instanced meshes for one packed list, one per type present. */
  private instances(
    data: Float32Array,
    stride: number,
    types: number,
    keep: number,
    ox: number,
    oz: number,
    geometry: (type: number) => BufferGeometry,
    material: (type: number) => ShaderMaterial,
    shadows: boolean,
  ): InstancedMesh[] {
    const out: InstancedMesh[] = [];
    const total = data.length / stride;
    if (total === 0) return out;
    const counts = new Array<number>(types).fill(0);
    // Thinning keeps the first part of the list, which is in a fixed order, so the same
    // plants stay when quality changes.
    const n = Math.ceil(total * keep);
    const gone = this.edited;
    const skip = (i: number): boolean =>
      gone !== undefined &&
      !(types === PROP_TYPES && STAYS[data[i * stride + 5]!]) &&
      gone(
        Math.round(ox + data[i * stride]!),
        Math.round(data[i * stride + 1]!),
        Math.round(oz + data[i * stride + 2]!),
      );
    for (let i = 0; i < n; i++) if (!skip(i)) counts[data[i * stride + 5]!]!++;
    const half = CHUNK_SIZE / 2;
    for (let type = 0; type < types; type++) {
      const count = counts[type]!;
      if (count === 0) continue;
      const mesh = new InstancedMesh(geometry(type), material(type), count);
      let k = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < n; i++) {
        const o = i * stride;
        if (data[o + 5] !== type || skip(i)) continue;
        const sc = data[o + 4]!;
        this.p.set(data[o]!, data[o + 1]!, data[o + 2]);
        this.q.setFromAxisAngle(UP, data[o + 3]!);
        this.s.set(sc, sc, sc);
        mesh.setMatrixAt(k++, this.m.compose(this.p, this.q, this.s));
        minY = Math.min(minY, data[o + 1]!);
        maxY = Math.max(maxY, data[o + 1]!);
      }
      mesh.position.set(ox, 0, oz);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.instanceMatrix.needsUpdate = true;
      // Tall enough for the biggest tree at the biggest scale.
      mesh.boundingSphere = new Sphere(
        new Vector3(half, (minY + maxY) / 2 + 16, half),
        // Wide enough for a jetty or a ship that starts in this column and runs out of it, and
        // tall enough for the giants of the ancient wood.
        Math.hypot(half + 15, (maxY - minY) / 2 + 22, half + 15),
      );
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.name = `props ${ox / CHUNK_SIZE},${oz / CHUNK_SIZE} type ${type}`;
      this.group.add(mesh);
      out.push(mesh);
    }
    return out;
  }

  /** The ground changed near (x, z): the plants of the columns it touches are re-checked. */
  groundChanged(x: number, z: number, radius: number): void {
    const C = CHUNK_SIZE;
    for (let cz = Math.floor((z - radius) / C); cz <= Math.floor((z + radius) / C); cz++)
      for (let cx = Math.floor((x - radius) / C); cx <= Math.floor((x + radius) / C); cx++)
        this.stale.add(`${cx},${cz}`);
  }

  /**
   * Keep a walker out of tree trunks and boulders. `feet` is moved sideways in place.
   * Only plants that are actually drawn at the current quality block the way.
   */
  collide(feet: Vector3, radius: number): boolean {
    let hit = false;
    const gone = this.edited;
    const cx0 = Math.floor((feet.x - 2) / CHUNK_SIZE);
    const cx1 = Math.floor((feet.x + 2) / CHUNK_SIZE);
    const cz0 = Math.floor((feet.z - 2) / CHUNK_SIZE);
    const cz1 = Math.floor((feet.z + 2) / CHUNK_SIZE);
    for (let cz = cz0; cz <= cz1; cz++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const col = this.columns.get(`${cx},${cz}`);
        if (!col) continue;
        const d = col.data.props;
        const n = Math.ceil((d.length / PROP_STRIDE) * this.quality.props);
        const ox = cx * CHUNK_SIZE;
        const oz = cz * CHUNK_SIZE;
        for (let i = 0; i < n; i++) {
          const o = i * PROP_STRIDE;
          const solid = PROP_SOLID[d[o + 5]!]!;
          if (solid.radius === 0) continue;
          const sc = d[o + 4]!;
          const px = ox + d[o]!;
          const pz = oz + d[o + 2]!;
          const dx = feet.x - px;
          const dz = feet.z - pz;
          const r = solid.radius * sc + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          // Standing on top of a boulder, or well below the roots, is fine.
          const base = d[o + 1]!;
          if (feet.y > base + solid.height * sc || feet.y + 1.8 < base) continue;
          if (gone?.(Math.round(px), Math.round(base), Math.round(pz))) continue;
          const dist = Math.sqrt(d2);
          if (dist < 1e-4) {
            feet.x += r;
          } else {
            feet.x = px + (dx / dist) * r;
            feet.z = pz + (dz / dist) * r;
          }
          hit = true;
        }
      }
    return hit;
  }

  /** Show grass only around the camera. Call every frame (cheap: one test per column). */
  update(cam: Vector3): void {
    // Re-check one column of plants per frame after digging or filling.
    const key = this.stale.values().next().value;
    if (key !== undefined) {
      this.stale.delete(key);
      const col = this.columns.get(key);
      if (col) {
        this.clearMeshes(col);
        this.build(col);
      }
    }
    const r = this.quality.grassRange + CHUNK_SIZE * 0.7;
    const r2 = r * r;
    const half = CHUNK_SIZE / 2;
    for (const col of this.columns.values()) {
      if (col.grass.length === 0) continue;
      const dx = col.cx * CHUNK_SIZE + half - cam.x;
      const dz = col.cz * CHUNK_SIZE + half - cam.z;
      const on = dx * dx + dz * dz < r2;
      if (col.grass[0]!.visible !== on) for (const m of col.grass) m.visible = on;
    }
  }

  /** Totals for the perf panel and tests. */
  stats(): { columns: number; props: number; grassShown: number } {
    let props = 0;
    let grassShown = 0;
    for (const col of this.columns.values()) {
      for (const m of col.props) props += m.count;
      for (const m of col.grass) if (m.visible) grassShown += m.count;
    }
    return { columns: this.columns.size, props, grassShown };
  }

  /** Everything the depth pre-pass and shots need to know lives under this. */
  get object(): Object3D {
    return this.group;
  }

  /** A single standing copy of a prop (for a tree that is being felled). */
  propMesh(type: number): Mesh {
    const m = new Mesh(this.geometries[type], this.still);
    m.castShadow = true;
    return m;
  }

  /**
   * The plant or rock a ray meets first within `reach` (M8 gathering), or null. Each is treated
   * as an upright cylinder a little fatter than its trunk so it is easy to aim at.
   */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): {
    type: number;
    x: number;
    y: number;
    z: number;
    scale: number;
    yaw: number;
    t: number;
  } | null {
    const gone = this.edited;
    const len = Math.hypot(dx, dz);
    let best: {
      type: number;
      x: number;
      y: number;
      z: number;
      scale: number;
      yaw: number;
      t: number;
    } | null = null;
    const C = CHUNK_SIZE;
    // A ship or a jetty reaches a long way from the point it is placed at.
    const far = reach + 20;
    const dl = Math.hypot(dx, dy, dz) || 1;
    for (let cz = Math.floor((oz - far) / C); cz <= Math.floor((oz + far) / C); cz++)
      for (let cx = Math.floor((ox - far) / C); cx <= Math.floor((ox + far) / C); cx++) {
        const col = this.columns.get(`${cx},${cz}`);
        if (!col) continue;
        const d = col.data.props;
        const n = Math.ceil((d.length / PROP_STRIDE) * this.quality.props);
        for (let i = 0; i < n; i++) {
          const o = i * PROP_STRIDE;
          const type = d[o + 5]!;
          const sc = d[o + 4]!;
          const px = cx * C + d[o]!;
          const py = d[o + 1]!;
          const pz = cz * C + d[o + 2]!;
          const model = this.solidModels[type];
          if (model) {
            const yaw = d[o + 3]!;
            let at: number | null;
            const spot = SEARCH_AT[type];
            if (spot) {
              // Only what is inside can be searched: the ray must pass close to it.
              const [wx, wy, wz] = modelToWorld(spot, px, py, pz, yaw, sc);
              const along = ((wx - ox) * dx + (wy - oy) * dy + (wz - oz) * dz) / (dl * dl);
              const miss = Math.hypot(
                ox + dx * along - wx,
                oy + dy * along - wy,
                oz + dz * along - wz,
              );
              at = along > 0 && miss < CARGO_RADIUS ? Math.max(0, along * dl - CARGO_RADIUS) : null;
            } else {
              at = rayModelBox(
                ox,
                oy,
                oz,
                dx / dl,
                dy / dl,
                dz / dl,
                px,
                py,
                pz,
                yaw,
                sc,
                model.min,
                model.max,
              );
            }
            if (at === null || at > reach || (best && at >= best.t)) continue;
            if (gone?.(Math.round(px), Math.round(py), Math.round(pz))) continue;
            best = { type, x: px, y: py, z: pz, scale: sc, yaw, t: at };
            continue;
          }
          const solid = PROP_SOLID[type]!;
          const r = Math.max(solid.radius, 0.5) * sc + 0.1;
          const h = Math.max(solid.height, 1.3) * sc;
          // Where along the ray it passes closest to the trunk's axis (seen from above).
          const t = len < 1e-4 ? 0 : Math.max(0, ((px - ox) * dx + (pz - oz) * dz) / (len * len));
          if (t > reach + r) continue;
          const qx = ox + dx * t - px;
          const qz = oz + dz * t - pz;
          if (qx * qx + qz * qz > r * r) continue;
          const y = oy + dy * t;
          if (y < py - 0.2 || y > py + h) continue;
          const near = Math.max(0, t - r);
          if (near > reach || (best && near >= best.t)) continue;
          // A stone that has been read is still there to read again.
          if (
            (!STAYS[type] || ONCE[type]) &&
            gone?.(Math.round(px), Math.round(py), Math.round(pz))
          )
            continue;
          best = { type, x: px, y: py, z: pz, scale: sc, yaw: d[o + 3]!, t: near };
        }
      }
    return best;
  }

  /** The nearest flower, reed clump or shell within `r` of a point on the ground, or null. */
  pickCover(
    x: number,
    y: number,
    z: number,
    r: number,
  ): { kind: number; x: number; y: number; z: number } | null {
    const col = this.columns.get(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`);
    if (!col || this.quality.grass <= 0) return null;
    const d = col.data.grass;
    const n = Math.ceil((d.length / GRASS_STRIDE) * this.quality.grass);
    let best: { kind: number; x: number; y: number; z: number } | null = null;
    let bestD = r * r;
    for (let i = 0; i < n; i++) {
      const o = i * GRASS_STRIDE;
      const kind = d[o + 5]!;
      if (kind < 4) continue;
      const gx = col.cx * CHUNK_SIZE + d[o]!;
      const gy = d[o + 1]!;
      const gz = col.cz * CHUNK_SIZE + d[o + 2]!;
      const dd = (gx - x) ** 2 + (gz - z) ** 2;
      if (dd >= bestD || Math.abs(gy - y) > 1.5) continue;
      if (this.edited?.(Math.round(gx), Math.round(gy), Math.round(gz))) continue;
      best = { kind, x: gx, y: gy, z: gz };
      bestD = dd;
    }
    return best;
  }

  dispose(): void {
    for (const col of this.columns.values()) this.clearMeshes(col);
    this.columns.clear();
    for (const g of [...this.geometries, ...this.grassGeometries]) g.dispose();
    this.swaying.dispose();
    this.still.dispose();
    this.grassMaterial.dispose();
  }
}
