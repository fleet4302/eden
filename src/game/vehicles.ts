import { type Bike, stepBike } from '../gameplay/Bike';
import { type Boat, BOATS, Boats, stepBoat } from '../gameplay/Boats';
import { BikeView } from '../render/bikeView';
import { BoatView } from '../render/boatView';
import { Biome } from '../data/terrain';
import { SEA_LEVEL } from '../world/coords';
import type { GameCtx } from './context';

/**
 * Boats and the bicycle (M9, M15): what exists in the world, which one you are on, and what a
 * tick at the helm or in the saddle does. Moved out of main.ts unchanged in behaviour.
 */
export class Vehicles {
  readonly boats = new Boats();
  /** How well the player handles a boat (character creation). */
  pace = 1;
  readonly boatView = new BoatView();
  readonly bikes: Bike[] = [];
  readonly bikeView = new BikeView();
  /** The boat you are aboard and the bicycle you are on, if any. */
  riding: Boat | null = null;
  cycling: Bike | null = null;
  private bikeSlope = 0;
  private rowIn = 0;

  constructor(private readonly g: GameCtx) {}

  get busy(): boolean {
    return this.riding !== null || this.cycling !== null;
  }

  board(b: Boat): void {
    this.riding = b;
    this.g.play('plank', 0.8);
    this.g.flash(
      this.g.touch
        ? 'Stick to row and steer. Jump to step off'
        : 'W S row, A D steer. E or Space to step off',
    );
  }

  /** Step off: onto land if there is any within a few metres, otherwise over the side. */
  leaveBoat(): void {
    const { collider, player } = this.g;
    const b = this.riding;
    if (!b) return;
    this.riding = null;
    b.speed = 0;
    const level = this.g.levelAt(b.x, b.z);
    for (let r = 2; r <= 5; r += 1)
      for (let a = 0; a < 12; a++) {
        const x = b.x + Math.cos((a / 6) * Math.PI) * r;
        const z = b.z + Math.sin((a / 6) * Math.PI) * r;
        const hit = collider.raycast(x, level + 4, z, 0, -1, 0, 6);
        if (hit && hit.y > level - 0.35) {
          player.setPose(x, hit.y + 0.1, z);
          return;
        }
      }
    player.setPose(b.x - Math.cos(b.yaw) * 1.6, level - 0.9, b.z + Math.sin(b.yaw) * 1.6);
  }

  mount(b: Bike): void {
    this.cycling = b;
    b.yaw = this.g.player.yaw;
    this.g.play('knock', 0.6);
    this.g.flash(
      this.g.touch
        ? 'Stick to pedal and steer. Jump to get off'
        : 'W pedal, S brake, A D steer. E or Space to get off',
    );
  }

  /** Get off: the bike stays where it stopped, you stand beside it. */
  dismount(): void {
    const b = this.cycling;
    if (!b) return;
    this.cycling = null;
    b.speed = 0;
    this.g.player.setPose(b.x + Math.cos(b.yaw) * 0.9, b.y + 0.1, b.z - Math.sin(b.yaw) * 0.9);
  }

  /** In the saddle. */
  ride(dt: number, b: Bike): void {
    const { collider, generated, intent, player, vitals, params } = this.g;
    const yaw0 = b.yaw;
    const v0 = Math.abs(b.speed);
    const step = stepBike(b, { pedal: intent.forward, steer: intent.right }, dt, {
      height: (x, z) => collider.raycast(x, b.y + 3, z, 0, -1, 0, 9)?.y ?? null,
      water: (x, z) => {
        const h = collider.raycast(x, b.y + 3, z, 0, -1, 0, 9)?.y;
        return h === undefined ? 0 : Math.max(0, this.g.levelAt(x, z) - h);
      },
      grip: (x, z) => {
        const biome = generated.biomeAt(x, z);
        return biome === Biome.Desert || biome === Biome.Alpine || b.y < SEA_LEVEL + 2.5 ? 0.5 : 1;
      },
    });
    this.bikeSlope = step.slope;
    if (step.stopped > 4) {
      // Over the bars.
      if (!params.god) vitals.damage((step.stopped - 4) * 4, 'a fall');
      this.g.play('thud', 1.2, 0.8);
      this.g.flash('You come off hard', true);
    } else if (step.stopped > 1) this.g.play('knock', 0.7);
    const t = this.g.simTime();
    if (v0 > 2 && Math.floor(t * 3) !== Math.floor((t - dt) * 3))
      this.g.play('step-stone', 0.25, 1.5);
    player.yaw += b.yaw - yaw0;
    player.setPose(b.x, b.y - 0.15, b.z);
    player.grounded = true;
    player.swimming = false;
    player.vel.set(0, 0, 0);
  }

  /** At the helm: the boat moves, you stand on it. */
  sail(dt: number, b: Boat): void {
    const { intent, player } = this.g;
    const def = BOATS[b.kind]!;
    const yaw0 = b.yaw;
    const helm = {
      thrust: Math.sign(intent.forward) * Math.min(1, Math.abs(intent.forward)),
      steer: intent.right,
    };
    // A storm shoves the bow about and takes way off the boat.
    const wx = this.g.weather();
    if (wx.storm > 0.3) {
      b.yaw += Math.sin(this.g.simTime() * 0.9 + b.x * 0.1) * 0.3 * wx.storm * dt;
      b.speed *= 1 - 0.12 * wx.storm * dt;
    }
    const { struck } = stepBoat(b, helm, dt, this.g.depthAt, this.pace);
    if (struck > 0.8) {
      this.g.play('knock', Math.min(1.4, struck / 3), 0.7);
      if (struck > def.speed * 0.6) this.g.flash('The hull took that badly', true);
    }
    this.rowIn -= dt * (0.4 + Math.abs(b.speed) / def.speed);
    if (helm.thrust !== 0 && this.rowIn <= 0) {
      this.rowIn = 1.1;
      this.g.play('pat', 0.5, 0.7);
    }
    // You turn with the boat, and stay free to look about.
    player.yaw += b.yaw - yaw0;
    player.setPose(b.x, this.g.levelAt(b.x, b.z) + def.deck, b.z);
    player.grounded = true;
    player.swimming = false;
    player.vel.set(0, 0, 0);
    if (b.hp <= 0) {
      this.g.flash('The boat breaks up under you', true);
      this.g.play('plank', 1.2, 0.6);
      this.boats.remove(b);
      this.leaveBoat();
    }
  }

  /** Draw every boat and bicycle where it is. */
  draw(): void {
    this.boatView.update(this.boats.list, this.g.simTime(), this.g.levelAt);
    this.bikeView.update(this.bikes, this.cycling, this.g.intent.right, this.bikeSlope);
  }

  saveBikes(): { x: number; y: number; z: number; yaw: number }[] {
    return this.bikes.map((b) => ({ x: b.x, y: b.y, z: b.z, yaw: b.yaw }));
  }

  loadBikes(saved: readonly { x: number; y: number; z: number; yaw: number }[]): void {
    for (const b of saved)
      if (Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z))
        this.bikes.push({ x: b.x, y: b.y, z: b.z, yaw: Number(b.yaw) || 0, speed: 0 });
  }
}
