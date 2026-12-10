import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  type ShaderMaterial,
} from 'three';
import type { BuildStore } from '../building/BuildStore';
import { type Part, type Piece, parts, triangles } from '../building/pieces';
import { hash32 } from '../core/hash';
import { createLitMaterial } from './edenLit';

/** New wood weathers to grey over this many seconds of play (user: "fresh then ages"). */
export const WEATHER_SECONDS = 2400;
const WOOD = {
  w: ['#b8945f', '#716a60'],
  d: ['#a07f50', '#5f5850'],
  l: ['#96703f', '#544a41'],
  s: ['#6c6a67', '#6c6a67'],
  k: ['#161412', '#161412'],
} as const;
/** Twig pieces: pale lashed sticks. Stone pieces: grey whatever the part. */
const TWIG = {
  w: ['#a99a6c', '#77705f'],
  d: ['#8f8158', '#645e50'],
  l: ['#857548', '#5a5346'],
} as const;
const STONE = {
  w: ['#77746f', '#77746f'],
  d: ['#696661', '#696661'],
  l: ['#5f5c58', '#5f5c58'],
} as const;

const tmpA = new Color();
const tmpB = new Color();

/** Colour of a part: fresh or weathered wood by age (0..1), stored like the terrain (sRGB). */
function colourOf(role: string, age: number, tier: number, out: [number, number, number]): void {
  const byTier = tier === 0 ? TWIG : tier === 2 ? STONE : null;
  const pair = byTier?.[role as keyof typeof TWIG] ?? WOOD[role as keyof typeof WOOD] ?? WOOD.w;
  tmpA.set(pair[0]).lerp(tmpB.set(pair[1]), age);
  out[0] = Math.pow(tmpA.r, 1 / 2.2);
  out[1] = Math.pow(tmpA.g, 1 / 2.2);
  out[2] = Math.pow(tmpA.b, 1 / 2.2);
}

function geometryOf(
  list: { part: Part; age: number; salt: number; tier: number }[],
): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const rgb: [number, number, number] = [0, 0, 0];
  const one: Part[] = [];
  for (const { part, age, salt, tier } of list) {
    const from = pos.length;
    one[0] = part;
    triangles(one, pos);
    colourOf(part.c, age, tier, rgb);
    for (let i = from; i < pos.length; i += 9) {
      // Each face a touch lighter or darker, so planks read as separate boards.
      const j = 1 + ((hash32(salt, i - from, 0xb11d) / 4294967296) * 2 - 1) * 0.05;
      for (let v = 0; v < 3; v++) col.push(rgb[0] * j, rgb[1] * j, rgb[2] * j);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * Draws the buildings (M7): one mesh per chunk, rebuilt when a piece in it changes, plus the
 * see-through ghost of the piece about to be placed.
 */
export class BuildingView {
  readonly group = new Group();
  private readonly meshes = new Map<string, Mesh<BufferGeometry, ShaderMaterial>>();
  private readonly material = createLitMaterial({ name: 'EdenBuild' });
  private readonly ghostOk = new MeshBasicMaterial({
    color: '#7fd08a',
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: DoubleSide,
  });
  private readonly ghostBad = new MeshBasicMaterial({
    color: '#c8483c',
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: DoubleSide,
  });
  private readonly ghost = new Mesh(new BufferGeometry(), this.ghostOk);
  private ghostKey = '';
  private ageClock = 0;

  constructor(private readonly store: BuildStore) {
    this.group.name = 'buildings';
    this.ghost.visible = false;
    this.ghost.renderOrder = 30;
    this.ghost.frustumCulled = false;
    this.group.add(this.ghost);
  }

  get drawCalls(): number {
    return this.meshes.size;
  }

  private rebuild(chunk: string): void {
    const old = this.meshes.get(chunk);
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
      this.meshes.delete(chunk);
    }
    const set = this.store.piecesIn(chunk);
    if (!set || set.size === 0) return;
    const list: { part: Part; age: number; salt: number; tier: number }[] = [];
    for (const p of set) {
      // A piece that spans chunks is drawn by the chunk its origin is in.
      if (this.homeOf(p) !== chunk) continue;
      const age = Math.min(1, Math.max(0, (this.store.clock - p.born) / WEATHER_SECONDS));
      const salt = hash32(p.x, Math.round(p.y * 2), p.z, p.rot);
      for (const part of parts(p, true)) list.push({ part, age, salt, tier: p.tier ?? 1 });
    }
    if (list.length === 0) return;
    const mesh = new Mesh(geometryOf(list), this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `build ${chunk}`;
    this.group.add(mesh);
    this.meshes.set(chunk, mesh);
  }

  private homeOf(p: Piece): string {
    return `${Math.floor((p.x + 0.01) / 32)},${Math.floor((p.y + 0.01) / 32)},${Math.floor((p.z + 0.01) / 32)}`;
  }

  /** Call every frame: rebuilds the chunks that changed. */
  update(dt: number): void {
    // Wood weathers slowly: redraw young pieces once a minute.
    this.ageClock += dt;
    if (this.ageClock > 60) {
      this.ageClock = 0;
      for (const p of this.store.pieces)
        if (this.store.clock - p.born < WEATHER_SECONDS + 90) this.store.dirty.add(this.homeOf(p));
    }
    if (this.store.dirty.size === 0) return;
    for (const chunk of this.store.dirty) this.rebuild(chunk);
    this.store.dirty.clear();
  }

  /** Show the piece about to be placed (green = fine, red = cannot go there), or hide it. */
  setGhost(p: Piece | null, ok: boolean): void {
    if (!p) {
      this.ghost.visible = false;
      this.ghostKey = '';
      return;
    }
    const key = `${p.kind},${p.x},${p.y},${p.z},${p.rot}`;
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.geometry.dispose();
      const t = triangles(parts(p.kind === 'door' ? { ...p, open: false } : p, true));
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(t), 3));
      this.ghost.geometry = g;
    }
    this.ghost.material = ok ? this.ghostOk : this.ghostBad;
    this.ghost.visible = true;
  }

  dispose(): void {
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.ghost.geometry.dispose();
    this.material.dispose();
    this.ghostOk.dispose();
    this.ghostBad.dispose();
  }
}
