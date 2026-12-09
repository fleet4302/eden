/** World ↔ chunk ↔ voxel math. The ONE source of truth for these constants (03 §3). */

export const CHUNK_SIZE = 32;
/** Vertical chunk range: cy ∈ [CY_MIN, CY_MAX] → y from -64 m to +192 m. */
export const CY_MIN = -2;
export const CY_MAX = 5;
export const WORLD_Y_MIN = CY_MIN * CHUNK_SIZE;
export const WORLD_Y_MAX = (CY_MAX + 1) * CHUNK_SIZE;
export const SEA_LEVEL = 0;

/** Density samples per axis for one chunk: indices -1 … 32 (1 low pad, 1 high pad). */
export const PAD_LO = 1;
export const SAMPLES = CHUNK_SIZE + 2;

export function worldToChunk(v: number): number {
  return Math.floor(v / CHUNK_SIZE);
}

export function chunkOrigin(c: number): number {
  return c * CHUNK_SIZE;
}

export function columnKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function chunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}
