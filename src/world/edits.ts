import { CHUNK_SIZE, CY_MAX, CY_MIN, PAD_LO, SAMPLES, WORLD_Y_MIN, chunkKey } from './coords';

/**
 * Player terrain edits (M3). The generated world is never stored: an edit keeps only the
 * density samples the player changed, per chunk, on top of the seed. NaN = "use the generator".
 */

const S = CHUNK_SIZE;
const S3 = S * S * S;
const N = SAMPLES;
const N3 = N * N * N;

/** Density values are clamped to ±this, same as the generator (density.ts DENSITY_CLAMP). */
const CLAMP = 8;
/** Samples at or below this height can never be dug: the unbreakable floor (user, M3). */
export const EDIT_FLOOR_Y = WORLD_Y_MIN + 2;
/** Samples above this can never be filled (top of the highest chunk, minus padding). */
export const EDIT_CEIL_Y = (CY_MAX + 1) * S - 2;
/** A brush never pushes density further than this past the surface, which keeps slopes gentle. */
const BRUSH_DEPTH = 1.5;

export interface ChunkEdit {
  cx: number;
  cy: number;
  cz: number;
  /** 32³ densities, index = x + 32·(y + 32·z). NaN where the player has not changed anything. */
  dens: Float32Array;
  /** 32³ material ids placed by the player, 0 = the generator's material. */
  mat: Uint8Array;
}

/** One chunk's edits with its 1-sample padding (34³, same layout as the mesher's density). */
export interface PaddedEdit {
  cy: number;
  dens: Float32Array;
  mat: Uint8Array;
}

/** The generated world, as the brush needs to read it. */
export interface BaseWorld {
  density(x: number, y: number, z: number): number;
  material(x: number, y: number, z: number): number;
}

export interface BrushOptions {
  mode: 'dig' | 'fill';
  /** Brush centre (world metres). */
  x: number;
  y: number;
  z: number;
  radius: number;
  /** How far the surface may move this call (metres). */
  amount: number;
  /** Fill only: material id to place and how many units (1 unit = 1 m³ sample) may be spent. */
  material?: number;
  budget?: number;
  /**
   * Fill only: metres of clearance to keep at a sample (positive = must stay open). Used to
   * stop the player burying themselves.
   */
  keepClear?: (x: number, y: number, z: number) => number;
}

export interface BrushResult {
  /** Units gained per material id (dig). */
  dug: Map<number, number>;
  /** Units spent (fill). */
  spent: number;
  /** Keys of chunks whose mesh must be rebuilt. */
  touched: Set<string>;
}

function mod(v: number): number {
  return ((v % S) + S) % S;
}

export class EditStore {
  readonly chunks = new Map<string, ChunkEdit>();
  /** Chunk keys changed since the last save. */
  readonly unsaved = new Set<string>();

  get size(): number {
    return this.chunks.size;
  }

  private chunkAt(cx: number, cy: number, cz: number, create: boolean): ChunkEdit | undefined {
    const key = chunkKey(cx, cy, cz);
    let c = this.chunks.get(key);
    if (!c && create) {
      c = { cx, cy, cz, dens: new Float32Array(S3).fill(NaN), mat: new Uint8Array(S3) };
      this.chunks.set(key, c);
    }
    return c;
  }

  /** Edited density at a world sample, or NaN when the generator still owns it. */
  get(x: number, y: number, z: number): number {
    const c = this.chunks.get(chunkKey(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S)));
    return c ? c.dens[mod(x) + S * (mod(y) + S * mod(z))]! : NaN;
  }

  /** Player-placed material at a world sample, 0 for none. */
  getMaterial(x: number, y: number, z: number): number {
    const c = this.chunks.get(chunkKey(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S)));
    return c ? c.mat[mod(x) + S * (mod(y) + S * mod(z))]! : 0;
  }

  set(x: number, y: number, z: number, density: number, material?: number): void {
    const cx = Math.floor(x / S);
    const cy = Math.floor(y / S);
    const cz = Math.floor(z / S);
    if (cy < CY_MIN || cy > CY_MAX) return;
    const c = this.chunkAt(cx, cy, cz, true)!;
    const i = mod(x) + S * (mod(y) + S * mod(z));
    c.dens[i] = density < -CLAMP ? -CLAMP : density > CLAMP ? CLAMP : density;
    if (material !== undefined) c.mat[i] = material;
    this.unsaved.add(chunkKey(cx, cy, cz));
  }

  /** Load a saved chunk (replaces any edits already held for it). */
  load(c: ChunkEdit): void {
    if (c.dens.length !== S3 || c.mat.length !== S3) return;
    this.chunks.set(chunkKey(c.cx, c.cy, c.cz), c);
  }

  clear(): void {
    this.chunks.clear();
    this.unsaved.clear();
  }

  /** Padded edit block for one chunk, or null when nothing near it has been edited. */
  padded(cx: number, cy: number, cz: number): PaddedEdit | null {
    let dens: Float32Array | null = null;
    let mat: Uint8Array | null = null;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const src = this.chunks.get(chunkKey(cx + dx, cy + dy, cz + dz));
          if (!src) continue;
          if (!dens || !mat) {
            dens = new Float32Array(N3).fill(NaN);
            mat = new Uint8Array(N3);
          }
          // Padded index p (0..33) is local sample p-1; neighbour d covers local d·32 … d·32+31.
          const x0 = dx < 0 ? 0 : dx === 0 ? PAD_LO : N - 1;
          const x1 = dx < 0 ? 0 : dx === 0 ? N - 2 : N - 1;
          const y0 = dy < 0 ? 0 : dy === 0 ? PAD_LO : N - 1;
          const y1 = dy < 0 ? 0 : dy === 0 ? N - 2 : N - 1;
          const z0 = dz < 0 ? 0 : dz === 0 ? PAD_LO : N - 1;
          const z1 = dz < 0 ? 0 : dz === 0 ? N - 2 : N - 1;
          for (let pz = z0; pz <= z1; pz++) {
            const sz = pz - PAD_LO - dz * S;
            for (let py = y0; py <= y1; py++) {
              const sy = py - PAD_LO - dy * S;
              let o = x0 + N * (py + N * pz);
              let s = x0 - PAD_LO - dx * S + S * (sy + S * sz);
              for (let px = x0; px <= x1; px++, o++, s++) {
                dens[o] = src.dens[s]!;
                mat[o] = src.mat[s]!;
              }
            }
          }
        }
      }
    }
    return dens && mat ? { cy, dens, mat } : null;
  }

  /** Padded edit blocks for every chunk of a column that has edits in or next to it. */
  columnEdits(cx: number, cz: number, cys?: readonly number[]): PaddedEdit[] {
    const out: PaddedEdit[] = [];
    if (this.chunks.size === 0) return out;
    for (let cy = CY_MIN; cy <= CY_MAX; cy++) {
      if (cys && !cys.includes(cy)) continue;
      const p = this.padded(cx, cy, cz);
      if (p) out.push(p);
    }
    return out;
  }

  /**
   * Carve or add a sphere. Each sample moves toward the sphere's surface by at most `amount`,
   * so holding the button carves smoothly instead of popping a hole. Returns what was gained
   * or spent and which chunk meshes changed.
   */
  applyBrush(base: BaseWorld, o: BrushOptions): BrushResult {
    const res: BrushResult = { dug: new Map(), spent: 0, touched: new Set() };
    const r = o.radius;
    const dig = o.mode === 'dig';
    let budget = dig ? Infinity : Math.max(0, Math.floor(o.budget ?? 0));
    const x0 = Math.ceil(o.x - r - BRUSH_DEPTH);
    const x1 = Math.floor(o.x + r + BRUSH_DEPTH);
    const y0 = Math.max(Math.ceil(o.y - r - BRUSH_DEPTH), dig ? EDIT_FLOOR_Y + 1 : WORLD_Y_MIN);
    const y1 = Math.min(Math.floor(o.y + r + BRUSH_DEPTH), EDIT_CEIL_Y);
    const z0 = Math.ceil(o.z - r - BRUSH_DEPTH);
    const z1 = Math.floor(o.z + r + BRUSH_DEPTH);
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dist = Math.hypot(x - o.x, y - o.y, z - o.z);
          // Signed distance to the brush sphere: negative inside.
          const sd = dist - r;
          if (sd > BRUSH_DEPTH) continue;
          let cur = this.get(x, y, z);
          const edited = cur === cur;
          if (!edited) cur = base.density(x, y, z);
          let next: number;
          if (dig) {
            // Inside the sphere becomes air (positive density), up to BRUSH_DEPTH deep.
            const target = Math.min(-sd, BRUSH_DEPTH);
            if (target <= cur) continue;
            // Deep ground (clamped at -8) starts from the brush depth so it does not dig slower.
            next = Math.min(target, Math.max(cur, -BRUSH_DEPTH) + o.amount);
          } else {
            let target = Math.max(sd, -BRUSH_DEPTH);
            if (o.keepClear) target = Math.max(target, o.keepClear(x, y, z));
            if (target >= cur) continue;
            next = Math.max(target, Math.min(cur, BRUSH_DEPTH) - o.amount);
          }
          if (Math.abs(next - cur) < 1e-4) continue;
          let placed: number | undefined;
          if (dig) {
            if (cur < 0 && next >= 0) {
              const m = this.getMaterial(x, y, z) || base.material(x, y, z);
              res.dug.set(m, (res.dug.get(m) ?? 0) + 1);
              placed = 0;
            }
          } else if (cur >= 0 && next < 0) {
            if (budget <= 0) {
              // Out of material: come right up to the surface but do not cross it.
              next = 0.02;
              if (next >= cur) continue;
            } else {
              budget--;
              res.spent++;
              placed = o.material ?? 0;
            }
          }
          this.set(x, y, z, next, placed);
          this.touch(x, y, z, res.touched);
        }
      }
    }
    return res;
  }

  /** Add every chunk whose padded sample block contains world sample (x,y,z). */
  private touch(x: number, y: number, z: number, out: Set<string>): void {
    const cx = Math.floor(x / S);
    const cy = Math.floor(y / S);
    const cz = Math.floor(z / S);
    const lx = mod(x);
    const ly = mod(y);
    const lz = mod(z);
    const ax = lx === 0 ? -1 : lx === S - 1 ? 1 : 0;
    const ay = ly === 0 ? -1 : ly === S - 1 ? 1 : 0;
    const az = lz === 0 ? -1 : lz === S - 1 ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      if (i === 1 && ax === 0) continue;
      for (let j = 0; j < 2; j++) {
        if (j === 1 && ay === 0) continue;
        for (let k = 0; k < 2; k++) {
          if (k === 1 && az === 0) continue;
          const c = cy + j * ay;
          if (c < CY_MIN || c > CY_MAX) continue;
          out.add(chunkKey(cx + i * ax, c, cz + k * az));
        }
      }
    }
  }
}
