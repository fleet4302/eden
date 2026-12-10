/**
 * Building pieces (M7). Everything sits on one 1 m grid (user, 2026-12-09: "frame then fill" with
 * a Minecraft feel): log posts and beams make a frame, panels (walls, floors, roofs) fill it and
 * 1 m blocks do the custom detail. Pure data and geometry: no three.js, so workers and tests can
 * use it.
 */
export const KINDS = [
  'post',
  'beam',
  'wall',
  'window',
  'doorway',
  'door',
  'halfwall',
  'fence',
  'floor',
  'trifloor',
  'foundation',
  'trifoundation',
  'stairs',
  'roofLow',
  'roofMid',
  'roofSteep',
  'block',
  // Stations (M8.2). New kinds go at the end: saves store the position in this list.
  'workbench',
  'furnace',
] as const;
export type Kind = (typeof KINDS)[number];

export interface Piece {
  kind: Kind;
  /** Grid position (m). y may be a half metre for roofs. */
  x: number;
  y: number;
  z: number;
  /** Quarter turns. Walls and beams: 0 runs along X, 1 along Z. Stairs and roofs: way up. */
  rot: number;
  /** Building clock (s) when it was placed: new wood is pale and weathers with time. */
  born: number;
  /** Doors only. */
  open?: boolean;
  /** 0 twig, 1 wood, 2 stone (M8.2: pieces go up as twig and the hammer upgrades them). */
  tier?: number;
}

export type V3 = [number, number, number];
export const DIRS: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
/** How far foundations reach down for ground (m). */
export const FOUNDATION_REACH = 3;
const WALLS: ReadonlySet<Kind> = new Set([
  'wall',
  'window',
  'doorway',
  'door',
  'halfwall',
  'fence',
]);
const LINES: ReadonlySet<Kind> = new Set(['post', 'beam']);
const CELLS: ReadonlySet<Kind> = new Set([
  'stairs',
  'roofLow',
  'roofMid',
  'roofSteep',
  'block',
  'workbench',
  'furnace',
]);
export const isStation = (k: Kind) => k === 'workbench' || k === 'furnace';
const FLOORS: ReadonlySet<Kind> = new Set(['floor', 'trifloor', 'foundation', 'trifoundation']);

export const isWall = (k: Kind) => WALLS.has(k);
export const isLine = (k: Kind) => LINES.has(k);
export const isCell = (k: Kind) => CELLS.has(k);
export const isFloor = (k: Kind) => FLOORS.has(k);
export const isRoof = (k: Kind) => k === 'roofLow' || k === 'roofMid' || k === 'roofSteep';
export const roofRise = (k: Kind) => (k === 'roofLow' ? 0.5 : k === 'roofSteep' ? 2 : 1);
/** Panel height in metres for the wall family. */
export const wallHeight = (k: Kind) => (k === 'doorway' || k === 'door' ? 2 : 1);

/** Grid slots a piece fills. Two pieces may never share a slot. */
export function slots(p: Piece): string[] {
  const at = (t: string, y = p.y) => `${t}:${p.x},${y},${p.z}`;
  if (p.kind === 'post') return [at('P')];
  if (p.kind === 'beam') return [at(`B${p.rot & 1}`)];
  if (p.kind === 'door') return [at(`D${p.rot & 1}`)];
  if (p.kind === 'doorway') return [at(`W${p.rot & 1}`), at(`W${p.rot & 1}`, p.y + 1)];
  if (isWall(p.kind)) return [at(`W${p.rot & 1}`)];
  if (isFloor(p.kind)) return [at('F')];
  return [at('C')];
}

/** The three corners a triangle keeps, for a unit square [0,1]²: rot picks the missing corner. */
function triCorners(rot: number): [number, number][] {
  const sq: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  return sq.filter((_, i) => i !== (rot & 3));
}

/** Local (along the way up, across) to world x/z inside the piece's cell. */
function cellPoint(p: Piece, s: number, t: number): [number, number] {
  const [dx, dz] = DIRS[p.rot & 3]!;
  return [p.x + 0.5 + (s - 0.5) * dx - (t - 0.5) * dz, p.z + 0.5 + (s - 0.5) * dz + (t - 0.5) * dx];
}

/** Grid points a piece touches. Pieces hold each other up through shared points. */
export function vertices(p: Piece): V3[] {
  const { x, y, z } = p;
  const along = (u: number, v: number): V3 => (p.rot & 1 ? [x, y + v, z + u] : [x + u, y + v, z]);
  switch (p.kind) {
    case 'post':
      return [
        [x, y, z],
        [x, y + 1, z],
      ];
    case 'beam':
      return [along(0, 0), along(1, 0)];
    case 'halfwall':
    case 'fence':
      return [along(0, 0), along(1, 0)];
    case 'wall':
    case 'window':
      return [along(0, 0), along(1, 0), along(0, 1), along(1, 1)];
    case 'doorway':
    case 'door':
      return [along(0, 0), along(1, 0), along(0, 1), along(1, 1), along(0, 2), along(1, 2)];
    case 'floor':
    case 'foundation':
      return [
        [x, y, z],
        [x + 1, y, z],
        [x + 1, y, z + 1],
        [x, y, z + 1],
      ];
    case 'trifloor':
    case 'trifoundation':
      return triCorners(p.rot).map(([a, b]): V3 => [x + a, y, z + b]);
    case 'block':
    case 'workbench':
    case 'furnace':
      return [0, 1].flatMap((v) =>
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ].map(([a, b]): V3 => [x + a!, y + v, z + b!]),
      );
    case 'stairs':
    case 'roofLow':
    case 'roofMid':
    case 'roofSteep': {
      const rise = p.kind === 'stairs' ? 1 : roofRise(p.kind);
      const pt = (s: number, t: number, h: number): V3 => {
        const [wx, wz] = cellPoint(p, s, t);
        return [Math.round(wx), y + h, Math.round(wz)];
      };
      const out = [pt(0, 0, 0), pt(0, 1, 0), pt(1, 0, rise), pt(1, 1, rise)];
      // Stairs also stand on the floor under their high end.
      if (p.kind === 'stairs') out.push(pt(1, 0, 0), pt(1, 1, 0));
      return out;
    }
  }
}

export const vkey = (v: V3) => `${v[0]},${Math.round(v[1] * 2)},${v[2]}`;

export function centreY(p: Piece): number {
  const vs = vertices(p);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of vs) {
    lo = Math.min(lo, v[1]);
    hi = Math.max(hi, v[1]);
  }
  return (lo + hi) / 2;
}

/** A solid shape a piece is made of. `c` picks the colour: w wood, d dark wood, l log, s stone. */
export type Part =
  | { t: 'box'; a: V3; b: V3; c: string }
  /** A flat slab: four corners in order, and how thick it is (downwards). */
  | { t: 'quad'; p: [V3, V3, V3, V3]; thick: number; c: string }
  /** A triangular slab. */
  | { t: 'tri'; p: [V3, V3, V3]; thick: number; c: string };

const box = (
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  c: string,
): Part => ({
  t: 'box',
  a: [Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)],
  b: [Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz)],
  c,
});

/**
 * The shapes of a piece in world space. `detail` gives the planks and logs that are drawn;
 * without it you get the few plain shapes used for collision.
 */
export function parts(p: Piece, detail: boolean): Part[] {
  const { x, y, z } = p;
  const out: Part[] = [];
  // Wall family: u along the span, v up, w across the thickness.
  const wb = (u0: number, v0: number, u1: number, v1: number, w0: number, w1: number, c: string) =>
    p.rot & 1
      ? box(x + w0, y + v0, z + u0, x + w1, y + v1, z + u1, c)
      : box(x + u0, y + v0, z + w0, x + u1, y + v1, z + w1, c);
  const planks = (u0: number, v0: number, u1: number, v1: number, n: number) => {
    if (!detail) return void out.push(wb(u0, v0, u1, v1, -0.06, 0.06, 'w'));
    const step = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      const j = ((i * 7 + Math.abs(x * 3 + z * 5 + Math.round(y * 2))) % 5) * 0.006 - 0.012;
      out.push(
        wb(
          u0 + i * step + 0.008,
          v0,
          u0 + (i + 1) * step - 0.008,
          v1,
          -0.05 + j,
          0.05 + j,
          i % 2 ? 'w' : 'd',
        ),
      );
    }
  };
  // Cell kinds: s along the way up, t across.
  const cb = (
    s0: number,
    y0: number,
    t0: number,
    s1: number,
    y1: number,
    t1: number,
    c: string,
  ) => {
    const [ax, az] = cellPoint(p, s0, t0);
    const [bx, bz] = cellPoint(p, s1, t1);
    return box(ax, y + y0, az, bx, y + y1, bz, c);
  };
  switch (p.kind) {
    case 'post':
      out.push(box(x - 0.11, y, z - 0.11, x + 0.11, y + 1, z + 0.11, 'l'));
      break;
    case 'beam':
      out.push(wb(0, -0.2, 1, 0, -0.1, 0.1, 'l'));
      break;
    case 'wall':
      planks(0, 0, 1, 1, 4);
      break;
    case 'halfwall':
      planks(0, 0, 1, 0.5, 4);
      break;
    case 'window':
      planks(0, 0, 1, 0.3, 4);
      planks(0, 0.82, 1, 1, 4);
      planks(0, 0.3, 0.2, 0.82, 1);
      planks(0.8, 0.3, 1, 0.82, 1);
      if (detail) out.push(wb(0.48, 0.3, 0.52, 0.82, -0.02, 0.02, 'd'));
      break;
    case 'doorway':
      out.push(wb(0, 0, 0.12, 2, -0.07, 0.07, 'l'), wb(0.88, 0, 1, 2, -0.07, 0.07, 'l'));
      out.push(wb(0.12, 1.86, 0.88, 2, -0.07, 0.07, 'l'));
      break;
    case 'door':
      if (p.open) {
        if (detail) out.push(wb(0.12, 0, 0.18, 1.86, 0, 0.74, 'w'));
      } else if (detail) {
        out.push(
          wb(0.13, 0, 0.37, 1.86, -0.03, 0.03, 'w'),
          wb(0.38, 0, 0.62, 1.86, -0.03, 0.03, 'd'),
        );
        out.push(
          wb(0.63, 0, 0.87, 1.86, -0.03, 0.03, 'w'),
          wb(0.13, 0.9, 0.87, 1.0, -0.045, 0.045, 'd'),
        );
      } else out.push(wb(0.12, 0, 0.88, 1.86, -0.04, 0.04, 'w'));
      break;
    case 'fence':
      out.push(wb(0, 0, 0.07, 0.65, -0.04, 0.04, 'l'), wb(0.93, 0, 1, 0.65, -0.04, 0.04, 'l'));
      if (detail)
        out.push(wb(0, 0.22, 1, 0.3, -0.02, 0.02, 'w'), wb(0, 0.48, 1, 0.56, -0.02, 0.02, 'd'));
      else out.push(wb(0, 0, 1, 0.6, -0.03, 0.03, 'w'));
      break;
    case 'floor':
      if (!detail) out.push(box(x, y - 0.1, z, x + 1, y, z + 1, 'w'));
      else
        for (let i = 0; i < 4; i++)
          out.push(
            box(
              x + i * 0.25 + 0.008,
              y - 0.09 - (i % 2) * 0.008,
              z,
              x + (i + 1) * 0.25 - 0.008,
              y,
              z + 1,
              i % 2 ? 'w' : 'd',
            ),
          );
      break;
    case 'foundation':
      out.push(box(x, y - 0.25, z, x + 1, y, z + 1, 's'));
      out.push(box(x + 0.06, y - FOUNDATION_REACH, z + 0.06, x + 0.94, y - 0.25, z + 0.94, 's'));
      break;
    case 'trifloor':
    case 'trifoundation': {
      const c = triCorners(p.rot).map(([a, b]): V3 => [x + a, y, z + b]) as [V3, V3, V3];
      const stone = p.kind === 'trifoundation';
      out.push({ t: 'tri', p: c, thick: stone ? FOUNDATION_REACH : 0.1, c: stone ? 's' : 'w' });
      break;
    }
    case 'block':
      if (!detail) out.push(box(x, y, z, x + 1, y + 1, z + 1, 'w'));
      else
        for (let i = 0; i < 4; i++)
          out.push(
            box(
              x + (i % 2) * 0.012,
              y + i * 0.25 + 0.006,
              z + (i % 2) * 0.012,
              x + 1 - (i % 2) * 0.012,
              y + (i + 1) * 0.25 - 0.006,
              z + 1 - (i % 2) * 0.012,
              i % 2 ? 'w' : 'd',
            ),
          );
      break;
    case 'workbench':
      if (!detail) out.push(box(x + 0.05, y, z + 0.05, x + 0.95, y + 0.9, z + 0.95, 'w'));
      else {
        out.push(box(x + 0.02, y + 0.8, z + 0.02, x + 0.98, y + 0.9, z + 0.98, 'w'));
        for (const [a, b] of [
          [0.08, 0.08],
          [0.82, 0.08],
          [0.08, 0.82],
          [0.82, 0.82],
        ] as const)
          out.push(box(x + a, y, z + b, x + a + 0.1, y + 0.8, z + b + 0.1, 'l'));
        out.push(box(x + 0.1, y + 0.3, z + 0.1, x + 0.9, y + 0.34, z + 0.9, 'd'));
        out.push(cb(0.55, 0.9, 0.2, 0.8, 0.98, 0.45, 's'));
      }
      break;
    case 'furnace':
      out.push(box(x + 0.08, y, z + 0.08, x + 0.92, y + 0.95, z + 0.92, 's'));
      if (detail) {
        out.push(box(x + 0.3, y + 0.95, z + 0.3, x + 0.7, y + 1.5, z + 0.7, 's'));
        out.push(cb(-0.02, 0.15, 0.3, 0.12, 0.5, 0.7, 'k'));
      }
      break;
    case 'stairs':
      if (detail)
        for (let i = 0; i < 4; i++)
          out.push(cb(i * 0.25, i * 0.25, 0, (i + 1) * 0.25, (i + 1) * 0.25, 1, i % 2 ? 'w' : 'd'));
      else {
        const q = (s: number, t: number, h: number): V3 => {
          const [wx, wz] = cellPoint(p, s, t);
          return [wx, y + h, wz];
        };
        // A ramp to walk up, with a little landing at the top.
        out.push({
          t: 'quad',
          p: [q(0, 0, 0.12), q(0, 1, 0.12), q(0.9, 1, 1), q(0.9, 0, 1)],
          thick: 0.12,
          c: 'w',
        });
        out.push(cb(0.9, 0.75, 0, 1, 1, 1, 'w'));
      }
      break;
    case 'roofLow':
    case 'roofMid':
    case 'roofSteep': {
      const rise = roofRise(p.kind);
      const q = (s: number, t: number): V3 => {
        const [wx, wz] = cellPoint(p, s, t);
        return [wx, y + s * rise + 0.06, wz];
      };
      if (!detail)
        out.push({ t: 'quad', p: [q(0, 0), q(0, 1), q(1, 1), q(1, 0)], thick: 0.1, c: 'd' });
      else
        for (let i = 0; i < 2; i++)
          out.push({
            t: 'quad',
            p: [
              q(0, i * 0.5 + 0.01),
              q(0, i * 0.5 + 0.49),
              q(1, i * 0.5 + 0.49),
              q(1, i * 0.5 + 0.01),
            ],
            thick: 0.09,
            c: i ? 'd' : 'w',
          });
      break;
    }
  }
  return out;
}

/** Triangles (9 numbers each) of some parts: closed boxes, slabs with a top and an underside. */
export function triangles(ps: Part[], out: number[] = []): number[] {
  const tri = (a: V3, b: V3, c: V3) =>
    void out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  const quad = (a: V3, b: V3, c: V3, d: V3) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const prism = (top: V3[], thick: number) => {
    const bot = top.map((v): V3 => [v[0], v[1] - thick, v[2]]);
    const n = top.length;
    // Find the winding so the top faces up.
    const [a, b, c] = [top[0]!, top[1]!, top[2]!];
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    const T = up ? top : [...top].reverse();
    const B = up ? bot : [...bot].reverse();
    for (let i = 1; i < n - 1; i++) {
      tri(T[0]!, T[i]!, T[i + 1]!);
      tri(B[0]!, B[i + 1]!, B[i]!);
    }
    for (let i = 0; i < n; i++) quad(T[i]!, B[i]!, B[(i + 1) % n]!, T[(i + 1) % n]!);
  };
  for (const p of ps) {
    if (p.t === 'box') {
      const { a, b } = p;
      prism(
        [
          [a[0], b[1], a[2]],
          [a[0], b[1], b[2]],
          [b[0], b[1], b[2]],
          [b[0], b[1], a[2]],
        ],
        b[1] - a[1],
      );
    } else prism(p.p, p.thick);
  }
  return out;
}

/** Bounding box of a piece (the closed shape, for a door). */
export function bounds(p: Piece): { min: V3; max: V3 } {
  const t = triangles(parts(p.kind === 'door' ? { ...p, open: false } : p, false));
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, t[i + k]!);
      max[k] = Math.max(max[k]!, t[i + k]!);
    }
  return { min, max };
}

/** The build wheel: eight groups, each with the variants the Variant key steps through. */
export type Hand = Kind | 'hammer' | 'upgrade';
export const CATALOG: readonly { name: string; kinds: readonly Hand[] }[] = [
  { name: 'Frame', kinds: ['post', 'beam'] },
  { name: 'Wall', kinds: ['wall', 'window', 'doorway', 'door', 'halfwall', 'fence'] },
  { name: 'Floor', kinds: ['floor', 'trifloor'] },
  { name: 'Foundation', kinds: ['foundation', 'trifoundation'] },
  { name: 'Roof', kinds: ['roofMid', 'roofLow', 'roofSteep'] },
  { name: 'Stairs', kinds: ['stairs'] },
  { name: 'Block', kinds: ['block'] },
  { name: 'Hammer', kinds: ['upgrade', 'hammer'] },
  { name: 'Station', kinds: ['workbench', 'furnace'] },
];
export const KIND_NAMES: Record<Hand, string> = {
  post: 'Log post',
  beam: 'Log beam',
  wall: 'Plank wall',
  window: 'Window wall',
  doorway: 'Doorway',
  door: 'Door',
  halfwall: 'Half wall',
  fence: 'Fence',
  floor: 'Floor',
  trifloor: 'Triangle floor',
  foundation: 'Foundation',
  trifoundation: 'Triangle foundation',
  stairs: 'Stairs',
  roofLow: 'Roof, shallow',
  roofMid: 'Roof, 45°',
  roofSteep: 'Roof, steep',
  block: 'Block',
  hammer: 'Hammer (remove)',
  upgrade: 'Hammer (upgrade)',
  workbench: 'Workbench',
  furnace: 'Furnace',
};
