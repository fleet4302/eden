import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  BackSide,
  type Bone,
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  LoopOnce,
  LoopRepeat,
  type Material,
  Mesh,
  Object3D,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { edenUniforms } from '../render/edenLit';
import { gameColours } from '../render/models';
import {
  type BodyKind,
  type Character,
  HAIR_COLOURS,
  NONE,
  type PeopleManifest,
  SKIN_TONES,
  type Slot,
  type WornSlot,
} from './character';

interface LoadedBody {
  scene: Object3D;
  clips: Map<string, AnimationClip>;
}

/** Bones the arms and trunk own; the rest (root, hips, legs) carry you about. */
const UPPER =
  /^(Abdomen|Torso|Chest|Neck|Head|Shoulder|UpperArm|LowerArm|Wrist|Index|Middle|Ring|Pinky|Thumb)/;
const FINGERS = /^(Index|Middle|Ring|Pinky|Thumb)/;
/** Which part of the body a track moves. Pure, so it can be tested. */
export function trackPart(track: string): 'upper' | 'lower' | 'fingers' {
  return FINGERS.test(track) ? 'fingers' : UPPER.test(track) ? 'upper' : 'lower';
}

/**
 * The ink line (comic outline, 2026-12-13). An inverted hull: the mesh drawn again, back faces
 * only, pushed out along its normals, in ink. Three things make it read as a drawn line and
 * not a shell: the push uses normals averaged across every corner that shares a point (the
 * models are flat-shaded, and their own split normals would tear the hull open at each
 * facet); the width is set in view space from the distance, so the line holds about two
 * pixels from arm's length to across a clearing, with a floor close up (your own arms get a
 * heavy line, as a foreground figure does in a comic) and a cap far off (a distant figure's
 * line thins to nothing instead of swallowing it); and the ink is a warm near-black that
 * takes the fog, never pure black.
 */
const INK_VERTEX = /* glsl */ `
  attribute vec3 inkNormal;
  uniform vec3 uLine;
  varying float vDist;
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    vec3 objectNormal = inkNormal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
    vec3 n = normalize(normalMatrix * objectNormal);
    float d = -mv.z;
    // Mostly sideways on the screen: pushing toward the eye only fattens the near side.
    n.z *= 0.35;
    mv.xyz += normalize(n) * clamp(d * uLine.x, uLine.y, uLine.z);
    vDist = d;
    gl_Position = projectionMatrix * mv;
  }
`;
const INK_FRAGMENT = /* glsl */ `
  uniform vec3 uInk;
  uniform float uFogged;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFogPower;
  varying float vDist;
  void main() {
    // Ink this close is the inside of your own body seen from the eye: leave it out.
    if (vDist < 0.17) discard;
    float fog = uFogged * (1.0 - exp(-pow(vDist * uFogDensity, uFogPower)));
    gl_FragColor = vec4(mix(uInk, uFogColor, clamp(fog, 0.0, 1.0)), 1.0);
  }
`;
/** Width as (per metre of distance, least, most), in metres. */
export const INK_LINE: readonly [number, number, number] = [0.0038, 0.0028, 0.028];
export const INK_COLOUR = '#0e0b09';

/** The ink material. `fogged`: in the world (takes the fog); false on the creation screen. */
export function inkMaterial(fogged: boolean): ShaderMaterial {
  return new ShaderMaterial({
    name: 'EdenInk',
    vertexShader: INK_VERTEX,
    fragmentShader: INK_FRAGMENT,
    side: BackSide,
    uniforms: {
      uInk: { value: new Color(INK_COLOUR) },
      uLine: { value: new Vector3(...INK_LINE) },
      uFogged: { value: fogged ? 1 : 0 },
      uFogColor: edenUniforms.uFogColor,
      uFogDensity: edenUniforms.uFogDensity,
      uFogPower: edenUniforms.uFogPower,
    },
  });
}

/**
 * Give each geometry an `inkNormal`: the normal averaged over every corner at the same point,
 * across all the geometries passed (the pieces of one garment meet without a gap).
 */
export function smoothInkNormals(geos: readonly BufferGeometry[]): void {
  const sum = new Map<string, [number, number, number]>();
  const key = (g: BufferGeometry, i: number) => {
    const p = g.getAttribute('position');
    return `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
  };
  for (const g of geos) {
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) {
      const k = key(g, i);
      const at = sum.get(k) ?? [0, 0, 0];
      at[0] += n.getX(i);
      at[1] += n.getY(i);
      at[2] += n.getZ(i);
      sum.set(k, at);
    }
  }
  for (const g of geos) {
    const count = g.getAttribute('position').count;
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const at = sum.get(key(g, i))!;
      const len = Math.hypot(at[0], at[1], at[2]) || 1;
      out[i * 3] = at[0] / len;
      out[i * 3 + 1] = at[1] / len;
      out[i * 3 + 2] = at[2] / len;
    }
    g.setAttribute('inkNormal', new BufferAttribute(out, 3));
  }
}

/** The two converted bodies and their pieces, fetched once and shared. */
export class People {
  private manifestP: Promise<PeopleManifest | null> | null = null;
  private readonly bodies = new Map<BodyKind, Promise<LoadedBody | null>>();
  private readonly loader = new GLTFLoader();
  manifest: PeopleManifest | null = null;

  constructor(private readonly base = `${import.meta.env.BASE_URL}models/`) {}

  ready(): Promise<PeopleManifest | null> {
    this.manifestP ??= fetch(`${this.base}people.json`)
      .then((r) => (r.ok ? (r.json() as Promise<PeopleManifest>) : null))
      .then((m) => (this.manifest = m))
      .catch(() => null);
    return this.manifestP;
  }

  load(body: BodyKind): Promise<LoadedBody | null> {
    let p = this.bodies.get(body);
    if (!p) {
      p = this.ready().then(async (m) => {
        if (!m) return null;
        try {
          const gltf = await this.loader.loadAsync(`${this.base}${m[body].file}`);
          const byPiece = new Map<string, BufferGeometry[]>();
          gltf.scene.traverse((o) => {
            const mesh = o as Mesh;
            if (!mesh.isMesh) return;
            gameColours(mesh.geometry);
            mesh.frustumCulled = false;
            const piece = mesh.name.split('__').slice(0, 2).join('__');
            byPiece.set(piece, [...(byPiece.get(piece) ?? []), mesh.geometry]);
          });
          for (const geos of byPiece.values()) smoothInkNormals(geos);
          const clips = new Map<string, AnimationClip>();
          for (const c of gltf.animations) {
            // Height and weight are set on the bones: a clip must not put their scale back.
            c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale'));
            clips.set(c.name, c);
            // Each clip also in halves, so the legs can walk while the arms do something else.
            for (const half of ['upper', 'lower', 'fingers'] as const) {
              const part = c.clone();
              part.name = `${c.name}@${half}`;
              part.tracks = part.tracks.filter((t) => trackPart(t.name) === half);
              clips.set(part.name, part);
            }
          }
          return { scene: gltf.scene, clips };
        } catch {
          return null;
        }
      });
      this.bodies.set(body, p);
    }
    return p;
  }
}

/** How the body is getting about. */
export type Pose = 'idle' | 'walk' | 'run' | 'back' | 'left' | 'right' | 'swim' | 'dead';
/** Something done once with the arms (or, for a flinch, the whole body). */
export type Deed = 'swing' | 'interact' | 'hurt' | 'wave';
/** What the hands are busy with: nothing, a tool or anything else held, a gun. */
export type Carry = 'none' | 'tool' | 'gun';
const CLIP: Record<Pose, string> = {
  idle: 'Idle_Neutral',
  walk: 'Walk',
  run: 'Run',
  back: 'Run_Back',
  left: 'Run_Left',
  right: 'Run_Right',
  // No swimming in the pack: a slow run, laid forward in the water.
  swim: 'Run',
  dead: 'Death',
};
const HELD: Record<Carry, string | null> = {
  none: null,
  tool: null,
  gun: null,
};
/** The clip a deed plays, by what is in the hands. */
export function deedClip(deed: Deed, carry: Carry): string {
  if (deed === 'swing')
    return carry === 'gun' ? 'Gun_Shoot' : carry === 'tool' ? 'Sword_Slash' : 'Punch_Right';
  return deed === 'interact' ? 'Interact' : deed === 'hurt' ? 'HitRecieve' : 'Wave';
}

/** Which pose a moving body is in. Pure, so it can be tested. */
export function poseFor(s: {
  /** Speed along and across the way it faces (m/s); forward and right are positive. */
  forward: number;
  side: number;
  swimming: boolean;
  dead: boolean;
}): Pose {
  if (s.dead) return 'dead';
  if (s.swimming) return 'swim';
  const speed = Math.hypot(s.forward, s.side);
  if (speed < 0.35) return 'idle';
  if (Math.abs(s.side) > Math.abs(s.forward)) return s.side > 0 ? 'right' : 'left';
  if (s.forward < 0) return 'back';
  return speed > 4.2 ? 'run' : 'walk';
}

const DIRT = new Color('#3a3026');
const SCAR = '#6e3a34';
const INK = '#1c2226';
const HEAD_SLOTS: ReadonlySet<string> = new Set(['face', 'hair', 'beard', 'hat']);

/**
 * One person, drawn (character creation, 2026-12-13): the pack's skeleton with only the chosen
 * pieces showing, tinted to the chosen skin, hair and dyes, sized by height and weight, with a
 * beard and marks hung on the bones and an ink line round the whole. `material(tint)` makes
 * the surface, so the game draws it in its own lit shader and the creation screen in a plain
 * lamp-lit one. The legs and the arms are animated apart: the legs by how you move, the arms
 * by what you hold and do.
 */
export class PersonBody {
  readonly root = new Group();
  /** Where a held thing sits: in the right hand, its haft along the hand's grip. */
  readonly grip = new Object3D();
  private inner: Object3D | null = null;
  private body: BodyKind | null = null;
  private mixer: AnimationMixer | null = null;
  private readonly actions = new Map<string, AnimationAction>();
  private clips = new Map<string, AnimationClip>();
  private lower: AnimationAction | null = null;
  private upper: AnimationAction | null = null;
  private fingers: AnimationAction | null = null;
  private gripping = false;
  private readonly rest = new Map<Bone, Quaternion>();
  private readonly given = new Map<Bone, Quaternion>();
  private now: Pose | null = null;
  private pace = 1;
  private carrying: Carry = 'none';
  private deed: { clip: string; left: number; whole: boolean } | null = null;
  private pitch = 0;
  private readonly materials = new Map<string, Material>();
  private readonly headMaterials = new Set<Material>();
  private readonly inkMat: ShaderMaterial;
  private readonly inks = new Map<SkinnedMesh, SkinnedMesh>();
  private readonly extras: Mesh[] = [];
  private readonly bones = new Map<string, Bone>();
  private token = 0;
  private first = false;
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly axis = new Vector3();
  /** The character now shown (null until the first one has loaded). */
  shown: Character | null = null;
  /** How many meshes are showing (for tests). */
  pieces = 0;

  constructor(
    private readonly people: People,
    private readonly material: (tint: Color) => Material,
    /** The ink line takes the world's fog (false on the creation screen). */
    fogged = true,
  ) {
    this.root.name = 'person';
    this.grip.name = 'grip';
    this.inkMat = inkMaterial(fogged);
  }

  private mat(hex: string, dirt = 0, head = false): Material {
    const key = `${hex}:${dirt.toFixed(2)}:${head ? 'h' : 'b'}`;
    let m = this.materials.get(key);
    if (!m) {
      m = this.material(new Color(hex).lerp(DIRT, dirt));
      if (head) {
        this.headMaterials.add(m);
        m.colorWrite = m.depthWrite = !this.first;
      }
      this.materials.set(key, m);
    }
    return m;
  }

  /**
   * Seen from inside (first person): the head is drawn to the shadow only, so you do not look
   * out through the back of your own face, and the rest of you is there when you look down.
   */
  firstPerson(on: boolean): void {
    if (on === this.first) return;
    this.first = on;
    for (const m of this.headMaterials) m.colorWrite = m.depthWrite = !on;
    for (const [mesh, ink] of this.inks)
      ink.visible = mesh.visible && !(on && HEAD_SLOTS.has(mesh.name.split('__')[0]!));
  }

  /** Show this character. Resolves once it is on screen (models may still be arriving). */
  async show(c: Character): Promise<boolean> {
    const token = ++this.token;
    const loaded = await this.people.load(c.body);
    const manifest = this.people.manifest;
    if (!loaded || !manifest || token !== this.token) return false;
    if (this.body !== c.body || !this.inner) {
      if (this.inner) this.root.remove(this.inner);
      this.inner = cloneSkinned(loaded.scene);
      this.body = c.body;
      this.root.add(this.inner);
      this.bones.clear();
      this.given.clear();
      this.inks.clear();
      this.inner.traverse((o) => {
        if ((o as Bone).isBone) this.bones.set(o.name, o as Bone);
      });
      this.mixer = new AnimationMixer(this.inner);
      this.actions.clear();
      this.clips = loaded.clips;
      this.lower = this.upper = this.fingers = null;
      this.now = null;
      this.deed = null;
      this.seat(manifest[c.body].bones);
    }
    const info = manifest[c.body];
    const hat = c.worn.hat !== NONE ? info.pieces.hat?.[c.worn.hat] : undefined;
    const full = hat?.full === true;
    const chosen: Record<Slot, string> = {
      face: full ? NONE : c.face,
      // A hat sits where the hair was.
      hair: hat ? NONE : c.hair,
      beard: full ? NONE : c.beard,
      hat: c.worn.hat,
      top: c.worn.top,
      legs: c.worn.legs,
      feet: c.worn.feet,
      back: c.worn.back,
    };
    const skin = SKIN_TONES[c.skin] ?? SKIN_TONES[2];
    const hair = HAIR_COLOURS[c.hairColour] ?? HAIR_COLOURS[1];
    // Dirt shows on skin most, on cloth a little.
    const grime = c.dirt * 0.45;
    let n = 0;
    const meshes: SkinnedMesh[] = [];
    this.inner.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (mesh.isSkinnedMesh && !mesh.name.startsWith('ink:')) meshes.push(mesh);
    });
    for (const mesh of meshes) {
      const [slot, piece, role] = mesh.name.split('__') as [Slot, string, string];
      const on = chosen[slot] === piece;
      mesh.visible = on;
      const head = HEAD_SLOTS.has(slot);
      let ink = this.inks.get(mesh);
      if (on && !ink) {
        // The line: the same skin again on the same bones, inside out and a little larger.
        ink = new SkinnedMesh(mesh.geometry, this.inkMat);
        ink.name = `ink:${mesh.name}`;
        ink.bind(mesh.skeleton, mesh.bindMatrix);
        ink.frustumCulled = false;
        mesh.parent!.add(ink);
        this.inks.set(mesh, ink);
      }
      if (ink) ink.visible = on && !(this.first && head);
      if (!on) continue;
      n++;
      mesh.castShadow = true;
      const dye = c.dyes[slot as WornSlot] || info.pieces[slot]?.[piece]?.dye || '#5a554c';
      mesh.material =
        role === 'skin'
          ? this.mat(skin, grime, head)
          : role === 'hair'
            ? this.mat(hair, 0, head)
            : role === 'dye'
              ? this.mat(dye, grime * 0.5, head)
              : this.mat('#ffffff', grime * 0.5, head);
    }
    this.pieces = n;
    this.size(c);
    this.hang(c, skin, hair, full);
    this.shown = c;
    if (!this.now) this.pose('idle');
    return true;
  }

  /** Put the grip in the right hand: where the pack itself holds its sword, haft along the fingers. */
  private seat(rest: Record<string, [number, number, number]>): void {
    const hand = this.bones.get('WristR');
    const wrist = rest['Wrist.R'];
    let skeleton: SkinnedMesh['skeleton'] | null = null;
    this.inner?.traverse((o) => {
      const sk = o as SkinnedMesh;
      if (!skeleton && sk.isSkinnedMesh) skeleton = sk.skeleton;
    });
    const sk = skeleton as SkinnedMesh['skeleton'] | null;
    const i = hand && sk ? sk.bones.indexOf(hand) : -1;
    if (!hand || !sk || !wrist || i < 0) return;
    // In the body's rest space the arm lies out along -x: the palm is 9 cm past the wrist.
    const local = new Object3D();
    local.position.set(wrist[0] - GRIP.out, wrist[1] + GRIP.up, wrist[2] + GRIP.fore);
    local.rotation.set(GRIP.rx, GRIP.ry, GRIP.rz);
    local.updateMatrix();
    for (const name of ['WristR', 'WristL']) {
      const b = this.bones.get(name);
      const j = b ? sk.bones.indexOf(b) : -1;
      if (b && j >= 0)
        this.rest.set(
          b,
          new Quaternion().setFromRotationMatrix(sk.boneInverses[j]!.clone().invert()),
        );
    }
    const m = sk.boneInverses[i]!.clone().multiply(local.matrix);
    m.decompose(this.grip.position, this.grip.quaternion, this.grip.scale);
    hand.add(this.grip);
  }

  /** Height scales the whole body; weight widens it and leaves the head its own size. */
  private size(c: Character): void {
    if (!this.inner) return;
    const w = 1 + (c.weight - 1) * 0.7;
    this.inner.scale.set(c.height * w, c.height, c.height * w);
    const head = this.bones.get('Head');
    if (head) head.scale.set(1 / w, 1, 1 / w);
  }

  /** Beard and marks: small pieces hung on the head, neck and forearms. */
  private hang(c: Character, skin: string, hair: string, full: boolean): void {
    for (const e of this.extras) {
      e.removeFromParent();
      e.geometry.dispose();
    }
    this.extras.length = 0;
    const inner = this.inner;
    const m = this.people.manifest?.[c.body];
    if (!inner || !m) return;
    // Pieces are authored in the body's rest space; a bone's inverse bind matrix is exactly the
    // transform from that space into the bone's own, so the piece rides the bone from then on.
    let skeleton: SkinnedMesh['skeleton'] | null = null;
    inner.traverse((o) => {
      const sk = o as SkinnedMesh;
      if (!skeleton && sk.isSkinnedMesh) skeleton = sk.skeleton;
    });
    const sk = skeleton as SkinnedMesh['skeleton'] | null;
    const put = (bone: string, geo: BufferGeometry, hex: string, dirt = 0) => {
      const b = this.bones.get(bone);
      const i = b && sk ? sk.bones.indexOf(b) : -1;
      if (!b || !sk || i < 0) return;
      // The game's lit shader and the lamp-lit one both read a vertex colour: plain white.
      const n = geo.getAttribute('position').count;
      geo.setAttribute('color', new BufferAttribute(new Float32Array(n * 4).fill(1), 4));
      const mesh = new Mesh(geo, this.mat(hex, dirt, bone === 'Head' || bone === 'Neck'));
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      sk.boneInverses[i]!.decompose(mesh.position, mesh.quaternion, mesh.scale);
      b.add(mesh);
      this.extras.push(mesh);
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
      const g = new BoxGeometry(w, h, d);
      g.rotateZ(rz);
      g.translate(x, y, z);
      return g;
    };
    // The face: front at z 0.175, eyes at y 1.69, mouth near 1.60, chin near 1.555.
    const woman = c.body === 'woman';
    const dy = woman ? -0.012 : 0;
    if (!full) {
      const dark = new Color(hair).lerp(new Color(skin), 0.35).getHexString();
      if (c.beard === 'stubble') put('Head', box(0.116, 0.058, 0.05, 0, 1.588, 0.117), `#${dark}`);
      else if (c.beard === 'short') {
        put('Head', box(0.12, 0.064, 0.056, 0, 1.584, 0.118), hair);
        put('Head', box(0.07, 0.014, 0.014, 0, 1.627, 0.156), hair);
      } else if (c.beard === 'full') {
        put('Head', box(0.126, 0.1, 0.062, 0, 1.566, 0.118), hair);
        put('Head', box(0.15, 0.06, 0.07, 0, 1.612, 0.07), hair);
        put('Head', box(0.074, 0.016, 0.014, 0, 1.627, 0.157), hair);
      }
      if (c.marks.includes('scar-cheek'))
        put('Head', box(0.007, 0.05, 0.006, 0.056, 1.635 + dy, 0.139, 0.5), SCAR);
      if (c.marks.includes('scar-brow'))
        put('Head', box(0.007, 0.05, 0.006, -0.04, 1.71 + dy, 0.166, -0.25), SCAR);
      if (c.marks.includes('scar-lip'))
        put('Head', box(0.006, 0.03, 0.006, 0.018, 1.6 + dy, 0.17, 0.2), SCAR);
    }
    if (c.marks.includes('tattoo-neck'))
      put('Neck', box(0.012, 0.04, 0.05, 0.052, 1.54, 0.03), INK);
    const elbowL = m.bones['LowerArm.L'];
    const wristL = m.bones['Wrist.L'];
    if (elbowL && wristL) {
      const band = (side: 1 | -1, at: number, len: number, hex: string, r: number) => {
        const g = new CylinderGeometry(r, r * 0.92, len, 7, 1, true);
        g.rotateZ(Math.PI / 2);
        const x = elbowL[0] + (wristL[0] - elbowL[0]) * at;
        g.translate(side * x, elbowL[1], elbowL[2] + (wristL[2] - elbowL[2]) * at);
        put(side === 1 ? 'LowerArmL' : 'LowerArmR', g, hex);
      };
      // Bands only show on a bare forearm; over a sleeve they read as an armband, which is fine.
      if (c.marks.includes('tattoo-arm-l')) band(1, 0.45, 0.035, INK, 0.047);
      if (c.marks.includes('tattoo-arm-r')) band(-1, 0.5, 0.05, INK, 0.047);
      if (c.marks.includes('scar-arm'))
        put(
          'LowerArmR',
          box(0.09, 0.006, 0.008, -(elbowL[0] + 0.1), elbowL[1] + 0.043, elbowL[2] + 0.01),
          SCAR,
        );
    }
  }

  private action(name: string): AnimationAction | null {
    const clip = this.clips.get(name);
    if (!clip || !this.mixer) return null;
    let a = this.actions.get(name);
    if (!a) {
      a = this.mixer.clipAction(clip);
      this.actions.set(name, a);
    }
    return a;
  }

  private to(slot: 'lower' | 'upper' | 'fingers', name: string, once: boolean): void {
    const next = this.action(name);
    const from = this[slot];
    if (!next || next === from) return;
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.play();
    if (from) from.crossFadeTo(next, 0.16, false);
    this[slot] = next;
  }

  /** How the body is moving. `pace` matches the legs to the ground speed. */
  pose(p: Pose, pace = 1): void {
    this.now = p;
    this.pace = p === 'swim' ? 0.5 : pace;
  }

  /** What the hands hold. `grip`: the right hand is closed round it. */
  carry(c: Carry, grip = c !== 'none'): void {
    this.carrying = c;
    this.gripping = grip;
  }

  /** Do something once. A flinch takes the whole body; the rest only the arms. */
  act(deed: Deed, pace = 1): void {
    if (this.now === 'dead') return;
    const clip = deedClip(deed, this.carrying);
    const source = this.clips.get(clip);
    if (!source) return;
    this.deed = { clip, left: source.duration / Math.max(0.2, pace), whole: deed === 'hurt' };
    // Start it over even if the same deed is still playing.
    if (this.upper === this.actions.get(`${clip}@upper`)) this.upper = null;
    this.action(`${clip}@upper`)?.setEffectiveTimeScale(pace);
  }

  /** Lean the trunk with where the eyes look (radians, up positive), so the arms follow. */
  look(pitch: number): void {
    this.pitch = pitch;
  }

  get current(): Pose | null {
    return this.now;
  }

  /** The clips now playing on the legs and on the arms (for tests). */
  get playing(): [string | null, string | null] {
    return [this.lower?.getClip().name ?? null, this.upper?.getClip().name ?? null];
  }

  update(dt: number): void {
    const p = this.now;
    if (this.mixer && p) {
      if (this.deed && (this.deed.left -= dt) <= 0) this.deed = null;
      const dead = p === 'dead';
      const base = CLIP[p];
      const held = HELD[this.carrying];
      const legs = dead ? 'Death' : this.deed?.whole ? this.deed.clip : base;
      // Swimming and dying take the arms too; otherwise a deed, then what is held, then the gait.
      const arms = dead
        ? 'Death'
        : this.deed
          ? this.deed.clip
          : p === 'swim' || !held
            ? base
            : held;
      this.to('lower', `${legs}@lower`, dead);
      this.to('upper', `${arms}@upper`, dead || this.deed !== null);
      // A hand that holds something stays closed on it whatever the arm is doing.
      this.to('fingers', `${this.gripping && !dead ? 'Idle_Sword' : arms}@fingers`, false);
      if (this.lower && !dead) this.lower.setEffectiveTimeScale(this.pace);
      if (this.upper && !this.deed && !dead) {
        this.upper.setEffectiveTimeScale(arms === base ? this.pace : 1);
        // Arms that swing with the gait keep step with the legs.
        if (arms === base && this.lower) this.upper.time = this.lower.time;
      }
      // Bones bent by hand (the lean, the reaching arms) go back to what the clips last gave
      // them first: a bone no clip is moving would otherwise be bent again on top of itself.
      for (const [b, q] of this.given) b.quaternion.copy(q);
      this.mixer.update(dt);
      for (const name of BENT) {
        const b = this.bones.get(name);
        if (!b) continue;
        const q = this.given.get(b);
        if (q) q.copy(b.quaternion);
        else this.given.set(b, b.quaternion.clone());
      }
      this.lean();
      this.solveArms();
    }
    // Laid forward in the water.
    if (this.inner) {
      const want = this.now === 'swim' ? 1.15 : 0;
      this.inner.rotation.x += (want - this.inner.rotation.x) * Math.min(1, dt * 6);
    }
  }

  private readonly reachTo: [Vector3 | null, Vector3 | null] = [null, null];
  private readonly palm: [Quaternion | null, Quaternion | null] = [null, null];
  private long = 1;
  /**
   * Put a hand somewhere (world space), or let the clip have the arm back (null). The arm is
   * bent to reach it: shoulder to elbow to wrist, elbow down and out. `palm` turns the hand.
   */
  reach(side: 'L' | 'R', to: Vector3 | null, palm: Quaternion | null = null): void {
    const i = side === 'R' ? 0 : 1;
    this.reachTo[i] = to;
    this.palm[i] = palm;
  }

  /** Arms this many times their length (first person: a hand held up near the eye). */
  armLength(k: number): void {
    this.long = k;
  }

  private readonly va = new Vector3();
  private readonly vb = new Vector3();
  private readonly vc = new Vector3();
  private readonly vd = new Vector3();
  private readonly ve = new Vector3();
  /** Turn `bone` so that the point `tip` (now at `from`) lies along the way to `to`. */
  private aimBone(bone: Bone, tip: Vector3, to: Vector3): void {
    bone.getWorldPosition(this.vd);
    const cur = this.ve.copy(tip).sub(this.vd).normalize();
    const want = this.vc.copy(to).sub(this.vd).normalize();
    this.q.setFromUnitVectors(cur, want);
    bone.getWorldQuaternion(this.q2).premultiply(this.q);
    bone.parent!.getWorldQuaternion(this.q).invert();
    bone.quaternion.copy(this.q.multiply(this.q2));
    bone.updateWorldMatrix(false, true);
  }

  private solveArms(): void {
    for (const [i, side] of ['R', 'L'].entries()) {
      const upper = this.bones.get(`UpperArm${side}`);
      const lower = this.bones.get(`LowerArm${side}`);
      const wrist = this.bones.get(`Wrist${side}`);
      if (!upper || !lower || !wrist) continue;
      upper.scale.setScalar(this.long);
      const to = this.reachTo[i as 0 | 1];
      if (!to) continue;
      upper.updateWorldMatrix(true, true);
      const a = upper.getWorldPosition(this.va);
      const e = lower.getWorldPosition(this.vb).clone();
      const w = wrist.getWorldPosition(this.vb).clone();
      const l1 = a.distanceTo(e);
      const l2 = e.distanceTo(w);
      const t = to.clone();
      const d = Math.min(l1 + l2 - 0.002, Math.max(Math.abs(l1 - l2) + 0.002, a.distanceTo(t)));
      const dir = t.clone().sub(a).normalize();
      // Along the line to the target, then out to the side the elbow bends: down and outward.
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
      const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      this.root.getWorldQuaternion(this.q);
      const pole = new Vector3(side === 'R' ? -0.4 : 0.4, -1, -0.1).applyQuaternion(this.q);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const elbow = a.clone().addScaledVector(dir, along).addScaledVector(pole, out);
      this.aimBone(upper, e, elbow);
      lower.getWorldPosition(this.vb);
      wrist.getWorldPosition(w);
      this.aimBone(lower, w, a.clone().addScaledVector(dir, d));
      const palm = this.palm[i as 0 | 1];
      const rest = this.rest.get(wrist);
      if (palm && rest) {
        // `palm` turns the body's rest axes to the world; the bone's own rest turn comes first.
        wrist.parent!.getWorldQuaternion(this.q).invert();
        wrist.quaternion.copy(this.q.multiply(this.q2.copy(palm).multiply(rest)));
        wrist.updateWorldMatrix(false, true);
      }
    }
  }

  /** Turn the trunk about the body's side-to-side axis by the look pitch, shared by two bones. */
  private lean(): void {
    if (Math.abs(this.pitch) < 0.01 || this.now === 'dead' || this.now === 'swim') return;
    for (const [name, share] of AIM) {
      const b = this.bones.get(name);
      if (!b?.parent) continue;
      // The body's own x axis, in the space of the bone's parent.
      b.parent.getWorldQuaternion(this.q);
      this.root.getWorldQuaternion(this.q2);
      this.axis.set(1, 0, 0).applyQuaternion(this.q2).applyQuaternion(this.q.invert());
      b.quaternion.premultiply(this.q2.setFromAxisAngle(this.axis, -this.pitch * share));
    }
  }

  /** Where a bone is in the world (for the camera on the creation screen). */
  boneAt(name: string, out: Vector3): Vector3 {
    const b = this.bones.get(name);
    return b ? b.getWorldPosition(out) : out.set(0, 1.6, 0);
  }

  dispose(): void {
    for (const m of this.materials.values()) m.dispose();
    for (const e of this.extras) e.geometry.dispose();
    this.inkMat.dispose();
    this.materials.clear();
  }
}

/** Bones this class turns itself, after the clips. */
const BENT = [
  'Torso',
  'Chest',
  'UpperArmR',
  'LowerArmR',
  'WristR',
  'UpperArmL',
  'LowerArmL',
  'WristL',
];
/** How much of the look pitch each trunk bone takes. */
const AIM: readonly [string, number][] = [
  ['Torso', 0.35],
  ['Chest', 0.45],
];
/** Where the grip sits against the right wrist, in the body's rest space (m, radians). */
export const GRIP = { out: 0.09, up: 0.0, fore: 0.0, rx: Math.PI / 2, ry: 0, rz: 0 };
