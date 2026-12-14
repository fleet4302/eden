import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Bike } from '../gameplay/Bike';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};

/**
 * The bicycle: two fat tyres, a plank-and-copper frame with a high bent top bar, wide bars, a
 * rack with a crate. Nose toward -z, wheels on y = 0. Original and a bit ungainly on purpose.
 */
export function bikeGeometry(): BufferGeometry {
  const tyre = '#22201d';
  const wood = '#7a5c3c';
  const metal = '#b06f43';
  const wheel = (z: number, salt: number) => [
    painted(at(new TorusGeometry(0.36, 0.11, 6, 12), 0, 0.47, z, 0, Math.PI / 2), tyre, salt),
    painted(
      at(new CylinderGeometry(0.05, 0.05, 0.16, 6), 0, 0.47, z, 0, 0, Math.PI / 2),
      metal,
      salt + 1,
    ),
  ];
  return mergeGeometries([
    ...wheel(-0.62, 701),
    ...wheel(0.62, 703),
    // Frame: a low boom, a seat post, a high top bar, the fork.
    painted(at(new BoxGeometry(0.07, 0.08, 1.2), 0, 0.5, 0), wood, 705),
    painted(at(new BoxGeometry(0.06, 0.62, 0.07), 0, 0.82, 0.3, 0.15), wood, 706),
    painted(at(new BoxGeometry(0.05, 0.05, 0.86), 0, 1.0, -0.12, -0.2), metal, 707),
    painted(at(new BoxGeometry(0.06, 0.74, 0.06), 0, 0.82, -0.56, -0.25), metal, 708),
    // Bars, saddle, rack and crate.
    painted(
      at(new CylinderGeometry(0.025, 0.025, 0.74, 5), 0, 1.2, -0.5, 0, 0, Math.PI / 2),
      metal,
      709,
    ),
    painted(at(new BoxGeometry(0.2, 0.06, 0.34), 0, 1.14, 0.36), '#5a4630', 710),
    painted(at(new BoxGeometry(0.34, 0.04, 0.44), 0, 0.92, 0.78), wood, 711),
    painted(at(new BoxGeometry(0.32, 0.22, 0.36), 0, 1.05, 0.8), '#8a6d44', 712),
  ]);
}

/** Draws every bicycle where it stands (M15). */
export class BikeView {
  readonly group = new Group();
  readonly geometry = bikeGeometry();
  private readonly material = createLitMaterial({ name: 'EdenBike' });
  private readonly meshes = new Map<Bike, Mesh>();

  update(bikes: readonly Bike[], ridden: Bike | null, steer: number, slope: number): void {
    for (const [b, m] of this.meshes)
      if (!bikes.includes(b)) {
        this.group.remove(m);
        this.meshes.delete(b);
      }
    for (const b of bikes) {
      let m = this.meshes.get(b);
      if (!m) {
        m = new Mesh(this.geometry, this.material);
        m.castShadow = true;
        this.group.add(m);
        this.meshes.set(b, m);
      }
      m.position.set(b.x, b.y, b.z);
      // Parked bikes lean on their stand; a ridden one leans into the turn and tips with the hill.
      const lean = b === ridden ? -steer * 0.22 * Math.min(1, Math.abs(b.speed) / 4) : 0.2;
      m.rotation.set(b === ridden ? Math.atan(slope) : 0, b.yaw, lean, 'YXZ');
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
