import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three';
import { EDEN_FOG_GLSL, edenUniforms } from '../render/edenLit';
import type { WorkerPool } from '../workers/pool';

/** Tile size (m), samples per side and how far tiles are kept (m). */
const TILE = 512;
const N = 33;
export const FAR_RANGE = 2200;
/** At most this many tile jobs at once, so chunk streaming always comes first. */
const MAX_JOBS = 2;

const vertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  /** Inside this distance the real terrain is drawn instead. */
  uniform float uFarNear;
  varying vec3 vWorldPos;
  ${EDEN_FOG_GLSL}
  void main() {
    if (length(vWorldPos.xz - cameraPosition.xz) < uFarNear) discard;
    vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    gl_FragColor = vec4(edenLandHaze(vWorldPos, clamp(abs(N.y), 0.0, 1.0)), 1.0);
    #include <colorspace_fragment>
  }
`;

interface Tile {
  tx: number;
  tz: number;
  mesh: Mesh | null;
  state: 'pending' | 'ready';
}

/**
 * Distant land (user, 2026-12-09): coarse 16 m terrain out to about 2 km, drawn as haze-coloured
 * silhouettes so the far shore and the next island are visible beyond the fog. It uses exactly
 * the colour real terrain fades to, so the two meet without a seam.
 */
export class FarTerrain {
  readonly group = new Group();
  readonly material: ShaderMaterial;
  private tiles = new Map<string, Tile>();
  private jobs = 0;
  /** A wanted tile has not been requested yet. */
  private missing = true;
  private disposed = false;

  constructor(
    private readonly pool: WorkerPool,
    private readonly seed: number,
  ) {
    this.group.name = 'far terrain';
    this.material = new ShaderMaterial({
      name: 'EdenFarTerrain',
      vertexShader,
      fragmentShader,
      uniforms: { ...edenUniforms, uFarNear: { value: 200 } },
    });
  }

  /** `near` = how far real terrain is drawn (m). Call every frame. */
  update(cam: Vector3, near: number): void {
    // Start a little inside the real terrain's fogged edge so nothing shows through a gap.
    this.material.uniforms.uFarNear!.value = Math.max(0, near - 40);
    const cx = Math.floor(cam.x / TILE);
    const cz = Math.floor(cam.z / TILE);
    const r = Math.ceil(FAR_RANGE / TILE);
    let best: Tile | null = null;
    let bestD = Infinity;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const tx = cx + dx;
        const tz = cz + dz;
        const d = Math.hypot((tx + 0.5) * TILE - cam.x, (tz + 0.5) * TILE - cam.z);
        if (d > FAR_RANGE + TILE * 0.7) continue;
        const key = `${tx},${tz}`;
        if (this.tiles.has(key)) continue;
        if (d < bestD) {
          bestD = d;
          best = { tx, tz, mesh: null, state: 'pending' };
        }
      }
    this.missing = best !== null;
    if (best && this.jobs < MAX_JOBS) this.request(best);
    for (const [key, t] of this.tiles) {
      const d = Math.hypot((t.tx + 0.5) * TILE - cam.x, (t.tz + 0.5) * TILE - cam.z);
      if (d <= FAR_RANGE + TILE * 2 || t.state === 'pending') continue;
      this.drop(t);
      this.tiles.delete(key);
    }
  }

  private request(t: Tile): void {
    this.tiles.set(`${t.tx},${t.tz}`, t);
    this.jobs++;
    void this.pool
      .run({ type: 'far', seed: this.seed, tx: t.tx, tz: t.tz, size: TILE, n: N })
      .then((res) => {
        this.jobs--;
        t.state = 'ready';
        if (this.disposed || res.type !== 'far') return;
        if (this.tiles.get(`${t.tx},${t.tz}`) !== t) return;
        // Open sea: nothing to draw.
        if (res.maxHeight < 1) return;
        t.mesh = this.build(t, res.heights, res.maxHeight);
        this.group.add(t.mesh);
      });
  }

  private build(t: Tile, heights: Float32Array, maxHeight: number): Mesh {
    const step = TILE / (N - 1);
    const pos = new Float32Array(N * N * 3);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const o = (i + j * N) * 3;
        pos[o] = i * step;
        // The sea covers everything below the waterline; keep the mesh just under it.
        pos[o + 1] = Math.max(-1.5, heights[i + j * N]!);
        pos[o + 2] = j * step;
      }
    const idx: number[] = [];
    for (let j = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++) {
        const a = i + j * N;
        // Skip cells that are entirely under water.
        if (Math.max(heights[a]!, heights[a + 1]!, heights[a + N]!, heights[a + N + 1]!) < 0)
          continue;
        idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
      }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.boundingSphere = new Sphere(
      new Vector3(TILE / 2, maxHeight / 2, TILE / 2),
      Math.hypot(TILE / 2, maxHeight / 2 + 2, TILE / 2),
    );
    const mesh = new Mesh(geo, this.material);
    mesh.position.set(t.tx * TILE, 0, t.tz * TILE);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = -50;
    mesh.name = `far ${t.tx},${t.tz}`;
    return mesh;
  }

  private drop(t: Tile): void {
    if (!t.mesh) return;
    this.group.remove(t.mesh);
    t.mesh.geometry.dispose();
    t.mesh = null;
  }

  /** Tiles that currently draw land (for the perf panel and tests). */
  get landTiles(): number {
    let n = 0;
    for (const t of this.tiles.values()) if (t.mesh) n++;
    return n;
  }

  settled(): boolean {
    return this.jobs === 0 && !this.missing;
  }

  dispose(): void {
    this.disposed = true;
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    this.material.dispose();
  }
}
