/// <reference lib="webworker" />
import { buildChunkMesh, createMeshScratch } from '../meshing/chunkMesh';
import { buildWaterMesh } from '../meshing/waterMesh';
import { CHUNK_SIZE, CY_MAX, CY_MIN, PAD_LO, SAMPLES } from '../world/coords';
import { WorldGen } from '../world/density';
import { placeProps } from '../world/props';
import { findPlaceholderSites } from '../world/structures/sites';
import type { ChunkMeshData, WorkerRequest, WorkerResponse } from './protocol';

/** Metres between shore-map samples (must match render/shoreMap.ts SHORE_CELL). */
const SHORE_STEP = 4;

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const scratch = createMeshScratch();
let gen: WorldGen | null = null;

function getGen(seed: number): WorldGen {
  if (!gen || gen.seed !== seed) gen = new WorldGen(seed);
  return gen;
}

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  const g = getGen(msg.seed);
  if (msg.type === 'probe') {
    const heights = new Float64Array(msg.points.length / 2);
    const wet = new Uint8Array(heights.length);
    for (let i = 0; i < heights.length; i++) {
      const c = g.sampleClimate(msg.points[i * 2]!, msg.points[i * 2 + 1]!);
      heights[i] = c.height;
      wet[i] = c.water > c.height ? 1 : 0;
    }
    const res: WorkerResponse = { type: 'probe', id: msg.id, heights, wet };
    ctx.postMessage(res, [heights.buffer]);
    return;
  }
  if (msg.type === 'far') {
    const heights = new Float32Array(msg.n * msg.n);
    const step = msg.size / (msg.n - 1);
    let maxHeight = -Infinity;
    for (let j = 0; j < msg.n; j++)
      for (let i = 0; i < msg.n; i++) {
        const h = g.height(msg.tx * msg.size + i * step, msg.tz * msg.size + j * step);
        heights[i + j * msg.n] = h;
        if (h > maxHeight) maxHeight = h;
      }
    const res: WorkerResponse = {
      type: 'far',
      id: msg.id,
      tx: msg.tx,
      tz: msg.tz,
      heights,
      maxHeight,
    };
    ctx.postMessage(res, [heights.buffer]);
    return;
  }
  if (msg.type === 'sites') {
    const res: WorkerResponse = { type: 'sites', id: msg.id, sites: findPlaceholderSites(g) };
    ctx.postMessage(res);
    return;
  }
  const t0 = performance.now();
  const col = g.sampleColumn(msg.cx, msg.cz);
  const chunks: ChunkMeshData[] = [];
  const transfer: ArrayBuffer[] = [];
  for (let cy = CY_MIN; cy <= CY_MAX; cy++) {
    if (msg.cys && !msg.cys.includes(cy)) continue;
    const m = buildChunkMesh(
      g,
      col,
      cy,
      scratch,
      msg.edits?.find((e) => e.cy === cy),
    );
    if (!m) continue;
    chunks.push(m);
    transfer.push(
      m.positions.buffer as ArrayBuffer,
      m.normals.buffer as ArrayBuffer,
      m.colors.buffer as ArrayBuffer,
    );
  }
  let shore: Float32Array | undefined;
  if (!msg.cys) {
    // 8×8 coarse heights at the centre of each 4 m cell, for the water's shore map.
    const n = CHUNK_SIZE / SHORE_STEP;
    shore = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++)
        shore[i + j * n] =
          col.height[PAD_LO + i * SHORE_STEP + 2 + (PAD_LO + j * SHORE_STEP + 2) * SAMPLES]!;
    transfer.push(shore.buffer as ArrayBuffer);
  }
  const water = msg.cys ? null : buildWaterMesh(col);
  if (water) transfer.push(water.positions.buffer as ArrayBuffer, water.flow.buffer as ArrayBuffer);
  const props = msg.cys ? null : placeProps(msg.seed, col);
  if (props) transfer.push(props.props.buffer as ArrayBuffer, props.grass.buffer as ArrayBuffer);
  const res: WorkerResponse = {
    type: 'column',
    id: msg.id,
    cx: msg.cx,
    cz: msg.cz,
    chunks,
    ...(shore ? { shore } : {}),
    ...(water ? { water } : {}),
    ...(props ? { props } : {}),
    ms: performance.now() - t0,
  };
  ctx.postMessage(res, transfer);
};
