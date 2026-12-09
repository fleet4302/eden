import {
  Color,
  DirectionalLight,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
} from 'three';
import { PALETTE } from '../data/palette';

/**
 * M0 test object: a faceted, palette-coloured icosahedron with one warm key light and a
 * hemisphere fill. Rotation is a pure function of simulation time, so shots are deterministic.
 * Temporary — replaced by the world in M1.
 */
export class TestScene {
  readonly root: Object3D[];
  private readonly mesh: Mesh<IcosahedronGeometry, MeshLambertMaterial>;
  private readonly sun: DirectionalLight;
  private readonly hemi: HemisphereLight;

  constructor() {
    this.mesh = new Mesh(
      new IcosahedronGeometry(1, 1),
      new MeshLambertMaterial({ color: new Color(PALETTE.terrain.coastalRock), flatShading: true }),
    );
    this.mesh.name = 'test-cube';
    this.sun = new DirectionalLight(new Color(PALETTE.world.amber), 2.2);
    this.sun.position.set(3, 4, 2);
    this.hemi = new HemisphereLight(
      new Color(PALETTE.hemi.noonSky),
      new Color(PALETTE.hemi.nightGround),
      1.1,
    );
    this.root = [this.mesh, this.sun, this.hemi];
  }

  /** Angle in radians at sim time t (seconds). */
  static angleAt(t: number): { x: number; y: number } {
    return { x: t * 0.21, y: t * 0.47 };
  }

  update(t: number): void {
    const a = TestScene.angleAt(t);
    this.mesh.rotation.set(a.x, a.y, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.sun.dispose();
    this.hemi.dispose();
  }
}
