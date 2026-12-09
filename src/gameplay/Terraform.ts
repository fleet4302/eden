import type { Vector3 } from 'three';
import { events } from '../core/events';
import { BRUSH, PLAYER } from '../data/player';
import { TERRAIN_NAMES } from '../data/terrain';
import type { Player } from '../entities/Player';
import type { RayHit, TerrainCollider } from '../physics/collider';
import type { BaseWorld, EditStore } from '../world/edits';

/** Space the fill brush always leaves around the player's body (metres). */
const BODY_CLEARANCE = 0.85;

/**
 * Digging and filling (M3). Hold primary to carve a 1.5 m sphere where you look, hold secondary
 * to fill with the selected material. Dug material is counted per type; filling spends it.
 */
export class Terraform {
  /** Units held per terrain material id (1 unit = 1 m³). */
  readonly stock: number[] = TERRAIN_NAMES.map(() => 0);
  /** Material id used for filling; 0 when nothing is held. */
  selected = 0;
  /** What the player is aiming at this step, if in reach. */
  target: RayHit | null = null;

  constructor(
    private readonly edits: EditStore,
    private readonly base: BaseWorld,
    private readonly collider: TerrainCollider,
    private readonly player: Player,
    /** Called with the chunk keys whose meshes need rebuilding. */
    private readonly remesh: (keys: Set<string>) => void,
    /** Called with the centre and radius of every brush stroke that changed the ground. */
    private readonly edited?: (x: number, y: number, z: number, radius: number) => void,
  ) {}

  /** Material ids the player holds at least one unit of. */
  held(): number[] {
    const out: number[] = [];
    for (let m = 1; m < this.stock.length; m++) if (this.stock[m]! > 0) out.push(m);
    return out;
  }

  /** Select the next (dir > 0) or previous held material for filling. */
  cycle(dir: number): void {
    const held = this.held();
    if (held.length === 0) return;
    const i = held.indexOf(this.selected);
    const next = held[(i + (dir > 0 ? 1 : held.length - 1) + held.length) % held.length]!;
    if (next !== this.selected) {
      this.selected = next;
      events.emit('stock:changed', {});
    }
  }

  select(material: number): void {
    if (this.stock[material]! > 0 && material !== this.selected) {
      this.selected = material;
      events.emit('stock:changed', {});
    }
  }

  /** Restore from a save. */
  restore(stock: readonly number[], selected: number): void {
    for (let m = 0; m < this.stock.length; m++)
      this.stock[m] = Math.max(0, Math.floor(stock[m] ?? 0));
    this.selected = this.stock[selected]! > 0 ? selected : (this.held()[0] ?? 0);
    events.emit('stock:changed', {});
  }

  /** One fixed step: aim, then dig or fill if a button is held. */
  fixedUpdate(dt: number, eye: Vector3, dir: Vector3, dig: boolean, fill: boolean): void {
    const hit = this.collider.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, PLAYER.reach);
    this.target = hit;
    if (!hit || dig === fill) return;
    const amount = BRUSH.speed * dt;
    if (dig) {
      // Centre the sphere a little inside the ground so a tap already takes a bite.
      const k = BRUSH.radius * 0.35;
      this.apply(
        this.edits.applyBrush(this.base, {
          mode: 'dig',
          x: hit.x - hit.nx * k,
          y: hit.y - hit.ny * k,
          z: hit.z - hit.nz * k,
          radius: BRUSH.radius,
          amount,
        }),
      );
      return;
    }
    if (this.selected === 0 || this.stock[this.selected]! <= 0) {
      const first = this.held()[0];
      if (first === undefined) return;
      this.selected = first;
    }
    const k = BRUSH.radius * 0.35;
    const player = this.player;
    this.apply(
      this.edits.applyBrush(this.base, {
        mode: 'fill',
        x: hit.x + hit.nx * k,
        y: hit.y + hit.ny * k,
        z: hit.z + hit.nz * k,
        radius: BRUSH.radius,
        amount,
        material: this.selected,
        budget: this.stock[this.selected]!,
        // Nothing is placed against the body. The one exception (user, 2026-12-09): while you are
        // in the air you can fill the ground under your feet, so you can jump and build upward.
        keepClear: (x, y, z) =>
          !player.grounded && !player.swimming && y < player.pos.y - 0.1
            ? -Infinity
            : BODY_CLEARANCE - player.distanceTo(x, y, z),
      }),
    );
  }

  private apply(res: ReturnType<EditStore['applyBrush']>): void {
    let changed = false;
    for (const [m, n] of res.dug) {
      this.stock[m] = (this.stock[m] ?? 0) + n;
      if (this.selected === 0) this.selected = m;
      changed = true;
    }
    if (res.spent > 0) {
      this.stock[this.selected] = Math.max(0, this.stock[this.selected]! - res.spent);
      if (this.stock[this.selected] === 0) this.selected = this.held()[0] ?? 0;
      changed = true;
    }
    if (res.touched.size > 0) {
      this.remesh(res.touched);
      if (this.target) this.edited?.(this.target.x, this.target.y, this.target.z, BRUSH.radius);
    }
    if (changed) events.emit('stock:changed', {});
  }
}
