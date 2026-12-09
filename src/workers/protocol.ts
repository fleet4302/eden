import type { PaddedEdit } from '../world/edits';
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

export type WorkerRequest = ColumnRequest | ProbeRequest | SitesRequest;

export interface ChunkMeshData {
  cy: number;
  positions: Float32Array;
  normals: Int8Array;
  colors: Uint8Array;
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
  /** Worker-side time for the whole column job (ms). */
  ms: number;
}

export interface ProbeResponse {
  type: 'probe';
  id: number;
  heights: Float64Array;
}

export interface SitesResponse {
  type: 'sites';
  id: number;
  sites: PlaceholderSites;
}

export type WorkerResponse = ColumnResponse | ProbeResponse | SitesResponse;
