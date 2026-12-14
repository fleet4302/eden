import { type BufferGeometry, Group, IcosahedronGeometry, Mesh, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { PALETTE } from '../data/palette';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

/** Closer than this and a frog goes in (m). */
export const FROG_SHY = 4.5;
const COUNT = 7;
const FAR = 45;
/** Seconds a jump takes. */
const JUMP = 0.45;

export interface FrogSpot {
  /** Where it sits. */
  x: number;
  y: number;
  z: number;
  /** The water it will jump into. */
  wx: number;
  wz: number;
}

/**
 * Looks for a place a frog would sit: wet margin a hand above the water, with open water within
 * a jump of it. `bed(x, z)` is the ground height against the water table (null if not loaded).
 * Pure, so it can be tested.
 */
export function frogSpot(
  bed: (x: number, z: number) => number | null,
  x: number,
  z: number,
  salt: number,
): FrogSpot | null {
  const y = bed(x, z);
  if (y === null || y < 0.04 || y > 0.5) return null;
  for (let i = 0; i < 6; i++) {
    const a = ((hash32(salt, i, 0x7f01) / 4294967296) * 2 + i / 3) * Math.PI;
    const wx = x + Math.cos(a) * 1.8;
    const wz = z + Math.sin(a) * 1.8;
    const w = bed(wx, wz);
    if (w !== null && w < -0.1) return { x, y, z, wx, wz };
  }
  return null;
}

function frogGeometry(): BufferGeometry {
  const M = PALETTE.marsh;
  const body = new IcosahedronGeometry(0.07, 0);
  body.scale(1, 0.7, 1.3);
  body.translate(0, 0.05, 0);
  const head = new IcosahedronGeometry(0.045, 0);
  head.translate(0, 0.075, 0.08);
  const parts = [painted(body, M.frog, 1401), painted(head, M.frog, 1402)];
  for (const x of [-0.06, 0.06]) {
    const leg = new IcosahedronGeometry(0.035, 0);
    leg.scale(0.8, 0.6, 1.5);
    leg.translate(x, 0.025, -0.05);
    parts.push(painted(leg, M.sedge, 1403));
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

interface Frog {
  mesh: Mesh;
  spot: FrogSpot;
  /** 0 sitting; above 0, seconds into its jump. */
  jump: number;
  alive: boolean;
}

/**
 * Frogs on the marsh's wet margins (marsh pass; user: "frogs that plop into the water").
 * They sit still at the water's edge and go in as you come up. Cosmetic.
 */
export class Frogs {
  readonly group = new Group();
  private readonly frogs: Frog[] = [];
  private readonly geometry = frogGeometry();
  private readonly material = createLitMaterial({ name: 'EdenFrog' });
  private clock = 0;
  private round = 0;
  /** Where frogs went in since the caller last looked (x, z pairs); the caller clears it. */
  readonly plops: number[] = [];

  /** `bed(x, z)`: ground height against the water table there, or null if not loaded. */
  constructor(private readonly bed: (x: number, z: number) => number | null) {
    this.group.name = 'frogs';
    for (let i = 0; i < COUNT; i++) {
      const mesh = new Mesh(this.geometry, this.material);
      mesh.visible = false;
      this.group.add(mesh);
      this.frogs.push({ mesh, spot: { x: 0, y: 0, z: 0, wx: 0, wz: 0 }, jump: 0, alive: false });
    }
  }

  /** How many are sitting out. */
  get sitting(): number {
    let n = 0;
    for (const f of this.frogs) if (f.alive && f.jump === 0) n++;
    return n;
  }

  /** Where the sitting ones are (for tests). */
  spots(): FrogSpot[] {
    return this.frogs.filter((f) => f.alive && f.jump === 0).map((f) => f.spot);
  }

  update(dt: number, time: number, player: Vector3, enabled: boolean, loud: boolean): void {
    this.clock -= dt;
    const spawn = this.clock <= 0;
    if (spawn) this.clock = 0.5;
    const shy = loud ? FROG_SHY * 1.8 : FROG_SHY;
    for (let i = 0; i < this.frogs.length; i++) {
      const f = this.frogs[i]!;
      if (!f.alive) {
        if (!spawn || !enabled) continue;
        // A few tries each tick: margins are thin, most points miss.
        for (let k = 0; k < 4 && !f.alive; k++) {
          this.round++;
          const a = (hash32(i, this.round, 0x7f11) / 4294967296) * Math.PI * 2;
          const r = 9 + 20 * (hash32(i, this.round, 0x7f12) / 4294967296);
          const s = frogSpot(this.bed, player.x + Math.cos(a) * r, player.z + Math.sin(a) * r, i);
          if (!s) continue;
          f.spot = s;
          f.alive = true;
          f.jump = 0;
          f.mesh.visible = true;
          f.mesh.position.set(s.x, s.y, s.z);
          // Facing the water it will go into.
          f.mesh.rotation.set(0, Math.atan2(s.wx - s.x, s.wz - s.z), 0);
        }
        continue;
      }
      const s = f.spot;
      const d = Math.hypot(s.x - player.x, s.z - player.z);
      if (f.jump === 0) {
        if (d > FAR || !enabled) {
          f.alive = false;
          f.mesh.visible = false;
        } else if (d < shy) f.jump = 0.0001;
        else {
          // The throat goes; nothing else moves.
          const b = 1 + 0.06 * Math.sin(time * 5 + i * 1.9);
          f.mesh.scale.set(b, 1, b);
        }
        continue;
      }
      f.jump += dt;
      const t = Math.min(1, f.jump / JUMP);
      f.mesh.position.set(
        s.x + (s.wx - s.x) * t,
        s.y + (0 - s.y) * t + 0.45 * Math.sin(Math.PI * t),
        s.z + (s.wz - s.z) * t,
      );
      f.mesh.rotation.x = -0.6 + 1.4 * t;
      if (t >= 1) {
        this.plops.push(s.wx, s.wz);
        f.alive = false;
        f.mesh.visible = false;
      }
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
