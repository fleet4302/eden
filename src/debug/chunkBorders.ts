import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from 'three';
import { PALETTE } from '../data/palette';
import { CHUNK_SIZE } from '../world/coords';
import type { ChunkManager } from '../world/ChunkManager';

const EDGES = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7];

/** Debug wire boxes around every loaded chunk mesh. One draw call; rebuilt twice a second. */
export class ChunkBorders {
  readonly lines: LineSegments<BufferGeometry, LineBasicMaterial>;
  private last = 0;

  constructor(private readonly chunks: ChunkManager) {
    this.lines = new LineSegments(
      new BufferGeometry(),
      new LineBasicMaterial({ color: new Color(PALETTE.world.amber), fog: false }),
    );
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  update(now = performance.now()): void {
    if (!this.lines.visible || now - this.last < 500) return;
    this.last = now;
    const out: number[] = [];
    this.chunks.forEachMesh((m) => {
      const { x, y, z } = m.position;
      for (const e of EDGES)
        out.push(
          x + (e & 1) * CHUNK_SIZE,
          y + ((e >> 1) & 1) * CHUNK_SIZE,
          z + ((e >> 2) & 1) * CHUNK_SIZE,
        );
    });
    this.lines.geometry.dispose();
    this.lines.geometry = new BufferGeometry();
    this.lines.geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  }

  dispose(): void {
    this.lines.geometry.dispose();
    this.lines.material.dispose();
  }
}
