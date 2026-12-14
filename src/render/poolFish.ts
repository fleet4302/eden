import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { hash32 } from '../core/hash';
import { POOL_SWIM, POOL_WATER, poolFishGeometry } from './coastModels';
import { createLitMaterial } from './edenLit';

/** Fish to a pool, and the most pools drawn at once (the nearest ones). */
export const FISH_PER_POOL = 3;
const POOLS = 8;
const UP = new Vector3(0, 1, 0);

/**
 * Where one pool fish is at a moment: it idles round the pool in its own lazy circle and now
 * and then darts across. Pure, so it can be tested. `pool` is [x, y, z, yaw, scale] of the tide
 * pool prop; returns the fish's place and the way it faces (radians, 0 = +Z).
 */
export function poolFishPose(
  pool: readonly [number, number, number, number, number],
  slot: number,
  time: number,
): { x: number; y: number; z: number; heading: number } {
  const [px, py, pz, , scale] = pool;
  const seed = hash32(Math.round(px * 7), Math.round(pz * 7), slot, 0xf15);
  const r01 = (k: number) => hash32(seed, k) / 4294967296;
  const way = r01(0) < 0.5 ? -1 : 1;
  const speed = 0.35 + 0.5 * r01(1);
  // Every few seconds a burst of speed: the angle jumps on along the same circle.
  const beat = time / (3 + 2 * r01(2)) + r01(3);
  const dart = Math.min(1, (beat - Math.floor(beat)) * 6);
  const a = r01(4) * 6.283 + way * (time * speed + (Math.floor(beat) + dart) * 0.9);
  const r = POOL_SWIM * scale * (0.3 + 0.55 * r01(5) + 0.12 * Math.sin(time * 0.6 + slot));
  return {
    x: px + Math.cos(a) * r,
    y: py + (POOL_WATER + 0.004 * slot) * scale,
    z: pz + Math.sin(a) * r,
    // Tangent to the circle, the way it is going.
    heading: Math.atan2(-Math.sin(a) * way, Math.cos(a) * way),
  };
}

/** The small fish caught in tide pools near the player (coast pass fixes): they swim. */
export class PoolFish {
  readonly mesh: InstancedMesh;
  private readonly pools: number[] = [];
  private refresh = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3(1, 1, 1);

  /** `near(x, z, r, out)` fills `out` with [x, y, z, yaw, scale] runs of the pools in range. */
  constructor(private readonly near: (x: number, z: number, r: number, out: number[]) => void) {
    this.mesh = new InstancedMesh(
      poolFishGeometry(),
      createLitMaterial({ name: 'EdenPoolFish' }),
      POOLS * FISH_PER_POOL,
    );
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'pool fish';
  }

  /** Fish being drawn. */
  get count(): number {
    return this.mesh.count;
  }

  update(dt: number, time: number, x: number, z: number): void {
    this.refresh -= dt;
    if (this.refresh <= 0) {
      this.refresh = 1;
      this.near(x, z, 28, this.pools);
    }
    const n = Math.min(POOLS, this.pools.length / 5);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      const pool = [
        this.pools[o]!,
        this.pools[o + 1]!,
        this.pools[o + 2]!,
        this.pools[o + 3]!,
        this.pools[o + 4]!,
      ] as const;
      for (let f = 0; f < FISH_PER_POOL; f++) {
        const pose = poolFishPose(pool, f, time);
        this.p.set(pose.x, pose.y, pose.z);
        this.q.setFromAxisAngle(UP, pose.heading);
        this.s.setScalar(pool[4]);
        this.mesh.setMatrixAt(k++, this.m.compose(this.p, this.q, this.s));
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as { dispose(): void }).dispose();
  }
}
