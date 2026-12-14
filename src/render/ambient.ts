import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { hash32 } from '../core/hash';
import { Biome } from '../data/terrain';
import { EDEN_FOG_GLSL, edenUniforms } from './edenLit';

/**
 * Small ambient life (M5): insects, fireflies and falling leaves that are not real objects at
 * all, just points kept in a box that travels with the camera (user: "you never can tell"),
 * and a few birds wheeling overhead. Everything here is cosmetic and costs a handful of draw
 * calls.
 */

interface Kind {
  count: number;
  /** Box the points live in: width (and depth) and height, metres. */
  box: [number, number];
  /** Size in pixels at 1 m. */
  size: number;
  color: string;
  /** Glows (drawn additively and bright enough to bloom). */
  glow: boolean;
  /** Steady fall speed (m/s); 0 for things that hover. */
  fall: number;
  /** How far they wander (m) and how fast. */
  wander: [number, number];
  /** 0 round dot, 1 butterfly (flapping wings), 2 dragonfly, 3 fish shadow. */
  shape?: number;
  /** Kept at this height (m) instead of filling the box: fish just under the sea surface. */
  flatY?: number;
}

const KINDS = {
  midges: {
    count: 260,
    box: [26, 7],
    size: 26,
    color: '#2b2622',
    glow: false,
    fall: 0,
    wander: [0.9, 1.7],
  },
  fireflies: {
    count: 90,
    box: [44, 8],
    size: 60,
    color: '#d8e27a',
    glow: true,
    fall: 0,
    wander: [1.4, 0.5],
  },
  leaves: {
    count: 70,
    box: [40, 16],
    size: 95,
    color: '#8a5630',
    glow: false,
    fall: 1.1,
    wander: [1.6, 0.6],
  },
  ash: {
    count: 160,
    box: [40, 16],
    size: 36,
    color: '#8d8a88',
    glow: false,
    fall: 0.35,
    wander: [1.2, 0.3],
  },
  butterflies: {
    count: 14,
    box: [34, 3],
    size: 120,
    color: '#b9b29c',
    glow: false,
    fall: 0,
    wander: [2.2, 0.45],
    shape: 1,
  },
  // Pale moths that come out under the trees as the light goes (forest pass).
  moths: {
    count: 26,
    box: [30, 5],
    size: 95,
    color: '#cfc8b4',
    glow: false,
    fall: 0,
    wander: [1.8, 0.7],
    shape: 1,
  },
  // Will-o'-the-wisps over the marsh at night (marsh pass): few, pale, slow, low over the water.
  wisps: {
    count: 7,
    box: [70, 2.2],
    size: 190,
    color: '#a9e6cf',
    glow: true,
    fall: 0,
    wander: [3.5, 0.16],
  },
  // What the blight gives off (blight pass): pale motes that rise instead of falling.
  spores: {
    count: 120,
    box: [36, 14],
    size: 30,
    color: '#d9d3b4',
    glow: true,
    fall: -0.22,
    wander: [1.0, 0.25],
  },
  dragonflies: {
    count: 10,
    box: [36, 3],
    size: 130,
    color: '#27383a',
    glow: false,
    fall: 0,
    wander: [3.2, 0.9],
    shape: 2,
  },
  fish: {
    count: 26,
    box: [60, 1],
    size: 300,
    color: '#0b1414',
    glow: false,
    fall: 0,
    wander: [3.5, 0.22],
    shape: 3,
    flatY: -0.55,
  },
  // Bats out of a cave mouth at dusk, and bees round a wild hive (animal pass).
  bats: {
    count: 60,
    box: [44, 16],
    size: 80,
    color: '#0e0d0f',
    glow: false,
    fall: 0,
    wander: [6.5, 1.6],
    shape: 1,
  },
  bees: {
    count: 40,
    box: [10, 3],
    size: 34,
    color: '#2a2210',
    glow: false,
    fall: 0,
    wander: [2.4, 1.4],
  },
} as const satisfies Record<string, Kind>;
export type AmbientKind = keyof typeof KINDS;

const vertexShader = /* glsl */ `
  attribute vec3 seed;
  uniform float uTime;
  uniform vec2 uBox;
  uniform float uSize;
  uniform float uFall;
  uniform vec2 uWander;
  uniform float uScale;
  uniform float uFlat;
  uniform float uFlatY;
  varying vec3 vWorldPos;
  varying float vSeed;
  void main() {
    // Each point has a home in the box and wanders around it; the box wraps round the camera.
    vec3 home = seed * vec3(uBox.x, uBox.y, uBox.x);
    float t = uTime * uWander.y;
    vec3 p = home + uWander.x * vec3(
      sin(t * 1.3 + seed.y * 40.0) + sin(t * 0.7 + seed.z * 23.0),
      sin(t * 1.1 + seed.x * 31.0),
      cos(t * 1.2 + seed.z * 37.0) + sin(t * 0.6 + seed.x * 19.0));
    p.y -= uFall * uTime;
    vec3 box = vec3(uBox.x, uBox.y, uBox.x);
    vec3 centre = cameraPosition + vec3(0.0, uBox.y * 0.25, 0.0);
    vec3 w = mod(p - centre + box * 0.5, box) - box * 0.5 + centre;
    if (uFlat > 0.5) w.y = uFlatY;
    vWorldPos = w;
    vSeed = seed.x;
    vec4 mv = viewMatrix * vec4(w, 1.0);
    gl_Position = projectionMatrix * mv;
    // Fade out at the edge of the box so points never pop.
    gl_PointSize = uSize * uScale / max(1.0, -mv.z);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAmount;
  uniform float uGlow;
  uniform float uTime;
  uniform vec2 uBox;
  uniform float uShape;
  varying vec3 vWorldPos;
  varying float vSeed;
  ${EDEN_FOG_GLSL}
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    if (uShape > 2.5) {
      // A fish shadow: a soft dark lozenge, turned a different way per fish.
      float a = vSeed * 6.28 + sin(uTime * 0.3 + vSeed * 20.0) * 0.5;
      vec2 q = vec2(c.x * cos(a) + c.y * sin(a), -c.x * sin(a) + c.y * cos(a));
      if (length(vec2(q.x, q.y * 3.2)) > 0.42) discard;
    } else if (uShape > 1.5) {
      // A dragonfly: a thin body and two pairs of wings.
      bool body = abs(c.x) < 0.035 && abs(c.y) < 0.42;
      bool wings = abs(c.x) < 0.4 && (abs(c.y + 0.16) < 0.035 || abs(c.y + 0.04) < 0.03);
      if (!body && !wings) discard;
    } else if (uShape > 0.5) {
      // A butterfly: two wings that close and open.
      float f = 0.25 + 0.75 * abs(sin(uTime * 11.0 + vSeed * 50.0));
      vec2 q = vec2(abs(c.x) / f - 0.2, c.y);
      if (length(q) > 0.2 || abs(c.x) < 0.012) discard;
    }
    float edge = 1.0 - smoothstep(uBox.x * 0.36, uBox.x * 0.5, length(vWorldPos.xz - cameraPosition.xz));
    float a = uAmount * edge;
    vec3 col = uColor;
    if (uShape > 2.5) a *= 0.5;
    if (uGlow > 0.5) {
      // Fireflies blink, each on its own beat, and are bright enough to bloom.
      float blink = smoothstep(0.55, 0.95, sin(uTime * (1.2 + vSeed) + vSeed * 90.0));
      a *= blink * (1.0 - smoothstep(0.1, 0.5, d));
      col *= 4.0;
    } else {
      // Unlit things still dim with the day: scale by how bright the sky is.
      float sky = dot(uFogColor, vec3(0.3, 0.6, 0.1));
      col *= clamp(sky * 2.4, 0.06, 1.0);
      col = edenFog(col, vWorldPos);
    }
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

/** How much of each kind belongs here and now (0..1). Pure, so it can be tested. */
export function ambientMix(
  biome: number,
  /** 0 = deep night, 1 = full day. */
  daylight: number,
  /** Metres above sea level at the camera. */
  height: number,
  nearWater: boolean,
): Record<AmbientKind, number> {
  const night = 1 - daylight;
  const low = height < 60 ? 1 : 0;
  const wet = biome === Biome.Marsh ? 1 : nearWater ? 0.7 : 0;
  const woods =
    biome === Biome.AncientForest
      ? 1
      : biome === Biome.Forest
        ? 0.7
        : biome === Biome.PineHighland
          ? 0.4
          : 0;
  // Dusk and dawn: neither full day nor deep night.
  const dusk = 1 - Math.abs(daylight * 2 - 1);
  const lush =
    biome === Biome.Forest ? 0.45 : biome === Biome.Grassland || biome === Biome.Moor ? 0.35 : 0;
  const dead = biome === Biome.Blight ? 1 : 0;
  const dry = biome === Biome.Desert || biome === Biome.Alpine;
  return {
    midges: dry || dead ? 0 : low * daylight * Math.min(1, 0.15 + wet + woods * 0.5 + lush),
    fireflies: dry || dead ? 0 : low * night * Math.min(1, wet + woods * 0.9 + lush),
    leaves: woods * (biome === Biome.AncientForest ? 1 : 0.3),
    ash: dead,
    butterflies: dry || dead ? 0 : low * daylight * Math.min(1, lush * 2.4 + woods * 0.4),
    moths: low * woods * Math.min(1, dusk * 1.4 + night * 0.35),
    dragonflies: dry || dead ? 0 : low * daylight * wet,
    // Marsh lights show only in the marsh and only once it is dark.
    wisps: biome === Biome.Marsh ? low * Math.max(0, night * 1.6 - 0.6) : 0,
    spores: dead * (0.45 + 0.55 * night),
    // Fish show in the shallows by the sea (the points sit just under sea level).
    fish: height < 12 && height > -2 ? 0.55 + 0.45 * daylight : 0,
    // Set by the game from what is near (a cave mouth at dusk, a hive by day).
    bats: 0,
    bees: 0,
  };
}

function makePoints(kind: Kind, salt: number): Points<BufferGeometry, ShaderMaterial> {
  const seed = new Float32Array(kind.count * 3);
  for (let i = 0; i < seed.length; i++) seed[i] = hash32(salt, i, 0xa3b) / 4294967296;
  const geo = new BufferGeometry();
  geo.setAttribute('seed', new BufferAttribute(seed, 3));
  // Positions are computed in the shader; three still wants the attribute for the draw count.
  geo.setAttribute('position', new BufferAttribute(new Float32Array(kind.count * 3), 3));
  const mat = new ShaderMaterial({
    name: 'EdenAmbient',
    vertexShader,
    fragmentShader,
    uniforms: {
      ...edenUniforms,
      uBox: { value: kind.box },
      uSize: { value: kind.size },
      uFall: { value: kind.fall },
      uWander: { value: kind.wander },
      uColor: { value: new Color(kind.color) },
      uGlow: { value: kind.glow ? 1 : 0 },
      uAmount: { value: 0 },
      uScale: { value: 1 },
      uShape: { value: kind.shape ?? 0 },
      uFlat: { value: kind.flatY === undefined ? 0 : 1 },
      uFlatY: { value: kind.flatY ?? 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: kind.glow ? AdditiveBlending : NormalBlending,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 20;
  return pts;
}

const BIRDS = 7;

/** A bird: two wing triangles that flap, wheeling round a point that keeps up with the camera. */
interface Bird {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

export class Ambient {
  readonly group = new Group();
  private readonly points: Record<AmbientKind, Points<BufferGeometry, ShaderMaterial>>;
  private readonly amount: Record<AmbientKind, number> = {
    midges: 0,
    fireflies: 0,
    leaves: 0,
    ash: 0,
    butterflies: 0,
    moths: 0,
    wisps: 0,
    spores: 0,
    dragonflies: 0,
    fish: 0,
    bats: 0,
    bees: 0,
  };
  private readonly birds: Bird[] = [];
  private readonly birdMaterial: ShaderMaterial;
  private readonly anchor = new Vector3();
  private birdAmount = 0;
  private anchored = false;

  constructor() {
    this.group.name = 'ambient';
    this.points = {
      midges: makePoints(KINDS.midges, 1),
      fireflies: makePoints(KINDS.fireflies, 2),
      leaves: makePoints(KINDS.leaves, 3),
      ash: makePoints(KINDS.ash, 4),
      butterflies: makePoints(KINDS.butterflies, 5),
      dragonflies: makePoints(KINDS.dragonflies, 6),
      fish: makePoints(KINDS.fish, 7),
      moths: makePoints(KINDS.moths, 8),
      wisps: makePoints(KINDS.wisps, 9),
      spores: makePoints(KINDS.spores, 10),
      bats: makePoints(KINDS.bats, 11),
      bees: makePoints(KINDS.bees, 12),
    };
    for (const p of Object.values(this.points)) this.group.add(p);

    // Birds are flat dark shapes against the sky; fog fades them with distance.
    this.birdMaterial = new ShaderMaterial({
      name: 'EdenBird',
      uniforms: { ...edenUniforms, uColor: { value: new Color('#e9e6de') }, uAmount: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float wing;
        uniform float uTime;
        uniform float uPhase;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          // Wing tips beat up and down; the body stays put.
          p.y += wing * sin(uTime * 7.0 + uPhase) * 0.45;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vWorldPos = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uAmount;
        varying vec3 vWorldPos;
        ${EDEN_FOG_GLSL}
        void main() {
          if (uAmount < 0.02) discard;
          gl_FragColor = vec4(edenFog(uColor, vWorldPos), uAmount);
          #include <colorspace_fragment>
        }`,
      side: DoubleSide,
      transparent: true,
    });
    const geo = new BufferGeometry();
    // Body at the origin facing +x; two swept-back wings.
    geo.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([
          0.35, 0, 0, -0.25, 0, 0, -0.1, 0, 1.0, 0.35, 0, 0, -0.1, 0, -1.0, -0.25, 0, 0,
        ]),
        3,
      ),
    );
    geo.setAttribute('wing', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 0]), 1));
    for (let i = 0; i < BIRDS; i++) {
      const r = (k: number) => hash32(77, i, k) / 4294967296;
      const mat = this.birdMaterial.clone();
      mat.uniforms = { ...this.birdMaterial.uniforms, uPhase: { value: r(0) * 6.28 } };
      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.birds.push({
        mesh,
        radius: 14 + 30 * r(1),
        height: 16 + 22 * r(2),
        speed: (0.18 + 0.2 * r(3)) * (r(4) < 0.5 ? -1 : 1),
        phase: r(5) * 6.28,
      });
    }
  }

  /**
   * Call every frame. `mix` says how much of each kind belongs here (see ambientMix); `birds`
   * is 0..1 and `crows` picks dark inland birds over pale gulls.
   */
  update(
    dt: number,
    time: number,
    cam: Vector3,
    mix: Record<AmbientKind, number>,
    birds: number,
    crows: boolean,
    pixelScale: number,
  ): void {
    // Ease toward the target so crossing a biome edge fades insects in and out.
    const k = Math.min(1, dt * 0.6);
    for (const name of Object.keys(this.points) as AmbientKind[]) {
      this.amount[name] += (mix[name] - this.amount[name]) * k;
      const p = this.points[name];
      p.visible = this.amount[name] > 0.02;
      p.material.uniforms.uAmount!.value = this.amount[name] * (name === 'leaves' ? 0.95 : 0.8);
      p.material.uniforms.uScale!.value = pixelScale;
    }
    this.birdAmount += (birds - this.birdAmount) * k;
    // The flock circles a point that follows the camera in long hops, not rigidly.
    if (!this.anchored || this.anchor.distanceToSquared(cam) > 120 * 120) {
      this.anchor.copy(cam);
      this.anchored = true;
    }
    (this.birdMaterial.uniforms.uColor!.value as Color).set(crows ? '#1c1b1d' : '#e9e6de');
    for (const b of this.birds) {
      const a = b.phase + time * b.speed;
      const m = b.mesh;
      m.visible = this.birdAmount > 0.02;
      m.position.set(
        this.anchor.x + Math.cos(a) * b.radius,
        Math.max(this.anchor.y, 2) + b.height + Math.sin(a * 2.3 + b.phase) * 2,
        this.anchor.z + Math.sin(a) * b.radius,
      );
      // Face along the circle, banked a little into the turn.
      m.rotation.set(0.25 * Math.sign(b.speed), -a - (Math.PI / 2) * Math.sign(b.speed), 0);
      m.material.uniforms.uAmount!.value = this.birdAmount;
    }
  }

  dispose(): void {
    for (const p of Object.values(this.points)) {
      p.geometry.dispose();
      p.material.dispose();
    }
    for (const b of this.birds) b.mesh.material.dispose();
    this.birds[0]?.mesh.geometry.dispose();
    this.birdMaterial.dispose();
  }
}
