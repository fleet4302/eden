import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  type BufferGeometry,
  type ShaderMaterial,
} from 'three';
import { PALETTE } from '../data/palette';
import {
  BODY_SHAPES,
  type BodyKind,
  type LooseBody,
  type PhysicsWorld,
} from '../physics/PhysicsWorld';
import { createLitMaterial } from '../render/edenLit';
import { painted } from '../world/structures/placeholders';

/**
 * Draws the loose physics objects (logs and crates for now). Placeholder shapes in the house
 * style: flat-shaded, a little colour jitter per face.
 */
export class LooseObjects {
  readonly group = new Group();
  private readonly material: ShaderMaterial = createLitMaterial({ name: 'EdenLoose' });
  private readonly geometry: Record<BodyKind, BufferGeometry>;
  private readonly meshes = new Map<number, Mesh>();

  constructor(private readonly physics: PhysicsWorld) {
    this.group.name = 'loose objects';
    const log = BODY_SHAPES.log;
    const crate = BODY_SHAPES.crate;
    this.geometry = {
      log: painted(
        new CylinderGeometry(log.half[0] * 0.92, log.half[0], log.half[1] * 2, 7),
        PALETTE.structure.timber,
        701,
      ),
      crate: painted(
        new BoxGeometry(crate.half[0] * 2, crate.half[1] * 2, crate.half[2] * 2),
        PALETTE.structure.timber,
        702,
      ),
    };
  }

  /** Match meshes to bodies. Call once per rendered frame. */
  update(): void {
    const alive = new Set<number>();
    for (const b of this.physics.bodies) {
      alive.add(b.id);
      let mesh = this.meshes.get(b.id);
      if (!mesh) mesh = this.add(b);
      const t = b.body.translation();
      const q = b.body.rotation();
      mesh.position.set(t.x, t.y, t.z);
      mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    for (const [id, mesh] of this.meshes)
      if (!alive.has(id)) {
        this.group.remove(mesh);
        this.meshes.delete(id);
      }
  }

  private add(b: LooseBody): Mesh {
    const mesh = new Mesh(this.geometry[b.kind], this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${b.kind} ${b.id}`;
    this.group.add(mesh);
    this.meshes.set(b.id, mesh);
    return mesh;
  }

  dispose(): void {
    this.geometry.log.dispose();
    this.geometry.crate.dispose();
    this.material.dispose();
  }
}
