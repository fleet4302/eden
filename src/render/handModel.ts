import { BoxGeometry, type BufferGeometry, CylinderGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted } from '../world/structures/placeholders';

/**
 * The player's hands (feel pass B, second cut: fingers, a thumb, a wrapped wrist, a coat sleeve).
 * Built at real size in metres. `side` is 1 for the right hand, -1 for the left (mirrored in X).
 */
let SKIN = '#c59877';
let SKIN_DARK = '#b08463';
const KNUCKLE = '#d0a684';
const WRAP = '#8b8372';
let SLEEVE = '#3f3a34';
let CUFF = '#2a2622';

const shade = (hex: string, k: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

/** The hands take the character's skin, the sleeves the colour of what they wear on top. */
export function setHandColours(skin: string, sleeve: string): void {
  SKIN = skin;
  SKIN_DARK = shade(skin, 0.88);
  SLEEVE = sleeve;
  CUFF = shade(sleeve, 0.68);
}

type P3 = [number, number, number];
function box(size: P3, at: P3, hex: string, salt: number, rot: P3 = [0, 0, 0]): BufferGeometry {
  const g = new BoxGeometry(...size);
  if (rot[0]) g.rotateX(rot[0]);
  if (rot[1]) g.rotateY(rot[1]);
  if (rot[2]) g.rotateZ(rot[2]);
  g.translate(...at);
  return painted(g, hex, salt);
}
function finish(parts: BufferGeometry[], side: 1 | -1): BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (side === -1) {
    // Mirror, then flip the winding so the faces still point outward.
    g.scale(-1, 1, 1);
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i += 3)
      for (const a of [p, c]) {
        const x = a.getX(i + 1);
        const y = a.getY(i + 1);
        const z = a.getZ(i + 1);
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
        a.setXYZ(i + 2, x, y, z);
      }
    g.computeVertexNormals();
  }
  g.computeBoundingBox();
  return g;
}

/**
 * A fist closed round a haft that runs along Y through the origin. The back of the hand is on
 * the outside (+X for the right hand), the fingers wrap across the front and the thumb lies
 * over them.
 */
export function fistGeometry(side: 1 | -1): BufferGeometry {
  const parts: BufferGeometry[] = [
    box([0.03, 0.09, 0.082], [0.038, 0, 0.006], SKIN, 1),
    box([0.052, 0.086, 0.024], [0.002, 0, 0.036], SKIN_DARK, 2),
    box([0.058, 0.05, 0.052], [0.03, -0.012, 0.074], SKIN, 3),
    // Cloth wound round the palm and wrist.
    box([0.036, 0.03, 0.09], [0.039, -0.02, 0.012], WRAP, 4),
    box([0.066, 0.036, 0.03], [0.03, -0.012, 0.094], WRAP, 5),
  ];
  for (let i = 0; i < 4; i++) {
    const y = 0.034 - i * 0.0225;
    const k = i === 3 ? 0.86 : 1;
    // Across the front of the haft, then back along its far side.
    parts.push(box([0.062 * k, 0.02, 0.023], [0.006, y, -0.033], i % 2 ? SKIN : SKIN_DARK, 10 + i));
    parts.push(box([0.023, 0.02, 0.042 * k], [-0.034, y, -0.012], SKIN, 20 + i));
    parts.push(box([0.02, 0.019, 0.02], [0.044, y, -0.04], KNUCKLE, 30 + i));
  }
  // Thumb: its ball at the back, then lying over the first finger.
  parts.push(box([0.034, 0.034, 0.034], [0.006, 0.05, 0.03], SKIN, 40));
  parts.push(box([0.056, 0.023, 0.026], [-0.02, 0.054, 0.006], SKIN_DARK, 41, [0, -0.45, 0]));
  return finish(parts, side);
}

/**
 * An open hand, palm down, fingers pointing forward (-Z), a little curled; the wrist is toward
 * +Z. For bare hands.
 */
export function openHandGeometry(side: 1 | -1): BufferGeometry {
  const parts: BufferGeometry[] = [
    box([0.086, 0.028, 0.09], [0, 0, 0], SKIN, 1),
    box([0.09, 0.012, 0.05], [0, 0.016, 0.01], WRAP, 2),
    box([0.062, 0.034, 0.05], [0, -0.002, 0.068], SKIN, 3),
    box([0.07, 0.04, 0.03], [0, -0.002, 0.09], WRAP, 4),
  ];
  for (let i = 0; i < 4; i++) {
    const x = 0.032 - i * 0.0215;
    const len = [0.044, 0.05, 0.046, 0.036][i]!;
    parts.push(
      box(
        [0.019, 0.021, len],
        [x, -0.002, -0.045 - len / 2],
        i % 2 ? SKIN : SKIN_DARK,
        10 + i,
        [0.18, 0, 0],
      ),
    );
    parts.push(
      box(
        [0.018, 0.019, len * 0.8],
        [x, -0.016, -0.05 - len - len * 0.36],
        SKIN,
        20 + i,
        [0.55, 0, 0],
      ),
    );
    parts.push(box([0.02, 0.012, 0.02], [x, 0.014, -0.046], KNUCKLE, 30 + i));
  }
  // The thumb sticks out on the inside.
  parts.push(box([0.026, 0.026, 0.05], [-0.052, -0.004, 0.0], SKIN, 40, [0, 0.55, 0]));
  parts.push(box([0.022, 0.022, 0.04], [-0.072, -0.008, -0.034], SKIN_DARK, 41, [0.2, 0.3, 0]));
  return finish(parts, side);
}

/** Direction the forearm runs from the wrist, for a hand held up in front (back and down). */
export const FOREARM_DIR: Readonly<P3> = [0.2, -0.5, 0.84];

/** A coat sleeve from the wrist (origin) back along FOREARM_DIR, with a turned cuff and folds. */
export function forearmGeometry(side: 1 | -1): BufferGeometry {
  const dir = new Vector3(...FOREARM_DIR).normalize();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
  const seg = (r0: number, r1: number, from: number, to: number, hex: string, salt: number) => {
    const g = new CylinderGeometry(r1, r0, to - from, 8);
    g.translate(0, (from + to) / 2, 0);
    g.applyQuaternion(q);
    return painted(g, hex, salt);
  };
  return finish(
    [
      seg(0.04, 0.046, 0.0, 0.05, CUFF, 1),
      seg(0.05, 0.05, 0.05, 0.09, SLEEVE, 2),
      seg(0.046, 0.058, 0.09, 0.3, SLEEVE, 3),
      seg(0.062, 0.06, 0.3, 0.34, CUFF, 4),
      seg(0.06, 0.078, 0.34, 0.7, SLEEVE, 5),
    ],
    side,
  );
}
