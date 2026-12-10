import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  TetrahedronGeometry,
  Vector3,
} from 'three';
import { hash32 } from '../core/hash';

const MAX = 96;

/**
 * Bits that fly when something is struck (feel pass B): wood chips from an axe, stone from a
 * pick, earth off a shovel. One instanced mesh, a fixed number of bits, no allocation per hit.
 */
export class Chips {
  readonly mesh: InstancedMesh;
  private readonly pos = new Float32Array(MAX * 3);
  private readonly vel = new Float32Array(MAX * 3);
  private readonly life = new Float32Array(MAX);
  private readonly size = new Float32Array(MAX);
  private next = 0;
  private seed = 1;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly c = new Color();
  /** How many bits are in the air. */
  alive = 0;

  constructor() {
    this.mesh = new InstancedMesh(
      new TetrahedronGeometry(0.06, 0),
      new MeshLambertMaterial({ flatShading: true }),
      MAX,
    );
    this.mesh.frustumCulled = false;
    this.mesh.name = 'chips';
    this.mesh.count = MAX;
    this.s.set(0, 0, 0);
    this.m.compose(this.p, this.q, this.s);
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.c.set('#000000'));
    }
  }

  private rnd(): number {
    this.seed = hash32(this.seed, 0xc41);
    return this.seed / 4294967296;
  }

  /** Throw `n` bits of this colour from a point, mostly up and away along (nx, ny, nz). */
  burst(
    x: number,
    y: number,
    z: number,
    hex: string,
    n: number,
    nx = 0,
    ny = 1,
    nz = 0,
    speed = 2.6,
  ): void {
    this.c.set(hex);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i * 3] = x + (this.rnd() - 0.5) * 0.2;
      this.pos[i * 3 + 1] = y + (this.rnd() - 0.5) * 0.2;
      this.pos[i * 3 + 2] = z + (this.rnd() - 0.5) * 0.2;
      this.vel[i * 3] = (nx + (this.rnd() - 0.5) * 1.4) * speed;
      this.vel[i * 3 + 1] = (ny * 0.6 + 0.5 + this.rnd() * 0.8) * speed;
      this.vel[i * 3 + 2] = (nz + (this.rnd() - 0.5) * 1.4) * speed;
      this.life[i] = 0.55 + this.rnd() * 0.45;
      this.size[i] = 0.6 + this.rnd() * 1.1;
      const shade = 0.8 + this.rnd() * 0.35;
      this.mesh.setColorAt(i, this.c.clone().multiplyScalar(shade));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      const o = i * 3;
      this.vel[o + 1]! -= 9.8 * dt;
      this.pos[o]! += this.vel[o]! * dt;
      this.pos[o + 1]! += this.vel[o + 1]! * dt;
      this.pos[o + 2]! += this.vel[o + 2]! * dt;
      const gone = this.life[i]! <= 0;
      const sc = gone ? 0 : this.size[i]! * Math.min(1, this.life[i]! * 4);
      this.p.set(this.pos[o]!, this.pos[o + 1]!, this.pos[o + 2]);
      this.q.set(Math.sin(this.life[i]! * 9), Math.cos(this.life[i]! * 7), 0, 1).normalize();
      this.s.set(sc, sc, sc);
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
      if (!gone) alive++;
    }
    if (alive > 0 || this.alive > 0) this.mesh.instanceMatrix.needsUpdate = true;
    this.alive = alive;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
  }
}
