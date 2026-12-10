import type { Vector3 } from 'three';
import { events } from '../core/events';
import { DIG_TOOLS, digSpeed, toolById, type DigTool } from '../data/tools';
import { TERRAIN_NAMES } from '../data/terrain';
import type { Player } from '../entities/Player';
import type { RayHit, TerrainCollider } from '../physics/collider';
import type { BaseWorld, EditStore } from '../world/edits';

/** Space the fill brush always leaves around the player's body (metres). */
const BODY_CLEARANCE = 0.85;

/**
 * Digging and filling (M3). Hold primary to carve where you look, hold secondary to fill with the
 * selected material. Dug material is counted per type; filling spends it. How wide, how fast and
 * what you can break depends on the tool in hand (`data/tools.ts`): bare hands scrape a small hole.
 */
export class Terraform {
  /** Units held per terrain material id (1 unit = 1 m³). */
  readonly stock: number[] = TERRAIN_NAMES.map(() => 0);
  /** Material id used for filling; 0 when nothing is held. */
  selected = 0;
  /** What the player is aiming at this step, if in reach. */
  target: RayHit | null = null;
  /** The digging tool in hand. Bare hands until items exist (M8). */
  tool: DigTool = DIG_TOOLS[0]!;
  /** True while the player is holding dig on ground this tool cannot break. */
  blocked = false;
  /** Most dug earth that can be carried, all materials together (the pouch). */
  capacity = Infinity;
  /** Called with the number of units each dig stroke loosened (tool wear). */
  onDug: ((units: number) => void) | null = null;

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

  total(): number {
    let n = 0;
    for (const s of this.stock) n += s;
    return n;
  }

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

  setTool(id: string): void {
    this.tool = toolById(id);
  }

  /** Restore from a save. */
  restore(stock: readonly number[], selected: number): void {
    for (let m = 0; m < this.stock.length; m++)
      this.stock[m] = Math.max(0, Math.floor(stock[m] ?? 0));
    this.selected = this.stock[selected]! > 0 ? selected : (this.held()[0] ?? 0);
    events.emit('stock:changed', {});
  }

  /** Seconds left in the current swing, and the stroke that lands part-way through it. */
  private swingLeft = 0;
  private pending: { mode: 'dig' | 'fill'; at: number } | null = null;
  /** Called when a swing starts: what kind, and how long it takes (for the hands on screen). */
  onSwing: ((mode: 'dig' | 'fill' | 'blocked', seconds: number) => void) | null = null;
  /** Called when a scoop lands: where, and what it hit (for dirt spray and sound). */
  onScoop: ((x: number, y: number, z: number, material: number) => void) | null = null;

  /**
   * One fixed step: aim, then dig or fill if a button is held. With a real tool this is one
   * scoop per swing: the swing starts, the blade lands part-way through and takes its bite.
   */
  fixedUpdate(dt: number, eye: Vector3, dir: Vector3, dig: boolean, fill: boolean): void {
    if (this.tool.swing <= 0) return this.stroke(dt, eye, dir, dig, fill, 1);
    const reach = this.collider.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, this.tool.reach);
    this.target = reach;
    this.blocked = false;
    if (this.swingLeft > 0) {
      this.swingLeft -= dt;
      if (this.pending && this.swingLeft <= this.pending.at) {
        const mode = this.pending.mode;
        this.pending = null;
        // The whole bite lands at once.
        this.stroke(1, eye, dir, mode === 'dig', mode === 'fill', this.tool.bite / this.tool.speed);
      }
      return;
    }
    if (!reach || dig === fill) return;
    if (dig && this.hardness(reach) <= 0) {
      // The tool cannot break this: a wasted swing, and a note.
      this.blocked = true;
      this.swingLeft = this.tool.swing;
      this.onSwing?.('blocked', this.tool.swing);
      return;
    }
    this.swingLeft = this.tool.swing;
    this.pending = { mode: dig ? 'dig' : 'fill', at: this.tool.swing * 0.45 };
    this.onSwing?.(dig ? 'dig' : 'fill', this.tool.swing);
  }

  /** Dig speed (m/s) into whatever is just under a hit. */
  private hardness(hit: RayHit): number {
    const mx = Math.round(hit.x - hit.nx * 0.5);
    const my = Math.round(hit.y - hit.ny * 0.5);
    const mz = Math.round(hit.z - hit.nz * 0.5);
    const mat = this.edits.getMaterial(mx, my, mz) || this.base.material(mx, my, mz);
    return digSpeed(this.tool, mat);
  }

  /** Carve or fill for `dt` seconds' worth at the tool's speed, scaled by `scale`. */
  private stroke(
    dt: number,
    eye: Vector3,
    dir: Vector3,
    dig: boolean,
    fill: boolean,
    scale: number,
  ): void {
    const hit = this.collider.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, this.tool.reach);
    this.target = hit;
    this.blocked = false;
    if (!hit || dig === fill) return;
    const radius = this.tool.radius;
    if (dig) {
      // What is being dug decides the pace: the material just under the surface.
      const mx = Math.round(hit.x - hit.nx * 0.5);
      const my = Math.round(hit.y - hit.ny * 0.5);
      const mz = Math.round(hit.z - hit.nz * 0.5);
      const mat = this.edits.getMaterial(mx, my, mz) || this.base.material(mx, my, mz);
      const amount = digSpeed(this.tool, mat) * dt * scale;
      if (amount <= 0) {
        this.blocked = true;
        return;
      }
      this.onScoop?.(hit.x, hit.y, hit.z, mat);
      // Centre the sphere a little inside the ground so a tap already takes a bite.
      const k = radius * 0.35;
      this.apply(
        this.edits.applyBrush(this.base, {
          mode: 'dig',
          x: hit.x - hit.nx * k,
          y: hit.y - hit.ny * k,
          z: hit.z - hit.nz * k,
          radius,
          amount,
        }),
      );
      return;
    }
    // Packing earth by hand is as slow as scraping it out.
    const amount = this.tool.speed * dt * scale;
    this.onScoop?.(hit.x, hit.y, hit.z, this.selected);
    if (this.selected === 0 || this.stock[this.selected]! <= 0) {
      const first = this.held()[0];
      if (first === undefined) return;
      this.selected = first;
    }
    const k = radius * 0.35;
    const player = this.player;
    this.apply(
      this.edits.applyBrush(this.base, {
        mode: 'fill',
        x: hit.x + hit.nx * k,
        y: hit.y + hit.ny * k,
        z: hit.z + hit.nz * k,
        radius,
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
    let loosened = 0;
    for (const [m, n0] of res.dug) {
      loosened += n0;
      // A full pouch spills the rest.
      const n = Math.max(0, Math.min(n0, this.capacity - this.total()));
      this.stock[m] = (this.stock[m] ?? 0) + n;
      if (this.selected === 0) this.selected = m;
      changed = true;
    }
    if (loosened > 0) this.onDug?.(loosened);
    if (res.spent > 0) {
      this.stock[this.selected] = Math.max(0, this.stock[this.selected]! - res.spent);
      if (this.stock[this.selected] === 0) this.selected = this.held()[0] ?? 0;
      changed = true;
    }
    if (res.touched.size > 0) {
      this.remesh(res.touched);
      if (this.target) this.edited?.(this.target.x, this.target.y, this.target.z, this.tool.radius);
    }
    if (changed) events.emit('stock:changed', {});
  }
}
