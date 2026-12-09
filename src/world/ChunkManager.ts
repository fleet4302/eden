import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  Sphere,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { WorkerPool } from '../workers/pool';
import type { ChunkMeshData, ColumnResponse, WaterMeshData } from '../workers/protocol';
import { CHUNK_SIZE, columnKey, worldToChunk } from './coords';
import type { EditStore, PaddedEdit } from './edits';
import type { ColumnProps } from './props';

interface Column {
  cx: number;
  cz: number;
  state: 'queued' | 'pending' | 'ready';
  /** Chunk meshes by vertical index cy. */
  meshes: Map<number, Mesh>;
  /** Vertical chunks whose mesh is out of date because of a terrain edit. */
  dirty: Set<number>;
  /** Surface of this column's rivers and lakes, if it has any. */
  water: Mesh | null;
  /** An edit remesh job is in flight for this column. */
  remeshing: boolean;
}

export interface ChunkStats {
  columns: number;
  meshes: number;
  queued: number;
  inFlight: number;
  uploadQueue: number;
  triangles: number;
  jobMsAvg: number;
  jobMsMax: number;
  jobsDone: number;
}

/** Columns kept this many chunks beyond the load radius before disposal (hysteresis). */
const UNLOAD_MARGIN = 2;
/**
 * Main-thread budget for turning worker results into meshes each frame. Building a geometry
 * from transferred buffers is cheap, so the limit is time, with a hard cap as a safety net.
 */
const MAX_UPLOADS_PER_FRAME = 24;
const UPLOAD_BUDGET_MS = 2.5;

/**
 * Streams terrain around the camera. One worker job per chunk COLUMN (the worker computes the
 * 2D climate fields once and meshes every vertical chunk that contains surface). The main thread
 * only builds BufferGeometries from transferred buffers, time-sliced.
 */
export class ChunkManager {
  private columns = new Map<string, Column>();
  private queue: Column[] = [];
  private uploads: ColumnResponse[] = [];
  private centre = { cx: NaN, cz: NaN };
  private dirty = true;
  private lastSort = 0;
  private jobMs: number[] = [];
  private jobMsMax = 0;
  private jobsDone = 0;
  private triangles = 0;
  private disposed = false;
  private remeshJobs = 0;
  /** Columns whose worker-built water sheet is replaced by simulated water. */
  private hiddenWater = new Set<string>();
  /** Counts finished edit remeshes. */
  editVersion = 0;

  constructor(
    private readonly parent: Object3D,
    private readonly pool: WorkerPool,
    private readonly material: Material,
    private readonly seed: number,
    private radius: number,
    /** Receives each loaded column's coarse heights (for the water's shore map). */
    private readonly onShore?: (cx: number, cz: number, heights: Float32Array) => void,
    /** Player terrain edits, applied on top of the generated world when meshing. */
    private readonly edits?: EditStore,
    /** Where inland water surfaces go and what they are drawn with. */
    private readonly water?: { parent: Object3D; material: Material },
    /** Told when a column's plants and rocks arrive, and when the column is unloaded. */
    private readonly props?: {
      add(cx: number, cz: number, data: ColumnProps): void;
      remove(cx: number, cz: number): void;
    },
  ) {}

  setRadius(r: number): void {
    if (r === this.radius) return;
    this.radius = r;
    this.dirty = true;
  }

  getRadius(): number {
    return this.radius;
  }

  /** Call every frame with the camera position and (normalised) view direction. */
  update(pos: Vector3, forward: Vector3, now = performance.now()): void {
    const cx = worldToChunk(pos.x);
    const cz = worldToChunk(pos.z);
    if (cx !== this.centre.cx || cz !== this.centre.cz || this.dirty) {
      this.centre = { cx, cz };
      this.dirty = false;
      this.refreshWanted(cx, cz);
      this.sortQueue(pos, forward);
      this.lastSort = now;
    } else if (this.queue.length > 0 && now - this.lastSort > 250) {
      this.sortQueue(pos, forward);
      this.lastSort = now;
    }
    this.dispatch();
    this.processUploads();
  }

  private refreshWanted(ccx: number, ccz: number): void {
    const r = this.radius;
    const r2 = (r + 0.5) * (r + 0.5);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r2) continue;
        const key = columnKey(ccx + dx, ccz + dz);
        if (this.columns.has(key)) continue;
        const col: Column = {
          cx: ccx + dx,
          cz: ccz + dz,
          state: 'queued',
          meshes: new Map(),
          dirty: new Set(),
          water: null,
          remeshing: false,
        };
        this.columns.set(key, col);
        this.queue.push(col);
      }
    }
    const u = r + UNLOAD_MARGIN + 0.5;
    const u2 = u * u;
    for (const [key, col] of this.columns) {
      const dx = col.cx - ccx;
      const dz = col.cz - ccz;
      if (dx * dx + dz * dz <= u2) continue;
      this.disposeColumn(col);
      this.columns.delete(key);
    }
    this.queue = this.queue.filter((c) => this.columns.get(columnKey(c.cx, c.cz)) === c);
  }

  /** Nearest first, with a bonus for columns in front of the camera. Best job ends up last. */
  private sortQueue(pos: Vector3, forward: Vector3): void {
    const px = pos.x / CHUNK_SIZE - 0.5;
    const pz = pos.z / CHUNK_SIZE - 0.5;
    const flen = Math.hypot(forward.x, forward.z) || 1;
    const fx = forward.x / flen;
    const fz = forward.z / flen;
    const score = (c: Column) => {
      const dx = c.cx - px;
      const dz = c.cz - pz;
      const d = Math.hypot(dx, dz);
      const dot = d > 0 ? (dx * fx + dz * fz) / d : 1;
      return d * (1.35 - 0.35 * dot);
    };
    this.queue.sort((a, b) => score(b) - score(a));
  }

  private dispatch(): void {
    const max = this.pool.size * 2;
    while (this.queue.length > 0 && this.pool.inFlight < max) {
      const col = this.queue.pop()!;
      col.state = 'pending';
      // Edits made before the job starts are baked in; later ones mark the column dirty.
      col.dirty.clear();
      const edits = this.edits?.columnEdits(col.cx, col.cz) ?? [];
      void this.pool
        .run(
          {
            type: 'column',
            seed: this.seed,
            cx: col.cx,
            cz: col.cz,
            ...(edits.length ? { edits } : {}),
          },
          editBuffers(edits),
        )
        .then((res) => {
          if (this.disposed) return;
          if (res.type === 'column') this.uploads.push(res);
          // Refill the workers straight away so streaming speed does not depend on frame rate.
          this.dispatch();
        });
    }
  }

  private processUploads(): void {
    const start = performance.now();
    let n = 0;
    while (this.uploads.length > 0 && n < MAX_UPLOADS_PER_FRAME) {
      const res = this.uploads.shift()!;
      this.jobsDone++;
      this.jobMs.push(res.ms);
      if (this.jobMs.length > 120) this.jobMs.shift();
      if (res.ms > this.jobMsMax) this.jobMsMax = res.ms;
      const col = this.columns.get(columnKey(res.cx, res.cz));
      // Dropped while in flight (camera moved on): nothing to dispose, buffers are just GC'd.
      if (!col || col.state !== 'pending') continue;
      for (const data of res.chunks) col.meshes.set(data.cy, this.buildMesh(res.cx, res.cz, data));
      if (res.shore) this.onShore?.(res.cx, res.cz, res.shore);
      if (res.water && this.water) col.water = this.buildWater(res.cx, res.cz, res.water);
      if (res.props) this.props?.add(res.cx, res.cz, res.props);
      col.state = 'ready';
      // Edited while the job was in flight: bring it up to date straight away.
      this.startRemesh(col);
      n++;
      if (performance.now() - start > UPLOAD_BUDGET_MS) break;
    }
  }

  private buildMesh(cx: number, cz: number, d: ChunkMeshData): Mesh {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(d.positions, 3));
    geo.setAttribute('normal', new BufferAttribute(d.normals, 4, true));
    geo.setAttribute('color', new BufferAttribute(d.colors, 4, true));
    // Bounds come from the worker so the main thread never scans vertices.
    const half = CHUNK_SIZE / 2;
    const midY = (d.minY + d.maxY) / 2;
    const hy = (d.maxY - d.minY) / 2;
    geo.boundingSphere = new Sphere(
      new Vector3(half, midY, half),
      Math.hypot(half + 1.5, hy, half + 1.5),
    );
    const mesh = new Mesh(geo, this.material);
    mesh.position.set(cx * CHUNK_SIZE, d.cy * CHUNK_SIZE, cz * CHUNK_SIZE);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.name = `chunk ${cx},${d.cy},${cz}`;
    this.parent.add(mesh);
    this.triangles += d.vertexCount / 3;
    return mesh;
  }

  private disposeMesh(mesh: Mesh): void {
    this.parent.remove(mesh);
    this.triangles -= (mesh.geometry.getAttribute('position').count ?? 0) / 3;
    mesh.geometry.dispose();
  }

  private buildWater(cx: number, cz: number, d: WaterMeshData): Mesh {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(d.positions, 3));
    geo.setAttribute('flow', new BufferAttribute(d.flow, 2));
    const half = CHUNK_SIZE / 2;
    geo.boundingSphere = new Sphere(
      new Vector3(half, (d.minY + d.maxY) / 2, half),
      Math.hypot(half, (d.maxY - d.minY) / 2, half),
    );
    const mesh = new Mesh(geo, this.water!.material);
    mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = 11;
    mesh.name = `water ${cx},${cz}`;
    mesh.visible = !this.hiddenWater.has(columnKey(cx, cz));
    this.water!.parent.add(mesh);
    return mesh;
  }

  private disposeColumn(col: Column): void {
    for (const mesh of col.meshes.values()) this.disposeMesh(mesh);
    col.meshes.clear();
    this.props?.remove(col.cx, col.cz);
    if (col.water) {
      this.water?.parent.remove(col.water);
      col.water.geometry.dispose();
      col.water = null;
    }
  }

  /**
   * Rebuild chunk meshes after a terrain edit. `keys` are chunk keys ("cx,cy,cz"). Columns that
   * are not loaded yet pick the edits up when they load. The old mesh stays (for drawing and
   * collision) until its replacement arrives.
   */
  remesh(keys: Iterable<string>): void {
    for (const key of keys) {
      const [cx, cy, cz] = key.split(',').map(Number) as [number, number, number];
      const col = this.columns.get(columnKey(cx, cz));
      if (!col) continue;
      col.dirty.add(cy);
      this.startRemesh(col);
    }
  }

  private startRemesh(col: Column): void {
    if (!this.edits || col.state !== 'ready' || col.remeshing || col.dirty.size === 0) return;
    const cys = [...col.dirty];
    col.dirty.clear();
    col.remeshing = true;
    const edits = this.edits.columnEdits(col.cx, col.cz, cys);
    this.remeshJobs++;
    void this.pool
      .run(
        { type: 'column', seed: this.seed, cx: col.cx, cz: col.cz, cys, edits },
        editBuffers(edits),
      )
      .then((res) => {
        this.remeshJobs--;
        col.remeshing = false;
        if (this.disposed || res.type !== 'column') return;
        // Column unloaded (or reloaded) while the job ran: drop the result.
        if (this.columns.get(columnKey(col.cx, col.cz)) !== col || col.state !== 'ready') return;
        for (const cy of cys) {
          const old = col.meshes.get(cy);
          if (old) this.disposeMesh(old);
          col.meshes.delete(cy);
        }
        for (const data of res.chunks)
          col.meshes.set(data.cy, this.buildMesh(col.cx, col.cz, data));
        this.editVersion++;
        this.startRemesh(col);
      });
  }

  /** Hide (or show again) the worker-built river and lake sheet of a column. */
  setStaticWaterHidden(cx: number, cz: number, hidden: boolean): void {
    const key = columnKey(cx, cz);
    if (hidden) this.hiddenWater.add(key);
    else this.hiddenWater.delete(key);
    const mesh = this.columns.get(key)?.water;
    if (mesh) mesh.visible = !hidden;
  }

  /** True when no edit remesh is waiting or running (used by tests and saves). */
  editsSettled(): boolean {
    if (this.remeshJobs > 0) return false;
    for (const col of this.columns.values())
      if (col.dirty.size > 0 && col.state === 'ready') return false;
    return true;
  }

  /** Is the column containing world x,z loaded? The player waits for this before moving. */
  columnReady(x: number, z: number): boolean {
    return this.columns.get(columnKey(worldToChunk(x), worldToChunk(z)))?.state === 'ready';
  }

  /** Triangles of one loaded chunk mesh (chunk-local positions), for collision. */
  chunkTriangles(
    cx: number,
    cy: number,
    cz: number,
  ): { positions: Float32Array; vertexCount: number } | null {
    const mesh = this.columns.get(columnKey(cx, cz))?.meshes.get(cy);
    if (!mesh) return null;
    const attr = mesh.geometry.getAttribute('position');
    return { positions: attr.array as Float32Array, vertexCount: attr.count };
  }

  /** How many columns within `fraction` of the load radius are not ready yet. */
  missingNear(fraction: number): number {
    const r = this.radius * fraction;
    let missing = 0;
    for (const col of this.columns.values()) {
      if (col.state === 'ready') continue;
      const dx = col.cx - this.centre.cx;
      const dz = col.cz - this.centre.cz;
      if (dx * dx + dz * dz <= r * r) missing++;
    }
    return missing;
  }

  /** True when everything wanted is loaded and uploaded (used by shots). */
  isSettled(): boolean {
    return this.queue.length === 0 && this.pool.inFlight === 0 && this.uploads.length === 0;
  }

  forEachMesh(fn: (m: Mesh) => void): void {
    for (const col of this.columns.values()) for (const m of col.meshes.values()) fn(m);
  }

  stats(): ChunkStats {
    let meshes = 0;
    for (const c of this.columns.values()) meshes += c.meshes.size;
    const avg = this.jobMs.length ? this.jobMs.reduce((a, b) => a + b, 0) / this.jobMs.length : 0;
    return {
      columns: this.columns.size,
      meshes,
      queued: this.queue.length,
      inFlight: this.pool.inFlight,
      uploadQueue: this.uploads.length,
      triangles: this.triangles,
      jobMsAvg: avg,
      jobMsMax: this.jobMsMax,
      jobsDone: this.jobsDone,
    };
  }

  dispose(): void {
    this.disposed = true;
    for (const col of this.columns.values()) this.disposeColumn(col);
    this.columns.clear();
    this.queue = [];
    this.uploads = [];
  }
}

function editBuffers(edits: PaddedEdit[]): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const e of edits) out.push(e.dens.buffer as ArrayBuffer, e.mat.buffer as ArrayBuffer);
  return out;
}
