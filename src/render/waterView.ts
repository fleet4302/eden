import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  Sphere,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { CHUNK_SIZE, SEA_LEVEL } from '../world/coords';
import { WET, type WaterSim } from '../world/waterSim';

const S = CHUNK_SIZE;
/** Cells per side that are scanned: the column plus one cell of padding all round. */
const P = S + 3;
/** Tops within this height of each other are treated as one surface when smoothing corners. */
const JOIN = 0.75;
/** At most two separate water surfaces are drawn above any one spot (e.g. a pool over a flooded tunnel). */
const LAYERS = 2;

interface Built {
  mesh: Mesh | null;
}

/**
 * Draws water that has been disturbed (M4 checkpoint 2). A column whose water has never changed
 * keeps the worker-built sheet; once any cell in it is stored, that sheet is hidden and this
 * class meshes the column's whole inland water from the cells: one quad per cell top, with
 * corner heights averaged between neighbouring cells so the surface is smooth, not stepped.
 * The open sea is never drawn here; the sea surface covers it.
 */
export class WaterView {
  private built = new Map<string, Built>();
  private tops = new Float32Array(P * P * LAYERS);
  private last = 0;

  constructor(
    private readonly sim: WaterSim,
    private readonly parent: Object3D,
    private readonly material: Material,
    /** Hide or show the worker-built sheet of a column. */
    private readonly hideStatic: (cx: number, cz: number, hidden: boolean) => void,
    /** Lowest and highest height worth scanning in a column ([lo, hi] in whole metres). */
    private readonly inlandTop: (x: number, z: number) => number,
  ) {}

  /** Rebuild at most one stale column, no more often than every `everyMs`. */
  update(now = performance.now(), everyMs = 90): void {
    if (this.sim.dirtyColumns.size === 0 || now - this.last < everyMs) return;
    this.last = now;
    const key = this.sim.dirtyColumns.values().next().value;
    if (key === undefined) return;
    this.sim.dirtyColumns.delete(key);
    const [cx, cz] = key.split(',').map(Number) as [number, number];
    this.rebuild(cx, cz);
  }

  /** Rebuild every stale column now (tests, screenshots, after loading a save). */
  flush(): void {
    for (const key of [...this.sim.dirtyColumns]) {
      this.sim.dirtyColumns.delete(key);
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      this.rebuild(cx, cz);
    }
  }

  get meshCount(): number {
    let n = 0;
    for (const b of this.built.values()) if (b.mesh) n++;
    return n;
  }

  private rebuild(cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    const old = this.built.get(key);
    if (old?.mesh) {
      this.parent.remove(old.mesh);
      old.mesh.geometry.dispose();
    }
    const span = this.sim.columnSpan(cx, cz);
    if (!span) {
      // Nothing stored here (any more): the worker-built sheet is right again.
      this.built.delete(key);
      this.hideStatic(cx, cz, false);
      return;
    }
    this.hideStatic(cx, cz, true);
    const sim = this.sim;
    const tops = this.tops;
    tops.fill(NaN);
    const x0 = cx * S - 1;
    const z0 = cz * S - 1;
    for (let k = 0; k < P; k++)
      for (let i = 0; i < P; i++) {
        const x = x0 + i;
        const z = z0 + k;
        // Scan the stored range, stretched to include an untouched lake or river surface here.
        const lvl = this.inlandTop(x, z);
        const lo = span[0] - 1;
        const hi = Math.max(span[1], lvl > SEA_LEVEL ? Math.ceil(lvl) : span[1]) + 1;
        let n = 0;
        let below = sim.amount(x, lo, z);
        for (let y = lo; y <= hi && n < LAYERS; y++) {
          const above = sim.amount(x, y + 1, z);
          if (below > WET && above <= WET) {
            const top = y - 0.5 + below;
            // The sea surface is drawn by the sea itself.
            if (top > SEA_LEVEL + 0.03) tops[(i + k * P) * LAYERS + n++] = top;
          }
          below = above;
        }
      }
    const pos: number[] = [];
    let minY = Infinity;
    let maxY = -Infinity;
    /** Smoothed height of the corner shared by cells (i-1..i, k-1..k) for a surface near `h`. */
    const corner = (i: number, k: number, h: number): number => {
      let sum = 0;
      let cnt = 0;
      for (let dk = -1; dk <= 0; dk++)
        for (let di = -1; di <= 0; di++) {
          const ci = i + di;
          const ck = k + dk;
          if (ci < 0 || ck < 0 || ci >= P || ck >= P) continue;
          for (let l = 0; l < LAYERS; l++) {
            const t = tops[(ci + ck * P) * LAYERS + l]!;
            if (t === t && Math.abs(t - h) < JOIN) {
              sum += t;
              cnt++;
              break;
            }
          }
        }
      return cnt > 0 ? sum / cnt : h;
    };
    // Cells 1 … S+1 of the padded grid are local cells 0 … S; the outer half cells are clipped.
    for (let k = 1; k <= S + 1; k++)
      for (let i = 1; i <= S + 1; i++)
        for (let l = 0; l < LAYERS; l++) {
          const h = tops[(i + k * P) * LAYERS + l]!;
          if (h !== h) break;
          const lx = i - 1;
          const lz = k - 1;
          const a = corner(i, k, h);
          const b = corner(i + 1, k, h);
          const c = corner(i + 1, k + 1, h);
          const d = corner(i, k + 1, h);
          // Clip to the column so this meets a neighbour's surface edge to edge.
          const xa = Math.max(lx - 0.5, 0);
          const xb = Math.min(lx + 0.5, S);
          const za = Math.max(lz - 0.5, 0);
          const zb = Math.min(lz + 0.5, S);
          if (xb <= xa || zb <= za) continue;
          pos.push(xa, a, za, xa, d, zb, xb, b, za, xb, b, za, xa, d, zb, xb, c, zb);
          minY = Math.min(minY, a, b, c, d);
          maxY = Math.max(maxY, a, b, c, d);
        }
    if (pos.length === 0) {
      this.built.set(key, { mesh: null });
      return;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('flow', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.boundingSphere = new Sphere(
      new Vector3(S / 2, (minY + maxY) / 2, S / 2),
      Math.hypot(S / 2 + 1, (maxY - minY) / 2 + 1, S / 2 + 1),
    );
    const mesh = new Mesh(geo, this.material);
    mesh.position.set(cx * S, 0, cz * S);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = 11;
    mesh.name = `cell water ${key}`;
    this.parent.add(mesh);
    this.built.set(key, { mesh });
  }

  dispose(): void {
    for (const b of this.built.values())
      if (b.mesh) {
        this.parent.remove(b.mesh);
        b.mesh.geometry.dispose();
      }
    this.built.clear();
  }
}
