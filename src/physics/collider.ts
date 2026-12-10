import { CHUNK_SIZE } from '../world/coords';
import { TriGrid } from './triGrid';

/** What the collider needs from the chunk streamer. */
export interface ChunkGeometrySource {
  /** Local-space triangle soup of a loaded chunk mesh, or null if there is none. */
  chunkTriangles(
    cx: number,
    cy: number,
    cz: number,
  ): { positions: Float32Array; vertexCount: number } | null;
}

export interface RayHit {
  /** Distance along the ray. */
  t: number;
  x: number;
  y: number;
  z: number;
  /** Unit normal of the triangle that was hit, facing the ray origin. */
  nx: number;
  ny: number;
  nz: number;
}

export interface CapsuleContact {
  /** How far the capsule was pushed, in total. */
  pushX: number;
  pushY: number;
  pushZ: number;
  /** Steepest-up contact normal y seen (1 = flat floor, -1 = ceiling); -2 if no contact. */
  maxNy: number;
  minNy: number;
  hit: boolean;
}

const C = CHUNK_SIZE;
/** Chunk meshes reach about this far past their own box. */
const REACH = 1.5;

/** Collision and ray queries against the loaded terrain meshes. */
export class TerrainCollider {
  private grids = new WeakMap<Float32Array, TriGrid>();
  /** Scratch: triangles gathered by the last query, world space, 9 floats each. */
  private tris = new Float64Array(9 * 256);
  private triCount = 0;

  /** More things to collide with than the terrain: buildings (M7). */
  readonly extra: ChunkGeometrySource[] = [];

  constructor(private readonly source: ChunkGeometrySource) {}

  private gridFor(positions: Float32Array, vertexCount: number): TriGrid {
    let g = this.grids.get(positions);
    if (!g) {
      g = new TriGrid(positions, vertexCount);
      this.grids.set(positions, g);
    }
    return g;
  }

  /** Collect every triangle near a world-space box into this.tris. */
  private gather(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
  ): void {
    this.triCount = 0;
    const cx0 = Math.floor((minX - REACH) / C);
    const cx1 = Math.floor((maxX + REACH) / C);
    const cy0 = Math.floor((minY - REACH) / C);
    const cy1 = Math.floor((maxY + REACH) / C);
    const cz0 = Math.floor((minZ - REACH) / C);
    const cz1 = Math.floor((maxZ + REACH) / C);
    for (let cz = cz0; cz <= cz1; cz++)
      for (let cy = cy0; cy <= cy1; cy++)
        for (let cx = cx0; cx <= cx1; cx++) {
          this.gatherChunk(this.source, cx, cy, cz, minX, minY, minZ, maxX, maxY, maxZ);
          for (const s of this.extra)
            this.gatherChunk(s, cx, cy, cz, minX, minY, minZ, maxX, maxY, maxZ);
        }
  }

  private gatherChunk(
    source: ChunkGeometrySource,
    cx: number,
    cy: number,
    cz: number,
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
  ): void {
    {
      const chunk = source.chunkTriangles(cx, cy, cz);
      if (!chunk) return;
      const ox = cx * C;
      const oy = cy * C;
      const oz = cz * C;
      const P = chunk.positions;
      this.gridFor(P, chunk.vertexCount).query(
        minX - ox,
        minY - oy,
        minZ - oz,
        maxX - ox,
        maxY - oy,
        maxZ - oz,
        (o) => {
          if ((this.triCount + 1) * 9 > this.tris.length) {
            const grown = new Float64Array(this.tris.length * 2);
            grown.set(this.tris);
            this.tris = grown;
          }
          const T = this.tris;
          const b = this.triCount++ * 9;
          for (let v = 0; v < 3; v++) {
            T[b + v * 3] = P[o + v * 3]! + ox;
            T[b + v * 3 + 1] = P[o + v * 3 + 1]! + oy;
            T[b + v * 3 + 2] = P[o + v * 3 + 2]! + oz;
          }
        },
      );
    }
  }

  /** Nearest terrain hit along a ray (direction must be unit length), or null. */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ): RayHit | null {
    const SEG = 6;
    for (let s = 0; s < maxDist; s += SEG) {
      const e = Math.min(maxDist, s + SEG);
      const ax = ox + dx * s;
      const ay = oy + dy * s;
      const az = oz + dz * s;
      const bx = ox + dx * e;
      const by = oy + dy * e;
      const bz = oz + dz * e;
      this.gather(
        Math.min(ax, bx),
        Math.min(ay, by),
        Math.min(az, bz),
        Math.max(ax, bx),
        Math.max(ay, by),
        Math.max(az, bz),
      );
      const hit = this.raycastGathered(ox, oy, oz, dx, dy, dz, s - 1e-4, e + 1e-4);
      if (hit) return hit;
    }
    return null;
  }

  private raycastGathered(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    tMin: number,
    tMax: number,
  ): RayHit | null {
    const T = this.tris;
    let best = tMax;
    let bn = -1;
    for (let i = 0; i < this.triCount; i++) {
      const b = i * 9;
      const e1x = T[b + 3]! - T[b]!;
      const e1y = T[b + 4]! - T[b + 1]!;
      const e1z = T[b + 5]! - T[b + 2]!;
      const e2x = T[b + 6]! - T[b]!;
      const e2y = T[b + 7]! - T[b + 1]!;
      const e2z = T[b + 8]! - T[b + 2]!;
      const px = dy * e2z - dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-10 && det < 1e-10) continue;
      const inv = 1 / det;
      const tx = ox - T[b]!;
      const ty = oy - T[b + 1]!;
      const tz = oz - T[b + 2]!;
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t < tMin || t >= best) continue;
      best = t;
      bn = b;
    }
    if (bn < 0) return null;
    const e1x = T[bn + 3]! - T[bn]!;
    const e1y = T[bn + 4]! - T[bn + 1]!;
    const e1z = T[bn + 5]! - T[bn + 2]!;
    const e2x = T[bn + 6]! - T[bn]!;
    const e2y = T[bn + 7]! - T[bn + 1]!;
    const e2z = T[bn + 8]! - T[bn + 2]!;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    if (nx * dx + ny * dy + nz * dz > 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    return { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx, ny, nz };
  }

  /**
   * Push a vertical capsule out of the terrain. `p` is the capsule's lower sphere centre
   * [x, y, z] and is moved in place; the upper sphere centre is `height` above it.
   */
  resolveCapsule(p: [number, number, number], height: number, radius: number): CapsuleContact {
    const out: CapsuleContact = {
      pushX: 0,
      pushY: 0,
      pushZ: 0,
      maxNy: -2,
      minNy: 2,
      hit: false,
    };
    this.gather(
      p[0] - radius - 0.5,
      p[1] - radius - 0.5,
      p[2] - radius - 0.5,
      p[0] + radius + 0.5,
      p[1] + height + radius + 0.5,
      p[2] + radius + 0.5,
    );
    const T = this.tris;
    const q: [number, number, number] = [0, 0, 0];
    for (let pass = 0; pass < 4; pass++) {
      let any = false;
      for (let i = 0; i < this.triCount; i++) {
        const b = i * 9;
        // Pick the point on the capsule axis nearest this triangle (two refinement steps).
        let sy = p[1] + height * 0.5;
        for (let it = 0; it < 2; it++) {
          closestOnTriangle(T, b, p[0], sy, p[2], q);
          sy = Math.min(p[1] + height, Math.max(p[1], q[1]));
        }
        closestOnTriangle(T, b, p[0], sy, p[2], q);
        const dx = p[0] - q[0];
        const dy = sy - q[1];
        const dz = p[2] - q[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= radius * radius || d2 < 1e-12) continue;
        const d = Math.sqrt(d2);
        const pen = radius - d;
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        p[0] += nx * pen;
        p[1] += ny * pen;
        p[2] += nz * pen;
        out.pushX += nx * pen;
        out.pushY += ny * pen;
        out.pushZ += nz * pen;
        if (ny > out.maxNy) out.maxNy = ny;
        if (ny < out.minNy) out.minNy = ny;
        out.hit = true;
        any = true;
      }
      if (!any) break;
    }
    return out;
  }
}

/** Closest point on triangle (9 floats at T[b]) to point (px,py,pz). Ericson, RTCD 5.1.5. */
function closestOnTriangle(
  T: Float64Array,
  b: number,
  px: number,
  py: number,
  pz: number,
  out: [number, number, number],
): void {
  const ax = T[b]!;
  const ay = T[b + 1]!;
  const az = T[b + 2]!;
  const bx = T[b + 3]!;
  const by = T[b + 4]!;
  const bz = T[b + 5]!;
  const cx = T[b + 6]!;
  const cy = T[b + 7]!;
  const cz = T[b + 8]!;
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return void set(out, ax, ay, az);
  const bpx = px - bx;
  const bpy = py - by;
  const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return void set(out, bx, by, bz);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return void set(out, ax + abx * v, ay + aby * v, az + abz * v);
  }
  const cpx = px - cx;
  const cpy = py - cy;
  const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return void set(out, cx, cy, cz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return void set(out, ax + acx * w, ay + acy * w, az + acz * w);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return void set(out, bx + (cx - bx) * w, by + (cy - by) * w, bz + (cz - bz) * w);
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  set(out, ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

function set(out: [number, number, number], x: number, y: number, z: number): void {
  out[0] = x;
  out[1] = y;
  out[2] = z;
}
