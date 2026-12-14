import { describe, expect, it } from 'vitest';
import { TerrainMat } from '../data/terrain';
import { EditStore, type BaseWorld } from '../world/edits';
import { MemoryBackend, SAVE_VERSION, type SaveMeta } from './backend';
import { AUTOSAVE_SECONDS, SaveManager } from './SaveManager';

const flat: BaseWorld = {
  density: (_x, y) => Math.max(-8, Math.min(8, y - 10)),
  material: () => TerrainMat.Sand,
};
const meta = (x = 1): SaveMeta => ({
  v: SAVE_VERSION,
  player: { x, y: 2, z: 3, yaw: 0.5, pitch: -0.1 },
  stock: [0, 0, 0, 0, 7],
  selected: TerrainMat.Sand,
  time: 0.4,
});

describe('SaveManager', () => {
  it('a new world loads as null with no edits', async () => {
    const edits = new EditStore();
    const m = new SaveManager(new MemoryBackend(), 1, edits, meta);
    expect(await m.load()).toBeNull();
    expect(edits.size).toBe(0);
  });

  it('edits and player survive a save and a fresh load, per seed', async () => {
    const backend = new MemoryBackend();
    const edits = new EditStore();
    for (let i = 0; i < 20; i++)
      edits.applyBrush(flat, { mode: 'dig', x: 31, y: 9, z: 4, radius: 1.5, amount: 0.5 });
    const m = new SaveManager(backend, 7, edits, () => meta(42));
    m.update(1 / 60);
    await m.save();
    expect(m.saves).toBe(1);
    expect(edits.unsaved.size).toBe(0);

    const again = new EditStore();
    const loaded = await new SaveManager(backend, 7, again, meta).load();
    expect(loaded?.player.x).toBe(42);
    expect(loaded?.stock[TerrainMat.Sand]).toBe(7);
    expect(again.size).toBe(edits.size);
    for (const [x, y, z] of [
      [31, 9, 4],
      [32, 9, 4],
      [30, 8, 5],
    ] as const)
      expect(again.get(x, y, z)).toBe(edits.get(x, y, z));

    const other = new EditStore();
    expect(await new SaveManager(backend, 8, other, meta).load()).toBeNull();
    expect(other.size).toBe(0);
  });

  it('autosaves after the interval and writes only changed chunks', async () => {
    const backend = new MemoryBackend();
    let writes = 0;
    const orig = backend.save.bind(backend);
    backend.save = (seed, me, chunks) => {
      writes += chunks.length;
      return orig(seed, me, chunks);
    };
    const edits = new EditStore();
    const m = new SaveManager(backend, 1, edits, meta);
    edits.set(1, 1, 1, 0.5);
    for (let t = 0; t < AUTOSAVE_SECONDS - 1; t++) m.update(1);
    expect(m.saves).toBe(0);
    m.update(1);
    await m.save();
    expect(m.saves).toBeGreaterThanOrEqual(1);
    expect(writes).toBe(1);
    m.update(1);
    await m.save();
    expect(writes).toBe(1);
  });

  it('a failed save keeps the chunks marked and retries', async () => {
    const backend = new MemoryBackend();
    const orig = backend.save.bind(backend);
    let fail = true;
    backend.save = (s, me, c) => (fail ? Promise.reject(new Error('disk full')) : orig(s, me, c));
    const edits = new EditStore();
    const m = new SaveManager(backend, 1, edits, meta);
    edits.set(1, 1, 1, 0.5);
    m.update(1);
    await m.save();
    expect(m.lastError).toBe('disk full');
    expect(edits.unsaved.size).toBe(1);
    fail = false;
    await m.save();
    expect(m.lastError).toBeNull();
    expect((await backend.loadChunks(1)).length).toBe(1);
  });

  it('a wiped world loads empty and is not written back', async () => {
    const backend = new MemoryBackend();
    const edits = new EditStore();
    const m = new SaveManager(backend, 1, edits, meta);
    edits.set(1, 1, 1, 0.5);
    m.update(1);
    await m.save();
    await m.wipe();
    edits.set(2, 2, 2, 0.5);
    await m.save();
    expect(await backend.loadMeta(1)).toBeNull();
    expect((await backend.loadChunks(1)).length).toBe(0);
  });

  it('ignores a save from another version or with broken numbers', async () => {
    const backend = new MemoryBackend();
    await backend.save(1, { ...meta(), v: 99 }, []);
    expect(await new SaveManager(backend, 1, new EditStore(), meta).load()).toBeNull();
    await backend.save(2, { ...meta(), player: { x: NaN, y: 0, z: 0, yaw: 0, pitch: 0 } }, []);
    expect(await new SaveManager(backend, 2, new EditStore(), meta).load()).toBeNull();
  });

  it('a world from before the land was reshaped starts fresh: its diggings are not laid over the new ground', async () => {
    const backend = new MemoryBackend();
    const edits = new EditStore();
    for (let i = 0; i < 20; i++)
      edits.applyBrush(flat, { mode: 'dig', x: 31, y: 9, z: 4, radius: 1.5, amount: 0.5 });
    // Saved the normal way, then aged: the same world as an older build left it.
    const old = new SaveManager(backend, 5, edits, meta);
    old.update(1 / 60);
    await old.save();
    expect((await backend.loadChunks(5)).length).toBeGreaterThan(0);
    await backend.save(5, { ...meta(), v: SAVE_VERSION - 1 }, []);
    const fresh = new EditStore();
    expect(await new SaveManager(backend, 5, fresh, meta).load()).toBeNull();
    expect(fresh.size).toBe(0);
    expect(await backend.loadMeta(5)).toBeNull();
    expect((await backend.loadChunks(5)).length).toBe(0);
  });
});
