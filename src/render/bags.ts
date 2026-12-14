import { Group, Mesh, MeshLambertMaterial, SphereGeometry } from 'three';

export interface BagStack {
  item: string;
  n: number;
  uses?: number;
}
export interface Bag {
  x: number;
  y: number;
  z: number;
  stacks: BagStack[];
}

/**
 * Corpse bags (M8.3; user: death drops your gear in a bag that "stays until looted"). A lumpy
 * tied sack on the ground for each; the list is saved with the world.
 */
export class Bags {
  readonly group = new Group();
  readonly list: Bag[] = [];
  private readonly geo = new SphereGeometry(0.34, 7, 5).scale(1, 0.72, 0.85);
  private readonly knot = new SphereGeometry(0.11, 5, 4);
  private readonly mat = new MeshLambertMaterial({ color: '#5a4a36', flatShading: true });

  get source() {
    return this.geo;
  }

  add(bag: Bag): void {
    this.list.push(bag);
    this.rebuild();
  }

  remove(bag: Bag): void {
    const i = this.list.indexOf(bag);
    if (i >= 0) this.list.splice(i, 1);
    this.rebuild();
  }

  /** The bag a ray from `(ox,oy,oz)` along `(dx,dy,dz)` passes closest to, within `reach`. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): Bag | null {
    let best: Bag | null = null;
    for (const b of this.list) {
      const vx = b.x - ox;
      const vy = b.y + 0.2 - oy;
      const vz = b.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > reach) continue;
      if (Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) > 0.6) continue;
      best = b;
      reach = along;
    }
    return best;
  }

  load(saved: readonly Bag[]): void {
    this.list.length = 0;
    for (const b of saved)
      if (Number.isFinite(b.x) && Array.isArray(b.stacks) && b.stacks.length > 0)
        this.list.push({ x: b.x, y: b.y, z: b.z, stacks: b.stacks.map((s) => ({ ...s })) });
    this.rebuild();
  }

  save(): Bag[] {
    return this.list.map((b) => ({ ...b, stacks: b.stacks.map((s) => ({ ...s })) }));
  }

  private rebuild(): void {
    this.group.clear();
    for (const b of this.list) {
      const m = new Mesh(this.geo, this.mat);
      m.position.set(b.x, b.y + 0.22, b.z);
      const k = new Mesh(this.knot, this.mat);
      k.position.set(0.02, 0.27, 0);
      m.add(k);
      this.group.add(m);
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.knot.dispose();
    this.mat.dispose();
  }
}
