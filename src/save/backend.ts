import { CONFIG } from '../data/config';
import type { ChunkEdit } from '../world/edits';

export const SAVE_VERSION = 1;

/** Everything about a world that is not terrain. */
export interface SaveMeta {
  v: number;
  player: { x: number; y: number; z: number; yaw: number; pitch: number };
  /** Units held per terrain material id. */
  stock: number[];
  /** Material id selected for filling. */
  selected: number;
  /** Time of day 0..1. */
  time: number;
}

/** Where saves live. One world per seed (user, M3). */
export interface SaveBackend {
  loadMeta(seed: number): Promise<SaveMeta | null>;
  loadChunks(seed: number): Promise<ChunkEdit[]>;
  /** Write the given chunks and the meta in one go. */
  save(seed: number, meta: SaveMeta, chunks: ChunkEdit[]): Promise<void>;
  wipe(seed: number): Promise<void>;
}

function copyChunk(c: ChunkEdit): ChunkEdit {
  return { cx: c.cx, cy: c.cy, cz: c.cz, dens: c.dens.slice(), mat: c.mat.slice() };
}

/** In-memory backend: tests, and the fallback when the browser blocks storage. */
export class MemoryBackend implements SaveBackend {
  private metas = new Map<number, SaveMeta>();
  private chunks = new Map<string, ChunkEdit>();

  loadMeta(seed: number): Promise<SaveMeta | null> {
    const m = this.metas.get(seed);
    return Promise.resolve(m ? structuredClone(m) : null);
  }
  loadChunks(seed: number): Promise<ChunkEdit[]> {
    const out: ChunkEdit[] = [];
    for (const [k, c] of this.chunks) if (k.startsWith(`${seed}|`)) out.push(copyChunk(c));
    return Promise.resolve(out);
  }
  save(seed: number, meta: SaveMeta, chunks: ChunkEdit[]): Promise<void> {
    this.metas.set(seed, structuredClone(meta));
    for (const c of chunks) this.chunks.set(`${seed}|${c.cx},${c.cy},${c.cz}`, copyChunk(c));
    return Promise.resolve();
  }
  wipe(seed: number): Promise<void> {
    this.metas.delete(seed);
    for (const k of [...this.chunks.keys()]) if (k.startsWith(`${seed}|`)) this.chunks.delete(k);
    return Promise.resolve();
  }
}

const DB_NAME = `eden-save-w${CONFIG.worldVersion}`;
const META = 'meta';
const CHUNKS = 'chunks';

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('save transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('save transaction aborted'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('save request failed'));
  });
}

/** IndexedDB backend (03 §9). Chunk keys are "seed|cx,cy,cz" so one range covers a world. */
export class IdbBackend implements SaveBackend {
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
        if (!db.objectStoreNames.contains(CHUNKS)) db.createObjectStore(CHUNKS);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('could not open save database'));
    });
    return this.db;
  }

  private static range(seed: number): IDBKeyRange {
    return IDBKeyRange.bound(`${seed}|`, `${seed}|￿`);
  }

  async loadMeta(seed: number): Promise<SaveMeta | null> {
    const db = await this.open();
    const v = await request(
      db.transaction(META).objectStore(META).get(seed) as IDBRequest<SaveMeta | undefined>,
    );
    return v ?? null;
  }

  async loadChunks(seed: number): Promise<ChunkEdit[]> {
    const db = await this.open();
    return request(
      db.transaction(CHUNKS).objectStore(CHUNKS).getAll(IdbBackend.range(seed)) as IDBRequest<
        ChunkEdit[]
      >,
    );
  }

  async save(seed: number, meta: SaveMeta, chunks: ChunkEdit[]): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([META, CHUNKS], 'readwrite');
    tx.objectStore(META).put(meta, seed);
    const store = tx.objectStore(CHUNKS);
    for (const c of chunks) store.put(c, `${seed}|${c.cx},${c.cy},${c.cz}`);
    await done(tx);
  }

  async wipe(seed: number): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([META, CHUNKS], 'readwrite');
    tx.objectStore(META).delete(seed);
    tx.objectStore(CHUNKS).delete(IdbBackend.range(seed));
    await done(tx);
  }
}

export function defaultBackend(): SaveBackend {
  try {
    if (typeof indexedDB !== 'undefined') return new IdbBackend();
  } catch {
    // storage blocked
  }
  return new MemoryBackend();
}
