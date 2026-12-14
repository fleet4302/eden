import { type BufferGeometry, ConeGeometry, Group, Mesh, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FishingSession, Species } from '../gameplay/Fishing';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

/** A fish one metre long, nose toward +x: a tapered body, a tail, a back fin. Eels are thinner. */
function fishGeometry(s: Species): BufferGeometry {
  const thin = s.length > 0.75 ? 0.45 : 1;
  const body = new SphereGeometry(0.5, 7, 5).scale(1, 0.26 * thin, 0.14 * thin);
  const tail = new ConeGeometry(0.16 * thin + 0.04, 0.26, 4)
    .rotateZ(-Math.PI / 2)
    .scale(1, 1, 0.2)
    .translate(-0.58, 0, 0);
  const fin = new ConeGeometry(0.1, 0.16, 3)
    .scale(1.6, 1, 0.2)
    .translate(0.02, 0.15 * thin + 0.04, 0);
  const g = mergeGeometries([
    painted(body, s.color, 301),
    painted(tail, s.color, 302),
    painted(fin, s.color, 303),
  ]);
  return g.scale(s.length, s.length, s.length);
}

/** The lure and the fish of the current cast (M10). */
export class FishView {
  readonly group = new Group();
  private readonly material = createLitMaterial({ name: 'EdenFish' });
  private readonly geos = new Map<string, BufferGeometry>();
  private readonly lure: Mesh;
  private meshes: Mesh[] = [];
  private shown: FishingSession | null = null;

  constructor() {
    const g = mergeGeometries([
      painted(new ConeGeometry(0.035, 0.16, 5).rotateZ(Math.PI / 2), '#d8d2c0', 310),
      painted(new SphereGeometry(0.03, 5, 4).translate(0.09, 0, 0), '#b0402c', 311),
    ]);
    this.lure = new Mesh(g, this.material);
    this.lure.visible = false;
    this.group.add(this.lure);
  }

  update(s: FishingSession | null, time: number, yaw: number): void {
    if (s !== this.shown) {
      for (const m of this.meshes) this.group.remove(m);
      this.meshes = [];
      this.shown = s;
      if (s)
        for (const f of s.fish) {
          let geo = this.geos.get(f.species.id);
          if (!geo) {
            geo = fishGeometry(f.species);
            this.geos.set(f.species.id, geo);
          }
          const m = new Mesh(geo, this.material);
          this.group.add(m);
          this.meshes.push(m);
        }
    }
    this.lure.visible = s !== null;
    if (!s) return;
    this.lure.position.set(s.lx, s.ly, s.lz);
    this.lure.rotation.set(0, yaw + Math.PI / 2, Math.sin(time * 5) * 0.15);
    s.fish.forEach((f, i) => {
      const m = this.meshes[i]!;
      const busy = f.state === 'nibble' || f.state === 'hooked';
      m.position.set(f.x, f.y + (busy ? Math.sin(time * 30 + i) * 0.02 : 0), f.z);
      // Heading is measured from +x toward +z; three's yaw turns the other way.
      m.rotation.set(
        0,
        -f.heading + Math.sin(time * (busy ? 16 : 5) + i * 1.7) * (busy ? 0.35 : 0.14),
        0,
      );
    });
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    this.lure.geometry.dispose();
    this.material.dispose();
  }
}
