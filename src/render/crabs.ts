import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

/** Beach height band crabs keep to (m above sea level). */
export const CRAB_BAND: readonly [number, number] = [0.25, 2.3];
const COUNT = 6;
const SHY = 4.5;
const FAR = 55;

function crabGeometry(): BufferGeometry {
  const shell = '#5b2b24';
  const limb = '#3d1e1a';
  const parts: BufferGeometry[] = [];
  const body = new IcosahedronGeometry(0.16, 0);
  body.scale(1.25, 0.5, 0.95);
  body.translate(0, 0.1, 0);
  parts.push(painted(body, shell, 901));
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 3; i++) {
      const leg = new BoxGeometry(0.2, 0.025, 0.03);
      leg.rotateZ(side * -0.5);
      leg.translate(side * 0.25, 0.06, -0.09 + i * 0.09);
      parts.push(painted(leg, limb, 910 + i));
    }
    const claw = new BoxGeometry(0.09, 0.06, 0.07);
    claw.translate(side * 0.17, 0.1, 0.2);
    parts.push(painted(claw, shell, 920));
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

interface Crab {
  mesh: Mesh;
  alive: boolean;
  heading: number;
}

/** Where a crab goes next. Pure, so it can be tested: flees a near player, otherwise ambles. */
export function crabStep(
  x: number,
  z: number,
  heading: number,
  px: number,
  pz: number,
  time: number,
  slot: number,
  dt: number,
): { x: number; z: number; heading: number } {
  const dx = x - px;
  const dz = z - pz;
  const d = Math.hypot(dx, dz);
  if (d < SHY) {
    // Bolt straight away from the player.
    const k = (2.6 * dt) / Math.max(d, 0.01);
    return { x: x + dx * k, z: z + dz * k, heading: Math.atan2(dz, dx) };
  }
  // Amble: a new direction every few seconds, moving in short bursts.
  const beat = Math.floor(time / 2.5 + slot * 0.37);
  const h = (hash32(slot, beat, 0xc4ab) / 4294967296) * Math.PI * 2;
  const moving = hash32(slot, beat, 0xc4ac) % 3 !== 0;
  const turn = heading + (h - heading) * Math.min(1, dt * 3);
  if (!moving) return { x, z, heading: turn };
  return { x: x + Math.cos(turn) * 0.55 * dt, z: z + Math.sin(turn) * 0.55 * dt, heading: turn };
}

/**
 * A handful of crabs on whatever beach is near (M5, cosmetic). They scuttle sideways, keep to the
 * strand between the water and the grass, and bolt when the player comes close.
 */
export class Crabs {
  readonly group = new Group();
  private readonly crabs: Crab[] = [];
  private readonly geometry = crabGeometry();
  private readonly material = createLitMaterial({ name: 'EdenCrab' });
  private clock = 0;
  private round = 0;

  /** `ground(x, z)`: height of the ground there, or null if it is not loaded. */
  constructor(private readonly ground: (x: number, z: number) => number | null) {
    this.group.name = 'crabs';
    for (let i = 0; i < COUNT; i++) {
      const mesh = new Mesh(this.geometry, this.material);
      mesh.visible = false;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.crabs.push({ mesh, alive: false, heading: 0 });
    }
  }

  get count(): number {
    let n = 0;
    for (const c of this.crabs) if (c.alive) n++;
    return n;
  }

  update(dt: number, time: number, player: Vector3, enabled: boolean): void {
    this.clock -= dt;
    const spawn = this.clock <= 0;
    if (spawn) this.clock = 0.7;
    for (let i = 0; i < this.crabs.length; i++) {
      const c = this.crabs[i]!;
      const m = c.mesh;
      if (!c.alive) {
        if (!spawn || !enabled) continue;
        // Try one spot per crab per tick, somewhere 10–40 m from the player.
        this.round++;
        const a = (hash32(i, this.round, 0xc4a1) / 4294967296) * Math.PI * 2;
        const r = 10 + 30 * (hash32(i, this.round, 0xc4a2) / 4294967296);
        const x = player.x + Math.cos(a) * r;
        const z = player.z + Math.sin(a) * r;
        const y = this.ground(x, z);
        if (y === null || y < CRAB_BAND[0] + 0.15 || y > CRAB_BAND[1] - 0.2) continue;
        c.alive = true;
        c.heading = a;
        m.position.set(x, y, z);
        m.visible = true;
        continue;
      }
      const far = Math.hypot(m.position.x - player.x, m.position.z - player.z);
      if (far > FAR || !enabled) {
        c.alive = false;
        m.visible = false;
        continue;
      }
      const next = crabStep(m.position.x, m.position.z, c.heading, player.x, player.z, time, i, dt);
      c.heading = next.heading;
      const y = this.ground(next.x, next.z);
      // Stay on the strand: do not walk into the sea, up the bank or off loaded ground.
      if (y !== null && y >= CRAB_BAND[0] && y <= CRAB_BAND[1]) m.position.set(next.x, y, next.z);
      // Crabs walk sideways: the body faces across the direction of travel.
      m.rotation.y = -c.heading + Math.PI / 2;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
