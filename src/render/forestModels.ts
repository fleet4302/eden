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
import { lump, merge, piece, rnd, timber, ups } from './coastModels';

/**
 * The woods (forest pass, 2026-12-11): broadleaf trees and birch for the green forest, giants
 * hung with moss for the ancient one, what lies on the floor under both, what people left
 * there, and the marks of people long before. All original, built in code, origin at ground
 * level.
 */
const W = PALETTE.woods;
const F = PALETTE.flora;
const blob = (r: number) => new IcosahedronGeometry(r, 0);

/** A full, green, spreading tree: the common tree of the living forest. About 10 m. */
export function beechGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.26, 0.42, 5.2, 7), F.bark, 2001, { at: [0, 2.6, 0] }),
    timber([0, 4.4, 0], [1.9, 6.6, 0.5], 0.2, 0.2, F.bark, 2002),
    timber([0, 4.0, 0], [-1.6, 6.2, -0.9], 0.18, 0.18, F.bark, 2003),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    parts.push(
      piece(new ConeGeometry(0.3, 1.1, 5), F.bark, 2004 + i, {
        rot: [0, 0, 0],
        at: [Math.cos(a) * 0.36, 0.5, Math.sin(a) * 0.36],
      }),
    );
  }
  const crown: [number, number, number, number, string][] = [
    [0, 8.2, 0, 2.5, W.leaf],
    [2.2, 7.2, 0.6, 1.9, W.leafLight],
    [-1.9, 7.0, -1.1, 1.8, W.leaf],
    [0.3, 6.9, -2.2, 1.7, W.leafDeep],
    [-0.6, 7.4, 2.1, 1.8, W.leafLight],
    [1.2, 9.3, -0.4, 1.5, W.leafLight],
  ];
  crown.forEach(([x, y, z, r, hex], i) =>
    parts.push(piece(blob(r), hex, 2010 + i, { scale: [1.1, 0.8, 1.1], at: [x, y, z] })),
  );
  return merge(parts);
}

/** A slim white birch with a light, airy head. About 8.5 m. */
export function birchGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.09, 0.17, 7, 6), W.birch, 2021, {
      rot: [0, 0, 0.04],
      at: [0, 3.5, 0],
    }),
  ];
  for (let i = 0; i < 7; i++) {
    const a = rnd(2022, i, 0) * Math.PI * 2;
    const y = 0.5 + i * 0.85;
    parts.push(
      piece(new BoxGeometry(0.12, 0.05, 0.03), W.birchMark, 2023 + i, {
        rot: [0, -a, 0],
        at: [Math.cos(a) * (0.16 - y * 0.008), y, Math.sin(a) * (0.16 - y * 0.008)],
      }),
    );
  }
  const crown: [number, number, number, number][] = [
    [0.2, 7.2, 0, 1.15],
    [-0.7, 6.1, 0.4, 0.95],
    [0.8, 5.6, -0.5, 0.9],
    [0, 8.2, 0.2, 0.8],
  ];
  crown.forEach(([x, y, z, r], i) =>
    parts.push(
      piece(blob(r), i % 2 ? W.birchLeaf : W.leafLight, 2030 + i, {
        scale: [1, 0.85, 1],
        at: [x, y, z],
      }),
    ),
  );
  return merge(parts);
}

/** A strip of moss hanging from (x, y, z): a long thin blade pointing down. */
function hangingMoss(x: number, y: number, z: number, len: number, salt: number): BufferGeometry {
  return piece(new ConeGeometry(0.16, len, 4), salt % 3 ? W.hangMoss : W.moss, salt, {
    scale: [1, 1, 0.25],
    rot: [Math.PI, rnd(salt, 1, 2) * 3, 0],
    at: [x, y - len / 2, z],
  });
}

/**
 * A giant of the ancient wood: a trunk you could not reach round, buttress roots like walls,
 * boughs that begin above a house's roof, a crown that shuts out the sky, and moss hanging
 * from all of it. About 27 m at scale 1.
 */
export function giantGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(1.05, 1.6, 20, 9), W.giantBark, 2041, { at: [0, 10, 0] }),
  ];
  // Buttress roots.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3 * rnd(2042, i, 0);
    const len = 3.2 + 1.6 * rnd(2042, i, 1);
    parts.push(
      timber(
        [Math.cos(a) * 1.0, 3.6, Math.sin(a) * 1.0],
        [Math.cos(a) * (1.6 + len), -0.3, Math.sin(a) * (1.6 + len)],
        0.5,
        1.5,
        W.giantBark,
        2043 + i,
      ),
    );
  }
  // Moss up the weather side of the trunk.
  for (let i = 0; i < 5; i++)
    parts.push(
      piece(new BoxGeometry(1.3, 1.6, 0.25), W.moss, 2050 + i, {
        rot: [0, 0.5 + i * 0.35, 0],
        at: [Math.sin(0.5 + i * 0.35) * 1.42, 1 + i * 1.5, Math.cos(0.5 + i * 0.35) * 1.42],
      }),
    );
  // Boughs.
  const boughs: [number, number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.6;
    const y0 = 13 + 1.6 * i;
    const out = 6 + 2 * rnd(2056, i, 0);
    const end: [number, number, number] = [Math.cos(a) * out, y0 + 2.5, Math.sin(a) * out];
    parts.push(
      timber([Math.cos(a) * 0.8, y0, Math.sin(a) * 0.8], end, 0.5, 0.5, W.giantBark, 2057 + i),
    );
    boughs.push(end);
  }
  // The crown: dark, broad, layered.
  const crown: [number, number, number, number][] = [
    [0, 24, 0, 6],
    [5, 21.5, 1.5, 4.6],
    [-4.6, 21, -2.4, 4.8],
    [1, 20.5, -5.4, 4.4],
    [-1.6, 21.5, 5.2, 4.6],
    [3, 25.5, -2, 3.8],
    [-3, 25, 2.4, 3.8],
  ];
  crown.forEach(([x, y, z, r], i) =>
    parts.push(
      piece(blob(r), i % 3 === 0 ? W.leafDeep : W.giantLeaf, 2070 + i, {
        scale: [1.15, 0.62, 1.15],
        at: [x, y, z],
      }),
    ),
  );
  // Hanging moss from the boughs and the underside of the crown.
  boughs.forEach(([x, y, z], i) => {
    for (let k = 0; k < 4; k++) {
      const f = 0.35 + 0.2 * k;
      parts.push(
        hangingMoss(
          x * f,
          y - 1.4 + (1 - f) * -1.2,
          z * f,
          2 + 3.2 * rnd(2080 + i, k, 0),
          2081 + i * 4 + k,
        ),
      );
    }
  });
  return merge(parts);
}

/** The old many-armed tree of the ancient wood (as before), for the charm tree to hang from. */
function oldTreeParts(): BufferGeometry[] {
  return [
    piece(new CylinderGeometry(0.5, 0.95, 7.5, 7), F.bark, 2101, { at: [0, 3.75, 0] }),
    piece(new ConeGeometry(1.5, 1.6, 7), F.bark, 2102, { at: [0, 0.6, 0] }),
    piece(blob(3.4), F.ancient, 2103, { scale: [1.15, 0.7, 1.15], at: [0, 9.4, 0] }),
    piece(blob(2.6), F.ancient, 2104, { scale: [1, 0.7, 1], at: [2.3, 8.2, 0.8] }),
    piece(blob(2.4), F.ancient, 2105, { scale: [1, 0.7, 1], at: [-2.1, 8.4, -1.0] }),
    piece(blob(2.2), W.leafDeep, 2106, { scale: [1, 0.7, 1], at: [0.3, 8.0, -2.4] }),
    timber([0.3, 5.2, 0.1], [3.4, 6.3, 0.9], 0.24, 0.24, F.bark, 2107),
    timber([-0.3, 4.9, 0], [-3.0, 5.8, 1.6], 0.22, 0.22, F.bark, 2108),
  ];
}

/**
 * An old tree with things hung in it (user: "things hung in the trees"; kept subtle): cords
 * from the two low boughs, and on them a bundle of small bones, a triangle of sticks, a
 * stone with a hole, a twist of cloth. Nobody is here to say who hung them.
 */
export function charmTreeGeometry(): BufferGeometry {
  const parts = oldTreeParts();
  const hangs: [number, number, number, number][] = [
    // x, z, top y, drop
    [1.5, 0.45, 5.62, 2.3],
    [2.5, 0.7, 5.98, 3.1],
    [-1.3, 0.75, 5.24, 2.0],
    [-2.3, 1.25, 5.58, 2.9],
    [3.0, 0.82, 6.16, 2.2],
  ];
  hangs.forEach(([x, z, top, drop], i) => {
    const y = top - drop;
    parts.push(timber([x, top, z], [x, y + 0.15, z], 0.025, 0.025, PALETTE.coast.rope, 2110 + i));
    if (i % 5 === 0) {
      // Small bones, tied crosswise.
      parts.push(
        timber([x - 0.2, y, z], [x + 0.2, y + 0.06, z], 0.04, 0.04, W.bone, 2120),
        timber([x, y - 0.18, z - 0.05], [x + 0.03, y + 0.2, z + 0.05], 0.04, 0.04, W.bone, 2121),
        timber([x - 0.12, y - 0.12, z + 0.03], [x + 0.14, y + 0.16, z], 0.03, 0.03, W.bone, 2122),
      );
    } else if (i % 5 === 1 || i % 5 === 4) {
      // A triangle of sticks.
      const s = 0.26;
      const a: [number, number, number] = [x, y + 0.15, z];
      const b: [number, number, number] = [x - s, y - 0.3, z];
      const c: [number, number, number] = [x + s, y - 0.3, z];
      parts.push(
        timber(a, b, 0.03, 0.03, F.barkPale, 2125 + i),
        timber(b, c, 0.03, 0.03, F.barkPale, 2126 + i),
        timber(c, a, 0.03, 0.03, F.barkPale, 2127 + i),
      );
    } else if (i % 5 === 2) {
      // A holed stone.
      parts.push(
        piece(new TorusGeometry(0.09, 0.045, 4, 6), W.boulder, 2130, {
          at: [x, y + 0.05, z],
        }),
      );
    } else {
      // A twist of cloth.
      parts.push(
        piece(new ConeGeometry(0.07, 0.5, 4), W.canvas, 2131, {
          scale: [1, 1, 0.3],
          rot: [Math.PI, 0.6, 0],
          at: [x, y - 0.1, z],
        }),
      );
    }
  });
  return merge(parts);
}

/** A fallen trunk, mossed over, with bracket fungus along its flank. About 4.6 m. */
export function logGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.36, 0.42, 4.6, 7), W.log, 2141, {
      rot: [Math.PI / 2, 0, 0],
      at: [0, 0.3, 0],
    }),
    // The splintered end where it broke.
    piece(new ConeGeometry(0.34, 0.7, 5), F.barkPale, 2142, {
      rot: [Math.PI / 2, 0, 0],
      at: [0, 0.34, 2.6],
    }),
    // Moss along the top.
    piece(new CylinderGeometry(0.3, 0.34, 3.2, 5), W.logMoss, 2143, {
      scale: [1, 1, 0.5],
      rot: [Math.PI / 2, 0, 0],
      at: [0.02, 0.55, -0.3],
    }),
    timber([0.2, 0.5, -1.2], [1.0, 1.2, -1.6], 0.09, 0.09, W.log, 2144),
  ];
  for (let i = 0; i < 4; i++)
    parts.push(
      piece(new CylinderGeometry(0.16, 0.02, 0.07, 6), i % 2 ? W.fungus : W.fungusPale, 2145 + i, {
        scale: [1, 1, 0.7],
        at: [0.4, 0.22 + 0.12 * (i % 2), -1.5 + i * 0.75],
      }),
    );
  return merge(parts);
}

export function stumpGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.4, 0.5, 0.75, 7), W.log, 2151, { at: [0, 0.3, 0] }),
    piece(new CylinderGeometry(0.36, 0.36, 0.04, 7), F.barkPale, 2152, { at: [0, 0.69, 0] }),
    piece(blob(0.3), W.logMoss, 2153, { scale: [1.2, 0.4, 0.9], at: [-0.2, 0.68, 0.15] }),
    piece(new CylinderGeometry(0.15, 0.02, 0.06, 6), W.fungus, 2154, { at: [0.5, 0.35, 0.1] }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.7;
    parts.push(
      timber(
        [Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3],
        [Math.cos(a) * 1.0, -0.05, Math.sin(a) * 1.0],
        0.16,
        0.2,
        W.log,
        2155 + i,
      ),
    );
  }
  return merge(parts);
}

/** A boulder with a cap of moss. Scaled up a good deal where they lie in fields. */
export function mossBoulderGeometry(): BufferGeometry {
  return merge([
    piece(lump(1.3, 2161, 0.4), W.boulder, 2162, { scale: [1.25, 0.95, 1], at: [0, 0.75, 0] }),
    piece(lump(1.15, 2163, 0.3), W.moss, 2164, { scale: [1.2, 0.5, 0.95], at: [0.05, 1.38, 0.05] }),
    piece(lump(0.6, 2165, 0.4), W.boulder, 2166, { scale: [1.2, 0.8, 1], at: [1.5, 0.3, 0.6] }),
    piece(lump(0.45, 2167, 0.3), W.mossRock, 2168, { scale: [1.2, 0.5, 1], at: [1.5, 0.62, 0.6] }),
  ]);
}

/** Arching canes, leaves, and berries in season. */
export function brambleGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd(2171, i, 0);
    const r = 0.8 + 0.6 * rnd(2171, i, 1);
    const top = 0.7 + 0.5 * rnd(2171, i, 2);
    const mid: [number, number, number] = [Math.cos(a) * r * 0.5, top, Math.sin(a) * r * 0.5];
    const end: [number, number, number] = [Math.cos(a) * r, 0.15, Math.sin(a) * r];
    parts.push(
      timber([0, 0, 0], mid, 0.035, 0.035, W.bramble, 2172 + i),
      timber(mid, end, 0.03, 0.03, W.bramble, 2180 + i),
      piece(blob(0.3), i % 2 ? W.fern : W.bramble, 2190 + i, {
        scale: [1.2, 0.7, 1.2],
        at: [mid[0] * 1.3, top - 0.1, mid[2] * 1.3],
      }),
    );
    if (i % 2 === 0)
      parts.push(
        piece(blob(0.06), W.berry, 2200 + i, { at: [mid[0] * 1.5, top + 0.05, mid[2] * 1.5] }),
      );
  }
  return merge(parts);
}

/** A ring of stones, soot, and the black ends of a fire long out. */
export function fireRingParts(x: number, z: number, salt: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(0.5, 0.5, 0.03, 8), W.soot, salt, { at: [x, 0.27, z] }),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      piece(lump(0.16 + 0.05 * rnd(salt, i, 0), salt + i, 0.4), W.boulder, salt + 10 + i, {
        scale: [1.2, 0.7, 1],
        rot: [0, a, 0],
        at: [x + Math.cos(a) * 0.6, 0.3, z + Math.sin(a) * 0.6],
      }),
    );
  }
  parts.push(
    timber([x - 0.35, 0.32, z - 0.1], [x + 0.3, 0.36, z + 0.15], 0.08, 0.08, W.soot, salt + 30),
    timber([x - 0.1, 0.33, z + 0.3], [x + 0.15, 0.37, z - 0.32], 0.07, 0.07, W.soot, salt + 31),
  );
  return parts;
}

export function fireRingGeometry(): BufferGeometry {
  return merge(fireRingParts(0, 0, 2210));
}

/**
 * A camp somebody left: a lean-to with a rag of canvas still on it, a bedroll, a pack, a cold
 * fire. Things can be found in it.
 */
export function campGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    // Two forked posts and a ridge pole.
    timber([-1.3, -0.2, 0], [-1.3, 1.5, 0], 0.09, 0.09, F.bark, 2251),
    timber([1.3, -0.2, 0], [1.3, 1.45, 0], 0.09, 0.09, F.bark, 2252),
    timber([-1.5, 1.48, 0], [1.5, 1.44, 0], 0.08, 0.08, F.bark, 2253),
  ];
  for (let i = 0; i < 6; i++) {
    const x = -1.2 + i * 0.48;
    // One pole has slipped.
    const slip = i === 4 ? 0.5 : 0;
    parts.push(
      timber([x, 1.47 - slip, 0], [x + 0.05, 0.1, -1.7], 0.06, 0.06, F.barkPale, 2254 + i),
    );
  }
  parts.push(
    // What is left of the canvas over the back.
    piece(new BoxGeometry(1.5, 0.03, 1.7), W.canvas, 2262, {
      rot: [0.71, 0, 0],
      at: [-0.45, 0.83, -0.83],
    }),
    // Bedroll and pack underneath.
    piece(new CylinderGeometry(0.16, 0.16, 1.5, 7), W.canvas, 2263, {
      rot: [0, 0, Math.PI / 2],
      at: [-0.3, 0.38, -0.7],
    }),
    piece(new BoxGeometry(0.45, 0.4, 0.35), PALETTE.coast.wreck, 2264, {
      rot: [0, 0.4, 0],
      at: [0.8, 0.42, -0.6],
    }),
    piece(new BoxGeometry(0.47, 0.06, 0.2), PALETTE.coast.rope, 2265, {
      rot: [0, 0.4, 0],
      at: [0.8, 0.64, -0.6],
    }),
  );
  parts.push(...fireRingParts(0.2, 1.5, 2270));
  return merge(parts);
}

/** A hunter's hide: a low screen of stakes and brush, open at the back, with a peep gap. */
export function hideGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Three sides of a small square.
  const sides: [[number, number], [number, number]][] = [
    [
      [-1, 0.8],
      [1, 0.8],
    ],
    [
      [-1, 0.8],
      [-1, -0.9],
    ],
    [
      [1, 0.8],
      [1, -0.9],
    ],
  ];
  sides.forEach(([a, b], sIdx) => {
    for (let i = 0; i <= 8; i++) {
      // The gap to look and shoot through, in the front.
      if (sIdx === 0 && (i === 4 || i === 5)) continue;
      const f = i / 8;
      const x = a[0] + (b[0] - a[0]) * f;
      const z = a[1] + (b[1] - a[1]) * f;
      const h = 1.25 + 0.3 * rnd(2301 + sIdx, i, 0);
      parts.push(
        timber(
          [x, -0.1, z],
          [x + 0.08 * (rnd(2301 + sIdx, i, 1) - 0.5), h, z],
          0.05,
          0.05,
          i % 2 ? F.bark : F.barkPale,
          2310 + sIdx * 10 + i,
        ),
      );
    }
    for (const y of [0.45, 1.05])
      parts.push(timber([a[0], y, a[1]], [b[0], y, b[1]], 0.05, 0.05, F.bark, 2340 + sIdx));
    // Brush woven in.
    for (let k = 0; k < 3; k++) {
      const f = 0.2 + 0.3 * k;
      parts.push(
        piece(blob(0.35), k % 2 ? W.leafDeep : W.bramble, 2350 + sIdx * 3 + k, {
          scale: [1.3, 0.8, 0.6],
          rot: [0, sIdx === 0 ? 0 : Math.PI / 2, 0],
          at: [a[0] + (b[0] - a[0]) * f, 1.15, a[1] + (b[1] - a[1]) * f],
        }),
      );
    }
  });
  // A log to sit on.
  parts.push(
    piece(new CylinderGeometry(0.16, 0.18, 1.2, 6), W.log, 2360, {
      rot: [0, 0, Math.PI / 2],
      at: [0, 0.4, -0.2],
    }),
  );
  return merge(parts);
}

/** A snare: a sapling bent over and pegged, a loop of cord on the run. */
export function snareGeometry(): BufferGeometry {
  return merge([
    timber([0, -0.1, 0], [0.15, 0.9, 0], 0.045, 0.045, F.bark, 2371),
    timber([0.15, 0.9, 0], [0.7, 1.25, 0], 0.04, 0.04, F.bark, 2372),
    timber([0.7, 1.25, 0], [1.25, 0.95, 0], 0.03, 0.03, F.bark, 2373),
    // The cord down to the loop.
    timber([1.25, 0.95, 0], [1.3, 0.42, 0], 0.018, 0.018, PALETTE.coast.rope, 2374),
    piece(new TorusGeometry(0.16, 0.014, 4, 9), PALETTE.coast.rope, 2375, {
      rot: [0, Math.PI / 2, 0],
      at: [1.3, 0.42, 0],
    }),
    // The peg and trigger stick.
    timber([1.45, 0.2, 0.05], [1.5, 0.6, 0.05], 0.04, 0.04, F.barkPale, 2376),
    timber([1.25, 0.52, 0.05], [1.5, 0.5, 0.05], 0.025, 0.025, F.barkPale, 2377),
  ]);
}

/** A squared stone at the edge of the old track, with a cut mark picked out in chalk. */
export function waymarkerGeometry(): BufferGeometry {
  return merge([
    piece(new BoxGeometry(0.42, 1.25, 0.3), W.boulder, 2381, {
      rot: [0.04, 0, 0.07],
      at: [0, 0.75, 0],
    }),
    piece(new ConeGeometry(0.3, 0.25, 4), W.boulder, 2382, {
      rot: [0.04, Math.PI / 4, 0.07],
      at: [-0.045, 1.49, 0.02],
    }),
    // An arrow-like notch and two strokes under it.
    piece(new BoxGeometry(0.22, 0.05, 0.02), W.chalk, 2383, { at: [-0.03, 1.1, 0.16] }),
    piece(new BoxGeometry(0.05, 0.2, 0.02), W.chalk, 2384, { at: [-0.03, 0.96, 0.16] }),
    piece(new BoxGeometry(0.05, 0.12, 0.02), W.chalk, 2385, { at: [0.08, 0.92, 0.16] }),
    piece(blob(0.28), W.moss, 2386, { scale: [1.4, 0.4, 1.2], at: [0.05, 0.3, 0] }),
  ]);
}

/** A thin painted stroke on the face of a stone, from (x0, y0) to (x1, y1) at depth z. */
export function stroke(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  w: number,
  hex: string,
  salt: number,
): BufferGeometry {
  return timber([x0, y0, z], [x1, y1, z], w, 0.02, hex, salt);
}

/** A stick figure with arms up, feet at (x, y). */
export function figure(x: number, y: number, z: number, s: number, hex: string, salt: number) {
  return [
    stroke(x, y + 0.2 * s, x, y + 0.55 * s, z, 0.035, hex, salt),
    stroke(x, y + 0.2 * s, x - 0.1 * s, y, z, 0.03, hex, salt + 1),
    stroke(x, y + 0.2 * s, x + 0.1 * s, y, z, 0.03, hex, salt + 2),
    stroke(x, y + 0.45 * s, x - 0.16 * s, y + 0.62 * s, z, 0.03, hex, salt + 3),
    stroke(x, y + 0.45 * s, x + 0.16 * s, y + 0.62 * s, z, 0.03, hex, salt + 4),
    piece(new BoxGeometry(0.07 * s, 0.07 * s, 0.02), hex, salt + 5, { at: [x, y + 0.62 * s, z] }),
  ];
}

/**
 * A stone somebody raised: taller than a man, leaning, ringed with small stones, its face cut
 * with a spiral and marked in ochre with hands. Something to stand and read.
 */
export function standingStoneGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(lump(1, 2401, 0.22), W.boulder, 2402, {
      scale: [0.55, 1.75, 0.32],
      rot: [0.05, 0, -0.06],
      at: [0, 1.45, 0],
    }),
    piece(blob(0.4), W.moss, 2403, { scale: [1.3, 0.4, 0.9], at: [0, 0.25, 0.1] }),
  ];
  // A squared spiral, cut and rubbed with chalk.
  const z = 0.31;
  let [x, y] = [0, 1.75];
  let len = 0.08;
  const dirs: [number, number][] = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
  ];
  for (let i = 0; i < 9; i++) {
    const [dx, dy] = dirs[i % 4]!;
    const nx = x + dx * len;
    const ny = y + dy * len;
    parts.push(stroke(x, y, nx, ny, z, 0.03, W.chalk, 2410 + i));
    [x, y] = [nx, ny];
    len += 0.045;
  }
  // Hands in ochre, low down, where people could reach.
  for (let i = 0; i < 3; i++) {
    const hx = -0.22 + i * 0.2;
    const hy = 0.85 + 0.12 * (i % 2);
    parts.push(piece(new BoxGeometry(0.09, 0.1, 0.02), W.ochre, 2420 + i, { at: [hx, hy, z] }));
    for (let f = 0; f < 3; f++)
      parts.push(
        piece(new BoxGeometry(0.02, 0.07, 0.02), W.ochre, 2424 + i * 3 + f, {
          at: [hx - 0.03 + f * 0.03, hy + 0.08, z],
        }),
      );
  }
  // Small stones set round its foot.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    parts.push(
      piece(lump(0.17, 2440 + i, 0.4), W.boulder, 2450 + i, {
        scale: [1.2, 0.7, 1],
        at: [Math.cos(a) * 1.15, 0.28, Math.sin(a) * 1.15],
      }),
    );
  }
  return merge(parts);
}

/**
 * A rock face people painted long ago: small figures with their arms up round a fire, a line
 * of beasts, a sun, and off to one side something tall and thin drawn in soot that the
 * figures all face away from. The painted side is +Z.
 */
export function paintedRockGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(lump(1.2, 2501, 0.25), W.boulder, 2502, {
      scale: [1.35, 0.95, 0.75],
      at: [0, 0.95, -0.2],
    }),
    // A flatter slab for the painted face.
    piece(new BoxGeometry(2.2, 1.5, 0.3), W.boulder, 2503, {
      rot: [-0.08, 0, 0],
      at: [0, 0.98, 0.42],
    }),
    piece(lump(0.6, 2504, 0.3), W.mossRock, 2505, { scale: [1.5, 0.4, 1], at: [-0.3, 1.82, -0.1] }),
  ];
  const z = 0.6;
  // The fire and the people round it.
  parts.push(
    stroke(-0.25, 0.55, -0.2, 0.78, z, 0.05, W.ochre, 2510),
    stroke(-0.15, 0.55, -0.2, 0.74, z, 0.05, W.ochre, 2511),
  );
  [-0.62, -0.45, 0.02, 0.2].forEach((fx, i) =>
    parts.push(...figure(fx, 0.5, z, 0.62, W.ochre, 2520 + i * 6)),
  );
  // Beasts in a line above: a back, four legs, a head.
  for (let i = 0; i < 3; i++) {
    const bx = -0.75 + i * 0.42;
    const by = 1.32;
    parts.push(
      stroke(bx, by, bx + 0.24, by + 0.02, z - 0.03, 0.06, W.ochre, 2550 + i * 4),
      stroke(bx + 0.03, by, bx + 0.01, by - 0.14, z - 0.03, 0.025, W.ochre, 2551 + i * 4),
      stroke(bx + 0.21, by, bx + 0.23, by - 0.14, z - 0.03, 0.025, W.ochre, 2552 + i * 4),
      stroke(bx + 0.24, by + 0.02, bx + 0.33, by + 0.1, z - 0.03, 0.04, W.ochre, 2553 + i * 4),
    );
  }
  // A sun in chalk.
  parts.push(
    piece(new CylinderGeometry(0.09, 0.09, 0.02, 7), W.chalk, 2570, {
      rot: [Math.PI / 2, 0, 0],
      at: [0.62, 1.5, z - 0.04],
    }),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(
      stroke(
        0.62 + Math.cos(a) * 0.13,
        1.5 + Math.sin(a) * 0.13,
        0.62 + Math.cos(a) * 0.2,
        1.5 + Math.sin(a) * 0.2,
        z - 0.04,
        0.02,
        W.chalk,
        2571 + i,
      ),
    );
  }
  // The tall thin one, in soot, apart from the rest.
  parts.push(
    stroke(0.82, 0.42, 0.84, 1.22, z + 0.01, 0.05, W.soot, 2580),
    stroke(0.84, 1.0, 0.7, 0.62, z + 0.01, 0.025, W.soot, 2581),
    stroke(0.84, 1.0, 0.96, 0.6, z + 0.01, 0.025, W.soot, 2582),
    piece(new BoxGeometry(0.07, 0.11, 0.02), W.soot, 2583, { at: [0.845, 1.27, z + 0.01] }),
  );
  return merge(parts);
}

/** Radius of a forest pool's water at scale 1 (m). */
export const FOREST_POOL_RADIUS = 2.1;

/** Standing water in the bottom of a hollow: dark, still, ringed with moss and lily pads. */
export function forestPoolGeometry(): BufferGeometry {
  const R = FOREST_POOL_RADIUS;
  const parts: BufferGeometry[] = [
    piece(new CylinderGeometry(R, R * 0.92, 0.08, 14), W.poolDark, 2601, { at: [0, 0.36, 0] }),
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2 * rnd(2602, i, 0);
    const r = 0.22 + 0.2 * rnd(2602, i, 1);
    parts.push(
      piece(lump(r, 2610 + i, 0.4), i % 3 ? W.mossRock : W.boulder, 2620 + i, {
        scale: [1.4, 0.6, 1],
        rot: [0, a, 0],
        at: [Math.cos(a) * (R + 0.05), 0.36, Math.sin(a) * (R + 0.05)],
      }),
    );
  }
  for (let i = 0; i < 7; i++) {
    const a = rnd(2640, i, 0) * Math.PI * 2;
    const d = 0.4 + 1.3 * rnd(2640, i, 1);
    parts.push(
      piece(new CylinderGeometry(0.2 + 0.1 * rnd(2640, i, 2), 0.2, 0.015, 7), W.lily, 2641 + i, {
        at: [Math.cos(a) * d, 0.41, Math.sin(a) * d],
      }),
    );
  }
  parts.push(piece(blob(0.07), W.fungusPale, 2650, { at: [0.6, 0.46, -0.4] }));
  return merge(parts);
}

function tris(v: number[], hex: string, salt: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return painted(g, hex, salt);
}

/** A fern: fronds arching out from one crown, each a long leaf that droops at the tip. */
export function fernGeometry(salt: number): BufferGeometry {
  const dark: number[] = [];
  const pale: number[] = [];
  const FRONDS = 8;
  for (let i = 0; i < FRONDS; i++) {
    const a = (i / FRONDS) * Math.PI * 2 + 0.5 * rnd(salt, i, 0);
    const len = 0.55 + 0.45 * rnd(salt, i, 1);
    const rise = 0.35 + 0.3 * rnd(salt, i, 2);
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const w = 0.11;
    // Two triangles: root to the widest point, widest point to the drooping tip.
    const mx = cx * len * 0.55;
    const mz = cz * len * 0.55;
    const v = i % 3 === 0 ? pale : dark;
    v.push(0, 0.02, 0, mx - cz * w, rise, mz + cx * w, mx + cz * w, rise, mz - cx * w);
    v.push(
      mx - cz * w,
      rise,
      mz + cx * w,
      cx * len,
      rise * 0.55,
      cz * len,
      mx + cz * w,
      rise,
      mz - cx * w,
    );
  }
  return ups(merge([tris(dark, W.fern, salt), tris(pale, W.fernPale, salt + 1)]));
}

/** Mushrooms good to eat: squat, tan, in a cluster. */
export function mushroomGeometry(salt: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const x = 0.3 * (rnd(salt, i, 0) - 0.5);
    const z = 0.3 * (rnd(salt, i, 1) - 0.5);
    const h = 0.08 + 0.07 * rnd(salt, i, 2);
    parts.push(
      piece(new CylinderGeometry(0.025, 0.03, h, 5), W.fungusPale, salt + i, {
        at: [x, 0.06 + h / 2, z],
      }),
      piece(new ConeGeometry(0.075, 0.06, 6), W.fungus, salt + 8 + i, { at: [x, 0.08 + h, z] }),
    );
  }
  return merge(parts);
}

/** Pale caps, not good to eat: tall, thin, bone white, with a dark ring under the cap. */
export function paleCapGeometry(salt: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const x = 0.26 * (rnd(salt, i, 0) - 0.5);
    const z = 0.26 * (rnd(salt, i, 1) - 0.5);
    const h = 0.16 + 0.1 * rnd(salt, i, 2);
    parts.push(
      piece(new CylinderGeometry(0.012, 0.016, h, 4), W.fungusPale, salt + i, {
        at: [x, 0.06 + h / 2, z],
      }),
      piece(new CylinderGeometry(0.02, 0.02, 0.012, 5), W.fungusRed, salt + 4 + i, {
        at: [x, 0.05 + h, z],
      }),
      piece(new ConeGeometry(0.05, 0.085, 6), W.fungusPale, salt + 8 + i, { at: [x, 0.1 + h, z] }),
    );
  }
  return merge(parts);
}

/** A drift of fallen leaves. */
export function leafLitterGeometry(salt: number): BufferGeometry {
  const a: number[] = [];
  const b: number[] = [];
  for (let i = 0; i < 10; i++) {
    const x = 0.9 * (rnd(salt, i, 0) - 0.5);
    const z = 0.9 * (rnd(salt, i, 1) - 0.5);
    const t = rnd(salt, i, 2) * Math.PI * 2;
    const s = 0.06 + 0.05 * rnd(salt, i, 3);
    const cx = Math.cos(t) * s;
    const cz = Math.sin(t) * s;
    const v = i % 3 === 0 ? b : a;
    const y = 0.075 + 0.004 * i;
    v.push(x - cx * 1.6, y, z - cz * 1.6, x - cz, y, z + cx, x + cz, y, z - cx);
    v.push(x + cx * 1.6, y, z + cz * 1.6, x + cz, y, z - cx, x - cz, y, z + cx);
  }
  return ups(merge([tris(a, W.litter, salt), tris(b, F.oakRust, salt + 1)]));
}

/** Size of the painted wall in a cave: width and height of the worked face (m). */
export const CAVE_WALL: readonly [number, number] = [4.2, 2.5];

/**
 * The painted wall of a cave (2026-12-11; user: "cave paintings should be in caves"): a face
 * of rock rubbed smooth and painted from end to end. Hunters and beasts, people round a fire,
 * a sun, rows of hands, and at the far end, apart from everything, something tall and thin in
 * soot. The painted side is +Z; the origin is the middle of the face.
 */
export function caveWallGeometry(): BufferGeometry {
  const [w, h] = CAVE_WALL;
  const parts: BufferGeometry[] = [
    piece(new BoxGeometry(w, h, 0.5), W.caveFace, 2801, { at: [0, 0, -0.2] }),
  ];
  const z = 0.07;
  // A herd along the top, driven from left to right.
  for (let i = 0; i < 6; i++) {
    const bx = -1.85 + i * 0.5 + 0.06 * (i % 2);
    const by = 0.62 + 0.1 * ((i * 3) % 2);
    parts.push(
      stroke(bx, by, bx + 0.3, by + 0.03, z, 0.075, W.ochre, 2810 + i * 5),
      stroke(bx + 0.04, by, bx + 0.01, by - 0.18, z, 0.03, W.ochre, 2811 + i * 5),
      stroke(bx + 0.26, by, bx + 0.29, by - 0.18, z, 0.03, W.ochre, 2812 + i * 5),
      stroke(bx + 0.3, by + 0.03, bx + 0.42, by + 0.13, z, 0.05, W.ochre, 2813 + i * 5),
      // Horns.
      stroke(bx + 0.42, by + 0.13, bx + 0.4, by + 0.25, z, 0.02, W.ochre, 2814 + i * 5),
    );
  }
  // Hunters behind the herd, spears up.
  for (let i = 0; i < 3; i++) {
    const fx = -1.95 + i * 0.26;
    parts.push(...figure(fx, 0.05 + 0.05 * i, z, 0.6, W.ochre, 2850 + i * 7));
    parts.push(stroke(fx + 0.1, 0.2, fx + 0.32, 0.62, z, 0.018, W.soot, 2856 + i * 7));
  }
  // The fire, and the ring of people round it.
  parts.push(
    stroke(-0.1, -0.85, -0.03, -0.5, z, 0.07, W.ochre, 2880),
    stroke(0.1, -0.85, 0.03, -0.55, z, 0.07, W.ochre, 2881),
    stroke(0, -0.85, 0, -0.42, z, 0.05, W.chalk, 2882),
  );
  [-0.75, -0.5, 0.5, 0.75].forEach((fx, i) =>
    parts.push(...figure(fx, -0.95, z, 0.7, W.ochre, 2890 + i * 6)),
  );
  // A sun.
  parts.push(
    piece(new CylinderGeometry(0.13, 0.13, 0.02, 8), W.chalk, 2920, {
      rot: [Math.PI / 2, 0, 0],
      at: [0.75, 0.75, z],
    }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      stroke(
        0.75 + Math.cos(a) * 0.18,
        0.75 + Math.sin(a) * 0.18,
        0.75 + Math.cos(a) * 0.28,
        0.75 + Math.sin(a) * 0.28,
        z,
        0.025,
        W.chalk,
        2921 + i,
      ),
    );
  }
  // Hands along the bottom: palms and three fingers each.
  for (let i = 0; i < 7; i++) {
    const hx = -1.9 + i * 0.36;
    const hy = -1.08 + 0.06 * (i % 3);
    if (Math.abs(hx) < 0.95 && hx > -0.9) continue;
    parts.push(piece(new BoxGeometry(0.1, 0.11, 0.02), W.ochre, 2940 + i, { at: [hx, hy, z] }));
    for (let f = 0; f < 3; f++)
      parts.push(
        piece(new BoxGeometry(0.022, 0.08, 0.02), W.ochre, 2950 + i * 3 + f, {
          at: [hx - 0.034 + f * 0.034, hy + 0.09, z],
        }),
      );
  }
  // The tall thin one: twice the height of anyone else, at the edge, in soot. Nothing near it.
  parts.push(
    stroke(1.72, -1.05, 1.75, 0.5, z + 0.005, 0.07, W.soot, 2980),
    stroke(1.75, 0.2, 1.5, -0.55, z + 0.005, 0.03, W.soot, 2981),
    stroke(1.75, 0.2, 1.97, -0.6, z + 0.005, 0.03, W.soot, 2982),
    piece(new BoxGeometry(0.1, 0.16, 0.02), W.soot, 2983, { at: [1.755, 0.6, z + 0.005] }),
  );
  return merge(parts);
}

/** A hand in ochre on a flake of rock, for the walls of the way in. Faces +Z. */
export function caveMarkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    piece(new BoxGeometry(0.5, 0.5, 0.5), W.boulder, 2990, { at: [0, 0, -0.26] }),
    piece(new BoxGeometry(0.12, 0.13, 0.02), W.ochre, 2991, { at: [0, -0.03, 0] }),
  ];
  for (let f = 0; f < 4; f++)
    parts.push(
      piece(new BoxGeometry(0.024, 0.1, 0.02), W.ochre, 2992 + f, {
        rot: [0, 0, (1.5 - f) * 0.12],
        at: [-0.05 + f * 0.034, 0.085, 0],
      }),
    );
  // Three strokes beside it: a count of something.
  for (let i = 0; i < 3; i++)
    parts.push(stroke(0.14 + i * 0.04, -0.1, 0.14 + i * 0.04, 0.06, 0, 0.018, W.chalk, 2996 + i));
  return merge(parts);
}

/** An old hearth on a cave floor: the ring, black ends, and the bones of what was eaten. */
export function caveHearthGeometry(): BufferGeometry {
  const parts = fireRingParts(0, 0, 3000);
  for (let i = 0; i < 7; i++) {
    const a = rnd(3040, i, 0) * Math.PI * 2;
    const d = 1.0 + 0.9 * rnd(3040, i, 1);
    const len = 0.2 + 0.3 * rnd(3040, i, 2);
    const x = Math.cos(a) * d;
    const zz = Math.sin(a) * d;
    const t = rnd(3040, i, 3) * Math.PI;
    parts.push(
      timber(
        [x - Math.cos(t) * len, 0.31, zz - Math.sin(t) * len],
        [x + Math.cos(t) * len, 0.33, zz + Math.sin(t) * len],
        0.045,
        0.045,
        W.bone,
        3041 + i,
      ),
    );
  }
  // A skull-sized lump, long-jawed.
  parts.push(
    piece(lump(0.14, 3050, 0.3), W.bone, 3051, { scale: [1, 0.8, 1.5], at: [1.2, 0.36, -0.5] }),
  );
  return merge(parts);
}

/** A cache left in a cave: a roll of hide, a few flints, a clay lamp. */
export function caveCacheGeometry(): BufferGeometry {
  return merge([
    piece(new CylinderGeometry(0.16, 0.16, 0.8, 7), W.squirrel, 3061, {
      rot: [0, 0.4, Math.PI / 2],
      at: [0, 0.42, 0],
    }),
    piece(new CylinderGeometry(0.165, 0.165, 0.06, 7), PALETTE.coast.rope, 3062, {
      rot: [0, 0.4, Math.PI / 2],
      at: [0.12, 0.42, -0.05],
    }),
    piece(lump(0.1, 3063, 0.5), W.soot, 3064, { scale: [1.3, 0.5, 0.8], at: [0.45, 0.31, 0.3] }),
    piece(lump(0.08, 3065, 0.5), W.boulder, 3066, { scale: [1.3, 0.5, 0.8], at: [0.3, 0.3, 0.42] }),
    piece(lump(0.07, 3067, 0.5), W.soot, 3068, { scale: [1.3, 0.5, 0.8], at: [0.55, 0.3, 0.5] }),
    // The lamp: a shallow dish of fired clay with a blackened lip.
    piece(new CylinderGeometry(0.13, 0.08, 0.08, 7), W.ochre, 3070, { at: [-0.4, 0.33, 0.35] }),
    piece(new CylinderGeometry(0.1, 0.1, 0.015, 7), W.soot, 3071, { at: [-0.4, 0.375, 0.35] }),
  ]);
}

/** Old bones, scattered: outside a cave mouth, or heaped in its back room. */
export function boneScatterGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 1.6 * (rnd(3080, i, 0) - 0.5);
    const zz = 1.6 * (rnd(3080, i, 1) - 0.5);
    const t = rnd(3080, i, 2) * Math.PI;
    const len = 0.15 + 0.3 * rnd(3080, i, 3);
    parts.push(
      timber(
        [x - Math.cos(t) * len, 0.3, zz - Math.sin(t) * len],
        [x + Math.cos(t) * len, 0.33, zz + Math.sin(t) * len],
        0.04 + 0.02 * rnd(3080, i, 4),
        0.04,
        W.bone,
        3081 + i,
      ),
    );
  }
  // Ribs, still joined.
  for (let i = 0; i < 4; i++)
    parts.push(
      timber(
        [0.2 + i * 0.09, 0.3, -0.3],
        [0.25 + i * 0.09, 0.5, 0],
        0.025,
        0.025,
        W.bone,
        3095 + i,
      ),
    );
  return merge(parts);
}
