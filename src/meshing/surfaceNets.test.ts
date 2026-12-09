import { describe, expect, it } from 'vitest';
import { createNetsScratch, surfaceNets } from './surfaceNets';

const N = 24;
const R = 7.3;
const C = 11.4;

function sphereField(): Float32Array {
  const f = new Float32Array(N * N * N);
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) f[x + N * (y + N * z)] = Math.hypot(x - C, y - C, z - C) - R; // negative inside
  return f;
}

function vertexPos(s: ReturnType<typeof createNetsScratch>, v: number): [number, number, number] {
  const cn = N - 1;
  const ci = s.vertCell[v]!;
  return [
    (ci % cn) + s.verts[v * 3]!,
    (Math.floor(ci / cn) % cn) + s.verts[v * 3 + 1]!,
    Math.floor(ci / (cn * cn)) + s.verts[v * 3 + 2]!,
  ];
}

describe('surfaceNets', () => {
  const s = createNetsScratch(N);
  surfaceNets(sphereField(), N, s);

  it('puts vertices on the surface', () => {
    expect(s.vertCount).toBeGreaterThan(200);
    for (let v = 0; v < s.vertCount; v++) {
      const [x, y, z] = vertexPos(s, v);
      expect(Math.abs(Math.hypot(x - C, y - C, z - C) - R)).toBeLessThan(0.35);
    }
  });

  it('is watertight: every edge is shared by exactly two quads', () => {
    const edges = new Map<number, number>();
    for (let q = 0; q < s.quadCount; q++) {
      for (let k = 0; k < 4; k++) {
        const a = s.quads[q * 4 + k]!;
        const b = s.quads[q * 4 + ((k + 1) % 4)]!;
        expect(a).toBeGreaterThanOrEqual(0);
        const key = Math.min(a, b) * 100000 + Math.max(a, b);
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    for (const count of edges.values()) expect(count).toBe(2);
  });

  it('winds quads so normals point out of the solid', () => {
    for (let q = 0; q < s.quadCount; q++) {
      const a = vertexPos(s, s.quads[q * 4]!);
      const b = vertexPos(s, s.quads[q * 4 + 1]!);
      const c = vertexPos(s, s.quads[q * 4 + 2]!);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const radial = [a[0] - C, a[1] - C, a[2] - C];
      expect(n[0]! * radial[0]! + n[1]! * radial[1]! + n[2]! * radial[2]!).toBeGreaterThan(0);
    }
  });

  it('emits nothing for a field with no crossing', () => {
    const s2 = createNetsScratch(8);
    surfaceNets(new Float32Array(512).fill(3), 8, s2);
    expect(s2.quadCount).toBe(0);
    expect(s2.vertCount).toBe(0);
  });
});
