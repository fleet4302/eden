import {
  type AnimationClip,
  Box3,
  BufferAttribute,
  type BufferGeometry,
  type Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** One line of public/models/manifest.json, written by tools/models/build.py. */
export interface ModelInfo {
  file: string;
  tris: number;
  clips: string[];
  bones: number;
  length: number;
  height: number;
  floor: number;
  /** Which way the model faces, in its own x and z. */
  forward: [number, number];
  source: string;
}
export interface LoadedModel {
  info: ModelInfo;
  scene: Object3D;
  clips: Map<string, AnimationClip>;
  /** Size standing at rest, in the model's own units. */
  size: Vector3;
  /** Lowest point at rest (the feet). */
  floor: number;
  /** The one geometry, for static uses (items, traps, trophies). */
  geometry: BufferGeometry;
}

/**
 * The game's lit shader wants `color` as four floats in sRGB (alpha = how much sky reaches the
 * vertex). The converter writes linear RGB; put it back.
 */
export function gameColours(geo: BufferGeometry): void {
  const src = geo.getAttribute('color');
  const n = geo.getAttribute('position').count;
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    out[i * 4] = src ? Math.pow(src.getX(i), 1 / 2.2) : 0.5;
    out[i * 4 + 1] = src ? Math.pow(src.getY(i), 1 / 2.2) : 0.5;
    out[i * 4 + 2] = src ? Math.pow(src.getZ(i), 1 / 2.2) : 0.5;
    out[i * 4 + 3] = 1;
  }
  geo.setAttribute('color', new BufferAttribute(out, 4));
}

/**
 * Converted models (animals, people, a few props), loaded once and shared. Loading is in the
 * background: until a model has arrived, whatever needs it draws nothing.
 */
export class ModelLibrary {
  private manifest: Record<string, ModelInfo> | null = null;
  private readonly loaded = new Map<string, LoadedModel>();
  private readonly waiting = new Map<string, Promise<LoadedModel | null>>();
  private readonly loader = new GLTFLoader();
  /** Names that failed to load (shown by tests). */
  readonly failed: string[] = [];

  constructor(private readonly base = `${import.meta.env.BASE_URL}models/`) {}

  async ready(): Promise<Record<string, ModelInfo>> {
    if (!this.manifest) {
      try {
        const r = await fetch(`${this.base}manifest.json`);
        this.manifest = r.ok ? ((await r.json()) as Record<string, ModelInfo>) : {};
      } catch {
        this.manifest = {};
      }
    }
    return this.manifest;
  }

  get(name: string): LoadedModel | null {
    const m = this.loaded.get(name);
    if (m) return m;
    if (!this.waiting.has(name)) void this.load(name);
    return null;
  }

  /** How many have arrived, of those asked for. */
  get count(): number {
    return this.loaded.size;
  }

  load(name: string): Promise<LoadedModel | null> {
    let p = this.waiting.get(name);
    if (!p) {
      p = this.fetchOne(name);
      this.waiting.set(name, p);
    }
    return p;
  }

  loadAll(names: readonly string[]): Promise<(LoadedModel | null)[]> {
    return Promise.all(names.map((n) => this.load(n)));
  }

  private async fetchOne(name: string): Promise<LoadedModel | null> {
    const info = (await this.ready())[name];
    if (!info) {
      this.failed.push(name);
      return null;
    }
    try {
      const gltf = await this.loader.loadAsync(`${this.base}${info.file}`);
      let geometry: BufferGeometry | null = null;
      gltf.scene.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        gameColours(mesh.geometry);
        geometry ??= mesh.geometry;
        mesh.frustumCulled = false;
      });
      if (!geometry) throw new Error('no mesh');
      gltf.scene.updateMatrixWorld(true);
      const box = new Box3().setFromObject(gltf.scene, true);
      const model: LoadedModel = {
        info,
        scene: gltf.scene,
        clips: new Map(gltf.animations.map((c) => [c.name, c])),
        size: box.getSize(new Vector3()),
        floor: box.min.y,
        geometry,
      };
      this.loaded.set(name, model);
      return model;
    } catch {
      this.failed.push(name);
      return null;
    }
  }
}
