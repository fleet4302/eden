import { Group, type Mesh } from 'three';

interface Falling {
  pivot: Group;
  angle: number;
  speed: number;
  onDown: () => void;
}

/**
 * Felled trees tip over before they turn into logs (feel pass B): the whole tree pivots at its
 * base, away from whoever cut it, speeding up as it goes.
 */
export class FallingTrees {
  readonly group = new Group();
  private readonly list: Falling[] = [];

  get count(): number {
    return this.list.length;
  }

  /**
   * Start a tree falling. `mesh` is the tree standing at the origin; (dx, dz) is the way it
   * falls; `onDown` runs when it hits the ground (the tree is removed just before).
   */
  add(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    scale: number,
    yaw: number,
    dx: number,
    dz: number,
    onDown: () => void,
  ): void {
    const pivot = new Group();
    pivot.rotation.order = 'YXZ';
    const dir = Math.atan2(dx, dz);
    pivot.position.set(x, y, z);
    pivot.rotation.y = dir;
    mesh.rotation.y = yaw - dir;
    mesh.scale.setScalar(scale);
    pivot.add(mesh);
    this.group.add(pivot);
    this.list.push({ pivot, angle: 0, speed: 0.25, onDown });
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      // Like a rod tipping under its own weight.
      f.speed += 2.4 * (0.12 + Math.sin(f.angle)) * dt;
      f.angle += f.speed * dt;
      f.pivot.rotation.x = Math.min(f.angle, 1.52);
      if (f.angle < 1.52) continue;
      this.group.remove(f.pivot);
      this.list.splice(i, 1);
      f.onDown();
    }
  }
}
