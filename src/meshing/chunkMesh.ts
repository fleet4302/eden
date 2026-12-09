import { hash32 } from '../core/hash';
import { FACE_JITTER, TERRAIN_COLORS, VERTEX_JITTER, hexToRgb } from '../data/terrain';
import { CHUNK_SIZE, PAD_LO, SAMPLES } from '../world/coords';
import { HASH_TAG, type ColumnData, type WorldGen } from '../world/density';
import type { PaddedEdit } from '../world/edits';
import { createNetsScratch, surfaceNets, type NetsScratch } from './surfaceNets';

const N = SAMPLES;
const CN = N - 1;
/** Vertex positions snap to this fraction of a metre so shared vertices are bit-identical. */
const QUANT = 1024;

export interface ChunkMesh {
  cy: number;
  /** Local positions (metres from the chunk origin), 3 per vertex, non-indexed triangles. */
  positions: Float32Array;
  /** Face normals, 4 signed bytes per vertex (xyz + pad), normalised. */
  normals: Int8Array;
  /** sRGB colour, 4 bytes per vertex (rgb + pad). */
  colors: Uint8Array;
  vertexCount: number;
  minY: number;
  maxY: number;
}

export interface MeshScratch {
  density: Float32Array;
  nets: NetsScratch;
  /** Final local position per net vertex. */
  vpos: Float32Array;
  positions: Float32Array;
  normals: Int8Array;
  colors: Uint8Array;
}

export function createMeshScratch(): MeshScratch {
  return {
    density: new Float32Array(N * N * N),
    nets: createNetsScratch(N),
    vpos: new Float32Array(3 * 8192),
    positions: new Float32Array(3 * 6 * 8192),
    normals: new Int8Array(4 * 6 * 8192),
    colors: new Uint8Array(4 * 6 * 8192),
  };
}

const PALETTE_RGB = TERRAIN_COLORS.map(hexToRgb);

/**
 * Mesh one chunk: density → surface nets → flat-shaded, non-indexed triangles with per-face
 * colour. Returns null when the chunk has no surface. Pure and deterministic.
 */
export function buildChunkMesh(
  gen: WorldGen,
  col: ColumnData,
  cy: number,
  sc: MeshScratch,
  edit?: PaddedEdit,
): ChunkMesh | null {
  if (edit) {
    // Player edits replace the generated density sample by sample (NaN = untouched).
    gen.fillDensity(col, cy, sc.density);
    const dens = edit.dens;
    const out = sc.density;
    for (let i = 0; i < out.length; i++) {
      const v = dens[i]!;
      if (v === v) out[i] = v;
    }
  } else {
    if (gen.classify(col, cy) !== 'mixed') return null;
    if (gen.fillDensity(col, cy, sc.density) !== 'mixed') return null;
  }
  const nets = sc.nets;
  surfaceNets(sc.density, N, nets);
  if (nets.quadCount === 0) return null;

  const seed = gen.seed;
  const wx0 = col.cx * CHUNK_SIZE - PAD_LO;
  const wy0 = cy * CHUNK_SIZE - PAD_LO;
  const wz0 = col.cz * CHUNK_SIZE - PAD_LO;

  // Final vertex positions: cell corner + in-cell offset + deterministic jitter, quantised.
  if (sc.vpos.length < nets.vertCount * 3) sc.vpos = new Float32Array(nets.vertCount * 3 * 2);
  const vpos = sc.vpos;
  for (let v = 0; v < nets.vertCount; v++) {
    const ci = nets.vertCell[v]!;
    const cx = ci % CN;
    const cyy = Math.floor(ci / CN) % CN;
    const cz = Math.floor(ci / (CN * CN));
    const h = hash32(seed, wx0 + cx, wy0 + cyy, wz0 + cz, HASH_TAG.vertex);
    const jx = ((h & 1023) / 1023 - 0.5) * 2 * VERTEX_JITTER;
    const jy = (((h >>> 10) & 1023) / 1023 - 0.5) * 2 * VERTEX_JITTER;
    const jz = (((h >>> 20) & 1023) / 1023 - 0.5) * 2 * VERTEX_JITTER;
    vpos[v * 3] = cx - PAD_LO + Math.round((nets.verts[v * 3]! + jx) * QUANT) / QUANT;
    vpos[v * 3 + 1] = cyy - PAD_LO + Math.round((nets.verts[v * 3 + 1]! + jy) * QUANT) / QUANT;
    vpos[v * 3 + 2] = cz - PAD_LO + Math.round((nets.verts[v * 3 + 2]! + jz) * QUANT) / QUANT;
  }

  const maxVerts = nets.quadCount * 6;
  if (sc.positions.length < maxVerts * 3) {
    sc.positions = new Float32Array(maxVerts * 3 * 2);
    sc.normals = new Int8Array(maxVerts * 4 * 2);
    sc.colors = new Uint8Array(maxVerts * 4 * 2);
  }
  const P = sc.positions;
  const NR = sc.normals;
  const C = sc.colors;
  let out = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  const tri = [0, 0, 0];

  for (let q = 0; q < nets.quadCount; q++) {
    const a = nets.quads[q * 4]! * 3;
    const b = nets.quads[q * 4 + 1]! * 3;
    const c = nets.quads[q * 4 + 2]! * 3;
    const d = nets.quads[q * 4 + 3]! * 3;

    // Material from the solid voxel of this quad's edge.
    const solid = nets.quadSolid[q]!;
    const sx = solid % N;
    const sy = Math.floor(solid / N) % N;
    const sz = Math.floor(solid / (N * N));
    const placed = edit ? edit.mat[solid]! : 0;
    const mat = placed !== 0 ? placed : gen.material(col, sx + sz * N, wy0 + sy);
    const rgb = PALETTE_RGB[mat]!;

    // Split along the shorter diagonal for nicer facets.
    const acx = vpos[a]! - vpos[c]!;
    const acy = vpos[a + 1]! - vpos[c + 1]!;
    const acz = vpos[a + 2]! - vpos[c + 2]!;
    const bdx = vpos[b]! - vpos[d]!;
    const bdy = vpos[b + 1]! - vpos[d + 1]!;
    const bdz = vpos[b + 2]! - vpos[d + 2]!;
    const splitAC = acx * acx + acy * acy + acz * acz <= bdx * bdx + bdy * bdy + bdz * bdz;

    const edge = nets.quadEdge[q]!;
    const ebase = Math.floor(edge / 3);
    const ex = wx0 + (ebase % N);
    const ey = wy0 + (Math.floor(ebase / N) % N);
    const ez = wz0 + Math.floor(ebase / (N * N));
    const axis = edge % 3;

    for (let t = 0; t < 2; t++) {
      if (splitAC) {
        tri[0] = a;
        tri[1] = t === 0 ? b : c;
        tri[2] = t === 0 ? c : d;
      } else {
        tri[0] = t === 0 ? a : b;
        tri[1] = t === 0 ? b : c;
        tri[2] = d;
      }
      const i0 = tri[0];
      const i1 = tri[1];
      const i2 = tri[2];
      const ux = vpos[i1]! - vpos[i0]!;
      const uy = vpos[i1 + 1]! - vpos[i0 + 1]!;
      const uz = vpos[i1 + 2]! - vpos[i0 + 2]!;
      const vx = vpos[i2]! - vpos[i0]!;
      const vy = vpos[i2 + 1]! - vpos[i0 + 1]!;
      const vz = vpos[i2 + 2]! - vpos[i0 + 2]!;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-9) continue; // degenerate
      nx = Math.round((nx / len) * 127);
      ny = Math.round((ny / len) * 127);
      nz = Math.round((nz / len) * 127);

      const jit =
        1 +
        ((hash32(seed, ex, ey, ez, axis * 2 + t, HASH_TAG.face) / 4294967296) * 2 - 1) *
          FACE_JITTER;
      const r = Math.min(255, Math.round(rgb[0] * jit));
      const g = Math.min(255, Math.round(rgb[1] * jit));
      const bl = Math.min(255, Math.round(rgb[2] * jit));

      for (let k = 0; k < 3; k++) {
        const vi = tri[k]!;
        const y = vpos[vi + 1]!;
        P[out * 3] = vpos[vi]!;
        P[out * 3 + 1] = y;
        P[out * 3 + 2] = vpos[vi + 2]!;
        NR[out * 4] = nx;
        NR[out * 4 + 1] = ny;
        NR[out * 4 + 2] = nz;
        NR[out * 4 + 3] = 0;
        C[out * 4] = r;
        C[out * 4 + 1] = g;
        C[out * 4 + 2] = bl;
        C[out * 4 + 3] = 255;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        out++;
      }
    }
  }
  if (out === 0) return null;
  return {
    cy,
    positions: P.slice(0, out * 3),
    normals: NR.slice(0, out * 4),
    colors: C.slice(0, out * 4),
    vertexCount: out,
    minY,
    maxY,
  };
}
