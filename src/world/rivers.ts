import { hash32 } from '../core/hash';
import { smoothstep } from './noise';

/**
 * Rivers and lakes (M4). Deterministic and local: any point can be answered from the seed alone.
 *
 * The world is covered by a coarse grid; each cell owns one node placed at a low point inside
 * it. Every land node drains to the lowest nearby node that is lower than itself, so water
 * always runs downhill and (apart from closed basins, which become lakes) ends in the sea.
 * A node's "order" is the length of the longest stream above it; streams appear from order 3,
 * rivers a boat can use from order 5. Channels, lakes and their valleys are then carved into
 * the generated height.
 */
export const RIVER = {
  /** Grid cell size in metres. */
  cell: 128,
  /** Candidate points tried per cell; the lowest becomes the node. */
  candidates: 4,
  /** A node may drain to a lower node up to this many cells away (cuts gorges through ridges). */
  breach: 3,
  /** Longest upstream chain that is counted. */
  maxOrder: 9,
  /** Smallest order that carries water. */
  minOrder: 3,
  /** Smallest order that small boats can use end to end. */
  navOrder: 5,
  /** Channel half-width (m) by order. */
  halfWidth: [0, 0, 0, 1.7, 2.8, 5, 7, 9, 11, 13],
  /** Water depth (m) at the middle of the channel by order. */
  depth: [0, 0, 0, 0.9, 1.3, 2.6, 3, 3.4, 3.8, 4.2],
  /** Water surface sits this far below the node's original ground. */
  cut: 1.0,
  /** Banks stand this far above the water. */
  bank: 0.35,
  /** Furthest a valley or levee reaches from the water's edge (m). */
  reach: 70,
  /** Drops larger than this (m) along one stretch become rapids; larger than `fall`, a waterfall. */
  rapids: 2.5,
  fall: 8,
  /** Points per stretch of river (meanders). */
  points: 9,
} as const;

const TAG = { node: 0x71, lake: 0x72, meander: 0x73, fall: 0x74, shape: 0x75 } as const;

interface Node {
  cx: number;
  cz: number;
  x: number;
  z: number;
  /** Original ground height at the node. */
  e: number;
  /** undefined = not worked out yet; null = ends here (sea or closed basin). */
  down?: Node | null;
  ups?: Node[];
  /** Longest upstream chain within k steps, by k (-1 = unknown). */
  ord: Int8Array;
}

/** A stretch of river from one node to the next, as a meandering polyline. */
interface Reach {
  kind: 'reach';
  n: number;
  px: Float32Array;
  pz: Float32Array;
  /** Water level, half-width, depth and flow speed at each point. */
  level: Float32Array;
  hw: Float32Array;
  depth: Float32Array;
  speed: Float32Array;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface Lake {
  kind: 'lake';
  x: number;
  z: number;
  r: number;
  level: number;
  depth: number;
  /** A stream runs into or out of it, so it never runs dry. Closed pools are finite. */
  fed: boolean;
  /** Phases of the outline wobble. */
  p1: number;
  p2: number;
  p3: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

type Feature = Reach | Lake;

/** What the river system says about one point. */
export interface RiverSample {
  /** Height change to apply to the generated ground (negative = carved). */
  delta: number;
  /** Water surface height here, or NO_WATER. */
  water: number;
  /** Flow velocity (m/s) of that water. */
  flowX: number;
  flowZ: number;
  /** That water is fed by a stream (endless). False for closed pools, which can be drained. */
  endless: boolean;
}

export const NO_WATER = -1e9;

function key(cx: number, cz: number): number {
  return (cx + 32768) * 65536 + (cz + 32768);
}

function h01(seed: number, a: number, b: number, tag: number, i = 0): number {
  return hash32(seed, a, b, tag, i) / 4294967296;
}

export class RiverNet {
  private readonly nodes = new Map<number, Node>();
  /** Features that can affect each cell (computed once per cell). */
  private readonly near = new Map<number, Feature[]>();
  /** Features owned by each cell's node. */
  private readonly own = new Map<number, Feature[]>();
  private lastKey = NaN;
  private lastNear: Feature[] = [];

  constructor(
    private readonly seed: number,
    /** Generated ground height before any river carving. */
    private readonly baseHeight: (x: number, z: number) => number,
  ) {}

  private node(cx: number, cz: number): Node {
    const k = key(cx, cz);
    let n = this.nodes.get(k);
    if (n) return n;
    const G = RIVER.cell;
    let bx = 0;
    let bz = 0;
    let be = Infinity;
    for (let i = 0; i < RIVER.candidates; i++) {
      const x = Math.round((cx + 0.15 + 0.7 * h01(this.seed, cx, cz, TAG.node, i * 2)) * G);
      const z = Math.round((cz + 0.15 + 0.7 * h01(this.seed, cx, cz, TAG.node, i * 2 + 1)) * G);
      const e = this.baseHeight(x, z);
      if (e < be) {
        be = e;
        bx = x;
        bz = z;
      }
    }
    n = { cx, cz, x: bx, z: bz, e: be, ord: new Int8Array(RIVER.maxOrder + 1).fill(-1) };
    if (this.nodes.size > 60000) this.nodes.clear();
    this.nodes.set(k, n);
    return n;
  }

  /** Is this node under the sea (rivers end there)? */
  private static sea(n: Node): boolean {
    return n.e <= 0.4;
  }

  /** Where a node's water goes: the lowest lower node in the nearest ring that has one. */
  private down(n: Node): Node | null {
    if (n.down !== undefined) return n.down;
    let best: Node | null = null;
    if (!RiverNet.sea(n)) {
      for (let ring = 1; ring <= RIVER.breach && !best; ring++) {
        for (let dz = -ring; dz <= ring; dz++)
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
            const m = this.node(n.cx + dx, n.cz + dz);
            if (m.e < n.e - 0.05 && (!best || m.e < best.e)) best = m;
          }
      }
    }
    n.down = best;
    return best;
  }

  private ups(n: Node): Node[] {
    if (n.ups) return n.ups;
    const out: Node[] = [];
    const b = RIVER.breach;
    for (let dz = -b; dz <= b; dz++)
      for (let dx = -b; dx <= b; dx++) {
        if (dx === 0 && dz === 0) continue;
        const m = this.node(n.cx + dx, n.cz + dz);
        if (this.down(m) === n) out.push(m);
      }
    n.ups = out;
    return out;
  }

  /** Longest chain of nodes draining into n, counting n, looking at most k steps upstream. */
  private orderK(n: Node, k: number): number {
    if (k <= 1) return 1;
    const c = n.ord[k]!;
    if (c >= 0) return c;
    let best = 0;
    for (const u of this.ups(n)) best = Math.max(best, this.orderK(u, k - 1));
    n.ord[k] = 1 + best;
    return 1 + best;
  }

  private order(n: Node): number {
    return RiverNet.sea(n) ? 0 : this.orderK(n, RIVER.maxOrder);
  }

  /** Water surface height at a node. Falls with the ground, so it always runs downhill. */
  private static level(n: Node): number {
    return Math.max(0, n.e - RIVER.cut);
  }

  private lakeAt(n: Node): Lake | null {
    if (RiverNet.sea(n)) return null;
    const ord = this.order(n);
    const pick = h01(this.seed, n.cx, n.cz, TAG.lake, 0);
    const size = h01(this.seed, n.cx, n.cz, TAG.lake, 1);
    let r = 0;
    if (this.down(n) === null) {
      // Closed basin: water collects. Bigger when streams feed it.
      if (ord >= 2 || pick < 0.5) r = 34 + 50 * size + (ord >= RIVER.minOrder ? 14 : 0);
    } else if (ord === RIVER.minOrder && pick < 0.55) {
      r = 22 + 30 * size; // source lake at the head of a stream
    } else if (ord > RIVER.minOrder && pick < 0.2) {
      r = 30 + 44 * size; // the river widens into a lake
    }
    if (r === 0) return null;
    const level = RiverNet.level(n);
    if (level < 0.6) return null; // too close to sea level: it would just be a tidal flat
    // A lake needs ground to sit in. If the land around the shore falls well below the water
    // (a clifftop, a narrow spit, the coast), shrink it, and give up if it still does not fit.
    while (!this.lakeFits(n, r, level)) {
      r *= 0.6;
      if (r < 12) return null;
    }
    const reach = r * 1.4 + RIVER.reach;
    return {
      kind: 'lake',
      x: n.x,
      z: n.z,
      r,
      level,
      depth: Math.min(7, 1.6 + r * 0.07),
      fed: ord >= RIVER.minOrder,
      p1: h01(this.seed, n.cx, n.cz, TAG.shape, 0) * 6.283,
      p2: h01(this.seed, n.cx, n.cz, TAG.shape, 1) * 6.283,
      p3: h01(this.seed, n.cx, n.cz, TAG.shape, 2) * 6.283,
      minX: n.x - reach,
      maxX: n.x + reach,
      minZ: n.z - reach,
      maxZ: n.z + reach,
    };
  }

  /** Is the generated ground all round a lake of radius r high enough to hold it? */
  private lakeFits(n: Node, r: number, level: number): boolean {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = n.x + Math.cos(a) * r * 1.3;
      const z = n.z + Math.sin(a) * r * 1.3;
      if (this.baseHeight(x, z) < level - 1.5) return false;
    }
    return true;
  }

  private reachFrom(n: Node): Reach | null {
    const d = this.down(n);
    if (!d) return null;
    const ord = this.order(n);
    if (ord < RIVER.minOrder) return null;
    const dSea = RiverNet.sea(d);
    const ordD = dSea ? Math.min(RIVER.maxOrder, ord + 1) : Math.max(ord, this.order(d));
    const N = RIVER.points;
    const r: Reach = {
      kind: 'reach',
      n: N,
      px: new Float32Array(N),
      pz: new Float32Array(N),
      level: new Float32Array(N),
      hw: new Float32Array(N),
      depth: new Float32Array(N),
      speed: new Float32Array(N),
      minX: Infinity,
      maxX: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
    };
    const dx = d.x - n.x;
    const dz = d.z - n.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const la = RiverNet.level(n);
    const lb = dSea ? 0 : RiverNet.level(d);
    const drop = la - lb;
    // Meander: two sine bends that vanish at both ends so stretches join cleanly.
    const amp = Math.min(len * 0.16, 26) * (0.4 + 0.6 * h01(this.seed, n.cx, n.cz, TAG.meander, 0));
    const ph = h01(this.seed, n.cx, n.cz, TAG.meander, 1) * 6.283;
    const side = h01(this.seed, n.cx, n.cz, TAG.meander, 2) < 0.5 ? -1 : 1;
    // Where the big drop happens, and how suddenly.
    const t0 = 0.3 + 0.4 * h01(this.seed, n.cx, n.cz, TAG.fall, 0);
    const span = (drop > RIVER.fall ? 3.5 : 26) / len;
    const steep = drop > RIVER.rapids;
    for (let i = 0; i < N; i++) {
      // Put two points right at the lip and foot of a fall so it stays sharp.
      let t = i / (N - 1);
      if (steep && drop > RIVER.fall) {
        const mid = Math.floor(N / 2);
        if (i === mid - 1) t = t0 - span * 0.5;
        else if (i === mid) t = t0 + span * 0.5;
        else if (i < mid - 1) t = ((t0 - span * 0.5) * i) / (mid - 1);
        else t = t0 + span * 0.5 + ((1 - t0 - span * 0.5) * (i - mid)) / (N - 1 - mid);
      }
      const bend = Math.sin(Math.PI * t);
      const off = side * amp * bend * Math.sin(Math.PI * 2 * t + ph);
      r.px[i] = n.x + dx * t + nx * off;
      r.pz[i] = n.z + dz * t + nz * off;
      let level = la - drop * t;
      let speed = 0.7 + 0.22 * ord;
      if (steep) {
        const s = smoothstep(t0 - span * 0.5, t0 + span * 0.5, t);
        level = la - drop * (0.2 * t + 0.8 * s);
        if (s > 0.02 && s < 0.98) speed *= 2.2;
      }
      r.level[i] = level;
      r.hw[i] = RIVER.halfWidth[ord]! + (RIVER.halfWidth[ordD]! - RIVER.halfWidth[ord]!) * t;
      r.depth[i] = RIVER.depth[ord]! + (RIVER.depth[ordD]! - RIVER.depth[ord]!) * t;
      r.speed[i] = speed;
      const reach = r.hw[i]! + RIVER.reach;
      r.minX = Math.min(r.minX, r.px[i]! - reach);
      r.maxX = Math.max(r.maxX, r.px[i]! + reach);
      r.minZ = Math.min(r.minZ, r.pz[i]! - reach);
      r.maxZ = Math.max(r.maxZ, r.pz[i]! + reach);
    }
    // Estuary: widen where the river meets the sea.
    if (dSea) for (let i = 0; i < N; i++) r.hw[i]! *= 1 + 0.8 * (i / (N - 1)) ** 2;
    return r;
  }

  private ownFeatures(cx: number, cz: number): Feature[] {
    const k = key(cx, cz);
    let f = this.own.get(k);
    if (f) return f;
    f = [];
    const n = this.node(cx, cz);
    const reach = this.reachFrom(n);
    if (reach) f.push(reach);
    const lake = this.lakeAt(n);
    if (lake) f.push(lake);
    if (this.own.size > 40000) this.own.clear();
    this.own.set(k, f);
    return f;
  }

  /** Every feature whose influence can touch cell (cx, cz). */
  private nearFeatures(cx: number, cz: number): Feature[] {
    const k = key(cx, cz);
    if (k === this.lastKey) return this.lastNear;
    let list = this.near.get(k);
    if (!list) {
      list = [];
      const G = RIVER.cell;
      const x0 = cx * G;
      const z0 = cz * G;
      // A stretch can start up to `breach` cells away and its valley reaches a little further.
      const R = RIVER.breach + 1;
      for (let dz = -R; dz <= R; dz++)
        for (let dx = -R; dx <= R; dx++)
          for (const f of this.ownFeatures(cx + dx, cz + dz))
            if (f.maxX >= x0 && f.minX <= x0 + G && f.maxZ >= z0 && f.minZ <= z0 + G) list.push(f);
      if (this.near.size > 20000) this.near.clear();
      this.near.set(k, list);
    }
    this.lastKey = k;
    this.lastNear = list;
    return list;
  }

  /**
   * Rivers and lakes at a point. `base` is the generated ground height there. Writes into `out`.
   */
  sample(x: number, z: number, base: number, out: RiverSample): void {
    out.delta = 0;
    out.water = NO_WATER;
    out.flowX = 0;
    out.flowZ = 0;
    out.endless = false;
    const G = RIVER.cell;
    const feats = this.nearFeatures(Math.floor(x / G), Math.floor(z / G));
    if (feats.length === 0) return;
    let carve = 0;
    let raise = 0;
    let inside = -Infinity;
    /** Lowest bed of the water bodies this point is inside. */
    let bed = Infinity;
    for (const f of feats) {
      if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      let level: number;
      let depth: number;
      /** 0 at the middle, 1 at the water's edge; > 1 outside. */
      let q: number;
      /** Metres outside the water's edge (negative inside). */
      let dOut: number;
      let fx = 0;
      let fz = 0;
      if (f.kind === 'lake') {
        const dx = x - f.x;
        const dz = z - f.z;
        const dist = Math.hypot(dx, dz);
        const a = Math.atan2(dz, dx);
        const r =
          f.r *
          (1 +
            0.2 * Math.sin(2 * a + f.p1) +
            0.11 * Math.sin(3 * a + f.p2) +
            0.07 * Math.sin(5 * a + f.p3));
        level = f.level;
        depth = f.depth;
        q = dist / r;
        dOut = dist - r;
      } else {
        // Closest point on the polyline.
        let bd = Infinity;
        let bi = 0;
        let bt = 0;
        for (let i = 0; i < f.n - 1; i++) {
          const ax = f.px[i]!;
          const az = f.pz[i]!;
          const sx = f.px[i + 1]! - ax;
          const sz = f.pz[i + 1]! - az;
          const l2 = sx * sx + sz * sz;
          let t = l2 > 0 ? ((x - ax) * sx + (z - az) * sz) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - ax - sx * t, z - az - sz * t);
          if (d < bd) {
            bd = d;
            bi = i;
            bt = t;
          }
        }
        const hw = f.hw[bi]! + (f.hw[bi + 1]! - f.hw[bi]!) * bt;
        level = f.level[bi]! + (f.level[bi + 1]! - f.level[bi]!) * bt;
        depth = f.depth[bi]! + (f.depth[bi + 1]! - f.depth[bi]!) * bt;
        q = bd / hw;
        dOut = bd - hw;
        const sx = f.px[bi + 1]! - f.px[bi]!;
        const sz = f.pz[bi + 1]! - f.pz[bi]!;
        const sl = Math.hypot(sx, sz) || 1;
        const sp = f.speed[bi]! + (f.speed[bi + 1]! - f.speed[bi]!) * bt;
        fx = (sx / sl) * sp;
        fz = (sz / sl) * sp;
      }
      if (dOut > RIVER.reach) continue;
      // Near sea level there are no raised banks: the river just opens into the sea.
      const bankH = level + RIVER.bank * smoothstep(0.05, 0.8, level);
      let h: number;
      if (q < 1) {
        h = bankH - (depth + (bankH - level)) * (1 - q * q);
        if (h < bed) bed = h;
        if (h < level && -dOut > inside) {
          inside = -dOut;
          out.water = level;
          out.flowX = fx;
          out.flowZ = fz;
          out.endless = f.kind === 'reach' || f.fed;
        }
      } else {
        // Valley side (ground above the bank) or levee (ground below it).
        const v = base > bankH ? Math.min(RIVER.reach, Math.max(9, (base - bankH) * 1.35)) : 9;
        const t = smoothstep(0, 1, dOut / v);
        h = bankH + (base - bankH) * t;
      }
      const d = h - base;
      if (d < carve) carve = d;
      else if (d > raise) raise = d;
    }
    // Under water the bed wins outright, so another river's levee can never poke through it.
    out.delta = bed < Infinity ? Math.min(bed - base, carve) : carve + raise;
  }

  /** Debug/test helper: the chain of nodes water follows from the cell containing (x, z). */
  trace(x: number, z: number): { x: number; z: number; level: number; order: number }[] {
    const G = RIVER.cell;
    const out: { x: number; z: number; level: number; order: number }[] = [];
    let n: Node | null = this.node(Math.floor(x / G), Math.floor(z / G));
    while (n && out.length < 400) {
      out.push({ x: n.x, z: n.z, level: RiverNet.level(n), order: this.order(n) });
      n = this.down(n);
    }
    return out;
  }

  /** Debug/test helper: does the cell's node end in the sea (true) or a closed basin (false)? */
  reachesSea(x: number, z: number): boolean {
    const G = RIVER.cell;
    let n: Node = this.node(Math.floor(x / G), Math.floor(z / G));
    for (let i = 0; i < 400; i++) {
      const d = this.down(n);
      if (!d) return RiverNet.sea(n);
      n = d;
    }
    return false;
  }
}
