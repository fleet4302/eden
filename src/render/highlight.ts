import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
} from 'three';
import { outlineGeometry } from './viewmodel';

/** Lantern amber, pushed past white so it survives the grade and catches a little bloom. */
const AMBER = '#ffb347';

/**
 * A thin amber line round whatever you can act on (feel pass C). One mesh, re-pointed at the
 * thing in front of you: an inside-out shell a few centimetres larger than the object, so only
 * its rim shows.
 */
export class Highlight {
  readonly mesh: Mesh;
  private readonly shells = new Map<string, BufferGeometry>();
  private oneOff: BufferGeometry | null = null;
  private readonly ring: BufferGeometry;
  private readonly log: BufferGeometry;

  constructor() {
    const mat = new MeshBasicMaterial({ color: AMBER, side: BackSide, fog: false });
    mat.color.multiplyScalar(1.15);
    this.mesh = new Mesh(new BufferGeometry(), mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.ring = new TorusGeometry(0.42, 0.018, 5, 28).rotateX(Math.PI / 2);
    this.log = outlineGeometry(new CylinderGeometry(0.24, 0.24, 2.4, 10), 0.02);
  }

  /** Round a plant or rock: `source` is its model, cached under `key`. */
  prop(
    key: string,
    source: () => BufferGeometry,
    x: number,
    y: number,
    z: number,
    scale: number,
    yaw: number,
  ): void {
    let g = this.shells.get(key);
    if (!g) {
      g = outlineGeometry(source(), 0.03);
      this.shells.set(key, g);
    }
    this.point(g);
    this.mesh.position.set(x, y, z);
    this.mesh.quaternion.setFromAxisAngle(this.mesh.up, yaw);
    this.mesh.scale.setScalar(scale);
  }

  /** A ring on the ground round something small. */
  spot(x: number, y: number, z: number): void {
    this.point(this.ring);
    this.mesh.position.set(x, y + 0.06, z);
    this.mesh.quaternion.identity();
    this.mesh.scale.setScalar(1);
  }

  /** Round a loose log lying anywhere. */
  body(x: number, y: number, z: number, q: { x: number; y: number; z: number; w: number }): void {
    this.point(this.log);
    this.mesh.position.set(x, y, z);
    this.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    this.mesh.scale.setScalar(1);
  }

  /** Round a shape given as loose world-space triangles (a door). */
  triangles(key: string, tris: number[]): void {
    if (this.oneOffKey !== key) {
      this.oneOff?.dispose();
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(tris), 3));
      g.computeVertexNormals();
      this.oneOff = outlineGeometry(g, 0.03);
      g.dispose();
      this.oneOffKey = key;
    }
    this.point(this.oneOff!);
    this.mesh.position.set(0, 0, 0);
    this.mesh.quaternion.identity();
    this.mesh.scale.setScalar(1);
  }
  private oneOffKey = '';

  hide(): void {
    this.mesh.visible = false;
  }

  private point(g: BufferGeometry): void {
    this.mesh.geometry = g;
    this.mesh.visible = true;
  }

  dispose(): void {
    for (const g of this.shells.values()) g.dispose();
    this.oneOff?.dispose();
    this.ring.dispose();
    this.log.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
  }
}
