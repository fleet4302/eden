import { CHUNK_SIZE } from '../world/coords';
import {
  FOUNDATION_REACH,
  KINDS,
  type Kind,
  type Piece,
  bounds,
  centreY,
  isFloor,
  isLine,
  parts,
  slots,
  triangles,
  vertices,
  vkey,
} from './pieces';

/** Stability lost per link (Rust-style: 100 on the ground, less the further out you build). */
export const SUPPORT = {
  /** Resting on the piece below. */
  below: 4,
  /** A panel lying on a beam at its own level. */
  onBeam: 6,
  /** Reaching out sideways from a neighbour. */
  side: 22,
  /** Hanging from the piece above. */
  hang: 34,
} as const;

/** A piece in a save: [kind index, x, y, z, rot, born, open]. */
export type SavedPiece = [number, number, number, number, number, number, number, number?];

const C = CHUNK_SIZE;
const ckey = (cx: number, cy: number, cz: number) => `${cx},${cy},${cz}`;

/**
 * Every placed building piece (M7): which grid slots are taken, what holds what up, and the
 * collision triangles per chunk. `solid(x, y, z)` says whether a point is inside the ground, so
 * terrain (dug, filled or bulged out) counts as support and a house with nothing under it falls.
 */
export class BuildStore {
  readonly pieces = new Set<Piece>();
  private readonly bySlot = new Map<string, Piece>();
  private readonly byVertex = new Map<string, Set<Piece>>();
  private readonly byChunk = new Map<string, Set<Piece>>();
  private readonly collision = new Map<string, { positions: Float32Array; vertexCount: number }>();
  readonly stability = new Map<Piece, number>();
  /** Chunks whose drawn mesh is out of date (the renderer empties this). */
  readonly dirty = new Set<string>();
  /** Seconds of play: pieces remember when they were placed and weather from then on. */
  clock = 0;

  constructor(private readonly solid: (x: number, y: number, z: number) => boolean) {}

  get count(): number {
    return this.pieces.size;
  }

  at(slot: string): Piece | undefined {
    return this.bySlot.get(slot);
  }

  private chunksOf(p: Piece): string[] {
    const b = bounds(p);
    const out: string[] = [];
    for (let cz = Math.floor(b.min[2] / C); cz <= Math.floor(b.max[2] / C); cz++)
      for (let cy = Math.floor(b.min[1] / C); cy <= Math.floor(b.max[1] / C); cy++)
        for (let cx = Math.floor(b.min[0] / C); cx <= Math.floor(b.max[0] / C); cx++)
          out.push(ckey(cx, cy, cz));
    return out;
  }

  /** Does this piece stand on the ground by itself? */
  grounded(p: Piece): boolean {
    const vs = vertices(p);
    let lo = Infinity;
    for (const v of vs) lo = Math.min(lo, v[1]);
    const reach = p.kind === 'foundation' || p.kind === 'trifoundation' ? FOUNDATION_REACH : 0.3;
    for (const v of vs) {
      if (v[1] !== lo) continue;
      for (let d = 0.25; d <= reach + 1e-6; d += 0.5)
        if (this.solid(v[0], v[1] - d, v[2])) return true;
    }
    return false;
  }

  private neighbours(p: Piece): Map<Piece, number> {
    const shared = new Map<Piece, number>();
    for (const v of vertices(p))
      for (const q of this.byVertex.get(vkey(v)) ?? [])
        if (q !== p) shared.set(q, (shared.get(q) ?? 0) + 1);
    // Panels must share an edge; a post or beam holds on by one end.
    for (const [q, n] of shared) if (n < 2 && !isLine(p.kind) && !isLine(q.kind)) shared.delete(q);
    return shared;
  }

  /** Stability lost when `by` holds `p` up. */
  private static cost(p: Piece, by: Piece): number {
    const dy = centreY(by) - centreY(p);
    if (dy < -0.2) return SUPPORT.below;
    if (dy > 0.2) return SUPPORT.hang;
    if (by.kind === 'beam' && (isFloor(p.kind) || p.kind === 'beam')) return SUPPORT.onBeam;
    return SUPPORT.side;
  }

  /** How stable a piece would be here (0 = it would fall). Does not add it. */
  probe(p: Piece): number {
    if (this.grounded(p)) return 100;
    let best = 0;
    for (const q of this.neighbours(p).keys())
      best = Math.max(best, (this.stability.get(q) ?? 0) - BuildStore.cost(p, q));
    return Math.max(0, best);
  }

  /** Why a piece cannot go here, or null if it can. */
  blocked(p: Piece): string | null {
    for (const s of slots(p)) if (this.bySlot.has(s)) return 'Something is already there';
    if (p.kind === 'door') {
      const frame = this.bySlot.get(`W${p.rot & 1}:${p.x},${p.y},${p.z}`);
      if (frame?.kind !== 'doorway') return 'A door needs a doorway';
    }
    if (this.probe(p) <= 0) return 'Nothing to hold it up';
    return null;
  }

  private index(p: Piece): void {
    this.pieces.add(p);
    for (const s of slots(p)) this.bySlot.set(s, p);
    for (const v of vertices(p)) {
      const k = vkey(v);
      let set = this.byVertex.get(k);
      if (!set) this.byVertex.set(k, (set = new Set()));
      set.add(p);
    }
    for (const k of this.chunksOf(p)) {
      let set = this.byChunk.get(k);
      if (!set) this.byChunk.set(k, (set = new Set()));
      set.add(p);
      this.touch(k);
    }
  }

  private unindex(p: Piece): void {
    this.pieces.delete(p);
    this.stability.delete(p);
    for (const s of slots(p)) if (this.bySlot.get(s) === p) this.bySlot.delete(s);
    for (const v of vertices(p)) this.byVertex.get(vkey(v))?.delete(p);
    for (const k of this.chunksOf(p)) {
      this.byChunk.get(k)?.delete(p);
      this.touch(k);
    }
  }

  private touch(chunk: string): void {
    this.dirty.add(chunk);
    this.collision.delete(chunk);
  }

  /** Place a piece. Returns false (and changes nothing) if it cannot go there. */
  add(p: Piece): boolean {
    if (this.blocked(p)) return false;
    this.index(p);
    this.stability.set(p, this.probe(p));
    return true;
  }

  /** Remove a piece; whatever it was holding up falls too. Returns everything removed. */
  remove(p: Piece): Piece[] {
    if (!this.pieces.has(p)) return [];
    this.unindex(p);
    return [p, ...this.settle()];
  }

  /**
   * Work out every piece's stability afresh and drop the ones nothing holds up. Call after the
   * ground changes near a building. Returns the pieces that fell.
   */
  settle(): Piece[] {
    const stab = this.stability;
    stab.clear();
    // Strongest first: start from everything on the ground and spread outward.
    let frontier: Piece[] = [];
    for (const p of this.pieces)
      if (this.grounded(p)) {
        stab.set(p, 100);
        frontier.push(p);
      }
    while (frontier.length > 0) {
      const next: Piece[] = [];
      for (const q of frontier) {
        const sq = stab.get(q)!;
        for (const p of this.neighbours(q).keys()) {
          const s = sq - BuildStore.cost(p, q);
          if (s > (stab.get(p) ?? 0)) {
            stab.set(p, s);
            next.push(p);
          }
        }
      }
      frontier = next;
    }
    const fell: Piece[] = [];
    for (const p of [...this.pieces]) if ((stab.get(p) ?? 0) <= 0) fell.push(p);
    for (const p of fell) this.unindex(p);
    // A door goes with its doorway.
    for (const p of [...this.pieces])
      if (
        p.kind === 'door' &&
        this.bySlot.get(`W${p.rot & 1}:${p.x},${p.y},${p.z}`)?.kind !== 'doorway'
      ) {
        this.unindex(p);
        fell.push(p);
      }
    return fell;
  }

  /** Change what a piece is made of. */
  retier(p: Piece, tier: number): void {
    p.tier = tier;
    for (const k of this.chunksOf(p)) this.touch(k);
  }

  /** Is a piece of this kind within `r` metres of a point? (Stations.) */
  hasNear(kind: Kind, x: number, y: number, z: number, r: number): boolean {
    for (const p of this.pieces)
      if (p.kind === kind && Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y, p.z + 0.5 - z) <= r)
        return true;
    return false;
  }

  /** Open or close a door. */
  toggle(p: Piece): void {
    if (p.kind !== 'door') return;
    p.open = !p.open;
    for (const k of this.chunksOf(p)) this.touch(k);
  }

  /** The piece whose shape contains this point (give a point just inside the surface hit). */
  pieceAt(x: number, y: number, z: number): Piece | null {
    const set = this.byChunk.get(ckey(Math.floor(x / C), Math.floor(y / C), Math.floor(z / C)));
    if (!set) return null;
    let best: Piece | null = null;
    let bestVol = Infinity;
    for (const p of set) {
      const b = bounds(p);
      const e = 0.03;
      if (x < b.min[0] - e || x > b.max[0] + e || y < b.min[1] - e || y > b.max[1] + e) continue;
      if (z < b.min[2] - e || z > b.max[2] + e) continue;
      const vol = (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);
      if (vol < bestVol) {
        best = p;
        bestVol = vol;
      }
    }
    return best;
  }

  piecesIn(chunk: string): ReadonlySet<Piece> | undefined {
    return this.byChunk.get(chunk);
  }

  /** Is there any building near this point? (Cheap test before re-settling after a dig.) */
  near(x: number, y: number, z: number, r: number): boolean {
    for (let cz = Math.floor((z - r) / C); cz <= Math.floor((z + r) / C); cz++)
      for (let cy = Math.floor((y - r) / C); cy <= Math.floor((y + r) / C); cy++)
        for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++)
          if ((this.byChunk.get(ckey(cx, cy, cz))?.size ?? 0) > 0) return true;
    return false;
  }

  /** Collision triangles of one chunk, chunk-local (the player and rays collide with these). */
  chunkTriangles(
    cx: number,
    cy: number,
    cz: number,
  ): { positions: Float32Array; vertexCount: number } | null {
    const k = ckey(cx, cy, cz);
    const set = this.byChunk.get(k);
    if (!set || set.size === 0) return null;
    let c = this.collision.get(k);
    if (!c) {
      const t: number[] = [];
      for (const p of set) triangles(parts(p, false), t);
      const positions = new Float32Array(t.length);
      for (let i = 0; i < t.length; i += 3) {
        positions[i] = t[i]! - cx * C;
        positions[i + 1] = t[i + 1]! - cy * C;
        positions[i + 2] = t[i + 2]! - cz * C;
      }
      c = { positions, vertexCount: t.length / 3 };
      this.collision.set(k, c);
    }
    return c.vertexCount > 0 ? c : null;
  }

  save(): SavedPiece[] {
    return [...this.pieces].map((p) => [
      KINDS.indexOf(p.kind),
      p.x,
      p.y,
      p.z,
      p.rot,
      Math.round(p.born),
      p.open ? 1 : 0,
      p.tier ?? 1,
    ]);
  }

  /** Restore from a save. Pieces are trusted to stand (the ground may not be loaded yet). */
  load(saved: readonly SavedPiece[], clock: number): void {
    this.clock = clock;
    for (const s of saved) {
      const kind: Kind | undefined = KINDS[s[0]];
      if (!kind || !s.slice(1, 6).every(Number.isFinite)) continue;
      const p: Piece = {
        kind,
        x: s[1],
        y: s[2],
        z: s[3],
        rot: s[4],
        born: s[5],
        open: s[6] === 1,
        // Pieces from before tiers existed were plain wood.
        tier: typeof s[7] === 'number' ? s[7] : 1,
      };
      if (slots(p).some((k) => this.bySlot.has(k))) continue;
      this.index(p);
      this.stability.set(p, 100);
    }
  }
}
