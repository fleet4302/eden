import { describe, expect, it } from 'vitest';
import { facingOf, snap } from './placement';

const ground = (x: number, y: number, z: number) => ({ x, y, z, nx: 0, ny: 1, nz: 0 });

describe('snap', () => {
  it('posts go to grid corners, standing on the ground', () => {
    expect(snap('post', ground(4.4, 10.1, 7.6), 0, 0)).toMatchObject({ x: 4, y: 10, z: 8 });
  });

  it('walls take the nearest grid line and Turn swaps it', () => {
    const a = snap('wall', ground(4.5, 10, 7.1), 0, 0);
    expect(a).toMatchObject({ x: 4, y: 10, z: 7, rot: 0 });
    const b = snap('wall', ground(4.5, 10, 7.1), 0, 1);
    expect(b.rot).toBe(1);
    expect(snap('wall', ground(4.1, 10, 7.5), 0, 0)).toMatchObject({ x: 4, z: 7, rot: 1 });
  });

  it('aiming at the top of a wall stacks the next one on it', () => {
    // The top edge of a wall at y 10..11, seen from the side.
    const p = snap('wall', { x: 4.5, y: 10.9, z: 7.06, nx: 0, ny: 0, nz: 1 }, 0, 0);
    expect(p).toMatchObject({ x: 4, y: 11, z: 7, rot: 0 });
  });

  it('floors lie on the level under your aim; blocks fill the cell in front', () => {
    expect(snap('floor', ground(4.5, 10, 7.5), 0, 0)).toMatchObject({ x: 4, y: 10, z: 7 });
    expect(snap('block', ground(4.5, 10, 7.5), 0, 0)).toMatchObject({ x: 4, y: 10, z: 7 });
    // Against the side of a block at x 4..5: the next cell over.
    expect(snap('block', { x: 5, y: 10.5, z: 7.5, nx: 1, ny: 0, nz: 0 }, 0, 0)).toMatchObject({
      x: 5,
      y: 10,
      z: 7,
    });
  });

  it('stairs and roofs rise the way you face; Turn spins them', () => {
    expect(snap('stairs', ground(4.5, 10, 7.5), facingOf(0.1, 0.9), 0).rot).toBe(1);
    expect(snap('roofMid', ground(4.5, 10, 7.5), 1, 2).rot).toBe(3);
    expect(snap('roofLow', ground(4.5, 10.5, 7.5), 0, 0).y).toBe(10.5);
  });
});
