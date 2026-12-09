/**
 * Naive surface nets (03 §5). Pure function over a padded density field.
 *
 * The field has n samples per axis, index = x + n·(y + n·z); negative = solid.
 * Cell c spans samples c … c+1, so there are n-1 cells per axis. One vertex is placed in every
 * cell whose 8 corners are not all the same sign, at the average of its edge crossings.
 * A quad is emitted for every sign-changing edge whose base sample lies in [lo, hi) on all three
 * axes; with lo = 1 and hi = n-1 a chunk owns exactly the edges inside it, and neighbouring
 * chunks (which compute identical padding) line up with no stitching.
 */

export interface NetsScratch {
  /** Vertex index per cell, or -1. Length (n-1)³. */
  cellVertex: Int32Array;
  /**
   * Vertex offsets INSIDE their cell (x,y,z triples in 0..1). Kept separate from the cell
   * coordinate so the value is bit-identical no matter which chunk computes the cell.
   */
  verts: Float32Array;
  /** Cell index (x + (n-1)·(y + (n-1)·z)) of each vertex. */
  vertCell: Int32Array;
  /** Per quad: 4 vertex indices. */
  quads: Int32Array;
  /** Per quad: sample index of the SOLID endpoint of its edge. */
  quadSolid: Int32Array;
  /** Per quad: sample index of the edge base, ·3 + axis. Unique id for hashing. */
  quadEdge: Int32Array;
  vertCount: number;
  quadCount: number;
}

export function createNetsScratch(n: number): NetsScratch {
  const cells = (n - 1) ** 3;
  return {
    cellVertex: new Int32Array(cells),
    verts: new Float32Array(3 * 8192),
    vertCell: new Int32Array(8192),
    quads: new Int32Array(4 * 8192),
    quadSolid: new Int32Array(8192),
    quadEdge: new Int32Array(8192),
    vertCount: 0,
    quadCount: 0,
  };
}

function growF32(a: Float32Array, min: number): Float32Array {
  const out = new Float32Array(Math.max(min, a.length * 2));
  out.set(a);
  return out;
}
function growI32(a: Int32Array, min: number): Int32Array {
  const out = new Int32Array(Math.max(min, a.length * 2));
  out.set(a);
  return out;
}

// Corner offsets (dx,dy,dz) of the 8 cell corners and the 12 edges as corner index pairs.
const EDGE_A = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3];
const EDGE_B = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];

export function surfaceNets(
  field: Float32Array,
  n: number,
  s: NetsScratch,
  lo = 1,
  hi = n - 1,
): void {
  const cn = n - 1;
  const n2 = n * n;
  const cornerOff = [0, 1, n, n + 1, n2, n2 + 1, n2 + n, n2 + n + 1];
  const d = [0, 0, 0, 0, 0, 0, 0, 0];
  let vc = 0;

  for (let cz = 0; cz < cn; cz++) {
    for (let cy = 0; cy < cn; cy++) {
      for (let cx = 0; cx < cn; cx++) {
        const base = cx + n * (cy + n * cz);
        let m = 0;
        for (let c = 0; c < 8; c++) {
          const v = field[base + cornerOff[c]!]!;
          d[c] = v;
          if (v < 0) m |= 1 << c;
        }
        const ci = cx + cn * (cy + cn * cz);
        if (m === 0 || m === 255) {
          s.cellVertex[ci] = -1;
          continue;
        }
        let px = 0;
        let py = 0;
        let pz = 0;
        let count = 0;
        for (let e = 0; e < 12; e++) {
          const a = EDGE_A[e]!;
          const b = EDGE_B[e]!;
          const da = d[a]!;
          const db = d[b]!;
          if (da < 0 === db < 0) continue;
          const t = da / (da - db);
          const ax = a & 1;
          const ay = (a >> 1) & 1;
          const az = (a >> 2) & 1;
          px += ax + t * ((b & 1) - ax);
          py += ay + t * (((b >> 1) & 1) - ay);
          pz += az + t * (((b >> 2) & 1) - az);
          count++;
        }
        if (vc * 3 + 3 > s.verts.length) {
          s.verts = growF32(s.verts, vc * 3 + 3);
          s.vertCell = growI32(s.vertCell, vc + 1);
        }
        s.verts[vc * 3] = px / count;
        s.verts[vc * 3 + 1] = py / count;
        s.verts[vc * 3 + 2] = pz / count;
        s.vertCell[vc] = ci;
        s.cellVertex[ci] = vc++;
      }
    }
  }
  s.vertCount = vc;

  let qc = 0;
  const cv = s.cellVertex;
  const cn2 = cn * cn;
  const axisStep = [1, n, n2];
  // For an edge along axis a, the 4 surrounding cells differ along axes (u, v) with u×v = a.
  const cu = [cn, cn2, 1]; // cell stride along u: x-edge→y, y-edge→z, z-edge→x
  const cw = [cn2, 1, cn]; // cell stride along v: x-edge→z, y-edge→x, z-edge→y
  for (let z = lo; z < hi; z++) {
    for (let y = lo; y < hi; y++) {
      for (let x = lo; x < hi; x++) {
        const si = x + n * (y + n * z);
        const d0 = field[si]!;
        const solid0 = d0 < 0;
        const cell = x + cn * (y + cn * z);
        for (let a = 0; a < 3; a++) {
          const d1 = field[si + axisStep[a]!]!;
          if (solid0 === d1 < 0) continue;
          const u = cu[a]!;
          const w = cw[a]!;
          const v00 = cv[cell - u - w]!;
          const v10 = cv[cell - w]!;
          const v11 = cv[cell]!;
          const v01 = cv[cell - u]!;
          if (qc * 4 + 4 > s.quads.length) {
            s.quads = growI32(s.quads, qc * 4 + 4);
            s.quadSolid = growI32(s.quadSolid, qc + 1);
            s.quadEdge = growI32(s.quadEdge, qc + 1);
          }
          const q = qc * 4;
          // Solid at the base → surface faces +axis → counter-clockwise seen from +axis.
          if (solid0) {
            s.quads[q] = v00;
            s.quads[q + 1] = v10;
            s.quads[q + 2] = v11;
            s.quads[q + 3] = v01;
          } else {
            s.quads[q] = v00;
            s.quads[q + 1] = v01;
            s.quads[q + 2] = v11;
            s.quads[q + 3] = v10;
          }
          s.quadSolid[qc] = solid0 ? si : si + axisStep[a]!;
          s.quadEdge[qc] = si * 3 + a;
          qc++;
        }
      }
    }
  }
  s.quadCount = qc;
}
