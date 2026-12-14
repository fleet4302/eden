import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  type Material,
  Mesh,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pose } from '../data/species';
import { painted } from '../world/structures/placeholders';

/**
 * Animals made in code (animal pass, 2026-12-13): the ones no free model covered. Each is a
 * body with a head, a tail and legs hung on pivots, moved by a few sines: a walk, a run, a
 * lowered head to graze, a roll onto the side to die. Flat low-poly, like the imported ones.
 * All face +x with their feet at y = 0, at the size given.
 */
export interface Built {
  root: Group;
  /** Sets the pose for this frame. `phase` runs with the distance walked; `t01` is how far
   * through a one-off pose (die, attack) it is, 0..1. */
  pose(pose: Pose, phase: number, time: number, t01: number): void;
  geometries: BufferGeometry[];
}

interface Quad {
  /** Body length, shoulder height, body width (m), before scaling. */
  len: number;
  h: number;
  w: number;
  /** Body depth as a share of shoulder height, and how much higher the shoulder is than the rump. */
  deep: number;
  hump?: number;
  leg: number;
  hind?: number;
  neck: [number, number];
  head: [number, number, number];
  snout?: [number, number, string?];
  ears?: 'round' | 'point' | 'long' | 'none';
  tail?: [number, number, number];
  horns?: 'goat' | 'crown';
  beard?: boolean;
  /** Extra legs for something that should not have them. */
  legs?: number;
  body: string;
  under?: string;
  limb?: string;
  face?: string;
  mask?: string;
  rings?: string;
  eyes?: string;
}

const SPECS: Record<string, Quad> = {
  rabbit: {
    len: 0.34,
    h: 0.2,
    w: 0.16,
    deep: 0.8,
    leg: 0.5,
    hind: 1.5,
    neck: [0.04, 0.9],
    head: [0.11, 0.09, 0.09],
    ears: 'long',
    tail: [0.05, 0.6, 0.06],
    body: '#8a7a64',
    under: '#b9ab94',
    face: '#8a7a64',
  },
  hare: {
    len: 0.46,
    h: 0.3,
    w: 0.17,
    deep: 0.62,
    leg: 0.6,
    hind: 1.6,
    neck: [0.07, 0.9],
    head: [0.13, 0.09, 0.1],
    ears: 'long',
    tail: [0.05, 0.6, 0.06],
    body: '#93805e',
    under: '#c2b393',
    face: '#93805e',
  },
  bear: {
    len: 1.7,
    h: 1.0,
    w: 0.78,
    deep: 0.72,
    hump: 0.2,
    leg: 0.5,
    neck: [0.2, 0.25],
    head: [0.44, 0.4, 0.36],
    snout: [0.24, 0.2, '#6b5a47'],
    ears: 'round',
    tail: [0.1, -0.4, 0.14],
    body: '#3d2f24',
    under: '#33271e',
    limb: '#30251c',
    face: '#3d2f24',
  },
  badger: {
    len: 0.7,
    h: 0.27,
    w: 0.3,
    deep: 0.8,
    leg: 0.4,
    neck: [0.06, 0.1],
    head: [0.2, 0.15, 0.13],
    snout: [0.1, 0.07, '#2a2622'],
    ears: 'round',
    tail: [0.14, -0.2, 0.09],
    body: '#6f6b63',
    under: '#27231f',
    limb: '#211e1b',
    face: '#d8d2c2',
    mask: '#24211d',
  },
  raccoon: {
    len: 0.52,
    h: 0.24,
    w: 0.22,
    deep: 0.82,
    leg: 0.42,
    neck: [0.05, 0.3],
    head: [0.15, 0.14, 0.12],
    snout: [0.08, 0.06, '#cfc8b6'],
    ears: 'point',
    tail: [0.34, 0.25, 0.1],
    body: '#6a655c',
    under: '#8d8779',
    limb: '#2b2824',
    face: '#a39c8c',
    mask: '#211e1b',
    rings: '#27231f',
  },
  goat: {
    len: 1.05,
    h: 0.72,
    w: 0.36,
    deep: 0.56,
    leg: 0.52,
    neck: [0.24, 0.85],
    head: [0.26, 0.15, 0.2],
    snout: [0.1, 0.1],
    ears: 'point',
    tail: [0.1, 0.9, 0.07],
    horns: 'goat',
    beard: true,
    body: '#cfc8b6',
    under: '#b9b29f',
    limb: '#a8a08c',
    face: '#cfc8b6',
  },
  nanny: {
    len: 0.95,
    h: 0.62,
    w: 0.34,
    deep: 0.58,
    leg: 0.5,
    neck: [0.22, 0.85],
    head: [0.24, 0.14, 0.19],
    snout: [0.1, 0.1],
    ears: 'point',
    tail: [0.1, 0.9, 0.07],
    horns: 'goat',
    beard: true,
    body: '#7d6a55',
    under: '#a8977c',
    limb: '#3b3129',
    face: '#5e4f40',
  },
  lizard: {
    len: 0.14,
    h: 0.03,
    w: 0.035,
    deep: 0.8,
    leg: 0.5,
    neck: [0.01, 0],
    head: [0.04, 0.03, 0.025],
    ears: 'none',
    tail: [0.14, -0.05, 0.02],
    body: '#6f6a4c',
    under: '#8f8964',
    face: '#6f6a4c',
  },
  // "What was here first": taller than a horse, pale and dark, six-legged, crowned with branching
  // bone, with nothing where a face should be. An original design.
  oldone: {
    len: 2.6,
    h: 2.2,
    w: 0.7,
    deep: 0.36,
    hump: 0.25,
    leg: 0.78,
    legs: 6,
    neck: [0.8, 1.05],
    head: [0.5, 0.2, 0.3],
    ears: 'none',
    tail: [1.4, -0.7, 0.12],
    horns: 'crown',
    body: '#2b2925',
    under: '#c9c2ae',
    limb: '#1e1c19',
    face: '#d8d2bf',
    eyes: 'none',
  },
};
SPECS.greatbear = {
  ...SPECS.bear!,
  body: '#2a221c',
  under: '#231c17',
  limb: '#1d1814',
  snout: [0.24, 0.2, '#8a8170'],
};

const geo = (
  g: BufferGeometry,
  x: number,
  y: number,
  z: number,
  rz = 0,
  rx = 0,
): BufferGeometry => {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  return g.translate(x, y, z);
};
const blob = (r: number, sx: number, sy: number, sz: number) =>
  new IcosahedronGeometry(r, 1).scale(sx, sy, sz);

function quad(spec: Quad, height: number, mat: Material, seed: number): Built {
  const geometries: BufferGeometry[] = [];
  const mesh = (parts: BufferGeometry[]): Mesh => {
    const g = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    geometries.push(g);
    return new Mesh(g, mat);
  };
  const root = new Group();
  const tip = new Group();
  root.add(tip);
  const { len, h, w } = spec;
  const depth = h * spec.deep;
  const belly = h - depth;
  const limb = spec.limb ?? spec.body;
  // Body: two lumps, shoulder and rump, so it is not a box.
  const body: BufferGeometry[] = [
    painted(
      geo(
        blob(0.5, len * 0.62, depth * (1 + (spec.hump ?? 0)), w),
        len * 0.16,
        belly + depth * 0.52,
        0,
      ),
      spec.body,
      seed + 1,
    ),
    painted(
      geo(blob(0.5, len * 0.6, depth * 0.94, w * 0.94), -len * 0.2, belly + depth * 0.48, 0),
      spec.body,
      seed + 2,
    ),
  ];
  if (spec.under)
    body.push(
      painted(
        geo(blob(0.5, len * 0.8, depth * 0.5, w * 0.8), 0, belly + depth * 0.26, 0),
        spec.under,
        seed + 3,
      ),
    );
  tip.add(mesh(body));
  // Legs on hip pivots.
  const legs: Object3D[] = [];
  const pairs = (spec.legs ?? 4) / 2;
  for (let i = 0; i < pairs; i++) {
    const fx = len * 0.34 - (i / Math.max(1, pairs - 1)) * len * 0.68;
    const hind = i === pairs - 1 ? (spec.hind ?? 1) : 1;
    for (const side of [-1, 1]) {
      const pivot = new Group();
      const top = belly + depth * 0.35;
      pivot.position.set(fx, top, side * w * 0.32);
      const r = Math.max(0.012, w * 0.16 * spec.leg * 1.6) * (hind > 1 ? 1.25 : 1);
      pivot.add(
        mesh([
          painted(
            geo(new CylinderGeometry(r, r * 0.7, top, 5), 0, -top / 2, 0),
            limb,
            seed + 10 + i,
          ),
          painted(
            geo(
              new BoxGeometry(r * 2.2 * hind, r * 0.9, r * 1.7),
              r * 0.5 * hind,
              -top + r * 0.45,
              0,
            ),
            limb,
            seed + 20 + i,
          ),
        ]),
      );
      tip.add(pivot);
      legs.push(pivot);
    }
  }
  // Neck and head on a pivot at the shoulder.
  const neck = new Group();
  neck.position.set(len * 0.4, belly + depth * 0.78, 0);
  const [nl, na] = spec.neck;
  const [hl, hw, hh] = spec.head;
  const hx = Math.cos(na) * nl;
  const hy = Math.sin(na) * nl;
  const face = spec.face ?? spec.body;
  const head: BufferGeometry[] = [
    painted(
      geo(
        new CylinderGeometry(hh * 0.48, depth * 0.36, nl + 0.02, 6),
        hx / 2,
        hy / 2,
        0,
        na - Math.PI / 2,
      ),
      spec.body,
      seed + 30,
    ),
    painted(geo(blob(0.5, hl, hh, hw), hx + hl * 0.3, hy + hh * 0.1, 0), face, seed + 31),
  ];
  if (spec.snout) {
    const [sl, sw, sc] = spec.snout;
    head.push(
      painted(
        geo(new BoxGeometry(sl, sw * 0.8, sw), hx + hl * 0.72 + sl * 0.2, hy - hh * 0.08, 0),
        sc ?? face,
        seed + 32,
      ),
    );
  }
  if (spec.mask)
    for (const side of [-1, 1])
      head.push(
        painted(
          geo(
            new BoxGeometry(hl * 0.62, hh * 0.3, hw * 0.16),
            hx + hl * 0.42,
            hy + hh * 0.16,
            side * hw * 0.3,
          ),
          spec.mask,
          seed + 33,
        ),
      );
  if (spec.eyes !== 'none')
    for (const side of [-1, 1])
      head.push(
        painted(
          geo(
            new BoxGeometry(hh * 0.12, hh * 0.12, hh * 0.08),
            hx + hl * 0.56,
            hy + hh * 0.2,
            side * hw * 0.42,
          ),
          '#14110e',
          seed + 34,
        ),
      );
  const ears = spec.ears ?? 'point';
  if (ears !== 'none')
    for (const side of [-1, 1]) {
      const e =
        ears === 'round'
          ? geo(
              blob(0.5, hh * 0.3, hh * 0.34, hh * 0.14),
              hx + hl * 0.12,
              hy + hh * 0.5,
              side * hw * 0.36,
            )
          : ears === 'long'
            ? geo(
                new BoxGeometry(hh * 0.16, hh * 1.25, hh * 0.3),
                hx + hl * 0.02,
                hy + hh * 0.95,
                side * hw * 0.22,
                0.25,
              )
            : geo(
                new ConeGeometry(hh * 0.16, hh * 0.44, 4),
                hx + hl * 0.08,
                hy + hh * 0.6,
                side * hw * 0.34,
              );
      head.push(painted(e, face, seed + 35));
    }
  if (spec.horns === 'goat')
    for (const side of [-1, 1])
      head.push(
        painted(
          geo(
            new ConeGeometry(hh * 0.11, hh * 1.3, 4),
            hx - hl * 0.02,
            hy + hh * 1.02,
            side * hw * 0.2,
            0.5,
          ),
          '#3b352c',
          seed + 36,
        ),
      );
  if (spec.horns === 'crown')
    // A crown of branching bone, wider than the body, growing out of where a face would be.
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4;
      const up = 0.9 + 0.5 * Math.abs(Math.sin(i * 2.1));
      head.push(
        painted(
          geo(
            new ConeGeometry(0.05, up, 4),
            hx + hl * 0.3 + Math.cos(a) * 0.1,
            hy + up * 0.5,
            Math.sin(a) * 0.5,
            -0.2 - 0.25 * Math.abs(a),
            a * 0.55,
          ),
          '#cfc8b4',
          seed + 40 + i,
        ),
        painted(
          geo(
            new ConeGeometry(0.03, up * 0.5, 4),
            hx + hl * 0.42,
            hy + up * 0.72,
            Math.sin(a) * 0.72,
            -0.9,
            a * 0.9,
          ),
          '#cfc8b4',
          seed + 50 + i,
        ),
      );
    }
  if (spec.beard)
    head.push(
      painted(
        geo(new ConeGeometry(hh * 0.14, hh * 0.6, 4), hx + hl * 0.5, hy - hh * 0.55, 0, Math.PI),
        face,
        seed + 37,
      ),
    );
  neck.add(mesh(head));
  tip.add(neck);
  // Tail.
  let tail: Group | null = null;
  if (spec.tail) {
    const [tl, ta, tw] = spec.tail;
    tail = new Group();
    tail.position.set(-len * 0.46, belly + depth * 0.7, 0);
    const parts: BufferGeometry[] = [];
    const n = spec.rings ? 5 : 1;
    for (let i = 0; i < n; i++)
      parts.push(
        painted(
          geo(
            new CylinderGeometry(tw * 0.5, tw * (n > 1 ? 0.5 : 0.28), tl / n, 5),
            -Math.cos(ta) * tl * ((i + 0.5) / n),
            Math.sin(ta) * tl * ((i + 0.5) / n),
            0,
            Math.PI / 2 - ta,
          ),
          spec.rings && i % 2 ? spec.rings : spec.body,
          seed + 60 + i,
        ),
      );
    tail.add(mesh(parts));
    tip.add(tail);
  }
  const natural = Math.max(h, neck.position.y + hy + hh);
  const scale = height / natural;
  root.scale.setScalar(scale);
  const hindIx = legs.length - 2;
  return {
    root,
    geometries,
    pose(pose, phase, time, t01) {
      const moving = pose === 'walk' || pose === 'run';
      const swing = pose === 'run' ? 0.85 : pose === 'walk' ? 0.5 : 0;
      for (let i = 0; i < legs.length; i++) {
        const pair = Math.floor(i / 2);
        const side = i % 2;
        // Walk: diagonal pairs. Run: fore and hind together (a bound).
        const off =
          pose === 'run' ? (pair === 0 ? 0 : Math.PI * 0.8) : (pair + side) % 2 ? Math.PI : 0;
        let r = moving ? Math.sin(phase + off) * swing : 0;
        if (pose === 'rest' || pose === 'die') r = i < hindIx ? 1.1 : -1.1;
        legs[i]!.rotation.z = r;
      }
      const bob = moving ? Math.abs(Math.sin(phase)) * (pose === 'run' ? 0.06 : 0.02) * h : 0;
      const breathe = 1 + 0.012 * Math.sin(time * 1.7 + seed);
      tip.scale.set(1, breathe, 1);
      tip.position.y = bob - (pose === 'rest' ? belly * 0.85 : 0);
      neck.rotation.z =
        pose === 'graze'
          ? -0.95 - na * 0.5 + 0.06 * Math.sin(time * 3 + seed)
          : pose === 'attack'
            ? 0.35 - 0.9 * Math.sin(Math.min(1, t01) * Math.PI)
            : pose === 'rest'
              ? -0.25
              : pose === 'run'
                ? -0.2
                : 0.04 * Math.sin(time * 0.7 + seed);
      neck.rotation.y = pose === 'idle' ? 0.3 * Math.sin(time * 0.31 + seed * 3) : 0;
      if (tail) tail.rotation.y = 0.25 * Math.sin(time * (moving ? 6 : 1.3) + seed);
      // Rear up for a warning strike; go over on the side to die.
      tip.rotation.z = pose === 'attack' ? 0.3 * Math.sin(Math.min(1, t01) * Math.PI) : 0;
      tip.rotation.x = pose === 'die' ? (Math.PI / 2) * Math.min(1, t01 * 1.6) : 0;
      if (pose === 'die')
        tip.position.y = w * 0.4 * Math.min(1, t01 * 1.6) - belly * Math.min(1, t01 * 1.6);
    },
  };
}

interface Bird {
  /** Body length (m), before scaling to height. */
  len: number;
  body: string;
  breast: string;
  head: string;
  beak: string;
  tail: string;
  comb?: string;
  leg: string;
}
const BIRDS: Record<string, Bird> = {
  hen: {
    len: 0.34,
    body: '#8a5a3a',
    breast: '#a5744c',
    head: '#8a5a3a',
    beak: '#c9a14a',
    tail: '#4a3426',
    comb: '#8a2f2a',
    leg: '#b8963f',
  },
  grouse: {
    len: 0.32,
    body: '#5a4a38',
    breast: '#73604a',
    head: '#4a3d30',
    beak: '#2b2824',
    tail: '#2f2822',
    comb: '#7a2f2a',
    leg: '#6b5a48',
  },
};

function bird(spec: Bird, height: number, mat: Material, seed: number): Built {
  const geometries: BufferGeometry[] = [];
  const mesh = (parts: BufferGeometry[]): Mesh => {
    const g = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    geometries.push(g);
    return new Mesh(g, mat);
  };
  const root = new Group();
  const tip = new Group();
  root.add(tip);
  const L = spec.len;
  const legH = L * 0.42;
  tip.add(
    mesh([
      painted(geo(blob(0.5, L, L * 0.62, L * 0.56), 0, legH + L * 0.28, 0), spec.body, seed + 1),
      painted(
        geo(blob(0.5, L * 0.6, L * 0.5, L * 0.5), L * 0.18, legH + L * 0.2, 0),
        spec.breast,
        seed + 2,
      ),
      painted(
        geo(new BoxGeometry(L * 0.5, L * 0.06, L * 0.42), -L * 0.56, legH + L * 0.48, 0, -0.6),
        spec.tail,
        seed + 3,
      ),
    ]),
  );
  const neck = new Group();
  neck.position.set(L * 0.3, legH + L * 0.42, 0);
  const head: BufferGeometry[] = [
    painted(
      geo(new CylinderGeometry(L * 0.09, L * 0.14, L * 0.36, 5), L * 0.06, L * 0.16, 0, -0.3),
      spec.head,
      seed + 4,
    ),
    painted(geo(blob(0.5, L * 0.3, L * 0.26, L * 0.24), L * 0.14, L * 0.4, 0), spec.head, seed + 5),
    painted(
      geo(new ConeGeometry(L * 0.05, L * 0.16, 4), L * 0.32, L * 0.38, 0, -Math.PI / 2),
      spec.beak,
      seed + 6,
    ),
  ];
  if (spec.comb)
    head.push(
      painted(
        geo(new BoxGeometry(L * 0.16, L * 0.08, L * 0.04), L * 0.14, L * 0.56, 0),
        spec.comb,
        seed + 7,
      ),
    );
  for (const side of [-1, 1])
    head.push(
      painted(
        geo(new BoxGeometry(L * 0.04, L * 0.04, L * 0.03), L * 0.2, L * 0.44, side * L * 0.11),
        '#14110e',
        seed + 8,
      ),
    );
  neck.add(mesh(head));
  tip.add(neck);
  const legs: Group[] = [];
  const wings: Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new Group();
    leg.position.set(0, legH, side * L * 0.14);
    leg.add(
      mesh([
        painted(
          geo(new CylinderGeometry(L * 0.025, L * 0.02, legH, 4), 0, -legH / 2, 0),
          spec.leg,
          seed + 9,
        ),
        painted(
          geo(new BoxGeometry(L * 0.2, L * 0.02, L * 0.14), L * 0.05, -legH + L * 0.01, 0),
          spec.leg,
          seed + 10,
        ),
      ]),
    );
    tip.add(leg);
    legs.push(leg);
    const wing = new Group();
    wing.position.set(0, legH + L * 0.44, side * L * 0.26);
    wing.add(
      mesh([
        painted(
          geo(new BoxGeometry(L * 0.62, L * 0.04, L * 0.44), -L * 0.04, 0, side * L * 0.2),
          spec.tail,
          seed + 11,
        ),
      ]),
    );
    tip.add(wing);
    wings.push(wing);
  }
  const natural = legH + L * 1.0;
  root.scale.setScalar(height / natural);
  return {
    root,
    geometries,
    pose(pose, phase, time, t01) {
      const flying = pose === 'run';
      for (let i = 0; i < 2; i++) {
        legs[i]!.rotation.z =
          pose === 'walk' ? Math.sin(phase * 2 + i * Math.PI) * 0.6 : flying ? -0.9 : 0;
        // Folded against the body on the ground; beating in the air.
        const side = i === 0 ? -1 : 1;
        wings[i]!.rotation.x = flying ? side * (0.2 + 0.9 * Math.sin(time * 26)) : side * -1.35;
      }
      neck.rotation.z =
        pose === 'graze'
          ? -1.2 + 0.5 * Math.abs(Math.sin(time * 5 + seed))
          : pose === 'walk'
            ? 0.12 * Math.sin(phase * 2)
            : 0;
      tip.rotation.x = pose === 'die' ? (Math.PI / 2) * Math.min(1, t01 * 2) : 0;
      tip.rotation.z = flying ? 0.25 : 0;
    },
  };
}

/** Whether this kind is one of the code-built animals. */
export function isBuilt(kind: string): boolean {
  return kind in SPECS || kind in BIRDS;
}

export function buildAnimal(kind: string, height: number, mat: Material, seed = 0): Built {
  const b = BIRDS[kind];
  if (b) return bird(b, height, mat, seed);
  return quad(SPECS[kind] ?? SPECS.badger!, height, mat, seed);
}

/** One merged, still geometry of a built animal standing (for tests, icons and trophies). */
export function builtStill(kind: string, height: number, mat: Material): BufferGeometry {
  const b = buildAnimal(kind, height, mat);
  b.pose('idle', 0, 0, 0);
  b.root.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  b.root.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  for (const x of b.geometries) x.dispose();
  return g;
}
