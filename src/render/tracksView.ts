import { BoxGeometry, Group, InstancedMesh, IcosahedronGeometry, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPECIES } from '../data/species';
import type { Track } from '../gameplay/Animals';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

const MAX = 260;

/**
 * Marks animals leave (animal pass; user: "tracks and signs to follow"): prints in pairs,
 * droppings, a flattened bed, spots of blood. Small flat shapes on the ground, sized to the
 * animal, shrinking as they age.
 */
export class TracksView {
  readonly group = new Group();
  private readonly material = createLitMaterial({ name: 'EdenTracks' });
  private readonly meshes: Record<Track['mark'], InstancedMesh>;
  private readonly ys = new WeakMap<Track, number | null>();
  private readonly dummy = new Object3D();
  /** How many marks are drawn (for tests). */
  shown = 0;

  constructor(private readonly ground: (x: number, z: number) => number | null) {
    const print = mergeGeometries([
      painted(new BoxGeometry(0.07, 0.012, 0.045).translate(0, 0, 0.05), '#2b2620', 501),
      painted(new BoxGeometry(0.07, 0.012, 0.045).translate(-0.09, 0, -0.05), '#2b2620', 502),
    ]);
    const scat = mergeGeometries([
      painted(new IcosahedronGeometry(0.035, 0).translate(0, 0.02, 0), '#1e1a15', 503),
      painted(new IcosahedronGeometry(0.03, 0).translate(0.05, 0.015, 0.02), '#1e1a15', 504),
      painted(new IcosahedronGeometry(0.028, 0).translate(-0.03, 0.015, 0.04), '#1e1a15', 505),
    ]);
    const bed = painted(new BoxGeometry(1, 0.015, 0.62), '#6f6a48', 506);
    const blood = mergeGeometries([
      painted(new BoxGeometry(0.06, 0.01, 0.05), '#5a1512', 507),
      painted(new BoxGeometry(0.03, 0.01, 0.03).translate(0.09, 0, 0.04), '#5a1512', 508),
    ]);
    const make = (g: typeof print) => {
      const m = new InstancedMesh(g, this.material, MAX);
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.meshes = { print: make(print), scat: make(scat), bed: make(bed), blood: make(blood) };
    this.group.name = 'tracks';
  }

  update(tracks: readonly Track[], life: number, px: number, pz: number): void {
    const n = { print: 0, scat: 0, bed: 0, blood: 0 };
    this.shown = 0;
    for (let i = tracks.length - 1; i >= 0; i--) {
      const t = tracks[i]!;
      if (Math.hypot(t.x - px, t.z - pz) > 60 || n[t.mark] >= MAX) continue;
      let y = this.ys.get(t);
      if (y === undefined) {
        y = this.ground(t.x, t.z);
        // Not loaded yet: ask again next time.
        if (y !== null) this.ys.set(t, y);
      }
      if (y === null || y === undefined) continue;
      const s = SPECIES[t.kind].height;
      const k =
        (t.mark === 'bed' ? s * 1.1 : 0.6 + s * 1.5) * (1 - 0.5 * Math.min(1, t.age / life));
      this.dummy.position.set(t.x, y + 0.015, t.z);
      this.dummy.rotation.set(0, -t.heading, 0);
      this.dummy.scale.setScalar(k);
      this.dummy.updateMatrix();
      this.meshes[t.mark].setMatrixAt(n[t.mark]++, this.dummy.matrix);
      this.shown++;
    }
    for (const k of ['print', 'scat', 'bed', 'blood'] as const) {
      this.meshes[k].count = n[k];
      this.meshes[k].instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of Object.values(this.meshes)) m.geometry.dispose();
    this.material.dispose();
  }
}
