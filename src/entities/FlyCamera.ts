import { Vector3, type PerspectiveCamera } from 'three';
import type { InputState } from '../core/input';
import type { Settings } from '../core/settings';

const HALF_PI = Math.PI / 2;

/** Free-fly debug camera (M1). WASD + Space/Q, Shift = boost, wheel = base speed. */
export class FlyCamera {
  yaw = 0;
  pitch = 0;
  /** Base speed in m/s. */
  speed = 20;
  readonly boost = 8;
  readonly forward = new Vector3(0, 0, -1);
  private readonly move = new Vector3();

  constructor(readonly camera: PerspectiveCamera) {
    camera.rotation.order = 'YXZ';
  }

  /** Move the camera; yaw/pitch (degrees) are kept as they are when omitted. */
  setPose(x: number, y: number, z: number, yawDeg?: number, pitchDeg?: number): void {
    this.camera.position.set(x, y, z);
    if (yawDeg !== undefined) this.yaw = (yawDeg * Math.PI) / 180;
    if (pitchDeg !== undefined) this.pitch = (pitchDeg * Math.PI) / 180;
    this.apply();
  }

  /** Point the camera at a world position. */
  lookAt(x: number, y: number, z: number): void {
    const p = this.camera.position;
    const dx = x - p.x;
    const dy = y - p.y;
    const dz = z - p.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.apply();
  }

  update(dt: number, input: InputState, settings: Readonly<Settings>, lookEnabled: boolean): void {
    if (lookEnabled) {
      const k = 0.0022 * settings.mouseSensitivity;
      this.yaw -= input.mouseDX * k;
      this.pitch -= input.mouseDY * k * (settings.invertY ? -1 : 1);
      this.pitch = Math.max(-HALF_PI + 0.01, Math.min(HALF_PI - 0.01, this.pitch));
    }
    if (input.wheel !== 0) {
      this.speed = Math.max(2, Math.min(400, this.speed * Math.pow(1.2, -input.wheel)));
    }
    this.apply();

    const f = input.axis('moveBack', 'moveForward');
    const r = input.axis('moveLeft', 'moveRight');
    const u = input.axis('descend', 'jump');
    if (f === 0 && r === 0 && u === 0) return;
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    // forward on the look vector, strafe on the horizon, up/down on world Y
    this.move.copy(this.forward).multiplyScalar(f);
    this.move.x += cy * r;
    this.move.z += -sy * r;
    this.move.y += u;
    const len = this.move.length();
    if (len === 0) return;
    const v = this.speed * (input.isDown('sprint') ? this.boost : 1) * dt;
    this.camera.position.addScaledVector(this.move, v / len);
  }

  private apply(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    const cp = Math.cos(this.pitch);
    this.forward.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
}
