import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { PALETTE } from '../data/palette';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

const COUNT = 4;
/** Closer than this and a squirrel goes up its tree (m). */
export const SQUIRREL_SHY = 7;
/** How high it clings when at ease, and where it is lost to sight in the crown (m). */
const PERCH: readonly [number, number] = [1.1, 2.6];
const TOP = 6.5;

const W = PALETTE.woods;

/** A squirrel clinging head-up to a trunk: its belly is at the origin facing -Z (the bark). */
function squirrelGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const body = new IcosahedronGeometry(0.09, 0);
  body.scale(0.8, 1.6, 0.8);
  body.translate(0, 0, 0.07);
  parts.push(painted(body, W.squirrel, 2701));
  const belly = new BoxGeometry(0.07, 0.16, 0.02);
  belly.translate(0, 0, 0.005);
  parts.push(painted(belly, W.squirrelPale, 2702));
  const head = new IcosahedronGeometry(0.055, 0);
  head.translate(0, 0.17, 0.08);
  parts.push(painted(head, W.squirrel, 2703));
  for (const x of [-0.03, 0.03]) {
    const ear = new ConeGeometry(0.015, 0.045, 3);
    ear.translate(x, 0.23, 0.08);
    parts.push(painted(ear, W.squirrel, 2704));
  }
  // The tail: up the back and curled over.
  const tail = new IcosahedronGeometry(0.07, 0);
  tail.scale(0.7, 1.9, 0.7);
  tail.rotateX(-0.5);
  tail.translate(0, -0.13, 0.2);
  parts.push(painted(tail, W.squirrel, 2705));
  const tip = new IcosahedronGeometry(0.06, 0);
  tip.translate(0, 0.0, 0.3);
  parts.push(painted(tip, W.squirrelPale, 2706));
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

export interface SquirrelState {
  /** Angle round the trunk (rad) and height up it (m above the tree's foot). */
  angle: number;
  height: number;
  /** Seconds since it took fright; 0 while at ease. */
  fled: number;
}

/**
 * A squirrel a moment later. Pure, so it can be tested. At ease it keeps to the low trunk,
 * shifting round it now and then; when the player comes close it puts the trunk between them
 * and goes up in a spiral until it is lost in the crown (`height` passes the top).
 * `toPlayer` is the bearing from the tree to the player (rad, atan2(dx, dz)).
 */
export function squirrelStep(
  s: SquirrelState,
  dist: number,
  toPlayer: number,
  time: number,
  slot: number,
  dt: number,
): SquirrelState {
  if (s.fled > 0 || dist < SQUIRREL_SHY) {
    // Round to the far side, and up.
    const away = toPlayer + Math.PI;
    let turn = away - s.angle;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    return {
      angle: s.angle + turn * Math.min(1, dt * 5) + dt * 1.6,
      height: s.height + (2.2 + s.fled * 1.5) * dt,
      fled: s.fled + dt,
    };
  }
  // At ease: every few seconds, a quick shuffle to a new spot on the low trunk.
  const beat = Math.floor(time / 2.8 + slot * 0.6);
  const r = (k: number) => hash32(slot, beat, 0x5c1 + k) / 4294967296;
  const wantA = r(0) * Math.PI * 2;
  const wantH = PERCH[0] + (PERCH[1] - PERCH[0]) * r(1);
  let turn = wantA - s.angle;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const k = Math.min(1, dt * 4);
  return { angle: s.angle + turn * k, height: s.height + (wantH - s.height) * k, fled: 0 };
}

interface Squirrel {
  mesh: Mesh;
  alive: boolean;
  /** The tree it is on: x, y (foot), z and trunk radius. */
  tree: [number, number, number, number];
  state: SquirrelState;
}

/**
 * Squirrels on the trunks of the green forest (forest pass, cosmetic): a few at a time on trees
 * near the player, by day. They watch you from the bark and whip round and up it if you come on.
 */
export class Squirrels {
  readonly group = new Group();
  private readonly list: Squirrel[] = [];
  private readonly geometry = squirrelGeometry();
  private readonly material = createLitMaterial({ name: 'EdenSquirrel' });
  private clock = 0;
  private round = 0;
  private readonly trees: number[] = [];

  /**
   * `trees(x, z, r, out)` fills `out` with [x, y, z, trunkRadius] runs for the climbable trees
   * within `r` of a point.
   */
  constructor(private readonly near: (x: number, z: number, r: number, out: number[]) => void) {
    this.group.name = 'squirrels';
    for (let i = 0; i < COUNT; i++) {
      const mesh = new Mesh(this.geometry, this.material);
      mesh.visible = false;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.list.push({
        mesh,
        alive: false,
        tree: [0, 0, 0, 0.3],
        state: { angle: 0, height: 0, fled: 0 },
      });
    }
  }

  get count(): number {
    let n = 0;
    for (const s of this.list) if (s.alive) n++;
    return n;
  }

  /** How many have not yet taken fright. */
  get calm(): number {
    let n = 0;
    for (const s of this.list) if (s.alive && s.state.fled === 0) n++;
    return n;
  }

  update(dt: number, time: number, player: Vector3, enabled: boolean): void {
    this.clock -= dt;
    const spawn = this.clock <= 0;
    if (spawn) {
      this.clock = 1.1;
      if (enabled) this.near(player.x, player.z, 30, this.trees);
    }
    const trees = this.trees.length / 4;
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i]!;
      const s = q.state;
      if (!q.alive) {
        if (!spawn || !enabled || trees === 0) continue;
        this.round++;
        const o = (hash32(i, this.round, 0x5c9) % trees) * 4;
        const tx = this.trees[o]!;
        const tz = this.trees[o + 2]!;
        // Not a tree you are standing under, and not one that already has a squirrel.
        if (Math.hypot(tx - player.x, tz - player.z) < SQUIRREL_SHY * 1.6) continue;
        if (this.list.some((b) => b.alive && b.tree[0] === tx && b.tree[2] === tz)) continue;
        q.alive = true;
        q.tree = [tx, this.trees[o + 1]!, tz, this.trees[o + 3]!];
        s.angle = (hash32(i, this.round, 0x5ca) / 4294967296) * Math.PI * 2;
        s.height = PERCH[0];
        s.fled = 0;
        q.mesh.visible = true;
      }
      const [tx, ty, tz, tr] = q.tree;
      const dx = player.x - tx;
      const dz = player.z - tz;
      const dist = Math.hypot(dx, dz);
      if (s.height > TOP || dist > 55 || (!enabled && s.fled === 0)) {
        q.alive = false;
        q.mesh.visible = false;
        continue;
      }
      Object.assign(s, squirrelStep(s, dist, Math.atan2(dx, dz), time, i, dt));
      // On the bark at that bearing, belly to the trunk, head up (or along its run).
      const r = tr + 0.02;
      q.mesh.position.set(tx + Math.sin(s.angle) * r, ty + s.height, tz + Math.cos(s.angle) * r);
      q.mesh.rotation.set(0, s.angle, s.fled > 0 ? -0.5 : 0);
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
