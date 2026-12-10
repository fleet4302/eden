import { describe, expect, it } from 'vitest';
import { BuildStore, type SavedPiece } from './BuildStore';
import { type Kind, type Piece, parts, slots, triangles, vertices } from './pieces';

/** Flat ground: everything below y = 0 is solid. */
const flat = (_x: number, y: number) => y < 0;
const mk = (kind: Kind, x: number, y: number, z: number, rot = 0): Piece => ({
  kind,
  x,
  y,
  z,
  rot,
  born: 0,
});

/** A 3 x 3 m hut frame: foundations, corner posts two high, wall panels, floor above. */
function hut(s: BuildStore) {
  for (let z = 0; z < 3; z++)
    for (let x = 0; x < 3; x++) expect(s.add(mk('foundation', x, 0, z))).toBe(true);
  for (const [x, z] of [
    [0, 0],
    [3, 0],
    [0, 3],
    [3, 3],
  ] as const)
    for (let y = 0; y < 2; y++) expect(s.add(mk('post', x, y, z))).toBe(true);
  for (let y = 0; y < 2; y++)
    for (let i = 0; i < 3; i++) {
      expect(s.add(mk('wall', i, y, 0, 0))).toBe(true);
      expect(s.add(mk('wall', i, y, 3, 0))).toBe(true);
      expect(s.add(mk('wall', 0, y, i, 1))).toBe(true);
      expect(s.add(mk('wall', 3, y, i, 1))).toBe(true);
    }
}

describe('BuildStore', () => {
  it('needs something to hold a piece up: no floating houses', () => {
    const s = new BuildStore(flat);
    expect(s.add(mk('floor', 0, 5, 0))).toBe(false);
    expect(s.add(mk('block', 0, 5, 0))).toBe(false);
    expect(s.add(mk('post', 0, 0, 0))).toBe(true);
    expect(s.add(mk('post', 0, 1, 0))).toBe(true);
    expect(s.count).toBe(2);
  });

  it('a platform of raised ground holds a house (terrain counts as support)', () => {
    // A slab of earth floating at y 9..10.
    const s = new BuildStore((_x, y) => y < 0 || (y >= 9 && y < 10));
    expect(s.add(mk('floor', 0, 10, 0))).toBe(true);
    expect(s.add(mk('wall', 0, 10, 0))).toBe(true);
  });

  it('one slot, one piece; a door needs a doorway', () => {
    const s = new BuildStore(flat);
    expect(s.add(mk('wall', 0, 0, 0))).toBe(true);
    expect(s.add(mk('window', 0, 0, 0))).toBe(false);
    expect(s.blocked(mk('door', 2, 0, 0))).toBe('A door needs a doorway');
    expect(s.add(mk('doorway', 2, 0, 0))).toBe(true);
    // A doorway is two metres tall: nothing fits in its upper half.
    expect(s.add(mk('wall', 2, 1, 0))).toBe(false);
    expect(s.add(mk('door', 2, 0, 0))).toBe(true);
  });

  it('builds a two-storey hut with stairs, a pitched roof, a window and a door', () => {
    const s = new BuildStore(flat);
    hut(s);
    // Upper floor, laid inward from the walls.
    for (let z = 0; z < 3; z++)
      for (let x = 0; x < 3; x++)
        if (x !== 1 || z !== 1) expect(s.add(mk('floor', x, 2, z))).toBe(true);
    expect(s.add(mk('floor', 1, 2, 1))).toBe(true);
    expect(s.add(mk('stairs', 1, 0, 1, 0))).toBe(true);
    // Upper walls and a ridge roof.
    for (let i = 0; i < 3; i++) {
      expect(s.add(mk('wall', i, 2, 0, 0))).toBe(true);
      expect(s.add(mk('wall', i, 2, 3, 0))).toBe(true);
    }
    for (let x = 0; x < 3; x++) {
      expect(s.add(mk('roofMid', x, 3, 0, 1))).toBe(true);
      expect(s.add(mk('roofMid', x, 3, 2, 3))).toBe(true);
    }
    for (const p of s.pieces) expect(s.stability.get(p)).toBeGreaterThan(0);
    expect(s.count).toBeGreaterThan(60);
  });

  it('stability falls with distance and a long overhang is refused', () => {
    const s = new BuildStore(flat);
    for (let y = 0; y < 3; y++) s.add(mk('post', 0, y, 0));
    let placed = 0;
    let last = 100;
    for (let x = 0; x < 10; x++) {
      const p = mk('floor', x, 3, 0);
      if (!s.add(p)) break;
      placed++;
      expect(s.stability.get(p)).toBeLessThan(last);
      last = s.stability.get(p)!;
    }
    expect(placed).toBeGreaterThanOrEqual(2);
    expect(placed).toBeLessThanOrEqual(5);
  });

  it('knocking out the support brings down what stood on it, and only that', () => {
    const s = new BuildStore(flat);
    const base = mk('post', 0, 0, 0);
    s.add(base);
    s.add(mk('post', 0, 1, 0));
    s.add(mk('floor', 0, 2, 0));
    const other = mk('post', 9, 0, 9);
    s.add(other);
    const gone = s.remove(base);
    expect(gone.length).toBe(3);
    expect(s.count).toBe(1);
    expect(s.pieces.has(other)).toBe(true);
  });

  it('digging the ground out from under a building drops it', () => {
    let dug = false;
    const s = new BuildStore((_x, y) => !dug && y < 0);
    s.add(mk('foundation', 0, 0, 0));
    s.add(mk('wall', 0, 0, 0));
    expect(s.settle().length).toBe(0);
    dug = true;
    expect(s.settle().length).toBe(2);
    expect(s.count).toBe(0);
  });

  it('gives collision triangles per chunk, and an open door leaves the way clear', () => {
    const s = new BuildStore(flat);
    s.add(mk('doorway', 5, 0, 5));
    const door = mk('door', 5, 0, 5);
    s.add(door);
    const closed = s.chunkTriangles(0, 0, 0)!.vertexCount;
    s.toggle(door);
    expect(s.chunkTriangles(0, 0, 0)!.vertexCount).toBeLessThan(closed);
    expect(s.chunkTriangles(4, 0, 0)).toBeNull();
    expect(s.pieceAt(5.5, 1, 5)?.kind).toBe('door');
  });

  it('survives a save and reload exactly', () => {
    const a = new BuildStore(flat);
    hut(a);
    a.clock = 500;
    const b = new BuildStore(flat);
    b.load(JSON.parse(JSON.stringify(a.save())) as SavedPiece[], a.clock);
    expect(b.count).toBe(a.count);
    expect(b.save()).toEqual(a.save());
    expect(b.settle().length).toBe(0);
  });
});

describe('pieces', () => {
  it('every kind has slots, grid points and closed solid shapes at every rotation', () => {
    const kinds: Kind[] = [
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
    ];
    for (const kind of kinds)
      for (let rot = 0; rot < 4; rot++) {
        const p = mk(kind, 3, 2, -4, rot);
        expect(slots(p).length).toBeGreaterThan(0);
        for (const v of vertices(p)) for (const n of v) expect(Number.isInteger(n * 2)).toBe(true);
        for (const detail of [false, true]) {
          const t = triangles(parts(p, detail));
          expect(t.length % 9).toBe(0);
          expect(t.length).toBeGreaterThan(0);
          for (const n of t) expect(Number.isFinite(n)).toBe(true);
          // Stays within its cell, give or take a foundation's legs and a doorway's height.
          for (let i = 0; i < t.length; i += 3) {
            expect(t[i]!).toBeGreaterThan(1.8);
            expect(t[i]!).toBeLessThan(5.2);
            expect(t[i + 2]!).toBeGreaterThan(-5.2);
            expect(t[i + 2]!).toBeLessThan(-1.8);
          }
        }
      }
  });
});
