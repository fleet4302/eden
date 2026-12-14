import type { BufferGeometry } from 'three';

/**
 * Collision and aiming for the few props big enough to climb on (coast pass fixes, 2026-12-11;
 * user: jetties with gaps you can fall through, wrecks you can climb on and into). Their own
 * drawn triangles are what you stand on, so a missing plank really is a hole.
 */

/** Triangles of a model cut up until no edge is longer than `maxEdge`, 9 floats each. */
export function subdivide(positions: ArrayLike<number>, maxEdge: number): Float32Array {
  const out: number[] = [];
  const stack: number[] = Array.from(positions);
  const max2 = maxEdge * maxEdge;
  while (stack.length > 0) {
    const t = stack.splice(stack.length - 9, 9);
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const ab = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;
    const bc = (cx - bx) ** 2 + (cy - by) ** 2 + (cz - bz) ** 2;
    const ca = (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2;
    const longest = Math.max(ab, bc, ca);
    if (longest <= max2) {
      out.push(...t);
      continue;
    }
    // Split the longest edge at its middle; winding is kept.
    if (longest === ab) {
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const mz = (az + bz) / 2;
      stack.push(ax, ay, az, mx, my, mz, cx, cy, cz, mx, my, mz, bx, by, bz, cx, cy, cz);
    } else if (longest === bc) {
      const mx = (bx + cx) / 2;
      const my = (by + cy) / 2;
      const mz = (bz + cz) / 2;
      stack.push(ax, ay, az, bx, by, bz, mx, my, mz, ax, ay, az, mx, my, mz, cx, cy, cz);
    } else {
      const mx = (cx + ax) / 2;
      const my = (cy + ay) / 2;
      const mz = (cz + az) / 2;
      stack.push(ax, ay, az, bx, by, bz, mx, my, mz, mx, my, mz, bx, by, bz, cx, cy, cz);
    }
  }
  return new Float32Array(out);
}

export interface SolidModel {
  /** Model-space triangles to stand on and bump into. */
  tris: Float32Array;
  /** Model-space box round all of it, for aiming. */
  min: [number, number, number];
  max: [number, number, number];
}

export function solidModel(geometry: BufferGeometry, maxEdge = 1.4): SolidModel {
  const p = geometry.getAttribute('position');
  const flat = new Float32Array(p.count * 3);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)] as const;
    for (let k = 0; k < 3; k++) {
      flat[i * 3 + k] = v[k]!;
      if (v[k]! < min[k]!) min[k] = v[k]!;
      if (v[k]! > max[k]!) max[k] = v[k]!;
    }
  }
  return { tris: subdivide(flat, maxEdge), min, max };
}

/**
 * Where a ray first enters a box that stands at (px, py, pz), turned `yaw` about the vertical
 * and scaled by `scale`; the box is given in the model's own space. Returns the distance along
 * the ray (0 if it starts inside), or null for a miss. The direction must be unit length.
 */
export function rayModelBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  px: number,
  py: number,
  pz: number,
  yaw: number,
  scale: number,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): number | null {
  // Into model space: undo the move, the turn (three.js turns +Z towards +X) and the scale.
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const rx = ox - px;
  const rz = oz - pz;
  const o = [(rx * c - rz * s) / scale, (oy - py) / scale, (rx * s + rz * c) / scale];
  const d = [dx * c - dz * s, dy, dx * s + dz * c];
  let t0 = 0;
  let t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]!) < 1e-9) {
      if (o[k]! < min[k]! || o[k]! > max[k]!) return null;
      continue;
    }
    let a = (min[k]! - o[k]!) / d[k]!;
    let b = (max[k]! - o[k]!) / d[k]!;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  return t0 * scale;
}

/** A model-space point carried to where the prop stands. */
export function modelToWorld(
  m: readonly [number, number, number],
  px: number,
  py: number,
  pz: number,
  yaw: number,
  scale: number,
): [number, number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [
    px + (m[0] * c + m[2] * s) * scale,
    py + m[1] * scale,
    pz + (-m[0] * s + m[2] * c) * scale,
  ];
}
