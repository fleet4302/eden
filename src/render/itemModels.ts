import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speciesById } from '../gameplay/Fishing';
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

/** A fish lying on its side, sized and coloured by species. */
function fish(species: string): BufferGeometry {
  const sp = speciesById(species);
  const hex = sp?.color ?? '#7d8a8c';
  const thin = sp && sp.length > 0.75 ? 0.5 : 1;
  return merge([
    part(new SphereGeometry(0.5, 7, 5), hex, 81, [0, 0, 0], [0, 0, 0], [1, 0.3 * thin, 0.16]),
    part(new ConeGeometry(0.17, 0.26, 4), hex, 82, [-0.58, 0, 0], [0, 0, -1.57], [1, 1, 0.2]),
    part(
      new ConeGeometry(0.09, 0.14, 3),
      hex,
      83,
      [0.02, 0.18 * thin, 0],
      [0, 0, 0],
      [1.6, 1, 0.2],
    ),
    part(new SphereGeometry(0.03, 4, 3), '#14110e', 84, [0.34, 0.03, 0.07]),
  ]);
}

/** A head or a rack on a wooden shield, for the wall. */
function trophy(
  colour: string,
  kind: 'antler' | 'wide' | 'horn' | 'tusk' | 'head' | 'crown',
  salt: number,
): BufferGeometry {
  const parts: BufferGeometry[] = [
    part(
      new CylinderGeometry(0.42, 0.42, 0.06, 8),
      '#5c452f',
      salt,
      [0, 0, -0.1],
      [1.57, 0, 0],
      [1, 1, 1.25],
    ),
  ];
  if (kind !== 'crown' && kind !== 'wide')
    parts.push(
      part(
        new IcosahedronGeometry(0.24, 1),
        colour,
        salt + 1,
        [0, -0.02, 0.1],
        [0, 0, 0],
        [0.9, 1, 1.1],
      ),
      part(new BoxGeometry(0.2, 0.16, 0.3), colour, salt + 2, [0, -0.1, 0.36]),
    );
  const pair = (f: (side: number) => BufferGeometry) => parts.push(f(-1), f(1));
  if (kind === 'antler' || kind === 'wide') {
    const w = kind === 'wide' ? 1.5 : 1;
    pair((s) =>
      part(
        new CylinderGeometry(0.035, 0.05, 0.6, 5),
        '#b9ab8c',
        salt + 3,
        [s * 0.24 * w, 0.42, 0.1],
        [0, 0, -s * 0.5 * w],
      ),
    );
    pair((s) =>
      part(
        new ConeGeometry(0.03, 0.34, 4),
        '#b9ab8c',
        salt + 4,
        [s * 0.44 * w, 0.62, 0.1],
        [0, 0, s * 0.3],
      ),
    );
    pair((s) =>
      part(
        new ConeGeometry(0.03, 0.26, 4),
        '#b9ab8c',
        salt + 5,
        [s * 0.3 * w, 0.5, 0.2],
        [0.9, 0, 0],
      ),
    );
    if (kind === 'wide')
      parts.push(part(new BoxGeometry(0.16, 0.12, 0.14), '#b9ab8c', salt + 6, [0, 0.16, 0.05]));
  } else if (kind === 'horn')
    pair((s) =>
      part(
        new ConeGeometry(0.05, 0.6, 5),
        '#3b352c',
        salt + 3,
        [s * 0.14, 0.42, -0.02],
        [-0.6, 0, -s * 0.25],
      ),
    );
  else if (kind === 'tusk')
    pair((s) =>
      part(
        new ConeGeometry(0.035, 0.24, 4),
        '#d8cfb8',
        salt + 3,
        [s * 0.11, -0.04, 0.48],
        [0.4, 0, -s * 0.5],
      ),
    );
  else if (kind === 'head')
    pair((s) => part(new IcosahedronGeometry(0.08, 0), colour, salt + 3, [s * 0.18, 0.2, 0.06]));
  else
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.2;
      parts.push(
        part(
          new ConeGeometry(0.035, 0.7 + 0.2 * (i % 2), 4),
          colour,
          salt + 3 + i,
          [Math.sin(a) * 0.3, 0.42, 0.06],
          [0, 0, -a * 0.6],
        ),
      );
    }
  return merge(parts);
}
/** A hide spread flat, legs out. */
function rug(colour: string, salt: number): BufferGeometry {
  const parts = [part(new BoxGeometry(0.9, 1.3, 0.04), colour, salt, [0, 0, 0])];
  for (const [x, y] of [
    [-0.5, 0.5],
    [0.5, 0.5],
    [-0.5, -0.5],
    [0.5, -0.5],
  ] as const)
    parts.push(
      part(
        new BoxGeometry(0.34, 0.24, 0.04),
        colour,
        salt + 1,
        [x, y, 0],
        [0, 0, x * y > 0 ? 0.6 : -0.6],
      ),
    );
  parts.push(part(new BoxGeometry(0.3, 0.3, 0.05), colour, salt + 2, [0, 0.76, 0]));
  return merge(parts);
}

const BUILDERS: Record<string, () => BufferGeometry> = {
  stick: () =>
    merge([
      part(new CylinderGeometry(0.04, 0.055, 0.9, 5), WOOD, 11, [0, 0, 0], [0, 0, -0.7]),
      part(new CylinderGeometry(0.02, 0.03, 0.3, 4), WOOD, 12, [0.02, 0.14, 0], [0, 0, 0.5]),
    ]),
  stone: () => lump(ROCK, 3, [1, 0.75, 0.9]),
  berries: () =>
    merge([
      ...(
        [
          [-0.16, 0, 0.05],
          [0.14, 0.03, -0.04],
          [0, 0.18, 0],
          [0.02, -0.05, 0.17],
        ] as P3[]
      ).map((p, i) => part(new SphereGeometry(0.15, 6, 5), '#4a2338', 61 + i, p)),
      part(new CylinderGeometry(0.015, 0.02, 0.3, 4), '#4f5a34', 66, [0, 0.33, 0], [0, 0, 0.3]),
    ]),
  'pale-resin': () =>
    merge([
      part(new SphereGeometry(0.22, 6, 5), '#c2a24e', 80, [0, 0, 0]),
      part(new SphereGeometry(0.13, 6, 5), '#d9c070', 81, [0.2, 0.12, 0.05]),
      part(new ConeGeometry(0.08, 0.18, 5), '#d6d0bb', 82, [-0.05, 0.25, 0]),
    ]),
  mushroom: () =>
    merge([
      part(new CylinderGeometry(0.07, 0.09, 0.3, 6), '#d9d6c4', 71, [0, -0.1, 0]),
      part(new ConeGeometry(0.24, 0.2, 7), '#c9b28a', 72, [0, 0.14, 0]),
      part(new CylinderGeometry(0.05, 0.06, 0.2, 5), '#d9d6c4', 73, [0.26, -0.14, 0.05]),
      part(new ConeGeometry(0.15, 0.13, 6), '#c9b28a', 74, [0.26, 0.02, 0.05]),
    ]),
  palecap: () =>
    merge([
      part(new CylinderGeometry(0.03, 0.04, 0.55, 5), '#d9d6c4', 75, [0, -0.05, 0]),
      part(new CylinderGeometry(0.05, 0.05, 0.03, 6), '#8a3a2c', 76, [0, 0.2, 0]),
      part(new ConeGeometry(0.13, 0.22, 6), '#d9d6c4', 77, [0, 0.33, 0]),
      part(new CylinderGeometry(0.025, 0.03, 0.4, 5), '#d9d6c4', 78, [0.2, -0.12, 0.04]),
      part(new ConeGeometry(0.1, 0.17, 6), '#d9d6c4', 79, [0.2, 0.16, 0.04]),
    ]),
  root: () =>
    merge([
      part(new ConeGeometry(0.13, 0.8, 6), '#b7a98a', 67, [0, 0, 0], [0, 0, 2.2]),
      part(new ConeGeometry(0.05, 0.4, 4), '#a89877', 68, [0.2, -0.16, 0], [0, 0, 1.2]),
    ]),
  raft: () =>
    merge([
      ...[-0.3, -0.1, 0.1, 0.3].map((x, i) =>
        part(new CylinderGeometry(0.1, 0.1, 1, 6), '#5c452f', 71 + i, [x, 0, 0], [0, 0, 0]),
      ),
      part(new BoxGeometry(0.9, 0.08, 0.08), '#8a6d44', 76, [0, 0.3, 0.1]),
      part(new BoxGeometry(0.9, 0.08, 0.08), '#8a6d44', 77, [0, -0.3, 0.1]),
    ]),
  skiff: () =>
    merge([
      part(new ConeGeometry(0.34, 1.3, 4), '#6f5334', 78, [0, 0, 0], [0, 0.78, 0], [1, 1, 0.5]),
      part(new BoxGeometry(0.4, 0.06, 0.12), '#8a6d44', 79, [0, -0.1, 0.12]),
    ]),
  'bike-frame': () =>
    merge([
      part(new BoxGeometry(0.08, 0.08, 1.1), WOOD, 140, [0, -0.2, 0], [0.5, 0, 0]),
      part(new BoxGeometry(0.06, 0.06, 0.9), '#b06f43', 141, [0, 0.15, 0], [-0.3, 0, 0]),
      part(new BoxGeometry(0.07, 0.7, 0.07), WOOD, 142, [0, 0, 0.3]),
    ]),
  'bike-wheel': () =>
    merge([
      part(new TorusGeometry(0.36, 0.11, 6, 12), '#22201d', 143),
      part(new CylinderGeometry(0.06, 0.06, 0.14, 6), '#b06f43', 144, [0, 0, 0], [1.57, 0, 0]),
    ]),
  bike: () =>
    merge([
      part(new TorusGeometry(0.24, 0.08, 5, 10), '#22201d', 145, [-0.4, -0.2, 0]),
      part(new TorusGeometry(0.24, 0.08, 5, 10), '#22201d', 146, [0.4, -0.2, 0]),
      part(new BoxGeometry(0.8, 0.06, 0.06), WOOD, 147, [0, -0.1, 0]),
      part(new BoxGeometry(0.06, 0.5, 0.06), '#b06f43', 148, [0.36, 0.08, 0], [0, 0, 0.25]),
      part(new BoxGeometry(0.06, 0.4, 0.06), WOOD, 149, [-0.2, 0.08, 0]),
      part(new BoxGeometry(0.2, 0.05, 0.12), '#5a4630', 150, [-0.2, 0.3, 0]),
    ]),
  campfire: () =>
    merge([
      ...[0, 1, 2, 3, 4].map((i) =>
        part(new SphereGeometry(0.14, 5, 4), ROCK, 120 + i, [
          Math.cos(i * 1.26) * 0.34,
          -0.2,
          Math.sin(i * 1.26) * 0.34,
        ]),
      ),
      part(new CylinderGeometry(0.035, 0.04, 0.6, 5), WOOD, 126, [0, 0, 0], [0, 0, 0.9]),
      part(new CylinderGeometry(0.035, 0.04, 0.6, 5), WOOD, 127, [0, 0, 0], [0, 0, -0.9]),
      part(new ConeGeometry(0.12, 0.34, 5), '#ffb347', 128, [0, 0.22, 0]),
    ]),
  'seed-berry': () =>
    merge(
      [0, 1, 2, 3, 4].map((i) =>
        part(new SphereGeometry(0.07, 5, 4), '#3a1c2c', 130 + i, [
          Math.cos(i * 1.3) * 0.16,
          i * 0.02,
          Math.sin(i * 1.3) * 0.16,
        ]),
      ),
    ),
  'seed-root': () =>
    merge([
      part(new ConeGeometry(0.1, 0.42, 6), '#9a8c70', 136, [0, 0, 0], [0, 0, 2.2]),
      part(new ConeGeometry(0.03, 0.2, 4), '#6a7046', 137, [-0.14, 0.2, 0]),
    ]),
  bone: () =>
    merge([
      part(new CylinderGeometry(0.06, 0.06, 0.9, 5), '#cfc6ad', 200),
      part(new IcosahedronGeometry(0.11, 0), '#cfc6ad', 201, [0, 0.45, 0]),
      part(new IcosahedronGeometry(0.11, 0), '#cfc6ad', 202, [0, -0.45, 0]),
    ]),
  feather: () =>
    merge([
      part(new BoxGeometry(0.16, 0.7, 0.02), '#6b5a48', 203, [0, 0.1, 0], [0, 0, 0.15]),
      part(new CylinderGeometry(0.012, 0.012, 0.95, 4), '#cfc6ad', 204, [0, 0, 0], [0, 0, 0.15]),
    ]),
  drumstick: () =>
    merge([
      part(
        new IcosahedronGeometry(0.26, 1),
        '#b98a72',
        205,
        [0, 0.12, 0],
        [0, 0, 0],
        [0.8, 1.1, 0.8],
      ),
      part(new CylinderGeometry(0.04, 0.04, 0.4, 5), '#d8cfb8', 206, [0, -0.3, 0]),
    ]),
  'cooked-bird': () =>
    merge([
      part(
        new IcosahedronGeometry(0.26, 1),
        '#8a5a36',
        207,
        [0, 0.12, 0],
        [0, 0, 0],
        [0.8, 1.1, 0.8],
      ),
      part(new CylinderGeometry(0.04, 0.04, 0.4, 5), '#d8cfb8', 208, [0, -0.3, 0]),
    ]),
  egg: () =>
    merge([
      part(new SphereGeometry(0.22, 7, 6), '#d8cfb8', 209, [0, 0, 0], [0, 0, 0], [0.8, 1.05, 0.8]),
    ]),
  'egg-fried': () =>
    merge([
      part(new CylinderGeometry(0.36, 0.36, 0.05, 9), '#e2dccb', 210, [0, 0, 0], [1.3, 0, 0]),
      part(new SphereGeometry(0.13, 6, 5), '#d9a83a', 211, [0.04, 0.02, 0.05]),
    ]),
  milk: () =>
    merge([
      part(new CylinderGeometry(0.2, 0.24, 0.5, 8), '#8a6a4a', 212),
      part(new CylinderGeometry(0.18, 0.18, 0.04, 8), '#e2dccb', 213, [0, 0.25, 0]),
    ]),
  wool: () => lump('#bdb5a0', 214, [1, 0.8, 0.9]),
  honey: () =>
    merge([
      part(new BoxGeometry(0.5, 0.42, 0.14), '#b9862f', 215),
      part(new BoxGeometry(0.36, 0.3, 0.16), '#8a5f1f', 216),
    ]),
  wheat: () =>
    merge([
      part(new CylinderGeometry(0.015, 0.015, 0.9, 4), '#b39a55', 217, [0, -0.1, 0]),
      part(new ConeGeometry(0.07, 0.36, 5), '#c2a85c', 218, [0, 0.45, 0]),
      part(
        new CylinderGeometry(0.015, 0.015, 0.8, 4),
        '#b39a55',
        219,
        [0.1, -0.15, 0],
        [0, 0, -0.15],
      ),
      part(new ConeGeometry(0.06, 0.3, 5), '#c2a85c', 220, [0.17, 0.36, 0], [0, 0, -0.15]),
    ]),
  'game-small': () =>
    merge([
      part(
        new IcosahedronGeometry(0.22, 1),
        '#8a7a64',
        221,
        [0, -0.1, 0],
        [0, 0, 0],
        [0.8, 1.6, 0.7],
      ),
      part(new IcosahedronGeometry(0.12, 0), '#8a7a64', 222, [0, 0.36, 0]),
      part(new BoxGeometry(0.05, 0.3, 0.08), '#8a7a64', 223, [0.05, 0.6, 0]),
    ]),
  'game-bird': () =>
    merge([
      part(
        new IcosahedronGeometry(0.2, 1),
        '#5a4a38',
        224,
        [0, -0.1, 0],
        [0, 0, 0],
        [0.8, 1.5, 0.7],
      ),
      part(new IcosahedronGeometry(0.09, 0), '#4a3d30', 225, [0, 0.36, 0]),
      part(new BoxGeometry(0.3, 0.34, 0.03), '#2f2822', 226, [0, -0.5, 0]),
    ]),
  knife: () =>
    merge([
      part(new BoxGeometry(0.1, 0.6, 0.02), '#b06f43', 227, [0, 0.3, 0]),
      part(new ConeGeometry(0.05, 0.14, 4), '#b06f43', 228, [0, 0.66, 0], [0, 0, 0], [1, 1, 0.2]),
      part(new CylinderGeometry(0.05, 0.05, 0.4, 6), '#5c452f', 229, [0, -0.2, 0]),
    ]),
  beartrap: () =>
    merge([
      part(new TorusGeometry(0.42, 0.045, 5, 12), '#6b5a48', 230),
      part(new BoxGeometry(0.3, 0.3, 0.06), '#4a3d30', 231),
      part(new BoxGeometry(0.9, 0.06, 0.04), '#6b5a48', 232),
    ]),
  poultice: () =>
    merge([
      part(new IcosahedronGeometry(0.24, 1), '#6e7046', 233, [0, 0, 0], [0, 0, 0], [1, 0.6, 1]),
      part(new TorusGeometry(0.22, 0.03, 4, 8), '#8a7a52', 234, [0, 0, 0], [1.57, 0, 0]),
    ]),
  'old-relic': () =>
    merge([
      part(new TorusGeometry(0.24, 0.06, 5, 10), '#b9a14e', 235),
      part(new IcosahedronGeometry(0.1, 0), '#6b8a7a', 236),
    ]),
  pattern: () =>
    merge([
      part(new BoxGeometry(0.6, 0.5, 0.02), '#a8977c', 237, [0, 0, 0], [0, 0, 0.1]),
      part(new BoxGeometry(0.4, 0.03, 0.03), '#3b3129', 238, [0, 0.06, 0.02], [0, 0, 0.5]),
    ]),
  'map-hand': () =>
    merge([
      part(new BoxGeometry(0.7, 0.55, 0.02), '#b9a98a', 239, [0, 0, 0], [0, 0, -0.08]),
      part(new BoxGeometry(0.08, 0.08, 0.03), '#7a2f2a', 240, [0.14, 0.08, 0.02]),
    ]),
  mirror: () =>
    merge([
      part(new BoxGeometry(0.5, 0.9, 0.05), '#5c452f', 241),
      part(new BoxGeometry(0.38, 0.76, 0.06), '#c98a5a', 242),
    ]),
  'trophy-stag': () => trophy('#7d6248', 'antler', 250),
  'trophy-elk': () => trophy('#6b5a48', 'wide', 260),
  'trophy-goat': () => trophy('#cfc8b6', 'horn', 270),
  'trophy-boar': () => trophy('#3d3229', 'tusk', 280),
  'trophy-bear': () => trophy('#3d2f24', 'head', 290),
  'trophy-wolf': () => trophy('#5d5e5a', 'head', 300),
  'trophy-lion': () => trophy('#b08a4e', 'head', 310),
  'trophy-greatbear': () => trophy('#2a221c', 'head', 320),
  'trophy-greatcat': () => trophy('#b9b3a0', 'head', 330),
  'trophy-oldone': () => trophy('#cfc8b4', 'crown', 340),
  'rug-bear': () => rug('#3d2f24', 350),
  'rug-wolf': () => rug('#5d5e5a', 353),
  'rug-lion': () => rug('#b08a4e', 356),
  'pelt-fox': () => rug('#a0552c', 359),
  'pelt-lynx': () => rug('#a3936c', 362),
  meat: () => lump('#7a2f2a', 5, [1, 0.5, 0.8]),
  'cooked-meat': () => lump('#6b4630', 6, [1, 0.5, 0.8]),
  hide: () =>
    merge([part(new BoxGeometry(1, 0.05, 0.8), '#8a6a4a', 100, [0, 0, 0], [1.2, 0, 0.1])]),
  round: () =>
    merge([
      part(new CylinderGeometry(0.1, 0.1, 0.5, 6), '#c98a3a', 101, [0, -0.1, 0]),
      part(new ConeGeometry(0.1, 0.3, 6), '#8f8a80', 102, [0, 0.3, 0]),
    ]),
  'gun-receiver': () => merge([part(new BoxGeometry(0.7, 0.3, 0.16), '#8a5a36', 103)]),
  'gun-barrel-short': () => merge([part(new CylinderGeometry(0.07, 0.07, 0.7, 6), '#b06f43', 104)]),
  'gun-barrel-long': () => merge([part(new CylinderGeometry(0.05, 0.05, 1.5, 6), '#b06f43', 105)]),
  'gun-grip': () =>
    merge([part(new BoxGeometry(0.22, 0.6, 0.16), WOOD, 106, [0, 0, 0], [0, 0, 0.25])]),
  'gun-stock': () =>
    merge([part(new BoxGeometry(0.26, 1, 0.12), WOOD, 107, [0, 0, 0], [0, 0, 0.12])]),
  // Guns are modelled with the barrel along +y and the grip toward -z, so a hand can hold them
  // like any hafted tool and the view-model points them forward.
  pistol: () =>
    merge([
      part(new BoxGeometry(0.11, 0.5, 0.16), '#8a5a36', 108, [0, 0.42, 0]),
      part(new CylinderGeometry(0.04, 0.04, 0.5, 6), '#b06f43', 109, [0, 0.9, 0.02]),
      part(new BoxGeometry(0.1, 0.16, 0.36), WOOD, 110, [0, 0.24, -0.2], [0.25, 0, 0]),
    ]),
  rifle: () =>
    merge([
      part(new BoxGeometry(0.07, 0.42, 0.1), '#8a5a36', 111, [0, 0.36, 0]),
      part(new CylinderGeometry(0.022, 0.022, 0.92, 6), '#b06f43', 112, [0, 1.0, 0.015]),
      part(new BoxGeometry(0.06, 0.5, 0.11), WOOD, 113, [0, -0.1, -0.05], [0.18, 0, 0]),
      part(new BoxGeometry(0.06, 0.5, 0.05), WOOD, 114, [0, 0.72, -0.03]),
    ]),
  torch: () =>
    merge([
      part(new CylinderGeometry(0.035, 0.045, 0.9, 5), WOOD, 91, [0, -0.15, 0]),
      part(new SphereGeometry(0.11, 6, 5), '#3a2a1c', 92, [0, 0.36, 0], [0, 0, 0], [1, 1.3, 1]),
      part(new ConeGeometry(0.09, 0.3, 5), '#ffb347', 93, [0, 0.58, 0]),
    ]),
  lantern: () =>
    merge([
      part(new CylinderGeometry(0.16, 0.16, 0.06, 6), '#b06f43', 94, [0, -0.22, 0]),
      part(new CylinderGeometry(0.13, 0.13, 0.36, 6), '#ffcf7a', 95, [0, 0, 0]),
      part(new ConeGeometry(0.19, 0.16, 6), '#b06f43', 96, [0, 0.26, 0]),
      part(new TorusGeometry(0.09, 0.015, 4, 8), '#8a5a36', 97, [0, 0.4, 0]),
    ]),
  rod: () =>
    merge([
      part(new CylinderGeometry(0.02, 0.035, 1.5, 5), WOOD, 85, [0, 0, 0], [0, 0, -0.5]),
      part(new CylinderGeometry(0.006, 0.006, 0.7, 3), CORD, 86, [0.66, 0.2, 0], [0, 0, 0]),
      part(new TorusGeometry(0.04, 0.012, 4, 6, 4), '#c9c1b0', 87, [0.66, -0.17, 0]),
    ]),
  'cooked-fish': () =>
    merge([
      part(new SphereGeometry(0.5, 7, 5), '#b58a5a', 88, [0, 0, 0], [0, 0, 0], [1, 0.3, 0.16]),
      part(
        new ConeGeometry(0.17, 0.26, 4),
        '#8a623a',
        89,
        [-0.58, 0, 0],
        [0, 0, -1.57],
        [1, 1, 0.2],
      ),
      part(new CylinderGeometry(0.012, 0.012, 1.5, 4), WOOD, 90, [0, 0, 0], [0, 0, 1.57]),
    ]),
  bandage: () =>
    merge([
      part(new CylinderGeometry(0.24, 0.24, 0.3, 10), '#b9ae93', 69, [0, 0, 0], [1.57, 0, 0]),
      part(new CylinderGeometry(0.09, 0.09, 0.32, 6), '#8e846c', 70, [0, 0, 0], [1.57, 0, 0]),
    ]),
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
    const build = BUILDERS[id] ?? (id.startsWith('fish-') ? () => fish(id.slice(5)) : undefined);
    if (!build) return null;
    g = build();
    g.computeBoundingBox();
    cache.set(id, g);
  }
  return g;
}

export const MODELLED_ITEMS: readonly string[] = Object.keys(BUILDERS);
