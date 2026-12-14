import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  TorusGeometry,
} from 'three';
import { PALETTE } from '../data/palette';
import { painted } from '../world/structures/placeholders';
import { lump, merge, piece, rnd, timber } from './coastModels';

/**
 * The blight (blight pass, 2026-12-11; user: "something growing over the land", "openly
 * unnatural in its heart"): pale growth that thickens towards a heart it spreads from, and what
 * it grew over: farms, carts stopped on the road, animals dead where they stood. All original.
 */
const B = PALETTE.blight;
const blob = (r: number) => new IcosahedronGeometry(r, 0);

/** A stand of pale stalks with swollen heads. Knee to chest high. */
export function paleGrowthGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = rnd(3401, i, 0) * Math.PI * 2;
    const d = 0.55 * rnd(3401, i, 1);
    const h = 0.4 + 1.0 * rnd(3401, i, 2);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const lx = x + 0.25 * (rnd(3401, i, 3) - 0.5);
    const lz = z + 0.25 * (rnd(3401, i, 4) - 0.5);
    parts.push(
      timber([x, -0.1, z], [lx, h, lz], 0.05, 0.05, i % 2 ? B.growth : B.growthShade, 3402 + i),
      piece(blob(0.09 + 0.07 * rnd(3401, i, 5)), B.growth, 3410 + i, {
        scale: [1, 1.3, 1],
        at: [lx, h + 0.06, lz],
      }),
    );
  }
  // A skin of it over the ground at the foot.
  parts.push(piece(blob(0.6), B.growthShade, 3420, { scale: [1.3, 0.12, 1.1], at: [0, 0.27, 0] }));
  return merge(parts);
}

/** A pod: one fat amber body on a short pale stalk. What is in it is found nowhere else. */
export function podGeometry(): BufferGeometry {
  return merge([
    timber([0, -0.1, 0], [0.08, 0.5, 0.03], 0.09, 0.09, B.growthShade, 3431),
    piece(blob(0.3), B.pod, 3432, { scale: [0.9, 1.35, 0.9], at: [0.1, 0.85, 0.04] }),
    piece(blob(0.2), B.podDark, 3433, { scale: [1, 0.5, 1], at: [0.09, 0.52, 0.04] }),
    piece(new ConeGeometry(0.08, 0.3, 5), B.growth, 3434, { at: [0.11, 1.32, 0.04] }),
    piece(blob(0.45), B.growthShade, 3435, { scale: [1.3, 0.12, 1.1], at: [0, 0.27, 0] }),
  ]);
}

/** A dead tree the growth has climbed: pale strands up the trunk, bulbs where the leaves were. */
export function veinedTreeGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    timber([0, -0.3, 0], [0.2, 4.6, 0.1], 0.3, 0.3, B.bark, 3441),
    timber([0.15, 3.0, 0.08], [1.3, 4.1, 0.2], 0.1, 0.1, B.bark, 3442),
    timber([0.12, 2.5, 0.05], [-1.1, 3.6, -0.4], 0.1, 0.1, B.bark, 3443),
    timber([0.18, 3.9, 0.1], [0.5, 5.4, 0.9], 0.07, 0.07, B.bark, 3444),
  ];
  // Strands winding up it.
  for (let i = 0; i < 7; i++) {
    const a0 = i * 1.1;
    const a1 = a0 + 0.9;
    const y0 = 0.1 + i * 0.62;
    parts.push(
      timber(
        [Math.cos(a0) * 0.2 + 0.03 * i, y0, Math.sin(a0) * 0.2],
        [Math.cos(a1) * 0.2 + 0.03 * (i + 1), y0 + 0.62, Math.sin(a1) * 0.2],
        0.05,
        0.05,
        B.vein,
        3450 + i,
      ),
    );
  }
  for (const [x, y, z] of [
    [1.3, 4.1, 0.2],
    [-1.1, 3.6, -0.4],
    [0.5, 5.4, 0.9],
  ] as const)
    parts.push(piece(blob(0.24), B.growth, 3460, { scale: [1, 1.3, 1], at: [x, y + 0.1, z] }));
  return merge(parts);
}

/**
 * A tendril: a pale arm as thick as a tree, risen out of the ground and curled over at the top
 * as if feeling for something. Found only towards the heart. Nothing ordinary looks like this.
 */
export function tendrilGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  let p: [number, number, number] = [0, -0.6, 0];
  let pitch = 1.45;
  const yaw = 0.3;
  for (let i = 0; i < 9; i++) {
    const len = 1.25 - i * 0.07;
    // Straight up at first, then over and round on itself.
    pitch -= i < 4 ? 0.06 : 0.5;
    const q: [number, number, number] = [
      p[0] + Math.cos(pitch) * Math.cos(yaw) * len,
      p[1] + Math.sin(pitch) * len,
      p[2] + Math.cos(pitch) * Math.sin(yaw) * len,
    ];
    const w = 0.62 - i * 0.06;
    parts.push(timber(p, q, w, w, i % 2 ? B.growth : B.growthShade, 3471 + i));
    if (i % 2 === 1)
      parts.push(
        timber(
          q,
          [q[0] + 0.5 * (i % 4 === 1 ? 1 : -1), q[1] + 0.3, q[2] + 0.4],
          0.1,
          0.1,
          B.vein,
          3481 + i,
        ),
      );
    p = q;
  }
  parts.push(piece(blob(0.2), B.pod, 3490, { at: p }));
  parts.push(piece(blob(1.1), B.growthShade, 3491, { scale: [1.3, 0.14, 1.2], at: [0, 0.27, 0] }));
  return merge(parts);
}

/** Where a farmhouse's table stands (things were left on it), in the model's own space. */
export const FARM_TABLE: readonly [number, number, number] = [-1.2, 0.95, -0.6];

/**
 * A farmhouse the blight has taken: four stone walls with a door and two windows, one corner
 * fallen, half the roof still up on its rafters, a hearth and chimney, a table inside, and the
 * growth coming in over one wall. You can walk in; under what is left of the roof it is dry.
 */
export function farmhouseGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const W = 3.4;
  const D = 2.6;
  const H = 2.5;
  const block = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y0: number,
    y1: number,
    hex: string,
    salt: number,
  ) =>
    parts.push(
      piece(new BoxGeometry(Math.abs(x1 - x0) + 0.4, y1 - y0, Math.abs(z1 - z0) + 0.4), hex, salt, {
        at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      }),
    );
  // Back wall (-Z), whole.
  block(-W, -D, W, -D, -0.2, H, B.wall, 3501);
  // Left wall, with a window.
  block(-W, -D, -W, -0.6, -0.2, H, B.wall, 3502);
  block(-W, 0.6, -W, D, -0.2, H, B.wall, 3503);
  block(-W, -0.6, -W, 0.6, -0.2, 1.0, B.wallDark, 3504);
  block(-W, -0.6, -W, 0.6, 1.9, H, B.wall, 3505);
  // Right wall: its front half has come down to a stump and a spill of stone.
  block(W, -D, W, 0.2, -0.2, H, B.wall, 3506);
  block(W, 0.2, W, D, -0.2, 0.7, B.wallDark, 3507);
  // Front wall (+Z), with the door in the middle.
  block(-W, D, -0.7, D, -0.2, H, B.wall, 3508);
  block(0.7, D, W, D, -0.2, 1.5, B.wallDark, 3509);
  block(-0.7, D, 0.7, D, 2.0, H, B.wall, 3510);
  for (let i = 0; i < 6; i++)
    parts.push(
      piece(lump(0.3 + 0.15 * rnd(3511, i, 0), 3512 + i, 0.4), B.wallDark, 3520 + i, {
        scale: [1.2, 0.7, 1],
        at: [W + 0.4 + 0.9 * rnd(3511, i, 1), 0.2, 0.8 + 1.8 * rnd(3511, i, 2)],
      }),
    );
  // Rafters all the way; roof boards on the back slope only.
  for (let i = 0; i <= 6; i++) {
    const x = -W + (i / 6) * W * 2;
    parts.push(timber([x, H, -D - 0.3], [x, H + 1.5, 0], 0.12, 0.14, B.timber, 3530 + i));
    if (i < 5) parts.push(timber([x, H, D + 0.3], [x, H + 1.5, 0], 0.12, 0.14, B.timber, 3540 + i));
  }
  parts.push(timber([-W - 0.3, H + 1.5, 0], [W + 0.3, H + 1.5, 0], 0.16, 0.16, B.timber, 3550));
  parts.push(
    piece(new BoxGeometry(W * 2 + 0.7, 0.12, 3.4), B.roof, 3551, {
      rot: [0.49, 0, 0],
      at: [0, H + 0.83, -1.52],
    }),
  );
  // Hearth and chimney on the back wall.
  block(1.2, -D + 0.5, 2.4, -D + 0.5, -0.2, H + 2.3, B.wallDark, 3560);
  parts.push(
    piece(new BoxGeometry(0.9, 0.7, 0.3), PALETTE.woods.soot, 3561, { at: [1.8, 0.45, -D + 0.85] }),
  );
  // Table, a stool, a bowl still on the table.
  const [tx, ty, tz] = FARM_TABLE;
  parts.push(
    piece(new BoxGeometry(1.5, 0.08, 0.8), B.timber, 3570, { at: [tx, ty - 0.1, tz] }),
    piece(new CylinderGeometry(0.14, 0.09, 0.1, 7), PALETTE.woods.ochre, 3571, {
      at: [tx + 0.3, ty, tz],
    }),
    piece(new BoxGeometry(0.35, 0.45, 0.35), B.timber, 3572, { at: [tx, 0.25, tz + 0.9] }),
  );
  for (const [lx, lz] of [
    [-0.65, -0.3],
    [0.65, -0.3],
    [-0.65, 0.3],
    [0.65, 0.3],
  ] as const)
    parts.push(
      timber([tx + lx, 0, tz + lz], [tx + lx, ty - 0.14, tz + lz], 0.08, 0.08, B.timber, 3573),
    );
  // The growth, in over the left wall and across the floor.
  for (let i = 0; i < 6; i++) {
    const z = -1.8 + i * 0.7;
    parts.push(
      timber(
        [-W - 0.5, 0.1, z],
        [-W + 0.1, 1.2 + 0.9 * rnd(3580, i, 0), z + 0.2],
        0.09,
        0.09,
        B.vein,
        3581 + i,
      ),
      timber(
        [-W + 0.1, 1.2 + 0.9 * rnd(3580, i, 0), z + 0.2],
        [-W + 1.3 + rnd(3580, i, 1), 0.12, z + 0.5],
        0.08,
        0.08,
        B.vein,
        3590 + i,
      ),
    );
  }
  parts.push(
    piece(blob(0.9), B.growthShade, 3597, { scale: [1.4, 0.1, 1.2], at: [-W + 1.2, 0.08, 0.2] }),
    piece(blob(0.22), B.growth, 3598, { scale: [1, 1.3, 1], at: [-W + 0.3, 1.9, -0.9] }),
    piece(blob(0.18), B.pod, 3599, { scale: [1, 1.3, 1], at: [-W + 0.3, 1.5, 1.2] }),
  );
  return merge(parts);
}

/** A cart stopped on the road, shafts down, and between them what is left of what drew it. */
export function cartGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new BoxGeometry(1.5, 0.1, 2.6), B.timber, 3601, { rot: [-0.1, 0, 0], at: [0, 0.95, 0] }),
    piece(new BoxGeometry(0.08, 0.5, 2.6), B.timber, 3602, {
      rot: [-0.1, 0, 0],
      at: [-0.75, 1.2, 0],
    }),
    piece(new BoxGeometry(0.08, 0.5, 2.6), B.timber, 3603, {
      rot: [-0.1, 0, 0],
      at: [0.75, 1.2, 0],
    }),
    timber([-0.9, 0.75, 0], [0.9, 0.75, 0], 0.1, 0.1, B.timber, 3604),
    timber([-0.6, 0.85, 1.3], [-0.5, 0.15, 3.6], 0.08, 0.08, B.timber, 3605),
    timber([0.6, 0.85, 1.3], [0.5, 0.15, 3.6], 0.08, 0.08, B.timber, 3606),
    // A sack and a crate still on the bed.
    piece(blob(0.35), PALETTE.woods.canvas, 3607, { scale: [1.2, 0.7, 1], at: [-0.2, 1.25, -0.5] }),
    piece(new BoxGeometry(0.6, 0.45, 0.5), PALETTE.coast.wreckPale, 3608, { at: [0.3, 1.25, 0.4] }),
  ];
  for (const side of [-1, 1])
    parts.push(
      piece(new TorusGeometry(0.7, 0.06, 5, 12), B.timber, 3610 + side, {
        rot: [0, Math.PI / 2, 0],
        at: [side * 0.95, 0.75, 0],
      }),
    );
  // The ox, down in the shafts: a spine, ribs, a skull.
  parts.push(timber([0, 0.5, 1.9], [0, 0.42, 3.3], 0.07, 0.07, B.bone, 3620));
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 1])
      parts.push(
        timber(
          [0, 0.5, 2.0 + i * 0.2],
          [side * 0.34, 0.12, 2.05 + i * 0.2],
          0.035,
          0.035,
          B.bone,
          3621 + i,
        ),
      );
  parts.push(
    piece(lump(0.2, 3640, 0.3), B.bone, 3641, { scale: [0.9, 0.8, 1.6], at: [0.05, 0.22, 3.7] }),
  );
  return merge(parts);
}

/** An animal dead where it stood, the growth risen through it. */
export function carcassGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    timber([-0.8, 0.5, 0], [0.8, 0.42, 0], 0.07, 0.07, B.bone, 3651),
  ];
  for (let i = 0; i < 7; i++)
    for (const side of [-1, 1])
      parts.push(
        timber(
          [-0.6 + i * 0.2, 0.48, 0],
          [-0.58 + i * 0.2, 0.1, side * 0.4],
          0.035,
          0.035,
          B.bone,
          3652 + i,
        ),
      );
  parts.push(
    piece(lump(0.19, 3670, 0.3), B.bone, 3671, { scale: [1.7, 0.8, 0.9], at: [1.15, 0.24, 0.1] }),
    timber([-0.2, 0.1, 0.05], [-0.1, 1.5, 0.12], 0.06, 0.06, B.growth, 3672),
    timber([0.3, 0.1, -0.1], [0.5, 1.05, -0.2], 0.05, 0.05, B.growthShade, 3673),
    piece(blob(0.13), B.growth, 3674, { scale: [1, 1.3, 1], at: [-0.1, 1.58, 0.12] }),
    piece(blob(0.1), B.growth, 3675, { scale: [1, 1.3, 1], at: [0.5, 1.12, -0.2] }),
    piece(blob(0.7), B.growthShade, 3676, { scale: [1.5, 0.1, 1], at: [0.1, 0.27, 0] }),
  );
  return merge(parts);
}

/** A run of field fence along +Z: posts and two rails, some down. */
export function fenceGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i <= 4; i++) {
    const z = i * 1.6;
    const lean = 0.25 * (rnd(3681, i, 0) - 0.5);
    parts.push(timber([0, -0.3, z], [lean, 1.15, z], 0.1, 0.1, B.timber, 3682 + i));
    if (i === 4) break;
    // The top rail is missing from one bay, and one lower rail has dropped at an end.
    if (i !== 2)
      parts.push(timber([0, 0.95, z], [0, 0.95, z + 1.6], 0.05, 0.08, B.timber, 3690 + i));
    parts.push(
      timber([0, 0.5, z], [0, i === 1 ? 0.12 : 0.5, z + 1.6], 0.05, 0.08, B.timber, 3695 + i),
    );
  }
  return merge(parts);
}

/**
 * The heart of a blight: a pale mound taller than a man with a split in its top, thick arms
 * running out from it into the ground, and a crown of amber pods. It gives off its own light.
 */
export function heartGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(lump(2.5, 3701, 0.25), B.heart, 3702, { scale: [1, 1.15, 1], at: [0, 1.9, 0] }),
    piece(lump(1.6, 3703, 0.3), B.growth, 3704, { scale: [1, 0.9, 1], at: [1.6, 1.0, 0.8] }),
    piece(lump(1.4, 3705, 0.3), B.growthShade, 3706, { scale: [1, 0.8, 1], at: [-1.5, 0.9, -1.0] }),
    // The split, dark inside.
    piece(new BoxGeometry(0.5, 1.6, 2.2), B.paleEye, 3707, {
      rot: [0, 0.4, 0.15],
      at: [0.1, 3.9, 0],
    }),
  ];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3 * rnd(3710, i, 0);
    const r = 5 + 3 * rnd(3710, i, 1);
    const mid: [number, number, number] = [
      Math.cos(a) * r * 0.5,
      1.4 + rnd(3710, i, 2),
      Math.sin(a) * r * 0.5,
    ];
    parts.push(
      timber([Math.cos(a) * 1.6, 1.6, Math.sin(a) * 1.6], mid, 0.7, 0.7, B.growth, 3711 + i),
      timber(mid, [Math.cos(a) * r, -0.5, Math.sin(a) * r], 0.5, 0.5, B.growthShade, 3720 + i),
    );
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push(
      piece(blob(0.34), B.heartGlow, 3730 + i, {
        scale: [0.9, 1.3, 0.9],
        at: [Math.cos(a) * 1.5, 4.2 + 0.4 * rnd(3731, i, 0), Math.sin(a) * 1.5],
      }),
    );
  }
  return merge(parts);
}

/** An animal's model gone pale: every colour bleached to bone, as the blight leaves them. */
export function paleVersion(g: BufferGeometry, salt: number): BufferGeometry {
  const out = g.clone();
  out.deleteAttribute('color');
  return painted(out, B.pale, salt);
}
