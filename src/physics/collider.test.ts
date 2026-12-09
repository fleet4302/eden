import { describe, expect, it } from 'vitest';
import { Player, type MoveIntent } from '../entities/Player';
import { PLAYER } from '../data/player';
import { TerrainCollider, type ChunkGeometrySource } from './collider';
import { TriGrid } from './triGrid';

/** Axis-aligned quad as two triangles (corner + two edge vectors). */
function quad(out: number[], o: number[], u: number[], v: number[]): void {
  const a = o;
  const b = [o[0]! + u[0]!, o[1]! + u[1]!, o[2]! + u[2]!];
  const c = [b[0]! + v[0]!, b[1]! + v[1]!, b[2]! + v[2]!];
  const d = [o[0]! + v[0]!, o[1]! + v[1]!, o[2]! + v[2]!];
  out.push(...a, ...b, ...c, ...a, ...c, ...d);
}

/**
 * Test world, tiled over every chunk in a 3×3 column area at cy = 0 (so borders are crossed):
 * floor at y = 10 for local x < 20, a 0.4 m step up for x ≥ 20, and (in chunk 0,0 only) a 3 m
 * wall at x = 28.
 */
function makeWorld(): ChunkGeometrySource {
  const chunks = new Map<string, { positions: Float32Array; vertexCount: number }>();
  for (let cx = -1; cx <= 1; cx++)
    for (let cz = -1; cz <= 1; cz++) {
      const t: number[] = [];
      // Fine floor tiles (2 m) like real terrain triangles.
      for (let z = 0; z < 32; z += 2)
        for (let x = 0; x < 32; x += 2) {
          const y = x >= 20 ? 10.4 : 10;
          quad(t, [x, y, z], [0, 0, 2], [2, 0, 0]);
        }
      for (let z = 0; z < 32; z += 2) quad(t, [20, 10, z], [0, 0.4, 0], [0, 0, 2]);
      if (cx === 0 && cz === 0)
        for (let z = 0; z < 32; z += 2)
          for (let y = 10.4; y < 13.4; y += 1) quad(t, [28, y, z], [0, 1, 0], [0, 0, 2]);
      const positions = new Float32Array(t);
      chunks.set(`${cx},${cz}`, { positions, vertexCount: t.length / 3 });
    }
  return {
    chunkTriangles: (cx, cy, cz) => (cy === 0 ? (chunks.get(`${cx},${cz}`) ?? null) : null),
  };
}

const idle: MoveIntent = {
  forward: 0,
  right: 0,
  jump: false,
  jumpPressed: false,
  descend: false,
  sprint: false,
};

function run(p: Player, w: TerrainCollider, seconds: number, intent: MoveIntent = idle): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) p.fixedUpdate(1 / 60, intent, w, true);
}

describe('TriGrid', () => {
  it('reports each nearby triangle once and none far away', () => {
    const src = makeWorld().chunkTriangles(1, 0, 1)!;
    const g = new TriGrid(src.positions, src.vertexCount);
    const seen = new Set<number>();
    g.query(5, 9, 5, 6, 11, 6, (o) => {
      expect(seen.has(o)).toBe(false);
      seen.add(o);
    });
    expect(seen.size).toBeGreaterThan(0);
    expect(seen.size).toBeLessThan(g.triCount / 4);
    let n = 0;
    g.query(5, 20, 5, 6, 22, 6, () => n++);
    expect(n).toBe(0);
  });
});

describe('TerrainCollider', () => {
  const w = new TerrainCollider(makeWorld());

  it('raycasts down onto the floor with an upward normal', () => {
    const hit = w.raycast(5.3, 15, 7.1, 0, -1, 0, 20)!;
    expect(hit.y).toBeCloseTo(10);
    expect(hit.ny).toBeCloseTo(1);
    expect(hit.t).toBeCloseTo(5);
    expect(w.raycast(5.3, 15, 7.1, 0, -1, 0, 3)).toBeNull();
    expect(w.raycast(5.3, 15, 7.1, 0, 1, 0, 30)).toBeNull();
  });

  it('raycasts across a chunk border', () => {
    const hit = w.raycast(30, 11.5, 40, -0.6, -0.8, 0, 6)!;
    expect(hit).not.toBeNull();
    expect(hit.y).toBeCloseTo(10.4, 1);
  });

  it('pushes a capsule out of a wall', () => {
    const p: [number, number, number] = [27.9, 12, 16];
    const c = w.resolveCapsule(p, 1, 0.35);
    expect(c.hit).toBe(true);
    expect(p[0]).toBeCloseTo(28 - 0.35, 3);
  });
});

describe('Player', () => {
  const w = new TerrainCollider(makeWorld());

  it('falls, lands and stands still on the floor', () => {
    const p = new Player();
    p.setPose(5, 14, 16);
    run(p, w, 2);
    expect(p.grounded).toBe(true);
    expect(p.pos.y).toBeCloseTo(10, 3);
    expect(p.pos.x).toBeCloseTo(5, 3);
  });

  it('does not move while the terrain under it is not loaded', () => {
    const p = new Player();
    p.setPose(5, 14, 16);
    for (let i = 0; i < 60; i++) p.fixedUpdate(1 / 60, idle, w, false);
    expect(p.pos.y).toBe(14);
  });

  it('walks at walk speed, faster when sprinting', () => {
    const p = new Player();
    p.setPose(4, 10, 16, -90); // facing +x
    run(p, w, 0.5);
    const x0 = p.pos.x;
    run(p, w, 1, { ...idle, forward: 1 });
    const walked = p.pos.x - x0;
    expect(walked).toBeGreaterThan(PLAYER.walkSpeed * 0.85);
    expect(walked).toBeLessThan(PLAYER.walkSpeed * 1.02);
    const q = new Player();
    q.setPose(4, 10, 16, -90);
    run(q, w, 0.5);
    run(q, w, 1, { ...idle, forward: 1, sprint: true });
    expect(q.pos.x - x0).toBeGreaterThan(walked * 1.4);
  });

  it('steps up a 0.4 m ledge without jumping and is stopped by a wall', () => {
    const p = new Player();
    p.setPose(16, 10, 16, -90);
    run(p, w, 0.3);
    run(p, w, 5, { ...idle, forward: 1 });
    expect(p.pos.y).toBeCloseTo(10.4, 2);
    expect(p.grounded).toBe(true);
    expect(p.pos.x).toBeGreaterThan(27);
    expect(p.pos.x).toBeLessThan(28 - PLAYER.radius + 0.02);
  });

  it('jumps about a metre and lands again', () => {
    const p = new Player();
    p.setPose(5, 10, 16);
    run(p, w, 0.3);
    p.fixedUpdate(1 / 60, { ...idle, jump: true, jumpPressed: true }, w, true);
    let top = 0;
    for (let i = 0; i < 90; i++) {
      p.fixedUpdate(1 / 60, idle, w, true);
      top = Math.max(top, p.pos.y - 10);
    }
    expect(top).toBeGreaterThan(0.9);
    expect(top).toBeLessThan(1.5);
    expect(p.grounded).toBe(true);
    expect(p.pos.y).toBeCloseTo(10, 3);
  });

  it('never falls through while sprinting across chunk borders', () => {
    const p = new Player();
    p.setPose(-28, 10.4, -28, -135); // toward +x +z, diagonally over two borders
    run(p, w, 0.3);
    let minY = Infinity;
    for (let i = 0; i < 60 * 9; i++) {
      p.fixedUpdate(1 / 60, { ...idle, forward: 1, sprint: true }, w, true);
      minY = Math.min(minY, p.pos.y);
    }
    expect(minY).toBeGreaterThan(9.99);
    expect(p.pos.x).toBeGreaterThan(10);
    expect(p.pos.z).toBeGreaterThan(10);
  });

  it('survives a terminal-velocity fall onto thin ground', () => {
    const p = new Player();
    p.setPose(5, 10 + 170, 16);
    run(p, w, 12);
    expect(p.pos.y).toBeCloseTo(10, 2);
  });

  it('floats with its eyes just above the water, dives and surfaces', () => {
    const deep = new TerrainCollider({ chunkTriangles: () => null });
    const p = new Player();
    p.setPose(0, -6, 0);
    run(p, deep, 6);
    expect(p.swimming).toBe(true);
    expect(p.pos.y).toBeCloseTo(PLAYER.floatFeetY, 1);
    expect(p.pos.y + PLAYER.eyeHeight).toBeGreaterThan(0);
    run(p, deep, 2, { ...idle, descend: true });
    expect(p.pos.y).toBeLessThan(-4);
    run(p, deep, 4, { ...idle, jump: true });
    expect(p.pos.y).toBeGreaterThan(-2);
  });
});
