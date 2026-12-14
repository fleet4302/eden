import type { Vector3 } from 'three';
import type { BuildStore } from '../building/BuildStore';
import {
  CATALOG,
  type Hand,
  KIND_NAMES,
  type Piece,
  bounds,
  isStation,
  slots,
} from '../building/pieces';
import { TIER_NAMES, buildCost, upgradeCost } from '../data/recipes';
import { itemDef } from '../data/items';
import { facingOf, snap } from '../building/placement';
import { events } from '../core/events';
import type { Player } from '../entities/Player';
import type { TerrainCollider } from '../physics/collider';

/** How far you can reach to build (m). */
export const BUILD_REACH = 5;
/** Seconds between pieces while the button is held. */
const REPEAT = 0.28;

/**
 * Build mode (M7): aim, see the ghost, place; hold to keep placing as you sweep. The wheel picks
 * a group, Variant steps inside it, Turn rotates. The hammer removes what you aim at.
 */
export class Builder {
  active = false;
  group = 0;
  readonly variant: number[] = CATALOG.map(() => 0);
  turns = 0;
  /** How much of the listed wood a build takes (a carpenter wastes less). */
  thrift = 1;
  /** The piece that would be placed now, and why it cannot be (null = it can). */
  ghost: Piece | null = null;
  reason: string | null = null;
  /** With the hammer: the piece aimed at. */
  aimed: Piece | null = null;
  /** With the upgrade hammer: the tier the aimed piece would become ('' if it cannot). */
  upgradeTo = '';
  /** Stability the ghost would have, 0..100. */
  strength = 0;
  private cooldown = 0;
  private lastSlot = '';
  /** Set when a piece was placed, upgraded or removed this frame (the hammer swings). */
  acted = false;
  /** Messages for the HUD (collapses, refusals). */
  note: string | null = null;

  constructor(
    private readonly store: BuildStore,
    private readonly collider: TerrainCollider,
    private readonly player: Player,
  ) {}

  /**
   * Where building materials come from (the pack). Null means building is free, which the
   * tests and the dev mode use.
   */
  wallet: { count(item: string): number; take(item: string, n: number): boolean } | null = null;

  private short(cost: [string, number]): string | null {
    if (!this.wallet || this.wallet.count(cost[0]) >= cost[1]) return null;
    return `Needs ${itemDef(cost[0]).name.toLowerCase()} x${cost[1]}`;
  }

  get kind(): Hand {
    const g = CATALOG[this.group]!;
    return g.kinds[this.variant[this.group]! % g.kinds.length]!;
  }

  /** The piece a wheel group would put in hand. */
  kindOf(group: number): Hand {
    const g = CATALOG[group]!;
    return g.kinds[this.variant[group]! % g.kinds.length]!;
  }

  /** Can the pack pay for this? (Always, when building is free.) */
  private thrifty(cost: [string, number]): [string, number] {
    const wood = cost[0] === 'log' || cost[0] === 'plank' || cost[0] === 'stick';
    return wood && this.thrift < 1
      ? [cost[0], Math.max(1, Math.round(cost[1] * this.thrift))]
      : cost;
  }

  affords(cost: [string, number]): boolean {
    return this.short(cost) === null;
  }

  get label(): string {
    return KIND_NAMES[this.kind];
  }

  toggle(): void {
    this.active = !this.active;
    this.ghost = null;
    this.aimed = null;
    events.emit('build:changed', {});
  }

  select(group: number): void {
    if (group < 0 || group >= CATALOG.length) return;
    this.group = group;
    this.turns = 0;
    events.emit('build:changed', {});
  }

  cycleVariant(dir = 1): void {
    const n = CATALOG[this.group]!.kinds.length;
    this.variant[this.group] = (this.variant[this.group]! + (dir > 0 ? 1 : n - 1)) % n;
    events.emit('build:changed', {});
  }

  rotate(): void {
    this.turns = (this.turns + 1) & 3;
  }

  /** The piece under the crosshair within reach, if any. */
  pieceAhead(eye: Vector3, dir: Vector3, reach: number): Piece | null {
    const hit = this.collider.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, reach);
    if (!hit) return null;
    return this.store.pieceAt(hit.x - hit.nx * 0.03, hit.y - hit.ny * 0.03, hit.z - hit.nz * 0.03);
  }

  /** The door you are looking at, or null. */
  doorAhead(eye: Vector3, dir: Vector3): Piece | null {
    let p = this.pieceAhead(eye, dir, 3);
    // Aiming at the frame works too.
    if (p?.kind === 'doorway') p = this.store.at(`D${p.rot & 1}:${p.x},${p.y},${p.z}`) ?? null;
    return p?.kind === 'door' ? p : null;
  }

  /** Open or close the door you are looking at. Returns true if there was one. */
  useDoor(eye: Vector3, dir: Vector3): boolean {
    const p = this.doorAhead(eye, dir);
    if (!p) return false;
    this.store.toggle(p);
    return true;
  }

  private overlapsPlayer(p: Piece): boolean {
    if (p.kind !== 'block' && p.kind !== 'stairs') return false;
    const b = bounds(p);
    const f = this.player.pos;
    const r = 0.35;
    return (
      f.x + r > b.min[0] &&
      f.x - r < b.max[0] &&
      f.z + r > b.min[2] &&
      f.z - r < b.max[2] &&
      f.y + 1.8 > b.min[1] &&
      f.y < b.max[1]
    );
  }

  /**
   * Once per frame while build mode is on. `held` is the place button, `pressed` its first frame.
   * Returns the pieces that were removed or fell this frame.
   */
  update(dt: number, eye: Vector3, dir: Vector3, held: boolean, pressed: boolean): Piece[] {
    this.cooldown -= dt;
    this.ghost = null;
    this.aimed = null;
    this.reason = null;
    if (!this.active) return [];
    const hit = this.collider.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, BUILD_REACH);
    if (!hit) return [];
    const kind = this.kind;
    if (kind === 'hammer' || kind === 'upgrade') {
      // The surface hit, or a piece just under it (a floor with earth over its edge).
      for (const d of [0.03, 0.2, 0.4]) {
        this.aimed = this.store.pieceAt(hit.x - hit.nx * d, hit.y - hit.ny * d, hit.z - hit.nz * d);
        if (this.aimed) break;
      }
      if (kind === 'upgrade') {
        // Twig to wood to stone, paid for from the pack.
        const p = this.aimed;
        if (!p) return [];
        const next = (p.tier ?? 1) + 1;
        if (isStation(p.kind) || next >= TIER_NAMES.length)
          this.reason = 'Cannot be upgraded further';
        else this.reason = this.short(this.thrifty(upgradeCost(p.kind, next)));
        this.upgradeTo = this.reason ? '' : TIER_NAMES[next]!;
        if (pressed && this.reason) this.note = this.reason;
        if (pressed && !this.reason) {
          const cost = this.thrifty(upgradeCost(p.kind, next));
          this.wallet?.take(cost[0], cost[1]);
          this.acted = true;
          this.store.retier(p, next);
          this.acted = true;
        }
        return [];
      }
      if (!this.aimed || !pressed) return [];
      const gone = this.store.remove(this.aimed);
      this.acted = true;
      this.aimed = null;
      if (gone.length > 1) this.note = `${gone.length - 1} more fell with it`;
      return gone;
    }
    const p = snap(kind, hit, facingOf(dir.x, dir.z), this.turns);
    p.born = this.store.clock;
    this.ghost = p;
    p.tier = isStation(p.kind) ? 1 : 0;
    const cost = this.thrifty(buildCost(p.kind));
    this.reason =
      (this.overlapsPlayer(p) ? 'You are standing there' : this.store.blocked(p)) ??
      this.short(cost);
    this.strength = this.reason ? 0 : this.store.probe(p);
    if (!held) {
      this.lastSlot = '';
      return [];
    }
    const slot = slots(p)[0]!;
    if (this.reason) {
      if (pressed) this.note = this.reason;
      return [];
    }
    if (!pressed && (this.cooldown > 0 || slot === this.lastSlot)) return [];
    if (this.store.add(p)) {
      this.wallet?.take(cost[0], cost[1]);
      this.cooldown = REPEAT;
      this.lastSlot = slot;
      this.ghost = null;
    }
    return [];
  }
}
