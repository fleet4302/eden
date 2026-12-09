import { CHUNK_SIZE, PAD_LO, SAMPLES } from '../world/coords';
import type { ColumnData } from '../world/density';
import { NO_WATER } from '../world/rivers';
import type { WaterMeshData } from '../workers/protocol';

const N = SAMPLES;
/** Water this close to sea level is left to the sea itself. */
const SEA_EPS = 0.04;

/**
 * Surface mesh for the generated rivers and lakes of one column: one quad per metre wherever a
 * corner is wet. Dry corners take the level of their wet neighbours, so the sheet tucks under
 * the bank instead of ending in a visible edge. Returns null when the column has no inland water.
 */
export function buildWaterMesh(col: ColumnData): WaterMeshData | null {
  if (!col.hasWater) return null;
  const pos: number[] = [];
  const flow: number[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  const lv = [0, 0, 0, 0];
  const fx = [0, 0, 0, 0];
  const fz = [0, 0, 0, 0];
  // Corner order: (0,0) (1,0) (1,1) (0,1).
  const ox = [0, 1, 1, 0];
  const oz = [0, 0, 1, 1];
  const order = [0, 3, 1, 1, 3, 2];
  for (let k = 0; k < CHUNK_SIZE; k++)
    for (let i = 0; i < CHUNK_SIZE; i++) {
      let top = NO_WATER;
      let wet = 0;
      let sfx = 0;
      let sfz = 0;
      for (let c = 0; c < 4; c++) {
        const s = i + PAD_LO + ox[c]! + (k + PAD_LO + oz[c]!) * N;
        const w = col.water[s]!;
        lv[c] = w;
        fx[c] = col.flowX[s]!;
        fz[c] = col.flowZ[s]!;
        if (w === NO_WATER) continue;
        wet++;
        sfx += fx[c]!;
        sfz += fz[c]!;
        if (w > top) top = w;
      }
      if (wet === 0 || top <= SEA_EPS) continue;
      for (let c = 0; c < 4; c++)
        if (lv[c] === NO_WATER) {
          lv[c] = top;
          fx[c] = sfx / wet;
          fz[c] = sfz / wet;
        }
      for (const c of order) {
        const y = lv[c]!;
        pos.push(i + ox[c]!, y, k + oz[c]!);
        flow.push(fx[c]!, fz[c]!);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  if (pos.length === 0) return null;
  return {
    positions: new Float32Array(pos),
    flow: new Float32Array(flow),
    vertexCount: pos.length / 3,
    minY,
    maxY,
  };
}
