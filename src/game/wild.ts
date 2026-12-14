import { Color, Vector3 } from 'three';
import { itemDef } from '../data/items';
import { Biome, type BiomeId } from '../data/terrain';
import { type AnimalKind, Animals } from '../gameplay/Animals';
import type { Boat } from '../gameplay/Boats';
import { damageAt, GUNS, type GunDef, ROUND, shotDirection } from '../gameplay/Guns';
import { inLight, type Light, Night } from '../gameplay/Night';
import { BLIGHT } from '../gameplay/Hazards';
import { STRAYS, wildOn } from '../data/species';
import type { ModelLibrary } from '../render/models';
import { type BeastHooks, Beasts } from './beasts';
import { CreatureView } from '../render/creatureView';
import type { GameCtx } from './context';

export interface WildHooks {
  /** Lit campfires, as lights the night respects. */
  fires(): Light[];
  /** The boat the player is aboard, if any. */
  boat(): Boat | null;
  /** The player is holding food out. */
  offering(): boolean;
  /** How deep in the blight the player is (0 outside), and the dread it has put in them. */
  blight(): number;
  blightDread(): number;
  /** What the player is holding out, if it is food. */
  offer(): string | null;
  models: ModelLibrary;
  beasts: Omit<BeastHooks, 'models' | 'threats' | 'fires'>;
}

/**
 * Everything alive that is not you (M11, M12): the night's things, the animals, the light in
 * your hand that holds them off, and the gun. Moved out of main.ts unchanged in behaviour.
 */
export class Wild {
  readonly night = new Night();
  readonly animals = new Animals();
  readonly view = new CreatureView();
  /** The animals as things you deal with: carcasses, taming, riding, guardians. */
  readonly beasts: Beasts;
  /** Every light the night respects right now; the first is always the one in your hand. */
  readonly lights: Light[] = [];
  private readonly heldLight;
  private lightsIn = 0;
  private beatIn = 0;
  private animalsIn = 0;
  private range: { prey: AnimalKind[]; wolves: boolean; pale: boolean } = {
    prey: [],
    wolves: false,
    pale: false,
  };
  private shotIn = 0;
  private muzzle = 0;

  constructor(
    private readonly g: GameCtx,
    private readonly hooks: WildHooks,
  ) {
    this.beasts = new Beasts(g, this.animals, {
      ...hooks.beasts,
      models: hooks.models,
      threats: () => this.night.creatures,
      fires: () => hooks.fires(),
    });
    this.heldLight = g.lights.add({
      position: new Vector3(),
      color: new Color('#ffb04f'),
      range: 0,
      intensity: 0,
      priority: 2,
    });
  }

  /** Anything loud: the night's things and the animals both hear it. */
  hear(x: number, z: number, loudness: number): void {
    this.night.hear(x, z, loudness);
    this.animals.hear(x, z, loudness);
  }

  /** How far the thing in the hand throws light, in metres (0 if it does not burn). */
  heldRadius(): number {
    const hand = this.g.inventory.hand();
    return hand ? (itemDef(hand.item).light ?? 0) : 0;
  }

  /** The gun in the hand, if that is what it is. */
  heldGun(): GunDef | null {
    const hand = this.g.inventory.hand();
    const id = hand ? itemDef(hand.item).gun : undefined;
    return id ? (GUNS[id] ?? null) : null;
  }

  /** Every tick on foot: the gun's timers run down. */
  tickGun(dt: number): void {
    this.shotIn = Math.max(0, this.shotIn - dt);
    this.muzzle = Math.max(0, this.muzzle - dt);
  }

  /** Every frame: draw the creatures. */
  draw(): void {
    this.view.update(this.night.creatures, this.g.simTime());
  }

  /** Every frame: the light in your hand follows it. */
  light(): void {
    const { player } = this.g;
    const r = this.heldRadius();
    // A shot lights everything for an instant.
    this.heldLight.range = this.muzzle > 0 ? 16 : r * 1.5;
    this.heldLight.intensity = this.muzzle > 0 ? 4 : r > 0 ? 1.7 : 0;
    player.eye(1, this.heldLight.position);
    this.heldLight.position.addScaledVector(player.forward, 0.5);
  }

  /** The things of the night, and what they do to you. */
  updateNight(dt: number): void {
    const { player, collider, buildStore, tod, vitals, params } = this.g;
    const p = player.pos;
    const boat = this.hooks.boat();
    this.lightsIn -= dt;
    if (this.lightsIn <= 0) {
      this.lightsIn = 0.5;
      this.lights.length = 0;
      this.lights.push({ x: p.x, z: p.z, r: this.heldRadius() });
      for (const piece of buildStore.pieces)
        if (piece.kind === 'furnace' && Math.hypot(piece.x - p.x, piece.z - p.z) < 80)
          this.lights.push({ x: piece.x + 0.5, z: piece.z + 0.5, r: 9 });
      this.lights.push(...this.hooks.fires());
      // In the blight a light holds them off at a shorter reach: night things are bolder there.
      if (this.hooks.blight() > 0) for (const l of this.lights) l.r *= BLIGHT.lightReach;
    }
    // The first light is always the one in your hand (radius 0 when you hold none).
    const own = this.lights[0];
    if (own) {
      own.x = p.x;
      own.z = p.z;
      own.r = this.heldRadius() * (this.hooks.blight() > 0 ? BLIGHT.lightReach : 1);
    }
    const f = player.forward;
    const h = Math.hypot(f.x, f.z) || 1;
    const events = this.night.update(dt, {
      dark: tod.state.stars,
      px: p.x,
      py: p.y,
      pz: p.z,
      fx: f.x / h,
      fz: f.z / h,
      lights: this.lights,
      ground: (x, z) => collider.raycast(x, p.y + 10, z, 0, -1, 0, 24)?.y ?? null,
      depth: boat || player.swimming ? this.g.depthAt(p.x, p.z) : 0,
      afloat: boat !== null,
      swimming: player.swimming,
    });
    for (const e of events) {
      if (e.type === 'struck') {
        if (!params.god) vitals.damage(e.damage, 'the dark');
        this.g.play('thud', 1.3, 0.6);
        this.g.flash(
          e.by === 'watcher'
            ? 'Cold hands. Then nothing there'
            : e.by === 'below'
              ? 'Something takes hold of your leg'
              : 'Teeth',
          true,
        );
      } else if (e.type === 'watcher-near') this.g.audio.sting();
      else if (e.type === 'hunters-come') {
        this.g.play('creak', 1, 0.5);
        this.g.flash('Something heard that', true);
      } else if (e.type === 'below-stirs') this.g.flash('Something moves beneath you', true);
      else if (boat) {
        boat.hp -= e.damage;
        this.g.play('knock', 1.3, 0.5);
        this.g.flash('Something strikes the hull from below', true);
      }
    }
    // The blight puts its own dread in you, by day too, the longer you stay.
    this.night.panic = Math.max(this.night.panic, this.hooks.blightDread());
    // Dread: the edges close in and your heart is loud.
    document.body.style.setProperty('--panic', this.night.panic.toFixed(2));
    this.beatIn -= dt;
    if (this.night.panic > 0.45 && this.beatIn <= 0) {
      this.beatIn = 1.25 - 0.7 * this.night.panic;
      this.g.play('thud', 0.25 + 0.3 * this.night.panic, 0.45);
    }
  }

  /** Deer, rabbits and wolves round about. */
  updateAnimals(dt: number): void {
    const { player, collider, generated, tod, input, intent } = this.g;
    const p = player.pos;
    this.animalsIn -= dt;
    if (this.animalsIn <= 0) {
      this.animalsIn = 2;
      const b = generated.biomeAt(p.x, p.z);
      // What the land holds, plus stock gone wild where people once farmed.
      const strays: AnimalKind[] =
        b === Biome.Grassland
          ? ['hen', 'sheep', 'cow', 'horse', 'nanny', 'dog']
          : b === Biome.Moor
            ? ['sheep', 'mule', 'horse']
            : [];
      this.range = {
        prey:
          b === Biome.Blight
            ? // What lives in the blight is what lived there before, changed.
              ['rabbit', 'deer']
            : [
                ...wildOn(b as BiomeId),
                ...wildOn(b as BiomeId),
                ...strays.filter((k) => STRAYS.includes(k)),
              ],
        wolves:
          // The green forest is the one wood with no wolves in it.
          b === Biome.AncientForest ||
          b === Biome.PineHighland ||
          b === Biome.Moor ||
          b === Biome.Alpine,
        pale: b === Biome.Blight,
      };
    }
    const events = this.animals.update(dt, {
      dark: tod.state.stars,
      px: p.x,
      pz: p.z,
      loud: input.isDown('sprint') && (intent.forward !== 0 || intent.right !== 0),
      inLight: inLight(this.lights, p.x, p.z),
      // Dry land only: nothing here swims.
      ground: (x, z) => {
        const hit = collider.raycast(x, p.y + 12, z, 0, -1, 0, 28);
        return hit && this.g.levelAt(x, z) < hit.y + 0.3 ? hit.y : null;
      },
      prey: this.range.prey,
      offering: this.hooks.offering(),
      ...(this.hooks.offer() ? { offer: this.hooks.offer()! } : {}),
      stores: this.beasts.stores(),
      threats: this.night.creatures,
      carrion: this.beasts.carrion(),
      penned: (x, z) => this.beasts.penned(x, z),
      wolves: this.range.wolves,
      pale: this.range.pale,
    });
    for (const e of events) {
      if (e.type === 'howl') {
        this.g.play('creak', 0.9, 0.4);
        this.g.flash('Wolves', true);
      } else this.beasts.handle(e);
    }
    this.beasts.tick(dt);
  }

  /** Pull the trigger. */
  shoot(): void {
    const { player, inventory, collider, chips, eye } = this.g;
    const gun = this.heldGun();
    if (!gun || this.shotIn > 0) return;
    if (!inventory.take(ROUND, 1)) {
      this.g.play('ui-tick', 1.3);
      this.g.flash('Click. No rounds', true);
      this.shotIn = 0.3;
      return;
    }
    this.shotIn = gun.cycle;
    this.muzzle = 0.07;
    player.eye(1, eye);
    const f = player.forward;
    const [dx, dy, dz] = shotDirection(gun, f.x, f.y, f.z);
    const reach = gun.range * 1.5;
    const ground = collider.raycast(eye.x, eye.y, eye.z, dx, dy, dz, reach);
    const far = ground ? ground.t : reach;
    const beast = this.animals.pick(eye.x, eye.y, eye.z, dx, dy, dz, far);
    const thing = this.night.pick(eye.x, eye.y, eye.z, dx, dy, dz, far, 0.6);
    const db = beast ? Math.hypot(beast.x - eye.x, beast.z - eye.z) : Infinity;
    const dn = thing ? Math.hypot(thing.x - eye.x, thing.z - eye.z) : Infinity;
    if (beast && db <= dn) {
      const drops = this.animals.hit(beast, damageAt(gun, db));
      chips.burst(beast.x, beast.y + 0.6, beast.z, '#6b1f1a', 8, 0, 1, 0, 2);
      // It lies where it fell.
      if (drops) {
        this.beasts.killed(beast, drops);
        this.g.flash('It drops');
      } else this.g.flash(beast.pale ? 'Hit. It does not run' : 'Hit. It runs');
    } else if (thing) {
      if (thing.kind === 'watcher') this.g.flash('The shot goes through it', true);
      else this.g.flash(this.night.hit(thing, damageAt(gun, dn)) ? 'It drops' : 'Hit. It shrieks');
    } else if (ground) chips.burst(ground.x, ground.y, ground.z, '#6b5a48', 6, 0, 1, 0, 1.6);
    this.g.audio.shot(gun.id === 'rifle');
    this.hear(player.pos.x, player.pos.z, gun.noise);
    player.pitch = Math.min(1.5, player.pitch + gun.recoil);
    this.g.viewmodel.swing('grab', 0.22);
  }
}
