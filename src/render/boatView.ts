import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Boat, BOATS } from '../gameplay/Boats';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};

/** Five logs lashed under two cross-pieces, with a steering oar. The bow is toward -z. */
function raftGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++)
    parts.push(
      painted(
        at(new CylinderGeometry(0.2, 0.22, 2.9, 7), (i - 2) * 0.42, 0.05, 0, Math.PI / 2),
        '#5c452f',
        200 + i,
      ),
    );
  for (const z of [-0.95, 0.95])
    parts.push(painted(at(new BoxGeometry(2.25, 0.09, 0.2), 0, 0.28, z), '#8a6d44', 210));
  for (const z of [-0.95, 0.95])
    for (const x of [-0.84, 0, 0.84])
      parts.push(painted(at(new BoxGeometry(0.1, 0.12, 0.26), x, 0.27, z), '#8a7a52', 212));
  parts.push(
    painted(at(new CylinderGeometry(0.03, 0.04, 2.2, 5), 0.55, 0.55, 1.5, 1.05), '#7a5c3c', 214),
  );
  parts.push(painted(at(new BoxGeometry(0.22, 0.5, 0.04), 0.55, 0.02, 2.42, 1.05), '#7a5c3c', 215));
  return mergeGeometries(parts);
}

/** A clinker skiff: a pointed planked hull, two thwarts, oars shipped along the sides. */
function skiffGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Strakes: each a pair of boards from the stern, bowed out amidships, meeting at the stem.
  for (let s = 0; s < 3; s++) {
    const y = -0.08 + s * 0.17;
    const beam = 0.5 + s * 0.13;
    for (const side of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const z0 = 1.8 - k * 0.95;
        const z1 = z0 - 0.95;
        const w0 = beam * Math.max(0.08, Math.sin(((1.8 - z0) / 3.8) * Math.PI * 0.9 + 0.35));
        const w1 = beam * Math.max(0.08, Math.sin(((1.8 - z1) / 3.8) * Math.PI * 0.9 + 0.35));
        const len = Math.hypot(0.95, w1 - w0);
        const g = new BoxGeometry(0.05, 0.19, len + 0.04);
        g.rotateY(Math.atan2((w1 - w0) * side, -0.95) + Math.PI);
        g.translate(((w0 + w1) / 2) * side, y, (z0 + z1) / 2);
        parts.push(painted(g, s === 2 ? '#6f5334' : '#5a4630', 220 + s * 10 + k));
      }
  }
  parts.push(painted(at(new BoxGeometry(0.78, 0.05, 3.5), 0, -0.16, 0.05), '#4a3a28', 260));
  for (const z of [-0.5, 0.75])
    parts.push(painted(at(new BoxGeometry(1.2, 0.05, 0.24), 0, 0.16, z), '#8a6d44', 262));
  for (const side of [-1, 1])
    parts.push(
      painted(
        at(new CylinderGeometry(0.025, 0.03, 2.4, 5), side * 0.42, 0.22, 0.1, Math.PI / 2),
        '#7a5c3c',
        264,
      ),
    );
  return mergeGeometries(parts);
}

/** Draws every boat, riding the water where it lies. */
export class BoatView {
  readonly group = new Group();
  private readonly geo: Record<string, BufferGeometry> = {
    raft: raftGeometry(),
    skiff: skiffGeometry(),
  };
  private readonly material = createLitMaterial({ name: 'EdenBoat' });
  private readonly meshes = new Map<Boat, Mesh>();

  /** The model of a kind of boat (for the outline). */
  source(kind: string): BufferGeometry {
    return this.geo[kind] ?? this.geo.raft!;
  }

  /** `level(x, z)`: height of the water there. */
  update(boats: readonly Boat[], time: number, level: (x: number, z: number) => number): void {
    for (const [b, m] of this.meshes)
      if (!boats.includes(b)) {
        this.group.remove(m);
        this.meshes.delete(b);
      }
    for (const b of boats) {
      let m = this.meshes.get(b);
      if (!m) {
        m = new Mesh(this.source(b.kind), this.material);
        m.castShadow = true;
        this.group.add(m);
        this.meshes.set(b, m);
      }
      const bob = Math.sin(time * 1.3 + b.x * 0.3) * 0.04;
      m.position.set(b.x, level(b.x, b.z) + (BOATS[b.kind]?.deck ?? 0.25) - 0.28 + bob, b.z);
      m.rotation.set(
        Math.sin(time * 1.1 + b.z * 0.2) * 0.025 - b.speed * 0.008,
        b.yaw,
        Math.sin(time * 0.9 + b.x * 0.2) * 0.03,
        'YXZ',
      );
    }
  }

  dispose(): void {
    for (const g of Object.values(this.geo)) g.dispose();
    this.material.dispose();
  }
}
