import { hash32 } from '../core/hash';
import {
  Biome,
  FACE_JITTER,
  TERRAIN_COLORS,
  TerrainMat,
  VERTEX_JITTER,
  hexToRgb,
} from '../data/terrain';
import { PALETTE } from '../data/palette';
import { caveSky } from '../world/caves';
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
const WOODS = {
  turf: hexToRgb(PALETTE.woods.turf),
  litter: hexToRgb(PALETTE.woods.litter),
  floor: hexToRgb(PALETTE.woods.floor),
  moss: hexToRgb(PALETTE.woods.moss),
  mossRock: hexToRgb(PALETTE.woods.mossRock),
  rut: hexToRgb(PALETTE.woods.rut),
};
const WET = {
  sedge: hexToRgb(PALETTE.marsh.sedge),
  sedgeBright: hexToRgb(PALETTE.marsh.sedgeBright),
  mud: hexToRgb(PALETTE.marsh.mudWet),
};
const DEAD = {
  ash: hexToRgb(PALETTE.blight.ash),
  ashDeep: hexToRgb(PALETTE.blight.ashDeep),
  vein: hexToRgb(PALETTE.blight.vein),
  veinEdge: hexToRgb(PALETTE.blight.veinEdge),
  veinDeep: hexToRgb(PALETTE.blight.veinDeep),
};

/**
 * Colour of a terrain face by where it lies (forest pass, 2026-12-11), before shading. The
 * green wood has living turf with drifts of leaf litter; the ancient wood has a dark floor
 * with moss, and moss creeps over its rock; a cart track shows two darker ruts. Everything
 * else keeps its material's own colour. `border` is the column's slow noise (-1..1), `track`
 * the track field (0..1). Pure, so the look can be tested.
 */
export function groundColour(
  mat: number,
  biome: number,
  border: number,
  track: number,
  up: boolean,
  /** World height of the face, and (blight only) how deep in the blight it lies, 0..1. */
  y = 10,
  deep = 0,
): readonly [number, number, number] {
  if (biome === Biome.Forest) {
    if (mat === TerrainMat.Grass) return border < -0.42 ? WOODS.litter : WOODS.turf;
    if (mat === TerrainMat.Rock && up && border > 0.1) return WOODS.mossRock;
  } else if (biome === Biome.AncientForest) {
    if (mat === TerrainMat.ForestFloor) return border > 0.18 ? WOODS.moss : WOODS.floor;
    if ((mat === TerrainMat.Rock || mat === TerrainMat.Dirt) && up && border > -0.25)
      return track > 0 && mat === TerrainMat.Dirt ? PALETTE_RGB[mat]! : WOODS.mossRock;
  }
  // Marsh (user: "rank and alive"): green sedge over everything above the water, brightest on
  // the firm ground; black mud at the water's edge and under it.
  if (biome === Biome.Marsh && mat === TerrainMat.Mud && up) {
    if (y < 0.25) return WET.mud;
    return y > 1.05 || border > 0.35 ? WET.sedgeBright : WET.sedge;
  }
  // Blight: ash, darker towards its heart (here `crag` is depth), with pale veins over it
  // (`track` is the vein) that thicken and brighten as the heart nears.
  if (biome === Biome.Blight && (mat === TerrainMat.Ash || mat === TerrainMat.Dirt)) {
    if (track > 0.62) return deep > 0.6 ? DEAD.veinDeep : DEAD.vein;
    if (track > 0.42) return DEAD.veinEdge;
    return deep > 0.5 ? DEAD.ashDeep : DEAD.ash;
  }
  // Wheel ruts: two lines either side of the middle of a track.
  if (mat === TerrainMat.Dirt && track > 0.55 && track < 0.8) return WOODS.rut;
  return PALETTE_RGB[mat]!;
}

const ROCKY: readonly boolean[] = TERRAIN_COLORS.map(
  (_, m) => m === TerrainMat.Rock || m === TerrainMat.Basalt,
);
const SANDY: readonly boolean[] = TERRAIN_COLORS.map((_, m) => m === TerrainMat.Sand);

/**
 * Brightness of a terrain face before the per-face jitter (coast pass, 2026-12-11), so ground is
 * not one flat colour: `border` (the column's slow noise, -1..1) gives every material light and
 * dark patches; rock shows faint strata; and rock and sand go dark where the tide wets them.
 * Pure, so the look can be tested.
 */
export function groundShade(mat: number, y: number, border: number): number {
  let k = 1 + 0.07 * border;
  if (ROCKY[mat]) {
    k *= 1 + 0.07 * Math.sin(y * 1.9 + border * 2.4);
    // Wet black rock from the low-water mark up to the splash line.
    const dry = (y - 0.2 + border * 0.7) / 2.6;
    k *= 0.52 + 0.48 * Math.min(1, Math.max(0, dry));
  } else if (SANDY[mat]) {
    const dry = (y + 0.3 + border * 0.25) / 1.3;
    k *= 0.7 + 0.3 * Math.min(1, Math.max(0, dry));
  }
  return k;
}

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
    const ci = sx + sz * N;
    const border = col.border[ci]!;
    const shade = groundShade(mat, wy0 + sy, border);
    // How much of the sky's light reaches this face (in a cave: less and less, then none).
    const sky = col.caves
      ? Math.round(255 * caveSky(col.caves, wx0 + sx, wy0 + sy, wz0 + sz))
      : 255;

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
      // What the player laid keeps its own colour; the land takes its biome's.
      const rgb =
        placed !== 0
          ? PALETTE_RGB[mat]!
          : groundColour(
              mat,
              col.biome[ci]!,
              border,
              col.track[ci]!,
              ny > 70,
              wy0 + sy,
              col.crag[ci],
            );

      const jit =
        (1 +
          ((hash32(seed, ex, ey, ez, axis * 2 + t, HASH_TAG.face) / 4294967296) * 2 - 1) *
            FACE_JITTER) *
        shade;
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
        C[out * 4 + 3] = sky;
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
