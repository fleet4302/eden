import { Biome } from '../data/terrain';
import { caveDepth, type CaveSite } from './caves';
import { coastFactor } from './coast';
import { CHUNK_SIZE, PAD_LO, SAMPLES, SEA_LEVEL, columnKey } from './coords';
import { WorldGen, type ColumnData } from './density';
import type { BaseWorld } from './edits';

/** Columns kept in memory; a brush touches at most four at once. */
const CACHE = 24;

/**
 * Reads the generated world sample by sample on the main thread (the brush needs to know what
 * it is digging). Whole columns are computed once and cached, so a held dig costs almost nothing
 * after the first touch.
 */
export class GeneratedWorld implements BaseWorld {
  private readonly gen: WorldGen;
  private readonly cache = new Map<string, ColumnData>();

  constructor(seed: number) {
    this.gen = new WorldGen(seed);
  }

  private column(cx: number, cz: number): ColumnData {
    const key = columnKey(cx, cz);
    let col = this.cache.get(key);
    if (col) {
      // Refresh recency.
      this.cache.delete(key);
    } else {
      col = this.gen.sampleColumn(cx, cz);
      if (this.cache.size >= CACHE) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
    }
    this.cache.set(key, col);
    return col;
  }

  density(x: number, y: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    return this.gen.columnDensity(
      col,
      x - cx * CHUNK_SIZE + PAD_LO,
      z - cz * CHUNK_SIZE + PAD_LO,
      y,
    );
  }

  /**
   * Water at a point: the surface height (sea level, or a river or lake above it) and how fast
   * it flows. Writes into `out`.
   */
  water(x: number, z: number, out: { level: number; flowX: number; flowZ: number }): void {
    const c = this.gen.sampleClimate(x, z);
    out.level = Math.max(SEA_LEVEL, c.water);
    out.flowX = c.flowX;
    out.flowZ = c.flowZ;
  }

  /** How much of the sea's mood reaches a point at height y (0..1, see world/coast.ts). */
  coastAt(x: number, y: number, z: number): number {
    return coastFactor(this.gen.sampleClimate(x, z).continentalness, y - SEA_LEVEL);
  }

  /** Generated ground height at a point (before any digging). */
  heightAt(x: number, z: number): number {
    return this.gen.height(x, z);
  }

  /** The caves that could reach within `r` of a point. */
  cavesNear(x: number, z: number, r: number): CaveSite[] {
    return this.gen.caves.near(x - r, z - r, x + r, z + r);
  }

  /** How far inside a cave a point is, in metres from its mouth; -1 if it is not in one. */
  caveDepthAt(x: number, y: number, z: number): number {
    let best = -1;
    for (const c of this.gen.caves.near(x - 1, z - 1, x + 1, z + 1)) {
      if (y < c.minY - 1 || y > c.maxY + 1) continue;
      best = Math.max(best, caveDepth(c.segs, x, y, z));
    }
    return best;
  }

  /** Biome id at a point (data/terrain.ts Biome). */
  biomeAt(x: number, z: number): number {
    return this.gen.biomeAt(x, z);
  }

  /** How deep in the blight a point is: 0 outside it, a little at its edge, 1 at its heart. */
  blightAt(x: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    const c =
      Math.floor(x) -
      cx * CHUNK_SIZE +
      PAD_LO +
      (Math.floor(z) - cz * CHUNK_SIZE + PAD_LO) * SAMPLES;
    return col.biome[c] === Biome.Blight ? Math.max(0.03, col.crag[c]!) : 0;
  }

  /** Generated current (m/s) at a whole-metre point; zero outside rivers. Cheap (cached). */
  flowAt(x: number, z: number, out: { flowX: number; flowZ: number }): void {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    const c = x - cx * CHUNK_SIZE + PAD_LO + (z - cz * CHUNK_SIZE + PAD_LO) * SAMPLES;
    out.flowX = col.flowX[c]!;
    out.flowZ = col.flowZ[c]!;
  }

  /** Generated river or lake surface at a whole-metre point, or -Infinity where there is none. */
  waterLevel(x: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    const w = col.water[x - cx * CHUNK_SIZE + PAD_LO + (z - cz * CHUNK_SIZE + PAD_LO) * SAMPLES]!;
    return w > SEA_LEVEL ? w : -Infinity;
  }

  /** Is the generated inland water at a whole-metre point a flowing river (endless)? */
  waterEndless(x: number, z: number): boolean {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    const c = x - cx * CHUNK_SIZE + PAD_LO + (z - cz * CHUNK_SIZE + PAD_LO) * SAMPLES;
    return col.endless[c] === 1;
  }

  material(x: number, y: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const col = this.column(cx, cz);
    const i = x - cx * CHUNK_SIZE + PAD_LO;
    const k = z - cz * CHUNK_SIZE + PAD_LO;
    return this.gen.material(col, i + k * SAMPLES, y);
  }
}
