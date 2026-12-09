import { CHUNK_SIZE } from '../world/coords';

/** Cell size in metres. Terrain triangles are at most ~2.5 m across. */
const CELL = 4;
/** Mesh vertices can sit up to ~1.2 m outside the chunk, so the grid starts at -4. */
const ORIGIN = -CELL;
const DIM = CHUNK_SIZE / CELL + 2;

function cellOf(v: number): number {
  const c = Math.floor((v - ORIGIN) / CELL);
  return c < 0 ? 0 : c >= DIM ? DIM - 1 : c;
}

/**
 * Triangle lookup for one chunk mesh (the M3 "BVH"): a uniform grid over the chunk, each cell
 * listing the triangles whose bounds touch it. Terrain triangles are small and evenly spread,
 * so a grid finds neighbours as fast as a tree and builds in well under a millisecond.
 */
export class TriGrid {
  /** Start offset of each cell's list in `items` (length DIM³ + 1). */
  private readonly start: Uint32Array;
  /** Triangle indices (first vertex / 3), grouped by cell. */
  private readonly items: Uint32Array;
  /** Per-triangle stamp so a query reports each triangle once. */
  private readonly seen: Uint32Array;
  private stamp = 0;
  readonly triCount: number;

  /** `positions`: chunk-local, non-indexed triangles (9 floats each). */
  constructor(
    readonly positions: Float32Array,
    vertexCount: number,
  ) {
    const tris = Math.floor(vertexCount / 3);
    this.triCount = tris;
    const start = new Uint32Array(DIM * DIM * DIM + 1);
    const lo = new Uint8Array(tris * 3);
    const hi = new Uint8Array(tris * 3);
    const P = positions;
    for (let t = 0; t < tris; t++) {
      const o = t * 9;
      for (let a = 0; a < 3; a++) {
        const v0 = P[o + a]!;
        const v1 = P[o + 3 + a]!;
        const v2 = P[o + 6 + a]!;
        lo[t * 3 + a] = cellOf(Math.min(v0, v1, v2));
        hi[t * 3 + a] = cellOf(Math.max(v0, v1, v2));
      }
      for (let z = lo[t * 3 + 2]!; z <= hi[t * 3 + 2]!; z++)
        for (let y = lo[t * 3 + 1]!; y <= hi[t * 3 + 1]!; y++)
          for (let x = lo[t * 3]!; x <= hi[t * 3]!; x++) start[x + DIM * (y + DIM * z) + 1]!++;
    }
    for (let i = 1; i < start.length; i++) start[i]! += start[i - 1]!;
    const items = new Uint32Array(start[start.length - 1]!);
    const fill = start.slice(0, start.length - 1);
    for (let t = 0; t < tris; t++) {
      for (let z = lo[t * 3 + 2]!; z <= hi[t * 3 + 2]!; z++)
        for (let y = lo[t * 3 + 1]!; y <= hi[t * 3 + 1]!; y++)
          for (let x = lo[t * 3]!; x <= hi[t * 3]!; x++) {
            const c = x + DIM * (y + DIM * z);
            items[fill[c]!++] = t;
          }
    }
    this.start = start;
    this.items = items;
    this.seen = new Uint32Array(tris);
  }

  /** Call fn with the vertex offset (into positions) of every triangle near the local box. */
  query(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
    fn: (offset: number) => void,
  ): void {
    if (this.triCount === 0) return;
    const hiEdge = ORIGIN + DIM * CELL;
    if (maxX < ORIGIN || maxY < ORIGIN || maxZ < ORIGIN) return;
    if (minX > hiEdge || minY > hiEdge || minZ > hiEdge) return;
    const stamp = ++this.stamp;
    const x0 = cellOf(minX);
    const x1 = cellOf(maxX);
    const y0 = cellOf(minY);
    const y1 = cellOf(maxY);
    const z0 = cellOf(minZ);
    const z1 = cellOf(maxZ);
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const c = x + DIM * (y + DIM * z);
          for (let i = this.start[c]!; i < this.start[c + 1]!; i++) {
            const t = this.items[i]!;
            if (this.seen[t] === stamp) continue;
            this.seen[t] = stamp;
            fn(t * 9);
          }
        }
  }
}
