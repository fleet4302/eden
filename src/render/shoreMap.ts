import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
} from 'three';
import { CHUNK_SIZE } from '../world/coords';

/** Metres per texel and texture size: 128 × 4 m = a 512 m window that wraps (toroidal). */
export const SHORE_CELL = 4;
export const SHORE_SIZE = 128;
/** Coarse terrain-height samples per chunk column edge (32 m / 4 m). */
export const SHORE_PER_COLUMN = CHUNK_SIZE / SHORE_CELL;

/**
 * Low-res terrain height map around the player (08 R3). The water vertex shader reads it to
 * calm waves near land; boats can use it later. Addressing is toroidal (world coordinate
 * modulo 512 m), so nothing is ever shifted or re-centred: each loaded column just writes its
 * 8×8 block. Texels from columns unloaded 512 m ago are overwritten as new ones arrive.
 */
export class ShoreMap {
  readonly texture: DataTexture;
  private readonly data: Uint16Array;
  private dirty = false;

  constructor() {
    this.data = new Uint16Array(SHORE_SIZE * SHORE_SIZE).fill(DataUtils.toHalfFloat(-40));
    this.texture = new DataTexture(this.data, SHORE_SIZE, SHORE_SIZE, RedFormat, HalfFloatType);
    this.texture.wrapS = this.texture.wrapT = RepeatWrapping;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** heights: SHORE_PER_COLUMN² samples, index = x + n·z, at the centre of each 4 m cell. */
  writeColumn(cx: number, cz: number, heights: Float32Array): void {
    const n = SHORE_PER_COLUMN;
    const mod = (v: number) => ((v % SHORE_SIZE) + SHORE_SIZE) % SHORE_SIZE;
    for (let j = 0; j < n; j++) {
      const row = mod(cz * n + j) * SHORE_SIZE;
      for (let i = 0; i < n; i++) {
        this.data[row + mod(cx * n + i)] = DataUtils.toHalfFloat(heights[i + j * n]!);
      }
    }
    this.dirty = true;
  }

  /** Upload at most once per frame. */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
