import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/hash';
import { PALETTE } from '../data/palette';
import { painted } from '../world/structures/placeholders';

/**
 * What the sea leaves on a shore and what people left there (coast pass, 2026-12-11): wrecked
 * boats, rotted jetties, flotsam, black skerry rock, tide pools, kelp, pebbles and dune grass.
 * All original, built in code, origin at ground level unless noted.
 */
const C = PALETTE.coast;
const F = PALETTE.flora;

export interface Place {
  at?: [number, number, number];
  scale?: [number, number, number];
  /** Euler turn in radians, applied x then y then z, before the move. */
  rot?: [number, number, number];
}

export function piece(
  geo: BufferGeometry,
  hex: string,
  salt: number,
  p: Place = {},
): BufferGeometry {
  if (p.scale) geo.scale(...p.scale);
  if (p.rot) {
    if (p.rot[0]) geo.rotateX(p.rot[0]);
    if (p.rot[1]) geo.rotateY(p.rot[1]);
    if (p.rot[2]) geo.rotateZ(p.rot[2]);
  }
  if (p.at) geo.translate(...p.at);
  return painted(geo, hex, salt);
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return g;
}

export const rnd = (salt: number, i: number, k: number) => hash32(salt, i, k) / 4294967296;

/** A jagged lump: an icosahedron with every corner pushed in or out, the same way each time. */
export function lump(r: number, salt: number, rough: number): BufferGeometry {
  const g = new IcosahedronGeometry(r, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = hash32(
      Math.round(p.getX(i) * 10),
      Math.round(p.getY(i) * 10),
      Math.round(p.getZ(i) * 10),
      salt,
    );
    const s = 1 - rough / 2 + rough * (k / 4294967296);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  return g;
}

/** A timber from a to b: a box `w` wide and `h` deep whose long axis runs between the points. */
export function timber(
  a: [number, number, number],
  b: [number, number, number],
  w: number,
  h: number,
  hex: string,
  salt: number,
): BufferGeometry {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const g = new BoxGeometry(w, h, len);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return painted(g, hex, salt);
}

/** The lines of a hull: how long, how many ribs, how wide and how deep. */
interface Hull {
  length: number;
  stations: number;
  beam: number;
  depth: number;
}
const BOAT: Hull = { length: 6.2, stations: 9, beam: 1.1, depth: 0.95 };
const SHIP: Hull = { length: 17, stations: 15, beam: 2.9, depth: 3.4 };

/**
 * A point on a hull: station `i` along it, `u` from the keel (0) round the turn of the bilge to
 * the gunwale (1), on side -1 or +1.
 */
function hullPoint(H: Hull, i: number, u: number, side: number): [number, number, number] {
  const t = i / (H.stations - 1);
  const z = (t - 0.5) * H.length;
  // Fullest a little aft of the middle, pinched to the stem and less so to the stern.
  const beam = H.beam * Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * Math.pow(t, 0.85))), 0.8);
  const depth = H.depth * (1 + 0.3 * (2 * t - 1) * (2 * t - 1));
  const pts: [number, number][] = [
    [0, 0.1],
    [0.62 * beam, 0.21 * H.depth],
    [0.96 * beam, 0.52 * depth],
    [beam, depth],
  ];
  const f = Math.min(2.999, u * 3);
  const k = Math.floor(f);
  const [x0, y0] = pts[k]!;
  const [x1, y1] = pts[k + 1]!;
  return [side * (x0 + (x1 - x0) * (f - k)), y0 + (y1 - y0) * (f - k), z];
}

/**
 * A small boat thrown up and left: keel, ribs and most of the planking on the side that lies
 * on the sand; the side open to the weather is down to broken ribs and the bottom strakes.
 * Heeled over, half sunk, the stump of its mast fallen across it. About 6 m long.
 */
export function wreckGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const H = BOAT;
  const N = H.stations;
  const half = H.length / 2;
  parts.push(timber([0, 0.06, -half], [0, 0.06, half], 0.16, 0.2, C.wreck, 801));
  // Stem, raked forward and standing proud; a stubbier sternpost.
  parts.push(
    timber([0, 0.05, half - 0.1], [0, 1.85, half + 0.55], 0.15, 0.17, C.wreck, 802),
    timber([0, 0.05, -half + 0.1], [0, 1.3, -half - 0.2], 0.15, 0.17, C.wreck, 803),
  );
  for (let i = 0; i < N; i++)
    for (let side = -1; side <= 1; side += 2) {
      // Ribs on the weather side have mostly rotted off above the bilge.
      const whole = side < 0 || rnd(804, i, 0) > 0.7;
      const top = whole ? 1 : 0.3 + 0.3 * rnd(804, i, 1);
      const STEPS = 4;
      for (let k = 0; k < STEPS; k++) {
        const u0 = (k / STEPS) * top;
        const u1 = ((k + 1) / STEPS) * top;
        parts.push(
          timber(
            hullPoint(H, i, u0, side),
            hullPoint(H, i, u1, side),
            0.1,
            0.1,
            C.wreckPale,
            810 + i,
          ),
        );
      }
    }
  // Planking: strake by strake between the ribs. Nearly all of it on the sand side, only the
  // bottom on the other; boards are missing here and there on both.
  const STRAKES = 7;
  for (let side = -1; side <= 1; side += 2)
    for (let st = 0; st < STRAKES; st++) {
      const u = 0.16 + (st / (STRAKES - 1)) * 0.82;
      if (side > 0 && st > 1) continue;
      for (let i = 0; i < N - 1; i++) {
        const gone = rnd(805 + st, i, side + 1);
        if (gone < (side < 0 ? 0.16 + 0.05 * st : 0.35)) continue;
        const hex = gone > 0.8 ? C.wreck : gone > 0.5 ? C.tar : C.wreckPale;
        const a = hullPoint(H, i, u, side);
        const b = hullPoint(H, i + 1, u, side);
        // Sit the board just outside the ribs.
        a[0] += side * 0.06;
        b[0] += side * 0.06;
        parts.push(timber(a, b, 0.045, 0.27, hex, 830 + st * 10 + i));
      }
    }
  // Two thwarts still span her, and the mast lies where it fell with a wrap of rope on it.
  for (const i of [3, 5]) {
    const a = hullPoint(H, i, 0.72, -1);
    const b = hullPoint(H, i, 0.72, 1);
    b[0] *= 0.55;
    b[1] -= 0.25;
    parts.push(timber(a, b, 0.26, 0.05, C.wreck, 890 + i));
  }
  parts.push(
    timber([-1.5, 0.75, 0.9], [2.4, 0.35, 0.2], 0.13, 0.13, C.wreckPale, 895),
    piece(new TorusGeometry(0.14, 0.045, 4, 7), C.rope, 896, {
      rot: [0, Math.PI / 2 + 0.18, 0],
      at: [0.9, 0.52, 0.46],
    }),
  );
  const g = merge(parts);
  // Heeled onto her planked side and settled into the sand.
  g.rotateZ(0.3);
  g.translate(0, -0.12, 0);
  return g;
}

/** How far the hulk is settled into the bed, and how far she lists (rad). */
const HULK_SUNK = 0.6;
const HULK_LIST = 0.1;
/** Stations of the breach in her side: the way in. */
const BREACH: readonly [number, number] = [6, 9];

function hulkPose(p: [number, number, number]): [number, number, number] {
  const c = Math.cos(HULK_LIST);
  const s = Math.sin(HULK_LIST);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c - HULK_SUNK, p[2]];
}

/**
 * Where the cargo sits in the hulk's hold, in the model's own space (origin at the bed under
 * her middle). The hold is searched by looking at this from close by, so you have to go in.
 */
export const HULK_CARGO: readonly [number, number, number] = hulkPose([-0.5, 1.6, -3.4]);

/**
 * A ship driven ashore long ago (coast pass, user: "bigger wrecks with a hold to search"):
 * 17 m of hull standing nearly upright in the shallows, planked on both sides but holed, her
 * after half still decked (dry underneath), her fore half open to the sky, a stump of mast, and
 * a breach in one side you can walk in through. What is left of her cargo is under the deck.
 */
export function hulkGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const H = SHIP;
  const N = H.stations;
  const half = H.length / 2;
  parts.push(timber([0, 0.1, -half], [0, 0.1, half], 0.34, 0.4, C.wreck, 1401));
  parts.push(
    timber([0, 0.1, half - 0.2], [0, 5.4, half + 1.5], 0.3, 0.34, C.wreck, 1402),
    timber([0, 0.1, -half + 0.2], [0, 4.6, -half - 0.5], 0.3, 0.34, C.wreck, 1403),
    // What is left of the rudder.
    timber([0, 0.3, -half - 0.35], [0, 2.6, -half - 0.75], 0.1, 0.8, C.tar, 1404),
  );
  const breached = (i: number) => i >= BREACH[0] && i <= BREACH[1];
  for (let i = 0; i < N; i++)
    for (let side = -1; side <= 1; side += 2) {
      // Ribs are gone through the breach, and broken short here and there forward.
      const open = side > 0 && breached(i) && i !== BREACH[0] && i !== BREACH[1];
      const top = open ? 0.12 : i > 9 && rnd(1405, i, side + 1) < 0.35 ? 0.6 : 1;
      const STEPS = 5;
      for (let k = 0; k < STEPS; k++) {
        const u0 = (k / STEPS) * top;
        const u1 = ((k + 1) / STEPS) * top;
        parts.push(
          timber(
            hullPoint(H, i, u0, side),
            hullPoint(H, i, u1, side),
            0.2,
            0.2,
            C.wreckPale,
            1410 + i,
          ),
        );
      }
    }
  const STRAKES = 12;
  for (let side = -1; side <= 1; side += 2)
    for (let st = 0; st < STRAKES; st++) {
      const u = 0.1 + (st / (STRAKES - 1)) * 0.9;
      for (let i = 0; i < N - 1; i++) {
        // The breach: everything above the bottom two strakes, three bays long.
        if (side > 0 && i >= BREACH[0] && i < BREACH[1] && st >= 2 && st <= 9) continue;
        const gone = rnd(1420 + st, i, side + 1);
        // Topsides forward have weathered away most; below the waterline she is nearly whole.
        const rot = (i > 9 ? 0.2 : 0.06) + (st > 8 ? 0.16 : 0);
        if (gone < rot) continue;
        const hex = gone > 0.8 ? C.wreckPale : gone > 0.45 ? C.tar : C.wreck;
        const a = hullPoint(H, i, u, side);
        const b = hullPoint(H, i + 1, u, side);
        a[0] += side * 0.12;
        b[0] += side * 0.12;
        parts.push(timber(a, b, 0.07, 0.36, hex, 1440 + st * 16 + i));
      }
    }
  // The sole of the hold: boards you can walk on, from just abaft the stem to the stern.
  for (let i = 1; i < N - 2; i++) {
    const a = hullPoint(H, i, 0.34, -1);
    const b = hullPoint(H, i, 0.34, 1);
    const a2 = hullPoint(H, i + 1, 0.34, -1);
    const b2 = hullPoint(H, i + 1, 0.34, 1);
    const y = 1.0;
    const BOARDS = 5;
    for (let k = 0; k < BOARDS; k++) {
      if (rnd(1470, i, k) < 0.1) continue;
      const f = (k + 0.5) / BOARDS;
      parts.push(
        timber(
          [a[0] + (b[0] - a[0]) * f, y, a[2]],
          [a2[0] + (b2[0] - a2[0]) * f, y, a2[2]],
          Math.abs(b[0] - a[0]) / BOARDS - 0.04,
          0.07,
          k % 2 ? C.wreck : C.tar,
          1480 + i * 5 + k,
        ),
      );
    }
  }
  // Deck beams the whole length; deck planks only aft of the breach, with a few gone.
  const DECK = 0.86;
  for (let i = 1; i < N - 1; i++) {
    const a = hullPoint(H, i, DECK, -1);
    const b = hullPoint(H, i, DECK, 1);
    if (i > 10 && rnd(1500, i, 0) < 0.4) continue;
    parts.push(timber(a, b, 0.2, 0.22, C.wreck, 1501 + i));
  }
  for (let i = 0; i < BREACH[0]; i++) {
    const a = hullPoint(H, i, DECK, -1);
    const b = hullPoint(H, i, DECK, 1);
    const a2 = hullPoint(H, i + 1, DECK, -1);
    const b2 = hullPoint(H, i + 1, DECK, 1);
    const BOARDS = 7;
    for (let k = 0; k < BOARDS; k++) {
      // A hatch amidships in the third bay, and the odd sprung plank.
      if (i === 3 && k >= 2 && k <= 4) continue;
      if (rnd(1520, i, k) < 0.08) continue;
      const f = (k + 0.5) / BOARDS;
      parts.push(
        timber(
          [a[0] + (b[0] - a[0]) * f, a[1] + 0.14, a[2]],
          [a2[0] + (b2[0] - a2[0]) * f, a2[1] + 0.14, a2[2]],
          Math.abs(b[0] - a[0]) / BOARDS - 0.03,
          0.08,
          k % 3 ? C.wreckPale : C.wreck,
          1530 + i * 7 + k,
        ),
      );
    }
  }
  // The mast: a stump through the deck beams forward of the breach, a yard fallen across her.
  const mz = hullPoint(H, 10, 0, 1)[2];
  parts.push(
    timber([0, 0.3, mz], [0.5, 8.2, mz + 0.5], 0.36, 0.36, C.wreckPale, 1560),
    timber([-3.4, 3.4, mz + 1.4], [2.9, 5.0, mz + 3.2], 0.2, 0.2, C.wreckPale, 1561),
    piece(new TorusGeometry(0.3, 0.07, 4, 8), C.rope, 1562, {
      rot: [Math.PI / 2, 0, 0.1],
      at: [0.3, 5.2, mz + 0.3],
    }),
  );
  // Cargo under the deck: two crates, a barrel, a coil of rope.
  const [cx, cy, cz] = [-0.5, 1.05, -3.4];
  parts.push(
    piece(new BoxGeometry(0.9, 0.7, 0.8), C.wreckPale, 1570, {
      rot: [0, 0.3, 0],
      at: [cx, cy + 0.35, cz],
    }),
    piece(new BoxGeometry(0.7, 0.55, 0.7), C.wreck, 1571, {
      rot: [0, -0.4, 0],
      at: [cx + 0.1, cy + 0.98, cz + 0.05],
    }),
    piece(new CylinderGeometry(0.32, 0.32, 0.9, 9), C.wreck, 1572, {
      at: [cx + 1.1, cy + 0.45, cz - 0.3],
    }),
    piece(new CylinderGeometry(0.335, 0.335, 0.07, 9), C.rust, 1573, {
      at: [cx + 1.1, cy + 0.7, cz - 0.3],
    }),
    piece(new TorusGeometry(0.3, 0.06, 5, 10), C.rope, 1574, {
      rot: [Math.PI / 2, 0, 0],
      at: [cx - 0.9, cy + 0.08, cz + 0.5],
    }),
  );
  const g = merge(parts);
  g.rotateZ(HULK_LIST);
  g.translate(0, -HULK_SUNK, 0);
  return g;
}

/** Deck height of a jetty above sea level (m). The prop is placed at sea level, not the ground. */
export const JETTY_DECK = 1.25;
export const JETTY_LENGTH = 14;

/**
 * A rotted jetty running out along +Z from the top of the beach: paired posts, cross-beams, and
 * a deck with most of its planks gone. The far third is only leaning posts. Posts run well
 * below the origin so they reach the sea bed as it falls away.
 */
export function jettyGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const BAYS = 7;
  const bay = JETTY_LENGTH / BAYS;
  for (let i = 0; i <= BAYS; i++) {
    const z = i * bay;
    const far = i / BAYS;
    for (let side = -1; side <= 1; side += 2) {
      const r0 = rnd(860, i, side + 1);
      // Out at the end some posts are gone and the rest lean.
      if (far > 0.6 && r0 < 0.3) continue;
      const lean = (far > 0.55 ? 0.22 : 0.06) * (rnd(860, i, side + 4) - 0.5) * 2;
      const top = JETTY_DECK + (far > 0.6 ? -0.5 + 0.9 * r0 : 0.35 + 0.3 * r0);
      const bottom = -1.2 - 4.2 * far;
      const len = top - bottom;
      parts.push(
        piece(new CylinderGeometry(0.1, 0.13, len, 6), C.wreck, 861 + i * 2 + side, {
          rot: [lean * 0.6, 0, lean],
          at: [side * 0.85, bottom + len / 2, z],
        }),
      );
      // Weed and barnacle line where the tide reaches.
      parts.push(
        piece(new CylinderGeometry(0.135, 0.15, 0.7, 6), C.weed, 880 + i * 2 + side, {
          at: [side * 0.85, 0.15, z],
        }),
      );
    }
    if (far <= 0.62)
      parts.push(
        piece(new BoxGeometry(2.0, 0.12, 0.14), C.wreck, 900 + i, {
          at: [0, JETTY_DECK - 0.13, z],
        }),
      );
  }
  // Stringers along both sides as far as the deck goes.
  const deckEnd = 0.62 * JETTY_LENGTH;
  for (let side = -1; side <= 1; side += 2)
    parts.push(
      piece(new BoxGeometry(0.12, 0.14, deckEnd), C.wreck, 910 + side, {
        at: [side * 0.7, JETTY_DECK - 0.02, deckEnd / 2],
      }),
    );
  // Deck planks: more missing the further out, a few hanging by one end.
  const PLANK = 0.34;
  const n = Math.floor(deckEnd / PLANK);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * PLANK;
    const out = z / deckEnd;
    const r0 = rnd(920, i, 0);
    if (r0 < 0.18 + 0.5 * out) continue;
    const hanging = r0 > 0.93;
    parts.push(
      piece(new BoxGeometry(1.7, 0.05, PLANK - 0.05), i % 3 ? C.wreckPale : C.wreck, 930 + i, {
        rot: [0, (rnd(920, i, 1) - 0.5) * 0.08, hanging ? -0.9 : 0],
        at: [hanging ? 0.45 : 0, JETTY_DECK + 0.07 - (hanging ? 0.6 : 0), z],
      }),
    );
  }
  // A mooring post at the landward end with a loop of rope still on it.
  parts.push(
    piece(new CylinderGeometry(0.11, 0.13, 1.1, 6), C.wreck, 990, {
      at: [-0.85, JETTY_DECK + 0.75, 0],
    }),
    piece(new TorusGeometry(0.17, 0.035, 4, 8), C.rope, 991, {
      rot: [Math.PI / 2, 0, 0],
      at: [-0.85, JETTY_DECK + 0.85, 0],
    }),
  );
  return merge(parts);
}

/** Washed up: a stove-in crate, a barrel on its side, a coil of rope and two net floats. */
export function flotsamGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  // Crate, canted into the sand, with darker corner battens and one side gone.
  const crate: Place = { rot: [0.22, 0.5, -0.16], at: [-0.35, 0.26, 0.1] };
  parts.push(piece(new BoxGeometry(0.72, 0.56, 0.6), C.wreckPale, 1001, crate));
  for (const [x, z] of [
    [-0.36, -0.3],
    [0.36, -0.3],
    [-0.36, 0.3],
    [0.36, 0.3],
  ] as const) {
    const g = new BoxGeometry(0.07, 0.6, 0.07);
    g.translate(x, 0, z);
    parts.push(piece(g, C.tar, 1002, crate));
  }
  // Barrel on its side with two hoops.
  const barrel: Place = { rot: [0, 0.9, Math.PI / 2 - 0.12], at: [0.62, 0.27, -0.42] };
  parts.push(piece(new CylinderGeometry(0.27, 0.27, 0.78, 9), C.wreck, 1010, barrel));
  for (const y of [-0.24, 0.24]) {
    const g = new CylinderGeometry(0.285, 0.285, 0.06, 9);
    g.translate(0, y, 0);
    parts.push(piece(g, C.rust, 1011, barrel));
  }
  // Rope, coiled and half buried.
  parts.push(
    piece(new TorusGeometry(0.26, 0.055, 5, 10), C.rope, 1020, {
      rot: [Math.PI / 2 - 0.12, 0, 0],
      at: [0.25, 0.07, 0.62],
    }),
    piece(new TorusGeometry(0.19, 0.05, 5, 9), C.rope, 1021, {
      rot: [Math.PI / 2 - 0.2, 0, 0.1],
      at: [0.27, 0.13, 0.6],
    }),
  );
  // Net floats.
  parts.push(
    piece(new IcosahedronGeometry(0.13, 0), C.float, 1030, { at: [-0.7, 0.1, 0.72] }),
    piece(new IcosahedronGeometry(0.11, 0), C.floatPale, 1031, { at: [-0.42, 0.08, 0.86] }),
  );
  return merge(parts);
}

/** Black skerry rock: three wet, jagged teeth with a crust of barnacles at the foot. */
export function blackRockGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const teeth: [number, number, number, number, number][] = [
    // x, z, radius, height stretch, lean
    [0, 0, 1.0, 1.7, 0.1],
    [0.95, 0.35, 0.72, 1.25, -0.22],
    [-0.75, -0.55, 0.62, 1.0, 0.28],
    [0.2, -1.0, 0.45, 0.7, 0],
  ];
  teeth.forEach(([x, z, r, tall, lean], i) => {
    parts.push(
      piece(lump(r, 1100 + i, 0.5), i === 1 ? C.wetRockPale : C.wetRock, 1110 + i, {
        scale: [1, tall, 0.85],
        rot: [0, i * 1.3, lean],
        at: [x, r * tall * 0.42, z],
      }),
    );
  });
  for (let i = 0; i < 9; i++) {
    const a = rnd(1120, i, 0) * Math.PI * 2;
    const d = 0.75 + 0.5 * rnd(1120, i, 1);
    parts.push(
      piece(new ConeGeometry(0.05 + 0.04 * rnd(1120, i, 2), 0.07, 5), C.barnacle, 1130 + i, {
        at: [Math.cos(a) * d, 0.3 + 0.25 * rnd(1120, i, 3), Math.sin(a) * d],
      }),
    );
  }
  return merge(parts);
}

/**
 * A tide pool: a ring of dark stones round a skin of still water, with weed, a starfish and a
 * few small fish caught until the next tide (the fish are drawn by render/poolFish.ts).
 */
export function tidePoolGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const R = 1.05;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.25 * rnd(1200, i, 0);
    const r = 0.13 + 0.12 * rnd(1200, i, 1);
    parts.push(
      piece(
        lump(r, 1210 + i, 0.45),
        i % 3 === 0 ? C.pebble : i % 3 === 1 ? C.wetRockPale : C.wetRock,
        1220 + i,
        {
          scale: [1.4, 0.55, 1],
          rot: [0, a, 0],
          at: [Math.cos(a) * R, 0.29, Math.sin(a) * R],
        },
      ),
    );
  }
  // The water, and a paler shelf of sand showing through it at one side.
  parts.push(
    piece(new CylinderGeometry(R, R * 0.9, 0.06, 12), C.pool, 1230, { at: [0, 0.3, 0] }),
    piece(new CylinderGeometry(0.42, 0.42, 0.01, 7), C.poolShallow, 1231, {
      scale: [1.3, 1, 0.8],
      at: [-0.35, 0.334, 0.25],
    }),
  );
  // One frond of weed and a starfish.
  parts.push(
    piece(new CylinderGeometry(0.04, 0.09, 0.5, 4), C.weed, 1241, {
      scale: [1, 1, 0.2],
      rot: [Math.PI / 2, 0.7, 0],
      at: [0.55, 0.342, -0.3],
    }),
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(
      piece(new ConeGeometry(0.04, 0.15, 4), C.float, 1250, {
        scale: [1, 1, 0.4],
        rot: [Math.PI / 2, a, 0],
        at: [-0.3 + Math.sin(a) * 0.07, 0.345, -0.45 + Math.cos(a) * 0.07],
      }),
    );
  }
  return merge(parts);
}

/** Height of a tide pool's water above the prop's origin, and how far out fish may swim. */
export const POOL_WATER = 0.342;
export const POOL_SWIM = 0.7;

/** One small pool fish, nose along +Z, lying flat. */
export function poolFishGeometry(): BufferGeometry {
  return merge([
    piece(new ConeGeometry(0.04, 0.2, 4), C.poolFish, 1261, {
      scale: [0.45, 1, 1],
      rot: [Math.PI / 2, 0, 0],
    }),
    piece(new ConeGeometry(0.035, 0.07, 3), C.poolFish, 1262, {
      scale: [0.4, 1, 1],
      rot: [-Math.PI / 2, 0, 0],
      at: [0, 0, -0.12],
    }),
  ]);
}

export function ups(g: BufferGeometry): BufferGeometry {
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** A heap of kelp thrown up by the last tide: broad ribbons combed one way, and bladders. */
export function kelpGeometry(salt: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    // The backwash lays every ribbon roughly the same way.
    const a = 0.5 + (rnd(salt, i, 0) - 0.5) * 1.1;
    const len = 0.35 + 0.4 * rnd(salt, i, 1);
    parts.push(
      piece(new CylinderGeometry(0.05, 0.11, len, 4), i % 3 === 0 ? F.kelp : C.weed, salt + i, {
        scale: [1, 1, 0.16],
        rot: [Math.PI / 2, a, 0],
        at: [0.34 * (rnd(salt, i, 2) - 0.5), 0.09 + 0.012 * i, 0.3 * (rnd(salt, i, 3) - 0.5)],
      }),
    );
  }
  for (let i = 0; i < 3; i++)
    parts.push(
      piece(new IcosahedronGeometry(0.045, 0), C.weedPale, salt + 20 + i, {
        at: [0.36 * (rnd(salt, i, 5) - 0.5), 0.12, 0.36 * (rnd(salt, i, 6) - 0.5)],
      }),
    );
  return ups(merge(parts));
}

/** A scatter of sea-worn pebbles. */
export function pebbleGeometry(salt: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const r = 0.05 + 0.08 * rnd(salt, i, 0);
    parts.push(
      piece(
        new IcosahedronGeometry(r, 0),
        i % 3 === 0 ? C.pebblePale : i % 3 === 1 ? C.pebble : C.wetRock,
        salt + i,
        {
          scale: [1.3, 0.6, 1],
          rot: [0, rnd(salt, i, 1) * 6.28, 0],
          at: [0.7 * (rnd(salt, i, 2) - 0.5), 0.07 + r * 0.3, 0.7 * (rnd(salt, i, 3) - 0.5)],
        },
      ),
    );
  }
  return merge(parts);
}

/** Dune grass: a tall, pale, wind-combed tussock. */
export function marramGeometry(salt: number): BufferGeometry {
  const v: number[] = [];
  const BLADES = 11;
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + rnd(salt, b, 0) * 0.7;
    const w = 0.025 + 0.02 * rnd(salt, b, 1);
    const h = 0.55 + 0.6 * rnd(salt, b, 2);
    const out = 0.04 + 0.12 * rnd(salt, b, 3);
    // Every blade is combed the same way by the wind off the sea.
    const lx = Math.cos(a) * 0.12 + 0.28;
    const lz = Math.sin(a) * 0.12;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    v.push(
      cx * out - cz * w,
      0,
      cz * out + cx * w,
      cx * out + cz * w,
      0,
      cz * out - cx * w,
      cx * out + lx,
      h,
      cz * out + lz,
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  return ups(painted(g, C.marram, salt));
}
