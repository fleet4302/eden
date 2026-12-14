import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  TorusGeometry,
} from 'three';
import { PALETTE } from '../data/palette';
import { painted } from '../world/structures/placeholders';
import { merge, piece, rnd, timber, ups } from './coastModels';

/**
 * The marsh (marsh pass, 2026-12-11; user: "rank and alive"): reed beds and bulrush, trees
 * drowned where they stood, willow on the firm ground, peat cuttings, and what people built to
 * live on the water: boardwalks, huts on stilts, eel traps, punts, poles to mark the safe way,
 * and things sunk in the pools on purpose. All original, built in code.
 */
const M = PALETTE.marsh;
const blob = (r: number) => new IcosahedronGeometry(r, 0);

function tris(v: number[], hex: string, salt: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return painted(g, hex, salt);
}

/** A bed of reeds standing in shallow water, some with bulrush heads. Roots well below. */
export function reedBedGeometry(): BufferGeometry {
  const green: number[] = [];
  const dry: number[] = [];
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = rnd(3101, i, 0) * Math.PI * 2;
    const d = 0.95 * Math.sqrt(rnd(3101, i, 1));
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const h = 1.4 + 1.1 * rnd(3101, i, 2);
    const lean = 0.35 * (rnd(3101, i, 3) - 0.3);
    const t = rnd(3101, i, 4) * Math.PI;
    const w = 0.035;
    const v = i % 4 === 0 ? dry : green;
    v.push(
      x - Math.cos(t) * w,
      -0.9,
      z - Math.sin(t) * w,
      x + Math.cos(t) * w,
      -0.9,
      z + Math.sin(t) * w,
      x + lean,
      h,
      z + lean * 0.4,
    );
    if (i % 5 === 0)
      parts.push(
        piece(new CylinderGeometry(0.035, 0.035, 0.22, 5), M.bulrush, 3110 + i, {
          at: [x + lean * 0.86, h * 0.86 - 0.1, z + lean * 0.35],
        }),
      );
  }
  parts.push(ups(tris(green, M.reed, 3102)), ups(tris(dry, M.reedDry, 3103)));
  return merge(parts);
}

/** A tree that drowned where it stood: grey, barkless, leaning, its limbs broken short. */
export function drownedTreeGeometry(): BufferGeometry {
  return merge([
    timber([0, -1.6, 0], [0.9, 4.6, 0.3], 0.3, 0.3, M.drowned, 3121),
    timber([0.55, 2.7, 0.2], [1.9, 3.6, -0.5], 0.12, 0.12, M.drowned, 3122),
    timber([0.4, 2.0, 0.15], [-0.7, 3.0, 0.6], 0.1, 0.1, M.drowned, 3123),
    timber([0.75, 3.8, 0.25], [0.6, 5.2, 1.0], 0.08, 0.08, M.drowned, 3124),
    timber([0.1, -0.3, 0], [-0.9, -1.0, 0.5], 0.16, 0.16, M.drowned, 3125),
    timber([0.1, -0.3, 0], [0.8, -1.1, -0.7], 0.16, 0.16, M.drowned, 3126),
    // A shelf of fungus and a skirt of weed at the waterline.
    piece(new CylinderGeometry(0.2, 0.02, 0.07, 6), PALETTE.woods.fungus, 3127, {
      at: [0.5, 1.4, 0.25],
    }),
    piece(new CylinderGeometry(0.24, 0.3, 0.3, 6), M.sedge, 3128, { at: [0.28, 0.2, 0.1] }),
  ]);
}

/** Willow: a short thick trunk leaning over the water, its head hanging down in curtains. */
export function willowGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    timber([0, -0.2, 0], [0.6, 2.6, 0.2], 0.5, 0.5, M.willowBark, 3131),
    timber([0.6, 2.6, 0.2], [2.0, 4.0, 0.5], 0.24, 0.24, M.willowBark, 3132),
    timber([0.6, 2.6, 0.2], [-0.9, 4.1, -0.6], 0.22, 0.22, M.willowBark, 3133),
    piece(blob(1.9), M.willow, 3134, { scale: [1.2, 0.6, 1.2], at: [0.5, 4.6, 0] }),
    piece(blob(1.4), M.sedgeBright, 3135, { scale: [1.2, 0.6, 1.1], at: [2.1, 4.2, 0.6] }),
    piece(blob(1.3), M.willow, 3136, { scale: [1.1, 0.6, 1.2], at: [-1.2, 4.3, -0.8] }),
  ];
  // The hanging fronds.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = 1.5 + 1.2 * rnd(3137, i, 0);
    const len = 1.4 + 1.6 * rnd(3137, i, 1);
    parts.push(
      piece(new ConeGeometry(0.2, len, 4), i % 3 ? M.willow : M.sedgeBright, 3138 + i, {
        scale: [1, 1, 0.3],
        rot: [Math.PI, a, 0],
        at: [0.5 + Math.cos(a) * r, 4.2 - len / 2, Math.sin(a) * r],
      }),
    );
  }
  return merge(parts);
}

/** A peat cutting: a dark trench, turves stacked to dry, and something the peat kept. */
export function peatCuttingGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new BoxGeometry(2.6, 0.5, 1.1), M.peat, 3151, { at: [0, 0.06, 0] }),
    piece(new BoxGeometry(2.4, 0.06, 0.9), M.mudWet, 3152, { at: [0, 0.33, 0] }),
    // A spade left standing in it.
    timber([0.9, 0.2, 0.2], [1.05, 1.3, 0.3], 0.045, 0.045, M.board, 3153),
    piece(new BoxGeometry(0.2, 0.3, 0.03), PALETTE.coast.rust, 3154, { at: [0.88, 0.3, 0.19] }),
    // What came up with the last turf: a wrapped bundle, black with tannin.
    piece(new CylinderGeometry(0.13, 0.13, 0.7, 6), M.peatCut, 3155, {
      rot: [0, 0.3, Math.PI / 2],
      at: [-0.5, 0.42, -0.1],
    }),
  ];
  for (let i = 0; i < 8; i++)
    parts.push(
      piece(new BoxGeometry(0.42, 0.16, 0.24), i % 2 ? M.peatCut : M.peat, 3160 + i, {
        rot: [0, (i % 3) * 0.2, 0],
        at: [-0.6 + (i % 4) * 0.45, 0.42 + Math.floor(i / 4) * 0.17, 1.0],
      }),
    );
  return merge(parts);
}

/** Height of a boardwalk's deck above the water, and how far it runs (m). */
export const BOARDWALK_DECK = 0.45;
export const BOARDWALK_LENGTH = 10;

/** A rotten boardwalk over the water, along +Z: stakes, two rails, planks with gaps. */
export function boardwalkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const L = BOARDWALK_LENGTH;
  for (let i = 0; i <= 5; i++) {
    const z = (i / 5) * L;
    for (const side of [-1, 1])
      parts.push(
        timber(
          [side * 0.62, -2.6, z],
          [side * 0.62 + 0.05 * side, BOARDWALK_DECK + 0.25 * rnd(3171, i, side + 1), z],
          0.1,
          0.1,
          M.board,
          3172 + i,
        ),
      );
  }
  for (const side of [-1, 1])
    parts.push(
      timber(
        [side * 0.5, BOARDWALK_DECK - 0.08, 0],
        [side * 0.5, BOARDWALK_DECK - 0.08, L],
        0.09,
        0.1,
        M.board,
        3180,
      ),
    );
  const P = 0.36;
  for (let i = 0; i < Math.floor(L / P); i++) {
    if (rnd(3181, i, 0) < 0.24) continue;
    parts.push(
      piece(new BoxGeometry(1.3, 0.05, P - 0.05), i % 3 ? M.boardPale : M.board, 3182 + i, {
        rot: [0, (rnd(3181, i, 1) - 0.5) * 0.1, 0],
        at: [0, BOARDWALK_DECK, (i + 0.5) * P],
      }),
    );
  }
  return merge(parts);
}

/** Floor height of a stilt hut above the water (m). */
export const HUT_FLOOR = 1.5;
/** Where the hut's chest stands, in the model's own space. */
export const HUT_CHEST: readonly [number, number, number] = [-0.8, HUT_FLOOR + 0.3, -0.9];

/**
 * A hut on stilts over the water: a floor you can stand on, three walls and half a fourth, a
 * thatch roof that still keeps the rain off, a gangplank up from the water on the +Z side, and
 * a chest against the back wall.
 */
export function stiltHutGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const S = 1.6;
  for (const [x, z] of [
    [-S, -S],
    [S, -S],
    [-S, S],
    [S, S],
  ] as const)
    parts.push(timber([x, -3, z], [x, HUT_FLOOR + 2.1, z], 0.16, 0.16, M.board, 3201));
  // Floor boards.
  for (let i = 0; i < 9; i++)
    parts.push(
      piece(new BoxGeometry(0.38, 0.07, S * 2 + 0.2), i % 2 ? M.board : M.boardPale, 3210 + i, {
        at: [-S + 0.2 + i * 0.375, HUT_FLOOR, 0],
      }),
    );
  // Walls of upright boards: back (-Z), both sides, and the front either side of the door.
  const wall = (x0: number, z0: number, x1: number, z1: number, salt: number, skip = -1) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      if (i === skip || i === skip + 1) continue;
      const t = (i + 0.5) / n;
      const gone = rnd(salt, i, 0) < 0.12;
      if (gone) continue;
      parts.push(
        piece(new BoxGeometry(0.36, 1.9 - 0.3 * rnd(salt, i, 1), 0.05), M.boardPale, salt + i, {
          rot: [0, Math.abs(x1 - x0) > 0.1 ? 0 : Math.PI / 2, 0],
          at: [x0 + (x1 - x0) * t, HUT_FLOOR + 0.95, z0 + (z1 - z0) * t],
        }),
      );
    }
  };
  wall(-S, -S, S, -S, 3220);
  wall(-S, -S, -S, S, 3230);
  wall(S, -S, S, S, 3240);
  wall(-S, S, S, S, 3250, 3);
  // Thatch: two slopes meeting over the middle.
  for (const side of [-1, 1])
    parts.push(
      piece(new BoxGeometry(2.3, 0.14, S * 2 + 0.9), M.thatch, 3260 + side, {
        rot: [0, 0, -side * 0.6],
        at: [side * 0.95, HUT_FLOOR + 2.55, 0],
      }),
    );
  parts.push(
    timber(
      [0, HUT_FLOOR + 3.2, -S - 0.5],
      [0, HUT_FLOOR + 3.2, S + 0.5],
      0.12,
      0.12,
      M.board,
      3265,
    ),
  );
  // The gangplank, cleated, from the water up to the door.
  parts.push(timber([0, 0.25, S + 4.2], [0, HUT_FLOOR + 0.02, S + 0.1], 0.8, 0.07, M.board, 3270));
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    parts.push(
      piece(new BoxGeometry(0.8, 0.04, 0.06), M.boardPale, 3271 + i, {
        at: [0, 0.29 + (HUT_FLOOR - 0.23) * (1 - t) + 0.02, S + 0.1 + 4.1 * t],
      }),
    );
  }
  // A chest, a bed of rushes, a pot.
  parts.push(
    piece(new BoxGeometry(0.8, 0.5, 0.5), M.board, 3280, {
      at: [HUT_CHEST[0], HUT_FLOOR + 0.3, HUT_CHEST[2]],
    }),
    piece(new BoxGeometry(0.84, 0.06, 0.54), PALETTE.coast.rust, 3281, {
      at: [HUT_CHEST[0], HUT_FLOOR + 0.58, HUT_CHEST[2]],
    }),
    piece(new BoxGeometry(1.7, 0.12, 0.8), M.reedDry, 3282, { at: [0.6, HUT_FLOOR + 0.1, -1.0] }),
    piece(new CylinderGeometry(0.16, 0.12, 0.3, 7), PALETTE.woods.ochre, 3283, {
      at: [1.2, HUT_FLOOR + 0.2, 0.9],
    }),
  );
  return merge(parts);
}

/** An eel trap: a long wicker basket staked in the shallows, mouth downstream. */
export function eelTrapGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.3, 0.1, 1.5, 8), M.wicker, 3301, {
      rot: [Math.PI / 2 - 0.12, 0.4, 0],
      at: [0, 0.05, 0],
    }),
    timber([0.5, -1.5, 0.3], [0.55, 1.1, 0.35], 0.06, 0.06, M.board, 3302),
    timber([0.52, 0.3, 0.33], [0.1, 0.15, 0.5], 0.02, 0.02, PALETTE.coast.rope, 3303),
  ];
  for (let i = 0; i < 4; i++)
    parts.push(
      piece(new TorusGeometry(0.14 + i * 0.05, 0.02, 4, 8), M.board, 3304 + i, {
        rot: [-0.12, 0.4, 0],
        at: [-0.25 + i * 0.16, 0.05 + 0.03 * i, -0.55 + i * 0.36],
      }),
    );
  return merge(parts);
}

/** A punt: a flat, square-ended boat, half sunk at one end, its pole across it. */
export function puntGeometry(): BufferGeometry {
  const g = merge([
    piece(new BoxGeometry(1.2, 0.07, 4.4), M.board, 3321, { at: [0, 0.05, 0] }),
    piece(new BoxGeometry(0.06, 0.4, 4.4), M.boardPale, 3322, { at: [-0.6, 0.25, 0] }),
    piece(new BoxGeometry(0.06, 0.4, 4.4), M.boardPale, 3323, { at: [0.6, 0.25, 0] }),
    piece(new BoxGeometry(1.2, 0.35, 0.06), M.board, 3324, {
      rot: [0.5, 0, 0],
      at: [0, 0.22, 2.25],
    }),
    piece(new BoxGeometry(1.2, 0.35, 0.06), M.board, 3325, {
      rot: [-0.5, 0, 0],
      at: [0, 0.22, -2.25],
    }),
    piece(new BoxGeometry(1.1, 0.05, 0.3), M.boardPale, 3326, { at: [0, 0.3, 0.6] }),
    timber([-0.4, 0.5, -2.6], [0.5, 0.42, 2.9], 0.06, 0.06, M.boardPale, 3327),
  ]);
  // Down by the stern.
  g.rotateX(0.14);
  g.rotateZ(0.08);
  g.translate(0, -0.12, 0);
  return g;
}

/** A pole set to mark the firm way: a crosspiece near the top and a rag tied on. */
export function markerPoleGeometry(): BufferGeometry {
  return merge([
    timber([0, -0.6, 0], [0.12, 3.3, 0.04], 0.1, 0.1, M.board, 3341),
    timber([-0.35, 2.75, 0.03], [0.55, 2.85, 0.03], 0.05, 0.05, M.board, 3342),
    piece(new ConeGeometry(0.11, 0.7, 4), M.rag, 3343, {
      scale: [1, 1, 0.25],
      rot: [Math.PI, 0.3, 0.25],
      at: [0.42, 2.45, 0.05],
    }),
    piece(new ConeGeometry(0.08, 0.45, 4), M.boardPale, 3344, {
      scale: [1, 1, 0.25],
      rot: [Math.PI, 1, -0.2],
      at: [-0.2, 2.5, 0.05],
    }),
  ]);
}

/**
 * Things sunk in a pool on purpose: a pot, a few bright pieces, a blade broken before it was
 * given. Seen through the water as a glint on the bed.
 */
export function offeringGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.2, 0.14, 0.32, 7), PALETTE.woods.ochre, 3361, {
      rot: [0.5, 0, 0.3],
      at: [0, 0.4, 0],
    }),
    piece(new BoxGeometry(0.07, 0.03, 0.6), M.glint, 3362, {
      rot: [0, 0.5, 0],
      at: [0.4, 0.3, 0.1],
    }),
    piece(new BoxGeometry(0.07, 0.03, 0.35), M.glint, 3363, {
      rot: [0, -0.9, 0],
      at: [0.62, 0.3, 0.42],
    }),
    piece(new TorusGeometry(0.11, 0.03, 4, 8), M.glint, 3364, {
      rot: [Math.PI / 2, 0, 0],
      at: [-0.4, 0.3, 0.3],
    }),
    piece(new TorusGeometry(0.07, 0.025, 4, 7), M.glint, 3365, {
      rot: [Math.PI / 2, 0, 0],
      at: [-0.2, 0.3, -0.4],
    }),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(
      piece(blob(0.12), PALETTE.woods.boulder, 3366 + i, {
        scale: [1.2, 0.6, 1],
        at: [Math.cos(a) * 0.85, 0.28, Math.sin(a) * 0.85],
      }),
    );
  }
  return merge(parts);
}
