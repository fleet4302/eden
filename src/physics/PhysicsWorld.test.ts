import { describe, expect, it } from 'vitest';
import { BODY_SHAPES, PhysicsWorld, type WaterProbe } from './PhysicsWorld';
import type { ChunkGeometrySource } from './collider';

/** A flat floor at y = 10 in every chunk at cy = 0, as two big triangles. */
const floor: ChunkGeometrySource = {
  chunkTriangles: (_cx, cy) => {
    if (cy !== 0) return null;
    const positions = new Float32Array([
      0, 10, 0, 0, 10, 32, 32, 10, 0, 32, 10, 0, 0, 10, 32, 32, 10, 32,
    ]);
    return (
      floorCache.get('f') ??
      (floorCache.set('f', { positions, vertexCount: 6 }), floorCache.get('f')!)
    );
  },
};
const floorCache = new Map<string, { positions: Float32Array; vertexCount: number }>();
const dry: WaterProbe = (_x, _y, _z, out) => {
  out.level = -Infinity;
  out.flowX = out.flowZ = 0;
};
const pool =
  (level: number, flowX = 0): WaterProbe =>
  (_x, _y, _z, out) => {
    out.level = level;
    out.flowX = flowX;
    out.flowZ = 0;
  };
const run = (w: PhysicsWorld, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) w.step(1 / 60, 60, 0, 60);
};
// Lying down: the log's long (Y) axis turned onto X.
const LYING: [number, number, number, number] = [0, 0, Math.SQRT1_2, Math.SQRT1_2];

describe('PhysicsWorld', () => {
  it('a crate falls onto the terrain and comes to rest on it', async () => {
    const w = await PhysicsWorld.create(floor, dry);
    const b = w.spawn('crate', 16, 14, 16);
    run(w, 4);
    const p = b.body.translation();
    expect(p.y).toBeCloseTo(10 + BODY_SHAPES.crate.half[1], 1);
    expect(Math.hypot(p.x - 16, p.z - 16)).toBeLessThan(0.5);
    expect(b.wet).toBe(0);
    w.dispose();
  });

  it('a log floats at the surface, partly under water', async () => {
    const w = await PhysicsWorld.create({ chunkTriangles: () => null }, pool(20));
    const b = w.spawn('log', 5, 23, 5, LYING);
    run(w, 8);
    const p = b.body.translation();
    expect(Math.abs(p.y - 20)).toBeLessThan(BODY_SHAPES.log.radius);
    expect(b.wet).toBeGreaterThan(0.35);
    expect(b.wet).toBeLessThan(0.85);
    // At rest: it does not bob any more.
    const y0 = b.body.translation().y;
    run(w, 1);
    expect(Math.abs(b.body.translation().y - y0)).toBeLessThan(0.01);
    w.dispose();
  });

  it('a river current carries a floating log downstream', async () => {
    const w = await PhysicsWorld.create({ chunkTriangles: () => null }, pool(20, 1.5));
    const b = w.spawn('log', 5, 20.2, 5, LYING);
    run(w, 6);
    expect(b.body.translation().x - 5).toBeGreaterThan(5);
    expect(b.body.linvel().x).toBeGreaterThan(1.1);
    expect(b.body.linvel().x).toBeLessThan(1.7);
    w.dispose();
  });

  it('the player pushes a crate aside', async () => {
    const w = await PhysicsWorld.create(floor, dry);
    const b = w.spawn('crate', 16, 10.5, 16);
    run(w, 1);
    // Walk through where the crate sits.
    for (let i = 0; i < 120; i++) w.step(1 / 60, 14 + i * 0.03, 10, 16);
    expect(b.body.translation().x).toBeGreaterThan(16.5);
    w.dispose();
  });

  it('saves and restores objects, and keeps to the object limit', async () => {
    const w = await PhysicsWorld.create(floor, dry);
    w.spawn('log', 3, 12, 3, LYING);
    w.spawn('crate', 8, 12, 8);
    const saved = w.save();
    const w2 = await PhysicsWorld.create(floor, dry);
    w2.load(saved);
    expect(w2.bodies.map((b) => b.kind)).toEqual(['log', 'crate']);
    expect(w2.bodies[0]!.body.translation().x).toBeCloseTo(3);
    w2.load([{ kind: 'boat' as never, p: [0, 0, 0], q: [0, 0, 0, 1] }, ...saved]);
    expect(w2.bodies.length).toBe(2);
    for (let i = 0; i < 80; i++) w2.spawn('crate', 16, 30 + i, 16);
    expect(w2.bodies.length).toBe(64);
    w.dispose();
    w2.dispose();
  });
});
