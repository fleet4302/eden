import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { CHUNK_SIZE } from '../world/coords';
import type { ChunkGeometrySource } from './collider';

type Rapier = typeof RAPIER_NS;
type RigidBody = RAPIER_NS.RigidBody;
type Collider = RAPIER_NS.Collider;

/** Loose-object physics tuning (M4 checkpoint 3). */
export const PHYSICS = {
  gravity: 18,
  /** Most loose objects alive at once; the oldest is removed to make room. */
  maxBodies: 64,
  /** How strongly water slows things moving through it, and drags them along with a current. */
  waterDrag: 2.2,
  /** Objects further than this from the player are frozen until they come near again (m). */
  activeRange: 110,
} as const;

export type BodyKind = 'log' | 'crate';

/** Shape and weight of each kind. Density is relative to water: under 1 floats. */
export const BODY_SHAPES: Record<
  BodyKind,
  { half: [number, number, number]; radius: number; density: number }
> = {
  // A log is a cylinder along its local Y axis: half = [radius, half length, radius].
  log: { half: [0.24, 1.2, 0.24], radius: 0.24, density: 0.55 },
  crate: { half: [0.4, 0.4, 0.4], radius: 0.4, density: 0.42 },
};

/** Water around a point: surface height (or -Infinity) and current. */
export interface WaterProbe {
  (x: number, y: number, z: number, out: { level: number; flowX: number; flowZ: number }): void;
}

export interface LooseBody {
  id: number;
  kind: BodyKind;
  body: RigidBody;
  /** Fraction of the object under water after the last step (0..1). */
  wet: number;
}

/** A saved loose object. */
export interface SavedBody {
  kind: BodyKind;
  p: [number, number, number];
  q: [number, number, number, number];
}

interface TerrainCollider {
  collider: Collider;
  /** The mesh data it was built from; a different array means the chunk was remeshed. */
  positions: Float32Array;
  /** Step number it was last needed. */
  used: number;
}

/**
 * Rigid bodies for loose things (logs, crates; later boats and the bike), on Rapier. The player
 * is not simulated here: the M3 controller stays in charge and appears to Rapier as a moving
 * capsule that pushes things. Terrain becomes a triangle-mesh collider only for the chunks a
 * body is actually near, rebuilt when that chunk is dug or filled.
 */
export class PhysicsWorld {
  readonly bodies: LooseBody[] = [];
  private readonly world: RAPIER_NS.World;
  private readonly terrain = new Map<string, TerrainCollider>();
  private readonly player: RigidBody;
  private readonly probe = { level: 0, flowX: 0, flowZ: 0 };
  private stepNo = 0;
  private nextId = 1;

  private constructor(
    private readonly R: Rapier,
    private readonly source: ChunkGeometrySource,
    private readonly water: WaterProbe,
  ) {
    this.world = new R.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
    this.player = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    this.world.createCollider(R.ColliderDesc.capsule(0.55, 0.35), this.player);
  }

  /** Loads Rapier (WebAssembly) and builds an empty world. */
  static async create(source: ChunkGeometrySource, water: WaterProbe): Promise<PhysicsWorld> {
    const R = (await import('@dimforge/rapier3d-compat')).default;
    await R.init();
    return new PhysicsWorld(R, source, water);
  }

  /** Add a loose object. Rotation is a quaternion [x, y, z, w]. */
  spawn(
    kind: BodyKind,
    x: number,
    y: number,
    z: number,
    q: [number, number, number, number] = [0, 0, 0, 1],
  ): LooseBody {
    if (this.bodies.length >= PHYSICS.maxBodies) this.remove(this.bodies[0]!);
    const R = this.R;
    const s = BODY_SHAPES[kind];
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] })
        .setLinearDamping(0.05)
        .setAngularDamping(0.6),
    );
    const shape =
      kind === 'log'
        ? R.ColliderDesc.cylinder(s.half[1], s.half[0])
        : R.ColliderDesc.cuboid(s.half[0], s.half[1], s.half[2]);
    this.world.createCollider(shape.setDensity(s.density).setFriction(0.9), body);
    const b: LooseBody = { id: this.nextId++, kind, body, wet: 0 };
    this.bodies.push(b);
    return b;
  }

  remove(b: LooseBody): void {
    const i = this.bodies.indexOf(b);
    if (i < 0) return;
    this.bodies.splice(i, 1);
    this.world.removeRigidBody(b.body);
  }

  clear(): void {
    for (const b of [...this.bodies]) this.remove(b);
  }

  save(): SavedBody[] {
    return this.bodies.map((b) => {
      const p = b.body.translation();
      const q = b.body.rotation();
      return { kind: b.kind, p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] };
    });
  }

  load(list: readonly SavedBody[]): void {
    this.clear();
    for (const s of list) {
      if (!(s.kind in BODY_SHAPES) || !s.p.every(Number.isFinite) || !s.q.every(Number.isFinite))
        continue;
      this.spawn(s.kind, s.p[0], s.p[1], s.p[2], s.q);
    }
  }

  /** One fixed step. `px, py, pz` is the player's feet position. */
  step(dt: number, px: number, py: number, pz: number): void {
    this.stepNo++;
    this.player.setNextKinematicTranslation({ x: px, y: py + 0.9, z: pz });
    const range2 = PHYSICS.activeRange * PHYSICS.activeRange;
    for (const b of this.bodies) {
      const t = b.body.translation();
      const near = (t.x - px) ** 2 + (t.z - pz) ** 2 < range2;
      if (b.body.isEnabled() !== near) b.body.setEnabled(near);
      if (!near) continue;
      this.ensureTerrain(t.x, t.y, t.z);
      this.applyWater(b, dt);
    }
    this.pruneTerrain();
    this.world.timestep = dt;
    this.world.step();
  }

  /** Make sure the chunks around a point have colliders that match their current meshes. */
  private ensureTerrain(x: number, y: number, z: number): void {
    const C = CHUNK_SIZE;
    const pad = 2.5;
    for (let cz = Math.floor((z - pad) / C); cz <= Math.floor((z + pad) / C); cz++)
      for (let cy = Math.floor((y - pad) / C); cy <= Math.floor((y + pad) / C); cy++)
        for (let cx = Math.floor((x - pad) / C); cx <= Math.floor((x + pad) / C); cx++) {
          const key = `${cx},${cy},${cz}`;
          const chunk = this.source.chunkTriangles(cx, cy, cz);
          const have = this.terrain.get(key);
          if (!chunk || chunk.vertexCount < 3) {
            if (have) {
              this.world.removeCollider(have.collider, false);
              this.terrain.delete(key);
            }
            continue;
          }
          if (have && have.positions === chunk.positions) {
            have.used = this.stepNo;
            continue;
          }
          if (have) this.world.removeCollider(have.collider, false);
          const n = chunk.vertexCount;
          const index = new Uint32Array(n);
          for (let i = 0; i < n; i++) index[i] = i;
          const desc = this.R.ColliderDesc.trimesh(chunk.positions.subarray(0, n * 3), index)
            .setTranslation(cx * C, cy * C, cz * C)
            .setFriction(0.9);
          this.terrain.set(key, {
            collider: this.world.createCollider(desc),
            positions: chunk.positions,
            used: this.stepNo,
          });
          // New ground under a resting object: let it react.
          for (const b of this.bodies) b.body.wakeUp();
        }
  }

  private pruneTerrain(): void {
    if (this.stepNo % 120 !== 0) return;
    for (const [key, t] of this.terrain)
      if (this.stepNo - t.used > 240) {
        this.world.removeCollider(t.collider, false);
        this.terrain.delete(key);
      }
  }

  /** Buoyancy, drag and current, sampled at points along the object. */
  private applyWater(b: LooseBody, dt: number): void {
    const s = BODY_SHAPES[b.kind];
    const body = b.body;
    const t = body.translation();
    const q = body.rotation();
    const mass = body.mass();
    const v = body.linvel();
    // Sample points: both ends and the middle of a log, the centre of a crate.
    const n = b.kind === 'log' ? 3 : 1;
    let wet = 0;
    for (let i = 0; i < n; i++) {
      const along = n === 1 ? 0 : (i - 1) * s.half[1] * 0.8;
      // Local Y axis rotated by q.
      const ax = 2 * (q.x * q.y - q.w * q.z);
      const ay = 1 - 2 * (q.x * q.x + q.z * q.z);
      const az = 2 * (q.y * q.z + q.w * q.x);
      const x = t.x + ax * along;
      const y = t.y + ay * along;
      const z = t.z + az * along;
      this.water(x, y, z, this.probe);
      const level = this.probe.level;
      const frac = Math.max(0, Math.min(1, (level - (y - s.radius)) / (2 * s.radius)));
      if (frac <= 0) continue;
      wet += frac / n;
      const share = mass / n;
      // Fully under water an object is pushed up by the weight of water it displaces.
      const up = (share / s.density) * PHYSICS.gravity * frac;
      const k = PHYSICS.waterDrag * share * frac;
      body.applyImpulseAtPoint(
        {
          x: k * (this.probe.flowX - v.x) * dt,
          y: (up - k * 4 * v.y) * dt,
          z: k * (this.probe.flowZ - v.z) * dt,
        },
        { x, y, z },
        true,
      );
    }
    b.wet = wet;
    // Water also calms spinning.
    body.setAngularDamping(0.6 + 3 * wet);
  }

  dispose(): void {
    this.world.free();
  }
}
