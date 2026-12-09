import type { PaddedEdit } from '../world/edits';
import type { ColumnProps } from '../world/props';
import type { PlaceholderSites } from '../world/structures/sites';

/** Messages between the main thread and terrain workers. All big arrays are transferred. */

export interface ColumnRequest {
  type: 'column';
  id: number;
  seed: number;
  cx: number;
  cz: number;
  /** Mesh only these vertical chunks (used for edit remeshes from M3). Omit for all. */
  cys?: number[];
  /** Player edits overlapping this column's chunks (padded 34³ blocks), one per edited cy. */
  edits?: PaddedEdit[];
}

export interface ProbeRequest {
  type: 'probe';
  id: number;
  seed: number;
  /** x,z pairs. */
  points: Float64Array;
}

export interface SitesRequest {
  type: 'sites';
  id: number;
  seed: number;
}

/** Coarse heights of one far-view tile (distant silhouettes). */
export interface FarRequest {
  type: 'far';
  id: number;
  seed: number;
  /** Tile index; the tile spans [tx·size, (tx+1)·size]. */
  tx: number;
  tz: number;
  size: number;
  /** Samples per side (heights at the tile corners included). */
  n: number;
}

export type WorkerRequest = ColumnRequest | ProbeRequest | SitesRequest | FarRequest;

export interface ChunkMeshData {
  cy: number;
  positions: Float32Array;
  normals: Int8Array;
  colors: Uint8Array;
  vertexCount: number;
  minY: number;
  maxY: number;
}

/** Surface of the rivers and lakes in one column (non-indexed triangles, column-local x/z). */
export interface WaterMeshData {
  positions: Float32Array;
  /** Flow velocity (m/s), 2 floats per vertex. */
  flow: Float32Array;
  vertexCount: number;
  minY: number;
  maxY: number;
}

export interface ColumnResponse {
  type: 'column';
  id: number;
  cx: number;
  cz: number;
  chunks: ChunkMeshData[];
  /** Coarse terrain heights (8×8, 4 m cells) for the shore map; present on full-column jobs. */
  shore?: Float32Array;
  /** Inland water surface; present on full-column jobs that have any. */
  water?: WaterMeshData;
  /** Plants, rocks and grass; present on full-column jobs. */
  props?: ColumnProps;
  /** Worker-side time for the whole column job (ms). */
  ms: number;
}

export interface ProbeResponse {
  type: 'probe';
  id: number;
  heights: Float64Array;
  /** 1 where the point is under a river or lake, else 0. */
  wet: Uint8Array;
}

export interface SitesResponse {
  type: 'sites';
  id: number;
  sites: PlaceholderSites;
}

export interface FarResponse {
  type: 'far';
  id: number;
  tx: number;
  tz: number;
  /** n·n heights, index = i + n·j. */
  heights: Float32Array;
  maxHeight: number;
}

export type WorkerResponse = ColumnResponse | ProbeResponse | SitesResponse | FarResponse;
