import { type Kind, type Piece, isCell, isFloor, isRoof, isWall } from './pieces';

export interface AimHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

/**
 * Where a piece of this kind goes when you aim at a point (M7). Everything snaps to the 1 m grid:
 * posts to grid corners, walls and beams to the nearest grid line, floors to the level under
 * your aim, blocks, stairs and roofs to the cell in front of the surface. `facing` is the quarter
 * turn the player looks along (0 = +X, 1 = +Z, 2 = -X, 3 = -Z); `turns` is how often they have
 * pressed Turn.
 */
export function snap(kind: Kind, hit: AimHit, facing: number, turns: number): Piece {
  // A point just outside the surface that was hit.
  const px = hit.x + hit.nx * 0.02;
  const py = hit.y + hit.ny * 0.02;
  const pz = hit.z + hit.nz * 0.02;
  const piece = (x: number, y: number, z: number, rot: number): Piece => ({
    kind,
    x,
    y,
    z,
    rot,
    born: 0,
  });
  if (kind === 'post') return piece(Math.round(px), Math.floor(py + 0.3), Math.round(pz), 0);
  if (isWall(kind) || kind === 'beam') {
    const fx = Math.abs(px - Math.round(px));
    const fz = Math.abs(pz - Math.round(pz));
    // The nearer grid line wins; Turn swaps to the other one.
    const alongX = fz <= fx !== ((turns & 1) === 1);
    const y = kind === 'beam' ? Math.round(py) : Math.floor(py + 0.3);
    return alongX
      ? piece(Math.floor(px), y, Math.round(pz), 0)
      : piece(Math.round(px), y, Math.floor(pz), 1);
  }
  if (isFloor(kind)) {
    // On ground or a floor: the level at or just above it. Against a wall: the nearest level.
    // (Never below the ground it is laid on: a buried floor cannot be seen or reached.)
    const y = hit.ny > 0.5 ? Math.ceil(py - 0.08) : Math.round(py);
    const rot = kind === 'trifloor' || kind === 'trifoundation' ? (facing + turns) & 3 : 0;
    return piece(Math.floor(px), y, Math.floor(pz), rot);
  }
  if (isCell(kind)) {
    const y = isRoof(kind) ? Math.floor(py * 2 + 0.2) / 2 : Math.floor(py + 0.2);
    return piece(Math.floor(px), y, Math.floor(pz), kind === 'block' ? 0 : (facing + turns) & 3);
  }
  return piece(Math.floor(px), Math.floor(py), Math.floor(pz), 0);
}

/** The quarter turn nearest a look direction. */
export function facingOf(dx: number, dz: number): number {
  return Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 0 : 2) : dz >= 0 ? 1 : 3;
}
