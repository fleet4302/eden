import {
  BackSide,
  BufferAttribute,
  type BufferGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
} from 'three';
import { fistGeometry, forearmGeometry, openHandGeometry, setHandColours } from './handModel';
import { itemModel } from './itemModels';

export type SwingKind = 'chop' | 'dig' | 'grab' | 'fill' | 'hammer' | 'blocked';

/** Thickness of the ink line round the hands and tools (m). */
const INK = 0.0045;

/**
 * A shell of the same shape, pushed outward along smoothed normals: drawn inside-out in black it
 * becomes a comic ink outline (the hands and tools are meant to stand apart from the faceted
 * world; user, 2026-12-10).
 */
export function outlineGeometry(geo: BufferGeometry, thickness: number): BufferGeometry {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const sum = new Map<string, [number, number, number]>();
  const key = (i: number) =>
    `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sum.get(k) ?? [0, 0, 0];
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
    sum.set(k, s);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i))!;
    const len = Math.hypot(s[0], s[1], s[2]) || 1;
    out[i * 3] = pos.getX(i) + (s[0] / len) * thickness;
    out[i * 3 + 1] = pos.getY(i) + (s[1] / len) * thickness;
    out[i * 3 + 2] = pos.getZ(i) + (s[2] / len) * thickness;
  }
  const g = geo.clone();
  g.deleteAttribute('color');
  g.setAttribute('position', new BufferAttribute(out, 3));
  return g;
}

/** Colours are stored for the world shader (display values); the toon material wants linear. */
function linearised(geo: BufferGeometry): BufferGeometry {
  const g = geo.clone();
  const col = g.getAttribute('color') as BufferAttribute;
  for (let i = 0; i < col.count * 3; i++)
    (col.array as Float32Array)[i] = Math.pow(col.array[i]!, 2.2);
  return g;
}

/** How a kind of thing is held. Lengths are fractions of the model's height from its foot. */
export interface Hold {
  /** Size in the hand: model units to metres. */
  scale: number;
  /** Where the right hand grips, and the left (two-handed tools only). */
  grip: number;
  grip2?: number;
  /** Quarter turns about the haft so the working edge faces the right way. */
  face: number;
  /** The right hand at rest: position, then rotation (x tips the top away, z leans it inward). */
  pos: [number, number, number];
  rot: [number, number, number];
}

const HOLDS = {
  // One hand low on the haft, head up and forward of the fist, the edge turned half toward you
  // so the blade can be seen.
  axe: { scale: 0.44, grip: 0.16, face: 1.5, pos: [0.27, -0.27, -0.5], rot: [-0.32, 0.1, 0.2] },
  pick: { scale: 0.42, grip: 0.16, face: 1, pos: [0.27, -0.27, -0.5], rot: [-0.32, 0.1, 0.2] },
  hammer: { scale: 0.36, grip: 0.14, face: 1, pos: [0.26, -0.25, -0.48], rot: [-0.28, 0.1, 0.22] },
  // Carried level at the waist, ready to dig: this is the front hand, half-way down the shaft.
  // The blade leads, low and in the middle of the view, dished face up; the handle runs back
  // past the hip to the other hand, out of sight.
  shovel: { scale: 0.5, grip: 0.5, face: 2, pos: [0.2, -0.25, -0.52], rot: [1.6, 0.45, 0] },
  // Anything small sits on top of a loose fist.
  // Guns point where you look: the barrel runs along the model's haft axis.
  pistol: { scale: 0.3, grip: 0.2, face: 0, pos: [0.25, -0.27, -0.66], rot: [-1.5, 0.06, 0] },
  rifle: { scale: 0.5, grip: 0.24, face: 0, pos: [0.24, -0.28, -0.7], rot: [-1.52, 0.05, 0] },
  small: { scale: 0.3, grip: 0, face: 0, pos: [0.26, -0.3, -0.5], rot: [-0.15, 0.2, 0.12] },
} as const satisfies Record<string, Hold>;
type HoldKind = keyof typeof HOLDS;

export function holdFor(id: string | null): HoldKind | 'bare' {
  if (id === null) return 'bare';
  if (/shovel|spade/.test(id)) return 'shovel';
  if (/^axe/.test(id)) return 'axe';
  if (/^pick/.test(id)) return 'pick';
  if (id === 'hammer' || id === 'torch' || id === 'rod') return 'hammer';
  if (id === 'pistol') return 'pistol';
  if (id === 'rifle') return 'rifle';
  return 'small';
}

interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
/** 0 at a, 1 at b, 1 until c, back to 0 at d. */
const hump = (p: number, a: number, b: number, c: number, d: number) =>
  p < b ? smooth((p - a) / (b - a)) : p < c ? 1 : 1 - smooth((p - c) / (d - c));

/**
 * Where the working hand is `p` (0..1) of the way through a swing, as offsets from its rest
 * pose. Every swing starts and ends at rest; the blow lands around the middle.
 */
export function swingPose(kind: SwingKind, p: number): Pose {
  const o: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  if (kind === 'chop' || kind === 'hammer') {
    // Draw back over the shoulder, then drive the head forward and down across the body.
    const k = kind === 'hammer' ? 0.6 : 1;
    const back = hump(p, 0, 0.3, 0.36, 0.5);
    const hit = hump(p, 0.36, 0.5, 0.6, 1);
    o.rx = (0.85 * back - 1.15 * hit) * k;
    o.y = (0.14 * back - 0.12 * hit) * k;
    o.z = (0.1 * back - 0.2 * hit) * k;
    o.x = (0.05 * back - 0.14 * hit) * k;
    o.rz = (-0.2 * back + 0.35 * hit) * k;
  } else if (kind === 'dig' || kind === 'blocked') {
    // Tip the blade down and drive it in, lever it back up level with the load, swing it aside.
    const stab = hump(p, 0, 0.34, 0.44, 0.6);
    const lift = hump(p, 0.44, 0.64, 0.8, 1);
    const soft = kind === 'blocked' ? 0.35 : 1;
    o.rx = -0.28 * stab + 0.14 * lift * soft;
    o.z = -0.22 * stab + 0.04 * lift;
    o.y = -0.1 * stab + 0.1 * lift * soft;
    o.ry = 0.4 * lift * soft;
    o.x = 0.07 * lift * soft;
  } else if (kind === 'grab') {
    // Reach out and down, claw, drag back.
    const reach = hump(p, 0, 0.35, 0.5, 1);
    o.z = -0.22 * reach;
    o.y = -0.03 * reach;
    o.rx = -0.5 * reach;
    o.x = -0.06 * reach;
  } else {
    // Fill: a short forward throw.
    const toss = hump(p, 0, 0.4, 0.5, 1);
    o.z = -0.18 * toss;
    o.y = 0.1 * toss;
    o.rx = -0.45 * toss;
  }
  return o;
}

/**
 * The player's own hands and whatever is in them, in first person (feel pass B). Toon-shaded
 * with a black ink line, a deliberate contrast to the world. Add `group` to the camera.
 */
export class Viewmodel {
  readonly group = new Group();
  /** The working hand: everything it holds turns with it. */
  private readonly right = new Group();
  private readonly left = new Group();
  private readonly fistR: Group;
  private readonly openR: Group;
  private readonly openL: Group;
  private readonly armR: Group;
  private readonly armL: Group;
  /** The second hand on a two-handed tool: it rides on the tool. */
  private readonly support = new Group();
  private readonly supportArm: Group;
  private readonly toolHolder = new Group();
  private readonly toon: MeshToonMaterial;
  private readonly ink = new MeshBasicMaterial({ color: '#0b0a09', side: BackSide });
  private readonly made: BufferGeometry[] = [];
  private tool: Group | null = null;
  private item: string | null | undefined = undefined;
  private hold: HoldKind | 'bare' = 'bare';
  private kind: SwingKind | null = null;
  private swingT = 0;
  private swingLen = 1;
  private bob = 0;

  /** Something is swinging right now. */
  get busy(): boolean {
    return this.kind !== null;
  }

  constructor() {
    this.group.name = 'viewmodel';
    const steps = new DataTexture(new Uint8Array([80, 160, 240]), 3, 1, RedFormat);
    steps.minFilter = NearestFilter;
    steps.magFilter = NearestFilter;
    steps.needsUpdate = true;
    this.toon = new MeshToonMaterial({
      vertexColors: true,
      gradientMap: steps,
      emissive: '#1c1611',
    });
    this.right.rotation.order = 'YXZ';
    this.left.rotation.order = 'YXZ';
    this.fistR = this.inked(fistGeometry(1));
    this.openR = this.inked(openHandGeometry(1));
    this.openL = this.inked(openHandGeometry(-1));
    this.armR = this.inked(forearmGeometry(1));
    this.armL = this.inked(forearmGeometry(-1));
    this.armR.position.set(0.03, -0.012, 0.1);
    this.armL.position.set(-0.0, -0.002, 0.1);
    this.right.add(this.fistR, this.openR, this.armR, this.toolHolder);
    this.left.add(this.openL, this.armL);
    // The support hand: a left fist and its own sleeve.
    this.supportArm = this.inked(forearmGeometry(-1));
    this.supportArm.position.set(-0.03, -0.012, 0.1);
    this.support.add(this.inked(fistGeometry(-1)), this.supportArm);
    this.right.add(this.support);
    this.group.add(this.right, this.left);
    this.setItem(null);
    this.pose(0, 0);
  }

  /** A toon mesh with its ink shell. */
  private inked(source: BufferGeometry, thickness = INK): Group {
    const g = new Group();
    const geo = linearised(source);
    const shell = outlineGeometry(source, thickness);
    this.made.push(geo, shell);
    const body = new Mesh(geo, this.toon);
    const line = new Mesh(shell, this.ink);
    for (const m of [body, line]) m.frustumCulled = false;
    g.add(line, body);
    return g;
  }

  /** The thing in the hand, built and inked, or null (the body takes it into its own hand). */
  get held(): Group | null {
    return this.tool;
  }

  /** Where a held thing hangs while these hands hold it. */
  get holder(): Group {
    return this.toolHolder;
  }

  /** Where the right hand is, and the left when it is doing anything (else null). */
  get rightHand(): Group {
    return this.right;
  }

  /** The open left hand (shown with bare hands). */
  get leftOpen(): Group {
    return this.left;
  }

  get leftHand(): Group | null {
    return this.left.visible ? this.left : this.support.visible ? this.support : null;
  }

  private builtHidden = false;
  /**
   * Hide the built hands and sleeves and keep only what they hold: the player's own arms (the
   * character's body) reach to where these hands are instead.
   */
  ownArms(on: boolean): void {
    if (on === this.builtHidden) return;
    this.builtHidden = on;
    for (const g of [
      this.fistR,
      this.openR,
      this.openL,
      this.armR,
      this.armL,
      this.supportArm,
      this.support.children[0]!,
    ])
      for (const m of g.children) m.visible = !on;
  }

  /** Remake the hands in the character's skin and the sleeves in their top's colour. */
  setLook(skin: string, sleeve: string): void {
    setHandColours(skin, sleeve);
    const redo = (g: Group, make: () => BufferGeometry) => {
      const body = g.children[1] as Mesh;
      const src = make();
      const geo = linearised(src);
      src.dispose();
      this.made.push(geo);
      body.geometry = geo;
    };
    redo(this.fistR, () => fistGeometry(1));
    redo(this.openR, () => openHandGeometry(1));
    redo(this.openL, () => openHandGeometry(-1));
    redo(this.armR, () => forearmGeometry(1));
    redo(this.armL, () => forearmGeometry(-1));
    redo(this.supportArm, () => forearmGeometry(-1));
    redo(this.support.children[0] as Group, () => fistGeometry(-1));
  }

  /** Show this item in the hand (an item id, 'hammer', or null for bare hands). */
  setItem(id: string | null): void {
    if (id === this.item) return;
    this.item = id;
    this.hold = holdFor(id);
    if (this.tool) this.toolHolder.remove(this.tool);
    this.tool = null;
    const bare = this.hold === 'bare';
    this.fistR.visible = !bare;
    this.openR.visible = bare;
    this.left.visible = bare;
    this.support.visible = false;
    // Bare hands hang palm-down with the sleeve straight behind; a fist's sleeve runs back and down.
    this.armR.position.set(bare ? 0 : 0.03, bare ? -0.002 : -0.012, 0.1);
    const model = id ? itemModel(id) : null;
    if (!model || bare) return;
    const h: Hold = HOLDS[this.hold as HoldKind];
    const b = model.boundingBox!;
    const tall = b.max.y - b.min.y;
    // Ink scales with the model, so thicken it to match the hands.
    const t = this.inked(model, INK / h.scale);
    t.scale.setScalar(h.scale);
    t.rotation.y = (h.face * Math.PI) / 2;
    if (this.hold === 'small') {
      // Resting on the fist, never bigger than the hand that holds it.
      const big = Math.max(tall, b.max.x - b.min.x, b.max.z - b.min.z);
      const sc = Math.min(h.scale, (tall > 1 ? 0.3 : 0.12) / big);
      t.scale.setScalar(sc);
      t.position.set(0, 0.05 - b.min.y * sc, -0.005);
    } else {
      // The haft runs through the fist: slide the tool so its grip point is in the hand.
      t.position.set(0, -(b.min.y + tall * h.grip) * h.scale, 0);
      if (h.grip2 !== undefined) {
        this.support.visible = true;
        this.support.position.set(0, (h.grip2 - h.grip) * tall * h.scale, 0);
        // The lower hand grips from the other side.
        this.support.rotation.set(0, 0.5, 0);
      }
    }
    this.tool = t;
    this.toolHolder.add(t);
  }

  /** Start a swing lasting `seconds`. */
  swing(kind: SwingKind, seconds: number): void {
    this.kind = kind;
    this.swingT = 0;
    this.swingLen = Math.max(0.12, seconds);
  }

  private pose(time: number, speed: number): void {
    const p = this.kind ? Math.min(1, this.swingT / this.swingLen) : 0;
    const s = this.kind ? swingPose(this.kind, p) : null;
    // Walking bob, and a slow breath when standing.
    const walk = Math.min(1, speed / 4);
    const by = Math.sin(this.bob * 2) * 0.011 * walk + Math.sin(time * 1.4) * 0.003;
    const bx = Math.cos(this.bob) * 0.009 * walk;
    const bare = this.hold === 'bare';
    const rest = bare
      ? { pos: [0.19, -0.22, -0.42] as const, rot: [0.42, -0.12, 0.1] as const }
      : HOLDS[this.hold as HoldKind];
    this.right.position.set(
      rest.pos[0] + bx + (s?.x ?? 0),
      rest.pos[1] + by + (s?.y ?? 0),
      rest.pos[2] + (s?.z ?? 0),
    );
    this.right.rotation.set(
      rest.rot[0] + (s?.rx ?? 0),
      rest.rot[1] + (s?.ry ?? 0),
      rest.rot[2] + (s?.rz ?? 0),
    );
    // The wrist bends: the sleeve keeps pointing back at the body instead of swinging with the tool.
    const undo = -(rest.rot[0] + (s?.rx ?? 0));
    this.armR.rotation.set(bare ? undo * 0.55 - 0.35 : undo * 0.92, 0, 0);
    this.supportArm.rotation.set(undo * 0.92, -0.5, 0);
    if (bare) {
      // The other hand mirrors it, half a beat behind when clawing at the ground.
      const q =
        this.kind === 'grab' ? swingPose('grab', Math.min(1, Math.max(0, p * 1.15 - 0.15))) : null;
      this.left.position.set(
        -rest.pos[0] - bx - (q?.x ?? 0),
        rest.pos[1] - 0.01 - by + (q?.y ?? 0),
        rest.pos[2] + 0.03 + (q?.z ?? 0) * 0.8,
      );
      this.left.rotation.set(rest.rot[0] + (q?.rx ?? 0) * 0.8, -rest.rot[1], -rest.rot[2]);
      this.armL.rotation.set(-(rest.rot[0] + (q?.rx ?? 0) * 0.8) * 0.55 - 0.35, 0, 0);
    }
  }

  /** Call every frame. `speed` is how fast the player is walking (m/s). */
  /**
   * Shut the daylight off the hands (0 = full day, 1 = none): in a cave they go as dark as the
   * walls, unless you are carrying a light.
   */
  darken(k: number): void {
    const v = 1 - 0.9 * Math.min(1, Math.max(0, k));
    this.toon.color.setScalar(v);
    this.toon.emissive.set('#1c1611').multiplyScalar(v);
  }

  update(dt: number, time: number, speed: number): void {
    this.bob += dt * (3 + speed * 1.6);
    if (this.kind) {
      this.swingT += dt;
      if (this.swingT >= this.swingLen) this.kind = null;
    }
    this.pose(time, speed);
  }

  dispose(): void {
    for (const g of this.made) g.dispose();
    this.toon.dispose();
    this.toon.gradientMap?.dispose();
    this.ink.dispose();
  }
}
