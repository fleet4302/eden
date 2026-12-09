import { makeRng } from '../core/hash';

/**
 * Seeded simplex noise (2D + 3D), hand-rolled so it is fully deterministic and has no
 * dependencies. Output range is approximately [-1, 1].
 */

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const F3 = 1 / 3;
const G3 = 1 / 6;

// 12 gradient directions (edges of a cube), used for both 2D (xy part) and 3D.
const GRAD3 = new Float64Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1,
  0, 1, -1, 0, -1, -1,
]);
// 8 gradient directions for 2D.
const S = Math.SQRT1_2;
const GRAD2 = new Float64Array([1, 0, -1, 0, 0, 1, 0, -1, S, S, -S, S, S, -S, -S, -S]);

export class Simplex {
  private readonly perm = new Uint8Array(512);
  private readonly perm12 = new Uint8Array(512);

  constructor(seed: number) {
    const rng = makeRng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = p[i]!;
      p[i] = p[j]!;
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) {
      const v = p[i & 255]!;
      this.perm[i] = v;
      this.perm12[i] = v % 12;
    }
  }

  noise2(x: number, y: number): number {
    const perm = this.perm;
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    let n = 0;
    let a = 0.5 - x0 * x0 - y0 * y0;
    if (a > 0) {
      const g = (perm[ii + perm[jj]!]! & 7) * 2;
      a *= a;
      n += a * a * (GRAD2[g]! * x0 + GRAD2[g + 1]! * y0);
    }
    a = 0.5 - x1 * x1 - y1 * y1;
    if (a > 0) {
      const g = (perm[ii + i1 + perm[jj + j1]!]! & 7) * 2;
      a *= a;
      n += a * a * (GRAD2[g]! * x1 + GRAD2[g + 1]! * y1);
    }
    a = 0.5 - x2 * x2 - y2 * y2;
    if (a > 0) {
      const g = (perm[ii + 1 + perm[jj + 1]!]! & 7) * 2;
      a *= a;
      n += a * a * (GRAD2[g]! * x2 + GRAD2[g + 1]! * y2);
    }
    return 70 * n;
  }

  noise3(x: number, y: number, z: number): number {
    const perm = this.perm;
    const perm12 = this.perm12;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);
    let i1: number, j1: number, k1: number, i2: number, j2: number, k2: number;
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j2 = 1;
        k2 = 0;
      } else if (x0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j2 = 0;
        k2 = 1;
      } else {
        i1 = 0;
        j1 = 0;
        k1 = 1;
        i2 = 1;
        j2 = 0;
        k2 = 1;
      }
    } else if (y0 < z0) {
      i1 = 0;
      j1 = 0;
      k1 = 1;
      i2 = 0;
      j2 = 1;
      k2 = 1;
    } else if (x0 < z0) {
      i1 = 0;
      j1 = 1;
      k1 = 0;
      i2 = 0;
      j2 = 1;
      k2 = 1;
    } else {
      i1 = 0;
      j1 = 1;
      k1 = 0;
      i2 = 1;
      j2 = 1;
      k2 = 0;
    }
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j2 + 2 * G3;
    const z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    let n = 0;
    let a = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (a > 0) {
      const g = perm12[ii + perm[jj + perm[kk]!]!]! * 3;
      a *= a;
      n += a * a * (GRAD3[g]! * x0 + GRAD3[g + 1]! * y0 + GRAD3[g + 2]! * z0);
    }
    a = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (a > 0) {
      const g = perm12[ii + i1 + perm[jj + j1 + perm[kk + k1]!]!]! * 3;
      a *= a;
      n += a * a * (GRAD3[g]! * x1 + GRAD3[g + 1]! * y1 + GRAD3[g + 2]! * z1);
    }
    a = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (a > 0) {
      const g = perm12[ii + i2 + perm[jj + j2 + perm[kk + k2]!]!]! * 3;
      a *= a;
      n += a * a * (GRAD3[g]! * x2 + GRAD3[g + 1]! * y2 + GRAD3[g + 2]! * z2);
    }
    a = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (a > 0) {
      const g = perm12[ii + 1 + perm[jj + 1 + perm[kk + 1]!]!]! * 3;
      a *= a;
      n += a * a * (GRAD3[g]! * x3 + GRAD3[g + 1]! * y3 + GRAD3[g + 2]! * z3);
    }
    return 32 * n;
  }

  /** Fractal Brownian motion, normalised to roughly [-1, 1]. */
  fbm2(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      // Offset each octave so their lattices never line up at the origin.
      sum += amp * this.noise2(x * f + o * 17.31, y * f - o * 9.73);
      norm += amp;
      amp *= gain;
      f *= lacunarity;
    }
    return sum / norm;
  }

  /** Ridged multifractal in [0, 1]: 1 on ridge lines. */
  ridged2(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      const n = 1 - Math.abs(this.noise2(x * f + o * 31.7, y * f + o * 12.9));
      sum += amp * n * n;
      norm += amp;
      amp *= gain;
      f *= lacunarity;
    }
    return sum / norm;
  }
}

/** Piecewise-linear spline over sorted [x, y] control points; clamps outside the range. */
export type SplineTable = readonly (readonly [number, number])[];

export function spline(table: SplineTable, x: number): number {
  const first = table[0]!;
  if (x <= first[0]) return first[1];
  for (let i = 1; i < table.length; i++) {
    const b = table[i]!;
    if (x <= b[0]) {
      const a = table[i - 1]!;
      return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    }
  }
  return table[table.length - 1]![1];
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
