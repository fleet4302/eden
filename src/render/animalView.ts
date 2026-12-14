import {
  type AnimationAction,
  AnimationMixer,
  type Bone,
  Color,
  Group,
  LoopOnce,
  LoopRepeat,
  type Object3D,
  type ShaderMaterial,
  type SkinnedMesh,
  Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { PALETTE } from '../data/palette';
import { type AnimalKind, type Pose, SPECIES } from '../data/species';
import { type Built, buildAnimal, isBuilt } from './builtAnimals';
import { createLitMaterial } from './edenLit';
import type { LoadedModel, ModelLibrary } from './models';

/** One animal to draw this frame. */
export interface AnimalShown {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  pose: Pose;
  /** Ground speed now (m/s), to pace the legs. */
  speed: number;
  /** How far through a one-off pose (die, attack, hurt) it is, 0..1. */
  act: number;
  /** Size against the species' own (young 0.55, a big one 1.15). */
  size: number;
  pale?: boolean;
  /** Its head follows you further round than a neck should go. */
  stare?: boolean;
  /** It casts no shadow. */
  noShadow?: boolean;
  /** Frozen mid-step. */
  frozen?: boolean;
}

/** Fully animated inside this; a held pose out to FAR; nothing beyond (m). */
export const NEAR = 45;
export const FAR = 110;
const ONE_OFF: ReadonlySet<Pose> = new Set(['die', 'attack', 'hurt']);

interface Inst {
  root: Group;
  kind: AnimalKind;
  pale: boolean;
  seen: boolean;
  phase: number;
  // Skinned.
  inner?: Object3D;
  mid?: Group;
  mixer?: AnimationMixer;
  actions?: Map<Pose, { action: AnimationAction; own: boolean } | null>;
  now?: Pose;
  head?: Bone | null;
  mesh?: SkinnedMesh;
  lag: number;
  // Built in code.
  built?: Built;
}

/**
 * Draws the animals (animal pass, 2026-12-13): converted models moved by their own skeletons
 * and clips, and code-built ones moved by a few sines, behind one interface. Each animal keeps
 * its model for as long as it is in view, so nothing swaps bodies when the list changes.
 */
export class AnimalView {
  readonly group = new Group();
  private readonly insts = new Map<number, Inst>();
  private readonly materials = new Map<string, ShaderMaterial>();
  private readonly paleGeo = new Map<string, SkinnedMesh['geometry']>();
  private readonly to = new Vector3();
  /** How many are drawn, and how many of those are fully animated (for tests). */
  drawn = 0;
  animated = 0;

  constructor(private readonly models: ModelLibrary) {
    this.group.name = 'animals';
  }

  private material(tint?: string): ShaderMaterial {
    const key = tint ?? '';
    let m = this.materials.get(key);
    if (!m) {
      m = createLitMaterial({ name: 'EdenAnimal', ...(tint ? { tint: new Color(tint) } : {}) });
      this.materials.set(key, m);
    }
    return m;
  }

  /** Models every wild kind needs, so they can be fetched before the first animal walks in. */
  preload(): void {
    for (const s of Object.values(SPECIES)) if (s.model !== 'built') void this.models.load(s.model);
  }

  private make(a: AnimalShown): Inst | null {
    const sp = SPECIES[a.kind];
    const root = new Group();
    const base = {
      root,
      kind: a.kind,
      pale: a.pale === true,
      seen: true,
      phase: (a.id * 1.7) % 6.28,
      lag: 0,
    };
    if (sp.model === 'built' || isBuilt(a.kind)) {
      const built = buildAnimal(
        a.kind,
        sp.height * a.size,
        this.material(a.pale ? PALETTE.blight.pale : sp.tint),
        a.id,
      );
      built.root.traverse((o) => (o.castShadow = !a.noShadow));
      root.add(built.root);
      this.group.add(root);
      return { ...base, built };
    }
    const model = this.models.get(sp.model);
    if (!model) return null;
    const inner = cloneSkinned(model.scene);
    let mesh: SkinnedMesh | undefined;
    let head: Bone | null = null;
    inner.traverse((o) => {
      const sk = o as SkinnedMesh;
      if (sk.isSkinnedMesh) mesh = sk;
      const b = o as Bone;
      if (b.isBone && /head/i.test(b.name) && (!head || b.name.length < head.name.length)) head = b;
    });
    if (!mesh) return null;
    mesh.material = this.material(sp.tint);
    if (a.pale) mesh.geometry = this.bleached(sp.model, model, mesh);
    mesh.castShadow = !a.noShadow;
    mesh.frustumCulled = false;
    const k = (sp.height * a.size) / Math.max(0.01, model.size.y);
    inner.scale.setScalar(k);
    inner.position.y = -model.floor * k;
    const mid = new Group();
    mid.add(inner);
    root.add(mid);
    this.group.add(root);
    return {
      ...base,
      inner,
      mid,
      mixer: new AnimationMixer(inner),
      actions: new Map(),
      head,
      mesh,
    };
  }

  /** The same model with every colour gone to bone (the blight's animals). */
  private bleached(name: string, model: LoadedModel, mesh: SkinnedMesh): SkinnedMesh['geometry'] {
    let g = this.paleGeo.get(name);
    if (!g) {
      g = mesh.geometry.clone();
      const c = g.getAttribute('color');
      const bone = new Color(PALETTE.blight.pale);
      for (let i = 0; i < c.count; i++) {
        // Keep a little of the shading between parts, lose the colour.
        const v = (c.getX(i) + c.getY(i) + c.getZ(i)) / 3;
        const k = 0.75 + 0.5 * v;
        c.setXYZ(
          i,
          Math.pow(bone.r, 1 / 2.2) * k,
          Math.pow(bone.g, 1 / 2.2) * k,
          Math.pow(bone.b, 1 / 2.2) * k,
        );
      }
      this.paleGeo.set(name, g);
      void model;
    }
    return g;
  }

  private action(
    inst: Inst,
    pose: Pose,
    model: LoadedModel,
  ): { action: AnimationAction; own: boolean } | null {
    let got = inst.actions!.get(pose);
    if (got !== undefined) return got;
    got = null;
    const want = SPECIES[inst.kind].clips?.[pose] ?? [];
    for (let i = 0; i < want.length; i++) {
      const clip = model.clips.get(want[i]!);
      if (!clip) continue;
      const action = inst.mixer!.clipAction(clip);
      if (ONE_OFF.has(pose)) {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      } else action.setLoop(LoopRepeat, Infinity);
      // "own": the model really has this move (a run that is a real run, not a fast walk).
      got = { action, own: i === 0 || /gallop|run|death|attack|eat/i.test(clip.name) };
      break;
    }
    inst.actions!.set(pose, got);
    return got;
  }

  update(
    list: readonly AnimalShown[],
    dt: number,
    time: number,
    cam: Vector3,
    player: Vector3,
  ): void {
    for (const i of this.insts.values()) i.seen = false;
    this.drawn = 0;
    this.animated = 0;
    for (const a of list) {
      const d = Math.hypot(a.x - cam.x, a.z - cam.z);
      let inst = this.insts.get(a.id);
      if (d > FAR) continue;
      if (inst && (inst.kind !== a.kind || inst.pale !== (a.pale === true))) {
        this.drop(a.id, inst);
        inst = undefined;
      }
      if (!inst) {
        const made = this.make(a);
        if (!made) continue;
        inst = made;
        this.insts.set(a.id, inst);
      }
      inst.seen = true;
      this.drawn++;
      const sp = SPECIES[a.kind];
      inst.root.position.set(a.x, a.y, a.z);
      inst.phase += dt * a.speed * (7 / Math.max(0.25, sp.height));
      const near = d < NEAR;
      if (near) this.animated++;
      if (inst.built) {
        inst.root.rotation.y = -a.heading;
        if (near || a.pose === 'die')
          inst.built.pose(a.frozen ? 'idle' : a.pose, inst.phase, a.frozen ? 0 : time, a.act);
        continue;
      }
      const model = this.models.get(sp.model);
      if (!model) continue;
      const [fx, fz] = model.info.forward;
      inst.root.rotation.y = Math.atan2(fz, fx) - a.heading;
      const got =
        this.action(inst, a.pose, model) ??
        this.action(inst, a.pose === 'run' ? 'walk' : 'idle', model);
      if (got && inst.now !== a.pose) {
        const prev = inst.now ? this.action(inst, inst.now, model) : null;
        got.action.reset().play();
        if (prev && prev.action !== got.action) got.action.crossFadeFrom(prev.action, 0.22, false);
        inst.now = a.pose;
      }
      if (got) {
        const pace = a.pose === 'run' ? sp.run : sp.walk;
        got.action.timeScale = a.frozen
          ? 0
          : a.pose === 'walk' || a.pose === 'run'
            ? Math.min(2.6, Math.max(0.5, a.speed / pace)) * (got.own ? 1 : 2.1)
            : 1;
      }
      // A death the model has no clip for: over onto its side.
      const fall =
        a.pose === 'die' && !this.action(inst, 'die', model) ? Math.min(1, a.act * 1.6) : 0;
      inst.mid!.setRotationFromAxisAngle(this.to.set(fx, 0, fz), (fall * Math.PI) / 2);
      inst.mid!.position.y = fall * 0.25 * sp.height * a.size;
      // Far ones move their bones a few times a second, not every frame.
      inst.lag += dt;
      if (near || inst.lag > 0.25) {
        inst.mixer!.update(inst.lag);
        inst.lag = 0;
        if (a.stare && inst.head) {
          // Wrong: the head comes round to you, further than it should be able to.
          const want = Math.atan2(player.z - a.z, player.x - a.x) - a.heading;
          const turn = Math.atan2(Math.sin(want), Math.cos(want));
          inst.head.rotateOnWorldAxis(this.to.set(0, 1, 0), -turn * 0.95);
        }
      }
    }
    for (const [id, inst] of this.insts) if (!inst.seen) this.drop(id, inst);
  }

  private drop(id: number, inst: Inst): void {
    this.group.remove(inst.root);
    inst.mixer?.stopAllAction();
    if (inst.inner) inst.mixer?.uncacheRoot(inst.inner);
    if (inst.built) for (const g of inst.built.geometries) g.dispose();
    this.insts.delete(id);
  }

  /** Where an animal's model stands now (for tests and screenshots). */
  rootOf(id: number): Object3D | null {
    return this.insts.get(id)?.root ?? null;
  }

  dispose(): void {
    for (const [id, inst] of [...this.insts]) this.drop(id, inst);
    for (const m of this.materials.values()) m.dispose();
    for (const g of this.paleGeo.values()) g.dispose();
  }
}
