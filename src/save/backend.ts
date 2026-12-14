import type { BeastSave } from '../game/beasts';
import type { SmallLifeSave } from '../game/smallLife';
import type { Character } from '../character/character';
import type { SavedPet } from '../gameplay/Animals';
import { CONFIG } from '../data/config';
import type { SavedPiece } from '../building/BuildStore';
import type { SavedInventory } from '../gameplay/Inventory';
import type { ChunkEdit } from '../world/edits';
import type { SavedBody } from '../physics/PhysicsWorld';
import type { WaterChunk } from '../world/waterSim';

/**
 * Bumped whenever the generated world changes shape, because old edits and positions would no
 * longer fit the ground. 2: coast pass (2026-12-11; user: "Start fresh").
 */
export const SAVE_VERSION = 3;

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
  /** Loose physics objects (logs, crates). Absent in saves made before M4.3. */
  bodies?: SavedBody[];
  /** Buildings (M7): the building clock and every placed piece. */
  build?: { clock: number; pieces: SavedPiece[] };
  /** Pack and hotbar (M8). */
  inv?: SavedInventory;
  /** Campfires and crops (M13), and tamed animals. */
  home?: {
    fires: { x: number; y: number; z: number; lit: boolean }[];
    plots: { crop: string; x: number; y: number; z: number; grown: number }[];
  };
  pets?: SavedPet[];
  /** Trophies and rugs put up, traps set, guardians killed (animal pass). */
  beasts?: Partial<BeastSave>;
  life?: Partial<SmallLifeSave>;
  /** Who you are (character creation), and what the Drifter's map has already led to. */
  character?: Character;
  mapFound?: string[];
  /** Bicycles and where they stand (M15). */
  bikes?: { x: number; y: number; z: number; yaw: number }[];
  /** Boats and where they lie (M9). */
  boats?: { kind: string; x: number; z: number; yaw: number; hp: number }[];
  /** Days survived (M8.3). */
  day?: number;
  /** Body meters and corpse bags (M8.3). */
  vitals?: { health: number; food: number; water: number; warmth: number; wounds: number };
  bags?: {
    x: number;
    y: number;
    z: number;
    stacks: { item: string; n: number; uses?: number }[];
  }[];
  /** Plants and rocks already gathered (M8): rounded positions. */
  gathered?: string[];
  /** Recipes already looked at in the crafting list (the rest show as new). */
  recipesViewed?: string[];
}

/** Where saves live. One world per seed (user, M3). */
export interface SaveBackend {
  loadMeta(seed: number): Promise<SaveMeta | null>;
  loadChunks(seed: number): Promise<ChunkEdit[]>;
  /** Stored (disturbed) water cells. */
  loadWater(seed: number): Promise<WaterChunk[]>;
  /** Write the given terrain chunks, water chunks and the meta in one go. */
  save(seed: number, meta: SaveMeta, chunks: ChunkEdit[], water?: WaterChunk[]): Promise<void>;
  wipe(seed: number): Promise<void>;
}

function copyChunk(c: ChunkEdit): ChunkEdit {
  return { cx: c.cx, cy: c.cy, cz: c.cz, dens: c.dens.slice(), mat: c.mat.slice() };
}

function copyWater(c: WaterChunk): WaterChunk {
  return { cx: c.cx, cy: c.cy, cz: c.cz, amount: c.amount.slice() };
}

/** In-memory backend: tests, and the fallback when the browser blocks storage. */
export class MemoryBackend implements SaveBackend {
  private metas = new Map<number, SaveMeta>();
  private chunks = new Map<string, ChunkEdit>();
  private water = new Map<string, WaterChunk>();

  loadMeta(seed: number): Promise<SaveMeta | null> {
    const m = this.metas.get(seed);
    return Promise.resolve(m ? structuredClone(m) : null);
  }
  loadChunks(seed: number): Promise<ChunkEdit[]> {
    const out: ChunkEdit[] = [];
    for (const [k, c] of this.chunks) if (k.startsWith(`${seed}|`)) out.push(copyChunk(c));
    return Promise.resolve(out);
  }
  loadWater(seed: number): Promise<WaterChunk[]> {
    const out: WaterChunk[] = [];
    for (const [k, c] of this.water) if (k.startsWith(`${seed}|`)) out.push(copyWater(c));
    return Promise.resolve(out);
  }
  save(seed: number, meta: SaveMeta, chunks: ChunkEdit[], water: WaterChunk[] = []): Promise<void> {
    this.metas.set(seed, structuredClone(meta));
    for (const c of chunks) this.chunks.set(`${seed}|${c.cx},${c.cy},${c.cz}`, copyChunk(c));
    for (const c of water) this.water.set(`${seed}|${c.cx},${c.cy},${c.cz}`, copyWater(c));
    return Promise.resolve();
  }
  wipe(seed: number): Promise<void> {
    this.metas.delete(seed);
    for (const k of [...this.chunks.keys()]) if (k.startsWith(`${seed}|`)) this.chunks.delete(k);
    for (const k of [...this.water.keys()]) if (k.startsWith(`${seed}|`)) this.water.delete(k);
    return Promise.resolve();
  }
}

const DB_NAME = `eden-save-w${CONFIG.worldVersion}`;
const META = 'meta';
const CHUNKS = 'chunks';
const WATER = 'water';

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
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
        if (!db.objectStoreNames.contains(CHUNKS)) db.createObjectStore(CHUNKS);
        if (!db.objectStoreNames.contains(WATER)) db.createObjectStore(WATER);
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

  async loadWater(seed: number): Promise<WaterChunk[]> {
    const db = await this.open();
    return request(
      db.transaction(WATER).objectStore(WATER).getAll(IdbBackend.range(seed)) as IDBRequest<
        WaterChunk[]
      >,
    );
  }

  async save(
    seed: number,
    meta: SaveMeta,
    chunks: ChunkEdit[],
    water: WaterChunk[] = [],
  ): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([META, CHUNKS, WATER], 'readwrite');
    tx.objectStore(META).put(meta, seed);
    const store = tx.objectStore(CHUNKS);
    for (const c of chunks) store.put(c, `${seed}|${c.cx},${c.cy},${c.cz}`);
    const ws = tx.objectStore(WATER);
    for (const c of water)
      ws.put({ cx: c.cx, cy: c.cy, cz: c.cz, amount: c.amount }, `${seed}|${c.cx},${c.cy},${c.cz}`);
    await done(tx);
  }

  async wipe(seed: number): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([META, CHUNKS, WATER], 'readwrite');
    tx.objectStore(META).delete(seed);
    tx.objectStore(CHUNKS).delete(IdbBackend.range(seed));
    tx.objectStore(WATER).delete(IdbBackend.range(seed));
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
