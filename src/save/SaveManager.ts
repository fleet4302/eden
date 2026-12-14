import type { EditStore } from '../world/edits';
import type { WaterSim } from '../world/waterSim';
import { SAVE_VERSION, type SaveBackend, type SaveMeta } from './backend';

/** Seconds between autosaves (user, M3). */
export const AUTOSAVE_SECONDS = 30;

function validMeta(m: SaveMeta | null): m is SaveMeta {
  if (!m || m.v !== SAVE_VERSION) return false;
  const p = m.player as Partial<SaveMeta['player']> | undefined;
  if (!p) return false;
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch'] as const)
    if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) return false;
  return Array.isArray(m.stock) && typeof m.selected === 'number' && typeof m.time === 'number';
}

/**
 * Loads a world's edits and player at start, and writes back only what changed: every
 * AUTOSAVE_SECONDS, and when the page is hidden or closed.
 */
export class SaveManager {
  private timer = 0;
  private busy: Promise<void> | null = null;
  private metaDirty = false;
  /** Number of completed saves (tests and the perf row read this). */
  saves = 0;
  lastError: string | null = null;
  /** Set after a wipe so nothing is written back before the reload. */
  frozen = false;

  constructor(
    private readonly backend: SaveBackend,
    private readonly seed: number,
    private readonly edits: EditStore,
    /** Snapshot of the non-terrain state, taken at save time. */
    private readonly snapshot: () => SaveMeta,
    /** Disturbed water, saved alongside the terrain. */
    private readonly water?: WaterSim,
  ) {}

  /** Load edits into the store; returns the saved meta or null for a new world. */
  async load(): Promise<SaveMeta | null> {
    try {
      const [meta, chunks, water] = await Promise.all([
        this.backend.loadMeta(this.seed),
        this.backend.loadChunks(this.seed),
        this.backend.loadWater(this.seed),
      ]);
      if (meta && meta.v !== SAVE_VERSION) {
        // A world from before the land was reshaped: its diggings no longer fit. Start it fresh.
        await this.backend.wipe(this.seed);
        return null;
      }
      for (const c of chunks) this.edits.load(c);
      if (this.water) for (const c of water) this.water.load(c);
      return validMeta(meta) ? meta : null;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return null;
    }
  }

  /** Call once per fixed step. */
  update(dt: number): void {
    this.metaDirty = true;
    this.timer += dt;
    if (this.timer >= AUTOSAVE_SECONDS) {
      this.timer = 0;
      void this.save();
    }
  }

  /** Write everything that changed. Safe to call at any time; overlapping calls queue up. */
  save(): Promise<void> {
    if (this.frozen) return Promise.resolve();
    const run = async () => {
      if (this.frozen) return;
      if (this.edits.unsaved.size === 0 && !this.metaDirty && !this.water?.unsaved.size) return;
      const keys = [...this.edits.unsaved];
      this.edits.unsaved.clear();
      this.metaDirty = false;
      const chunks = keys.flatMap((k) => {
        const c = this.edits.chunks.get(k);
        return c ? [c] : [];
      });
      const wkeys = this.water ? [...this.water.unsaved] : [];
      this.water?.unsaved.clear();
      const wchunks = wkeys.flatMap((k) => {
        const c = this.water?.chunks.get(k);
        return c ? [c] : [];
      });
      try {
        await this.backend.save(this.seed, this.snapshot(), chunks, wchunks);
        this.saves++;
        this.lastError = null;
      } catch (err) {
        // Keep the chunks marked so the next save retries them.
        for (const k of keys) this.edits.unsaved.add(k);
        for (const k of wkeys) this.water?.unsaved.add(k);
        this.lastError = err instanceof Error ? err.message : String(err);
      }
    };
    this.busy = (this.busy ?? Promise.resolve()).then(run);
    return this.busy;
  }

  /** Delete this world's save. The caller reloads the page afterwards. */
  async wipe(): Promise<void> {
    this.frozen = true;
    await this.busy;
    await this.backend.wipe(this.seed);
  }
}
