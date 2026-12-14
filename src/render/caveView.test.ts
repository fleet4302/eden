import { describe, expect, it } from 'vitest';
import { layoutCave } from '../world/caves';
import { caveThings, pickCaveThing, underRock } from './caveView';
import {
  CAVE_WALL,
  caveCacheGeometry,
  caveHearthGeometry,
  caveMarkGeometry,
  caveWallGeometry,
} from './forestModels';

describe('cave contents', () => {
  const site = layoutCave(7, 0, 20, 0, 1, 0, () => 0.4);
  const things = caveThings(site);

  it('a cave has a painted wall, a cache and a hearth to use', () => {
    expect(things.map((t) => t.kind)).toEqual(['wall', 'cache', 'hearth']);
  });

  it('you look at the wall from in front of it, and not through the rock from far off', () => {
    const w = site.wall;
    const eye = [w.x + w.nx * 2.5, w.y, w.z + w.nz * 2.5] as const;
    const hit = pickCaveThing(things, ...eye, -w.nx, 0, -w.nz, 3);
    expect(hit?.kind).toBe('wall');
    // Looking the other way, or from the mouth, finds nothing.
    expect(pickCaveThing(things, ...eye, w.nx, 0, w.nz, 3)).toBeNull();
    expect(pickCaveThing(things, 0, 21.6, 0, 1, 0, 0, 3)).toBeNull();
  });

  it('the cache and hearth are picked by looking down at them from close by', () => {
    for (const kind of ['cache', 'hearth'] as const) {
      const t = things.find((x) => x.kind === kind)!;
      const eye = [t.x + 1, t.y + 1.3, t.z] as const;
      const d = Math.hypot(1, 1.3);
      expect(pickCaveThing(things, ...eye, -1 / d, -1.3 / d, 0, 3)?.kind).toBe(kind);
    }
  });

  it('things under rock carry almost no sky light, and the wall is a wall', () => {
    const g = underRock(caveWallGeometry(), 0.03);
    const c = g.getAttribute('color');
    expect(c.itemSize).toBe(4);
    for (let i = 0; i < c.count; i += 97) expect(c.getW(i)).toBeCloseTo(0.03);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.x - b.min.x).toBeCloseTo(CAVE_WALL[0], 1);
    expect(b.max.y - b.min.y).toBeCloseTo(CAVE_WALL[1], 1);
    // The paint stands proud of the face, on the +Z side.
    expect(b.max.z).toBeGreaterThan(0.05);
    expect(b.max.z).toBeLessThan(0.2);
    for (const small of [caveCacheGeometry(), caveHearthGeometry(), caveMarkGeometry()])
      expect(small.getAttribute('position').count).toBeGreaterThan(30);
  });
});
