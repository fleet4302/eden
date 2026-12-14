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

/** Ground heights gulls will stand on (m above sea level): the strand and low rocks. */
export const GULL_BAND: readonly [number, number] = [0.3, 4.5];
const COUNT = 9;
/** Closer than this and they go up (m). Running or a gunshot doubles it. */
export const GULL_SHY = 8;
const FAR = 70;
/** Seconds a gull stays in the air before it is gone out to sea. */
const FLIGHT = 9;

const P = PALETTE.coast;

/** What kind of bird a flock is: how it looks, where it will stand, how easily it is put up. */
export interface Species {
  name: string;
  /** Body, wing, wing tip and tail, beak and legs. */
  colours: { gull: string; gullWing: string; gullTip: string; gullBeak: string };
  /** Size against a gull. */
  scale: number;
  count: number;
  /** Ground heights it will stand on (m above sea level). */
  band: readonly [number, number];
  /** Closer than this and it goes up (m). */
  shy: number;
  /** A wader: legs this long (m) and a long neck, so it can stand in water to the knee. */
  tall?: number;
}

export const GULL: Species = {
  name: 'gulls',
  colours: P,
  scale: 1,
  count: COUNT,
  band: GULL_BAND,
  shy: GULL_SHY,
};
/** Crows on the forest floor and in clearings (forest pass). */
export const CROW: Species = {
  name: 'crows',
  colours: {
    gull: PALETTE.woods.crow,
    gullWing: PALETTE.woods.crow,
    gullTip: PALETTE.woods.soot,
    gullBeak: PALETTE.woods.soot,
  },
  scale: 0.9,
  count: 5,
  band: [2.6, 60],
  shy: 9,
};
/** Small brown birds that feed on the ground in a little flock and burst up together. */
export const SPARROW: Species = {
  name: 'small birds',
  colours: {
    gull: PALETTE.woods.sparrowPale,
    gullWing: PALETTE.woods.sparrow,
    gullTip: PALETTE.woods.sparrow,
    gullBeak: PALETTE.woods.soot,
  },
  scale: 0.42,
  count: 8,
  band: [2.6, 60],
  shy: 6,
};

/**
 * Herons in the marsh shallows (marsh pass): grey, tall, standing in water to the knee, alone
 * or in twos. They go up early and heavily.
 */
export const HERON: Species = {
  name: 'herons',
  colours: {
    gull: PALETTE.marsh.heron,
    gullWing: PALETTE.marsh.heronDark,
    gullTip: PALETTE.marsh.heronDark,
    gullBeak: PALETTE.marsh.heronBeak,
  },
  scale: 1.5,
  count: 4,
  // The bed it stands on: from knee-deep to the wet margin.
  band: [-0.55, 0.45],
  shy: 13,
  tall: 0.62,
};

function bodyGeometry(C: Species['colours'], tall = 0): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // A wader's body rides up on its legs.
  const lift = tall > 0 ? tall - 0.17 : 0;
  const body = new IcosahedronGeometry(0.16, 0);
  body.scale(0.8, 0.75, 1.45);
  body.translate(0, 0.27, 0);
  parts.push(painted(body, C.gull, 1301));
  const back = new BoxGeometry(0.2, 0.05, 0.3);
  back.translate(0, 0.36, -0.04);
  parts.push(painted(back, C.gullWing, 1302));
  const head = new IcosahedronGeometry(0.075, 0);
  head.translate(0, 0.44, 0.2);
  parts.push(painted(head, C.gull, 1303));
  const beak = new ConeGeometry(0.025, 0.11, 4);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, 0.43, 0.31);
  parts.push(painted(beak, C.gullBeak, 1304));
  const tail = new BoxGeometry(0.1, 0.02, 0.16);
  tail.translate(0, 0.29, -0.28);
  parts.push(painted(tail, C.gullTip, 1305));
  for (const x of [-0.045, 0.045]) {
    const leg = new BoxGeometry(0.015, 0.17, 0.015);
    leg.translate(x, 0.085, 0.02);
    parts.push(painted(leg, C.gullBeak, 1306));
  }
  if (lift > 0) {
    for (const p of parts) p.translate(0, lift, 0);
    for (const x of [-0.045, 0.045]) {
      const leg = new BoxGeometry(0.015, lift + 0.02, 0.015);
      leg.translate(x, lift / 2, 0.02);
      parts.push(painted(leg, C.gullBeak, 1307));
    }
    // The neck, drawn back in an S, and a longer bill.
    const neck = new BoxGeometry(0.04, 0.3, 0.04);
    neck.rotateX(0.5);
    neck.translate(0, lift + 0.5, 0.16);
    parts.push(painted(neck, C.gull, 1308));
    const bill = new ConeGeometry(0.02, 0.2, 4);
    bill.rotateX(Math.PI / 2);
    bill.translate(0, lift + 0.62, 0.38);
    parts.push(painted(bill, C.gullBeak, 1309));
    const crown = new IcosahedronGeometry(0.06, 0);
    crown.translate(0, lift + 0.64, 0.24);
    parts.push(painted(crown, C.gullTip, 1310));
  }
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

/** One wing, hinged at the origin and reaching out along +X. */
function wingGeometry(C: Species['colours']): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const inner = new BoxGeometry(0.34, 0.025, 0.2);
  inner.translate(0.17, 0, 0);
  parts.push(painted(inner, C.gullWing, 1311));
  const outer = new BoxGeometry(0.3, 0.02, 0.13);
  outer.translate(0.48, 0, -0.03);
  parts.push(painted(outer, C.gullTip, 1312));
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

export interface GullState {
  x: number;
  y: number;
  z: number;
  /** Radians; the bird faces (sin, cos) of this. */
  heading: number;
  /** Seconds in the air; 0 while standing. */
  air: number;
}

/**
 * Where a gull is a moment later. Pure, so it can be tested. Standing birds shuffle and turn;
 * a bird that is disturbed climbs away from whatever startled it, then drifts out and is gone
 * (`air` passes FLIGHT).
 */
export function gullStep(
  g: GullState,
  px: number,
  pz: number,
  shy: number,
  time: number,
  slot: number,
  dt: number,
): GullState {
  const dx = g.x - px;
  const dz = g.z - pz;
  const d = Math.hypot(dx, dz);
  if (g.air > 0 || d < shy) {
    const air = g.air + dt;
    // Away from the player, curving a little so a flock fans out.
    const away = g.air > 0 ? g.heading : Math.atan2(dx, dz) + ((slot % 3) - 1) * 0.5;
    const heading = away + Math.sin(time * 0.6 + slot) * 0.25 * dt;
    const speed = Math.min(7.5, 2 + air * 4);
    const climb = air < 3 ? 2.4 : 0.5;
    return {
      x: g.x + Math.sin(heading) * speed * dt,
      y: g.y + climb * dt,
      z: g.z + Math.cos(heading) * speed * dt,
      heading,
      air,
    };
  }
  // On the ground: turn to a new bearing every few seconds and take a few steps now and then.
  const beat = Math.floor(time / 3.2 + slot * 0.41);
  const want = (hash32(slot, beat, 0x6011) / 4294967296) * Math.PI * 2;
  const walking = hash32(slot, beat, 0x6012) % 4 === 0;
  let turn = want - g.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const heading = g.heading + turn * Math.min(1, dt * 2);
  if (!walking) return { ...g, heading };
  return {
    ...g,
    x: g.x + Math.sin(heading) * 0.35 * dt,
    z: g.z + Math.cos(heading) * 0.35 * dt,
    heading,
  };
}

interface Gull {
  group: Group;
  left: Mesh;
  right: Mesh;
  state: GullState;
  alive: boolean;
}

/**
 * Gulls standing about on whatever shore is near (coast pass, cosmetic). They keep to the strand
 * and low rock in daylight, and go up crying when the player walks at them.
 */
export class Gulls {
  readonly group = new Group();
  private readonly gulls: Gull[] = [];
  private readonly body: BufferGeometry;
  private readonly wing: BufferGeometry;
  private readonly material = createLitMaterial({ name: 'EdenGull' });
  private clock = 0;
  private round = 0;
  /** Set when a standing bird has just been put up; the caller plays the cry and clears it. */
  startled = false;

  /** `ground(x, z)`: height of dry ground there, or null if it is water or not loaded. */
  constructor(
    private readonly ground: (x: number, z: number) => number | null,
    readonly species: Species = GULL,
  ) {
    this.group.name = species.name;
    this.body = bodyGeometry(species.colours, species.tall);
    const lift = species.tall ? species.tall - 0.17 : 0;
    this.wing = wingGeometry(species.colours);
    for (let i = 0; i < species.count; i++) {
      const group = new Group();
      const body = new Mesh(this.body, this.material);
      const left = new Mesh(this.wing, this.material);
      const right = new Mesh(this.wing, this.material);
      left.position.set(0.07, 0.36 + lift, 0);
      right.position.set(-0.07, 0.36 + lift, 0);
      right.scale.x = -1;
      body.castShadow = left.castShadow = right.castShadow = true;
      group.add(body, left, right);
      group.scale.setScalar(species.scale);
      group.visible = false;
      this.group.add(group);
      this.gulls.push({
        group,
        left,
        right,
        state: { x: 0, y: 0, z: 0, heading: 0, air: 0 },
        alive: false,
      });
    }
  }

  get count(): number {
    let n = 0;
    for (const g of this.gulls) if (g.alive) n++;
    return n;
  }

  /** How many are standing (not yet put up). */
  get standing(): number {
    let n = 0;
    for (const g of this.gulls) if (g.alive && g.state.air === 0) n++;
    return n;
  }

  /** `enabled`: daylight on a shore. `loud`: the player is running or has just fired. */
  update(dt: number, time: number, player: Vector3, enabled: boolean, loud: boolean): void {
    this.clock -= dt;
    const spawn = this.clock <= 0;
    if (spawn) this.clock = 0.6;
    const sp = this.species;
    const n = this.gulls.length;
    const shy = loud ? sp.shy * 2 : sp.shy;
    for (let i = 0; i < this.gulls.length; i++) {
      const g = this.gulls[i]!;
      const s = g.state;
      if (!g.alive) {
        if (!spawn || !enabled) continue;
        // One try per bird per tick. Gulls keep company: each tries near the last one first.
        this.round++;
        const near = this.gulls[(i + n - 1) % n]!;
        const flock = near.alive && near.state.air === 0 && this.round % 3 !== 0;
        const a = (hash32(i, this.round, 0x6001) / 4294967296) * Math.PI * 2;
        const r = flock
          ? 1.5 + 4 * (hash32(i, this.round, 0x6002) / 4294967296)
          : 16 + 24 * (hash32(i, this.round, 0x6002) / 4294967296);
        const x = (flock ? near.state.x : player.x) + Math.cos(a) * r;
        const z = (flock ? near.state.z : player.z) + Math.sin(a) * r;
        if (Math.hypot(x - player.x, z - player.z) < sp.shy * 2.2) continue;
        const y = this.ground(x, z);
        if (y === null || y < sp.band[0] || y > sp.band[1]) continue;
        g.alive = true;
        s.x = x;
        s.y = y;
        s.z = z;
        s.heading = a;
        s.air = 0;
        g.group.visible = true;
      }
      const far = Math.hypot(s.x - player.x, s.z - player.z);
      if (s.air > FLIGHT || far > FAR + 40 || (s.air === 0 && (far > FAR || !enabled))) {
        g.alive = false;
        g.group.visible = false;
        continue;
      }
      const was = s.air;
      const next = gullStep(s, player.x, player.z, shy, time, i, dt);
      if (was === 0 && next.air > 0) {
        this.startled = true;
        // One going up puts up the birds beside it.
        for (const o of this.gulls)
          if (
            o !== g &&
            o.alive &&
            o.state.air === 0 &&
            Math.hypot(o.state.x - s.x, o.state.z - s.z) < 7
          )
            o.state.air = 0.001 + 0.15 * Math.abs(Math.sin(o.state.x * 12.9));
      }
      if (next.air === 0) {
        // Stay on the strand: no walking into the sea or up the bank.
        const y = this.ground(next.x, next.z);
        if (y !== null && y >= sp.band[0] && y <= sp.band[1]) {
          s.x = next.x;
          s.z = next.z;
          s.y = y;
        }
        s.heading = next.heading;
      } else Object.assign(s, next);
      g.group.position.set(s.x, s.y, s.z);
      g.group.rotation.y = s.heading;
      if (s.air > 0) {
        // Wings out and beating, slower once it is up and gliding.
        const beat = Math.sin(time * (s.air < 3 ? 17 : 9) + i * 1.7);
        g.left.rotation.z = beat * 0.75;
        g.right.rotation.z = -beat * 0.75;
        g.left.rotation.x = g.right.rotation.x = 0;
        g.left.rotation.y = g.right.rotation.y = 0;
        g.group.rotation.x = s.air < 3 ? -0.25 : 0;
      } else {
        // Folded along the back; the whole bird dips now and then to peck.
        g.left.rotation.set(0, 1.35, 0);
        g.right.rotation.set(0, -1.35, 0);
        const peck = Math.sin(time * 0.9 + i * 2.1);
        g.group.rotation.x = peck > 0.93 ? 0.5 : 0;
      }
    }
  }

  dispose(): void {
    this.body.dispose();
    this.wing.dispose();
    this.material.dispose();
  }
}
