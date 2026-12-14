import { Vector3 } from 'three';
import { PLAYER } from '../data/player';
import type { TerrainCollider } from '../physics/collider';
import { SEA_LEVEL, WORLD_Y_MAX, WORLD_Y_MIN } from '../world/coords';

const HALF_PI = Math.PI / 2;
const P = PLAYER;

/** What the player wants to do this step. Axes are -1..1 and may be analogue (touch stick). */
export interface MoveIntent {
  forward: number;
  right: number;
  jump: boolean;
  /** Jump was pressed since the last step (not just held). */
  jumpPressed: boolean;
  descend: boolean;
  sprint: boolean;
}

/** Water surface height and current at a point. */
export interface WaterAt {
  level: number;
  flowX: number;
  flowZ: number;
}
const STILL_SEA: WaterAt = { level: SEA_LEVEL, flowX: 0, flowZ: 0 };

function approach(cur: number, target: number, maxDelta: number): number {
  const d = target - cur;
  return d > maxDelta ? cur + maxDelta : d < -maxDelta ? cur - maxDelta : target;
}

/**
 * Walking, jumping, swimming player (M3). `pos` is the feet position.
 *
 * The body is a capsule that starts one step-height above the feet, so low ledges pass under
 * it; rays cast down from inside the body find the ground and lift the feet onto it. Simulation
 * runs at the fixed step; the camera reads an interpolated position.
 */
export class Player {
  /** How much of your pace the ground lets you keep (1 = all of it; mud takes half). */
  drag = 1;
  /** Length of stride: a tall body covers a little more ground (character creation). */
  stride = 1;
  readonly pos = new Vector3();
  readonly prev = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  pitch = 0;
  grounded = false;
  swimming = false;
  readonly forward = new Vector3(0, 0, -1);
  private readonly cap: [number, number, number] = [0, 0, 0];
  /**
   * Things that are not terrain but still block the way (tree trunks, boulders). Called with
   * the feet position after each move; it pushes the position out sideways and returns true if
   * it had to.
   */
  obstacles: ((feet: Vector3, radius: number) => boolean) | null = null;

  setPose(x: number, y: number, z: number, yawDeg?: number, pitchDeg?: number): void {
    this.pos.set(x, y, z);
    this.prev.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.grounded = false;
    if (yawDeg !== undefined) this.yaw = (yawDeg * Math.PI) / 180;
    if (pitchDeg !== undefined) this.pitch = (pitchDeg * Math.PI) / 180;
    this.updateForward();
  }

  look(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const k = 0.0022 * sensitivity;
    this.yaw -= dx * k;
    this.pitch -= dy * k * (invertY ? -1 : 1);
    this.pitch = Math.max(-HALF_PI + 0.01, Math.min(HALF_PI - 0.01, this.pitch));
    this.updateForward();
  }

  private updateForward(): void {
    const cp = Math.cos(this.pitch);
    this.forward.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  /** Interpolated eye position for rendering. */
  eye(alpha: number, out: Vector3): Vector3 {
    out.lerpVectors(this.prev, this.pos, alpha);
    out.y += P.eyeHeight;
    return out;
  }

  /** Distance from a point to the body's centre line minus the body radius (for keep-clear). */
  distanceTo(x: number, y: number, z: number): number {
    const cy = Math.min(this.pos.y + P.height, Math.max(this.pos.y, y));
    return Math.hypot(x - this.pos.x, y - cy, z - this.pos.z) - P.radius;
  }

  /**
   * One fixed simulation step. Does nothing until the ground under the player is loaded.
   * `water` is the water surface and current where the player stands (sea, river or lake).
   */
  fixedUpdate(
    dt: number,
    intent: MoveIntent,
    world: TerrainCollider,
    terrainReady: boolean,
    water: Readonly<WaterAt> = STILL_SEA,
  ): void {
    this.prev.copy(this.pos);
    if (!terrainReady) return;
    const pos = this.pos;
    const vel = this.vel;

    const level = water.level;
    this.swimming = pos.y + P.swimDepth < level;
    // How much of the body the current can push (0 = dry, 1 = swimming).
    const wet = Math.max(0, Math.min(1, (level - pos.y) / P.swimDepth));

    // Horizontal: accelerate toward the wished velocity.
    let f = intent.forward;
    let r = intent.right;
    const len = Math.hypot(f, r);
    if (len > 1) {
      f /= len;
      r /= len;
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const speed =
      (this.swimming ? P.swimSpeed : intent.sprint ? P.sprintSpeed : P.walkSpeed) *
      this.drag *
      this.stride;
    const accel = this.swimming ? P.swimAccel : this.grounded ? P.groundAccel : P.airAccel;
    vel.x = approach(vel.x, (-sin * f + cos * r) * speed + water.flowX * wet, accel * dt);
    vel.z = approach(vel.z, (-cos * f - sin * r) * speed + water.flowZ * wet, accel * dt);

    // Vertical.
    let jumped = false;
    if (this.swimming) {
      let target: number;
      if (intent.jump) target = P.swimVertical;
      else if (intent.descend) target = -P.swimVertical;
      else target = Math.max(-1.5, Math.min(1.5, (level + P.floatFeetY - pos.y) * 3));
      vel.y = approach(vel.y, target, 14 * dt);
    } else {
      if (this.grounded && intent.jumpPressed) {
        vel.y = P.jumpSpeed;
        jumped = true;
      } else {
        vel.y = Math.max(-P.terminal, vel.y - P.gravity * dt);
      }
    }
    const wasGrounded = this.grounded && !jumped;
    this.grounded = false;

    // Move in small steps so a fast fall cannot skip through thin ground.
    const steps = Math.max(1, Math.ceil((vel.length() * dt) / 0.25));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      pos.addScaledVector(vel, sdt);
      this.collide(world);
      this.obstacles?.(pos, P.radius);
      this.findGround(world, sdt, wasGrounded || this.grounded);
    }

    // Safety net: never leave the world.
    if (pos.y < WORLD_Y_MIN - 4) {
      const hit = world.raycast(pos.x, WORLD_Y_MAX, pos.z, 0, -1, 0, WORLD_Y_MAX - WORLD_Y_MIN);
      pos.y = hit ? hit.y + 0.1 : level;
      vel.set(0, 0, 0);
      this.prev.copy(pos);
    }
  }

  private collide(world: TerrainCollider): void {
    const pos = this.pos;
    const vel = this.vel;
    const lift = P.stepHeight + P.radius;
    const cap = this.cap;
    cap[0] = pos.x;
    cap[1] = pos.y + lift;
    cap[2] = pos.z;
    const c = world.resolveCapsule(cap, P.height - P.radius - lift, P.radius);
    if (!c.hit) return;
    pos.set(cap[0], cap[1] - lift, cap[2]);
    // Remove the part of the velocity that points into what we hit.
    const pl = Math.hypot(c.pushX, c.pushY, c.pushZ);
    if (pl > 1e-6) {
      const nx = c.pushX / pl;
      const ny = c.pushY / pl;
      const nz = c.pushZ / pl;
      const vn = vel.x * nx + vel.y * ny + vel.z * nz;
      if (vn < 0) {
        vel.x -= nx * vn;
        vel.y -= ny * vn;
        vel.z -= nz * vn;
      }
    }
  }

  private findGround(world: TerrainCollider, dt: number, wasGrounded: boolean): void {
    const pos = this.pos;
    const vel = this.vel;
    if (vel.y > 0.1) return;
    const top = P.stepHeight + P.radius;
    const snap = wasGrounded && !this.swimming ? 0.4 : 0.03;
    let best = -Infinity;
    for (let i = 0; i < 5; i++) {
      const ox = i === 1 ? 0.22 : i === 2 ? -0.22 : 0;
      const oz = i === 3 ? 0.22 : i === 4 ? -0.22 : 0;
      const hit = world.raycast(pos.x + ox, pos.y + top, pos.z + oz, 0, -1, 0, top + snap);
      if (!hit || hit.ny < P.walkableNy) continue;
      if (hit.y > pos.y + P.stepHeight + 0.05) continue;
      if (hit.y > best) best = hit.y;
    }
    if (best === -Infinity) return;
    // Step up smoothly, drop onto lower ground at once.
    pos.y = best > pos.y ? Math.min(best, pos.y + 9 * dt) : best;
    vel.y = 0;
    this.grounded = true;
  }
}
