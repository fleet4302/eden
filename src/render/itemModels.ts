import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted } from '../world/structures/placeholders';

/**
 * A small faceted model for every item (feel pass, 2026-12-10). The pack icons are rendered from
 * these, and the same models are what the player holds. Built in code, original shapes; the long
 * axis is Y. Colours are stored like the terrain's (see `painted`).
 */
type P3 = [number, number, number];
function part(
  geo: BufferGeometry,
  hex: string,
  salt: number,
  at: P3 = [0, 0, 0],
  rot: P3 = [0, 0, 0],
  scale: P3 = [1, 1, 1],
): BufferGeometry {
  geo.scale(...scale);
  if (rot[0]) geo.rotateX(rot[0]);
  if (rot[1]) geo.rotateY(rot[1]);
  if (rot[2]) geo.rotateZ(rot[2]);
  geo.translate(...at);
  return painted(geo, hex, salt);
}
function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

const WOOD = '#6b5138';
const PALE = '#8f8579';
const ROCK = '#77746f';
const COPPER = '#b06f43';
const CORD = '#a08c5e';

/** A flat shape cut from a plate: `pts` is its outline in X/Y (counter-clockwise), `depth` in Z. */
function plate(
  pts: [number, number][],
  depth: number,
  hex: string,
  salt: number,
  at: P3 = [0, 0, 0],
  rot: P3 = [0, 0, 0],
): BufferGeometry {
  const v: number[] = [];
  const h = depth / 2;
  const n = pts.length;
  for (let i = 1; i < n - 1; i++) {
    const [a, b, c] = [pts[0]!, pts[i]!, pts[i + 1]!];
    v.push(a[0], a[1], h, b[0], b[1], h, c[0], c[1], h);
    v.push(a[0], a[1], -h, c[0], c[1], -h, b[0], b[1], -h);
  }
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    v.push(a[0], a[1], h, a[0], a[1], -h, b[0], b[1], -h);
    v.push(a[0], a[1], h, b[0], b[1], -h, b[0], b[1], h);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return part(g, hex, salt, at, rot);
}

/** A worn wooden haft, a little bent, with a swell at the butt. Runs from y = -len/2 to len/2. */
function haft(len: number, hex = WOOD, r = 0.036): BufferGeometry[] {
  const half = len / 2;
  return [
    part(
      new CylinderGeometry(r * 0.95, r * 1.08, half, 7),
      hex,
      1,
      [0.008, -half / 2, 0],
      [0, 0, 0.03],
    ),
    part(
      new CylinderGeometry(r * 0.9, r * 0.95, half, 7),
      hex,
      2,
      [0.008, half / 2, 0],
      [0, 0, -0.03],
    ),
    part(new CylinderGeometry(r * 1.25, r * 1.1, 0.08, 7), hex, 3, [0, -half + 0.03, 0]),
  ];
}
/** Cord lashing: a few uneven turns round the haft. */
const lashing = (y: number, turns = 3): BufferGeometry[] =>
  Array.from({ length: turns }, (_, i) =>
    part(
      new CylinderGeometry(0.056 - (i % 2) * 0.004, 0.056, 0.034, 7),
      i % 2 ? '#8a7a52' : CORD,
      4 + i,
      [0, y + i * 0.036, 0],
      [0, i * 0.7, (i - 1) * 0.06],
    ),
  );

function axe(head: string, edge: string, knapped: boolean): BufferGeometry {
  // The head: a wedge that flares to the cutting edge, plus a brighter bevel along it.
  const body: [number, number][] = knapped
    ? [
        [-0.07, 0.44],
        [0.16, 0.5],
        [0.3, 0.6],
        [0.36, 0.5],
        [0.34, 0.36],
        [0.24, 0.3],
        [-0.06, 0.34],
      ]
    : [
        [-0.1, 0.42],
        [0.12, 0.46],
        [0.3, 0.62],
        [0.33, 0.48],
        [0.3, 0.3],
        [0.12, 0.38],
        [-0.1, 0.38],
      ];
  const bevel: [number, number][] = knapped
    ? [
        [0.3, 0.6],
        [0.4, 0.52],
        [0.38, 0.34],
        [0.34, 0.36],
        [0.36, 0.5],
      ]
    : [
        [0.3, 0.62],
        [0.39, 0.5],
        [0.36, 0.3],
        [0.3, 0.3],
        [0.33, 0.48],
      ];
  return merge([
    ...haft(1.5),
    ...lashing(0.36),
    plate(body, knapped ? 0.1 : 0.075, head, 8),
    plate(bevel, 0.035, edge, 9),
    part(new BoxGeometry(0.1, 0.12, 0.11), head, 10, [-0.05, 0.4, 0]),
  ]);
}
function pick(head: string, edge: string): BufferGeometry {
  // A bowed bar tapering to a point at each end.
  const bar: [number, number][] = [
    [-0.56, 0.42],
    [-0.3, 0.56],
    [0, 0.63],
    [0.3, 0.56],
    [0.56, 0.42],
    [0.3, 0.5],
    [0, 0.54],
    [-0.3, 0.5],
  ];
  return merge([
    ...haft(1.5),
    ...lashing(0.4, 2),
    plate(bar, 0.085, head, 11),
    plate(
      [
        [0.44, 0.47],
        [0.62, 0.36],
        [0.5, 0.44],
      ],
      0.05,
      edge,
      12,
    ),
    plate(
      [
        [-0.62, 0.36],
        [-0.44, 0.47],
        [-0.5, 0.44],
      ],
      0.05,
      edge,
      13,
    ),
    part(new BoxGeometry(0.16, 0.16, 0.13), head, 14, [0, 0.58, 0]),
  ]);
}
function shovel(blade: string, edge: string, shaft: string, wide: number): BufferGeometry {
  const w = wide / 2;
  // A spade blade: shoulders at the top, a rounded point at the bottom, dished a little.
  const face: [number, number][] = [
    [-w, -0.38],
    [-w * 0.6, -0.42],
    [w * 0.6, -0.42],
    [w, -0.38],
    [w * 1.05, -0.7],
    [w * 0.7, -0.94],
    [0, -1.04],
    [-w * 0.7, -0.94],
    [-w * 1.05, -0.7],
  ];
  const lip: [number, number][] = [
    [w * 0.7, -0.94],
    [0, -1.04],
    [-w * 0.7, -0.94],
    [0, -0.98],
  ];
  return merge([
    part(new CylinderGeometry(0.034, 0.038, 1.42, 7), shaft, 1, [0, 0.33, 0]),
    // A D-grip at the top.
    part(new BoxGeometry(0.24, 0.05, 0.05), shaft, 15, [0, 1.12, 0]),
    part(new BoxGeometry(0.045, 0.16, 0.045), shaft, 16, [-0.1, 1.04, 0], [0, 0, 0.25]),
    part(new BoxGeometry(0.045, 0.16, 0.045), shaft, 17, [0.1, 1.04, 0], [0, 0, -0.25]),
    // The socket the shaft sits in, lashed.
    part(new CylinderGeometry(0.05, 0.06, 0.2, 7), blade, 18, [0, -0.36, 0]),
    ...lashing(-0.3, 2),
    plate(face, 0.03, blade, 19, [0, 0, 0.012]),
    plate(lip, 0.02, edge, 20, [0, 0, 0.02]),
    part(new BoxGeometry(wide * 0.16, 0.5, 0.02), edge, 21, [0, -0.66, 0.03]),
  ]);
}
function lump(hex: string, salt: number, sq: P3): BufferGeometry {
  const g = new IcosahedronGeometry(0.4, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + salt) * 0.5 + 0.5;
    const s = 0.82 + 0.36 * k;
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  return part(g, hex, salt, [0, 0, 0], [0, 0, 0], sq);
}

const BUILDERS: Record<string, () => BufferGeometry> = {
  stick: () =>
    merge([
      part(new CylinderGeometry(0.04, 0.055, 0.9, 5), WOOD, 11, [0, 0, 0], [0, 0, -0.7]),
      part(new CylinderGeometry(0.02, 0.03, 0.3, 4), WOOD, 12, [0.02, 0.14, 0], [0, 0, 0.5]),
    ]),
  stone: () => lump(ROCK, 3, [1, 0.75, 0.9]),
  flint: () =>
    merge([
      part(new ConeGeometry(0.3, 0.7, 4), '#3b3d42', 13, [0, 0, 0], [0.3, 0.6, 0.5], [1, 1, 0.45]),
    ]),
  fibre: () =>
    merge([
      ...[-0.18, -0.06, 0.06, 0.18].map((x, i) =>
        part(new ConeGeometry(0.035, 0.85, 4), '#6e7046', 14 + i, [x, 0.05, 0], [0, 0, x * -0.9]),
      ),
      part(
        new CylinderGeometry(0.2, 0.2, 0.07, 6),
        CORD,
        19,
        [0, -0.25, 0],
        [0, 0, 0],
        [1, 1, 0.5],
      ),
    ]),
  reed: () =>
    merge([
      part(new CylinderGeometry(0.03, 0.04, 1.6, 5), '#5a5a38', 20, [0, -0.1, 0]),
      part(new CylinderGeometry(0.075, 0.075, 0.5, 6), '#4a3626', 21, [0, 0.62, 0]),
      part(new ConeGeometry(0.03, 0.5, 4), '#5a5a38', 22, [0.12, -0.1, 0], [0, 0, -0.5]),
    ]),
  shell: () =>
    merge([
      part(new ConeGeometry(0.4, 0.5, 7), '#c9c1b0', 23, [0, 0, 0], [0.5, 0, 0], [1, 1, 0.55]),
      part(
        new ConeGeometry(0.2, 0.3, 5),
        '#a89f8e',
        24,
        [0, -0.2, 0.08],
        [0.5, 0, Math.PI],
        [1, 1, 0.5],
      ),
    ]),
  flower: () =>
    merge([
      part(new CylinderGeometry(0.02, 0.025, 0.7, 4), '#5c5a35', 25, [0, -0.15, 0]),
      part(new ConeGeometry(0.22, 0.2, 5), '#cfc8b4', 26, [0, 0.28, 0], [Math.PI, 0, 0]),
      part(new IcosahedronGeometry(0.07, 0), '#8f7d53', 27, [0, 0.3, 0]),
    ]),
  driftwood: () =>
    merge([
      part(new CylinderGeometry(0.09, 0.13, 1.5, 5), PALE, 28, [0, 0, 0], [0, 0, 0.08]),
      part(new CylinderGeometry(0.03, 0.06, 0.45, 4), PALE, 29, [0.16, 0.2, 0], [0, 0, -0.9]),
    ]),
  log: () =>
    merge([
      part(new CylinderGeometry(0.3, 0.33, 2.5, 7), '#5c452f', 30),
      part(new CylinderGeometry(0.24, 0.24, 2.52, 7), '#b59468', 31),
      part(new CylinderGeometry(0.06, 0.09, 0.3, 4), '#5c452f', 32, [0.32, 0.5, 0], [0, 0, -1]),
    ]),
  cord: () =>
    merge([
      part(new TorusGeometry(0.3, 0.07, 5, 9), CORD, 33, [0, 0, 0]),
      part(new TorusGeometry(0.17, 0.06, 5, 8), '#8a7a52', 34, [0, 0, 0.05]),
    ]),
  plank: () =>
    merge([
      part(new BoxGeometry(0.42, 1.7, 0.07), '#a5834f', 35),
      part(new BoxGeometry(0.42, 1.7, 0.07), '#8f6f42', 36, [0.12, -0.04, -0.09], [0, 0, 0.06]),
    ]),
  'ore-copper': () =>
    merge([
      lump('#5f5c58', 5, [1, 0.8, 0.9]),
      part(new IcosahedronGeometry(0.16, 0), '#5d8a72', 37, [0.16, 0.14, 0.2]),
      part(new IcosahedronGeometry(0.11, 0), COPPER, 38, [-0.2, 0.02, 0.24]),
    ]),
  'bar-copper': () =>
    merge([
      part(new BoxGeometry(0.75, 0.2, 0.34), COPPER, 39, [0, 0, 0], [0, 0.5, 0]),
      part(new BoxGeometry(0.6, 0.06, 0.24), '#c98a58', 40, [0, 0.12, 0], [0, 0.5, 0]),
    ]),
  workbench: () =>
    merge([
      part(new BoxGeometry(1.5, 0.14, 0.9), '#a5834f', 41, [0, 0.35, 0]),
      ...(
        [
          [-0.62, -0.32],
          [0.62, -0.32],
          [-0.62, 0.32],
          [0.62, 0.32],
        ] as const
      ).map(([x, z], i) => part(new BoxGeometry(0.12, 0.8, 0.12), WOOD, 42 + i, [x, -0.1, z])),
      part(new BoxGeometry(1.3, 0.05, 0.7), '#8f6f42', 47, [0, -0.2, 0]),
      part(new BoxGeometry(0.3, 0.14, 0.2), ROCK, 48, [0.35, 0.49, 0.1]),
    ]),
  furnace: () =>
    merge([
      part(new BoxGeometry(1.2, 1.1, 1.0), ROCK, 49, [0, -0.1, 0]),
      part(new BoxGeometry(0.5, 0.6, 0.5), '#696661', 50, [0, 0.72, 0]),
      part(new BoxGeometry(0.5, 0.42, 0.1), '#141210', 51, [0, -0.25, 0.5]),
      part(new BoxGeometry(0.36, 0.12, 0.06), '#e3863a', 52, [0, -0.4, 0.54]),
    ]),
  // The building hammer is not an item (yet): build mode puts it in your hand.
  hammer: () =>
    merge([
      ...haft(1.1),
      ...lashing(0.34, 2),
      part(new BoxGeometry(0.44, 0.2, 0.2), '#5f5c58', 61, [0, 0.5, 0]),
      part(new BoxGeometry(0.07, 0.25, 0.25), '#3d3a37', 62, [0.22, 0.5, 0]),
      part(new BoxGeometry(0.07, 0.16, 0.16), '#77746f', 63, [-0.24, 0.5, 0]),
    ]),
  'axe-stone': () => axe('#77746f', '#a3a09a', true),
  'pick-stone': () => pick('#77746f', '#a3a09a'),
  'spade-wood': () => shovel(PALE, '#a59c90', PALE, 0.34),
  'shovel-stone': () => shovel('#6f6d68', '#9a9892', WOOD, 0.4),
  'axe-copper': () => axe(COPPER, '#d79a68', false),
  'pick-copper': () => pick(COPPER, '#d79a68'),
  'shovel-copper': () => shovel(COPPER, '#d79a68', WOOD, 0.46),
};

const cache = new Map<string, BufferGeometry>();

/** The model of an item (shared: do not dispose), or null if it has none. */
export function itemModel(id: string): BufferGeometry | null {
  let g = cache.get(id);
  if (!g) {
    const build = BUILDERS[id];
    if (!build) return null;
    g = build();
    g.computeBoundingBox();
    cache.set(id, g);
  }
  return g;
}

export const MODELLED_ITEMS: readonly string[] = Object.keys(BUILDERS);
