import { Color, Vector3 } from 'three';
import { PALETTE } from '../data/palette';
import { Biome } from '../data/terrain';
import { BLIGHT, BlightBody, Leeches, mudDrag } from '../gameplay/Hazards';
import { Frogs } from '../render/frogs';
import { Gulls, HERON } from '../render/gulls';
import { SEA_LEVEL } from '../world/coords';
import { PropType } from '../world/props';
import type { GameCtx } from './context';

/** Where the camera looks for marsh: where it stands, and a ring 26 m out. */
const NEARBY: readonly (readonly [number, number])[] = [
  [0, 0],
  [26, 0],
  [-26, 0],
  [0, 26],
  [0, -26],
  [18, 18],
  [-18, 18],
  [18, -18],
  [-18, -18],
];

export interface MireHooks {
  /** Props of one type near a point, as [x, y, z, yaw, scale] runs written into `out`. */
  near(type: number, x: number, z: number, r: number, out: number[]): number[];
  /** The player is carrying something that burns. */
  lit(): boolean;
}

/**
 * The marsh and the blight as places that act on you (marsh and blight pass, 2026-12-11).
 * Marsh: mud that takes half your pace, leeches in the water, herons that go up, frogs that go
 * in, green-grey light and low mist. Blight: dread that builds the longer you stay, slow harm
 * in its deep without a flame, its own sky, and a heart that glows and can be heard.
 */
export class Mire {
  readonly herons: Gulls;
  readonly frogs: Frogs;
  readonly leeches = new Leeches();
  readonly body = new BlightBody();
  /** The player is standing in the marsh. */
  marsh = false;
  /** How deep in the blight the player is: 0 outside, 1 at a heart. */
  deep = 0;
  /** The nearest heart within sight, as [x, y, z], or null. */
  heart: [number, number, number] | null = null;
  private readonly heartLight;
  private readonly found: number[] = [];
  private readIn = 0;
  private lookIn = 0;
  private camMarsh = 0;
  private camBlight = 0;
  private croakIn = 6;
  private humIn = 2;
  private bitten = false;
  private harmed = false;
  private wasIn = false;
  private wasDeep = false;

  constructor(
    private readonly g: GameCtx,
    private readonly hooks: MireHooks,
  ) {
    const { collider, player } = g;
    // The bed under a point, wet or dry, against the water table.
    const bed = (x: number, z: number): number | null => {
      if (g.generated.biomeAt(x, z) !== Biome.Marsh) return null;
      const y = collider.raycast(x, player.pos.y + 9, z, 0, -1, 0, 22)?.y;
      return y === undefined ? null : y - SEA_LEVEL;
    };
    this.herons = new Gulls(bed, HERON);
    this.frogs = new Frogs(bed);
    this.heartLight = g.lights.add({
      position: new Vector3(),
      color: new Color(PALETTE.blight.heartGlow),
      range: 0,
      intensity: 0,
      priority: 1,
    });
  }

  /** Every fixed tick on foot, before the player moves. `level`: the water's surface here. */
  tick(dt: number, level: number): void {
    const { player, generated, params } = this.g;
    const p = player.pos;
    this.readIn -= dt;
    if (this.readIn <= 0) {
      this.readIn = 0.4;
      this.marsh = generated.biomeAt(p.x, p.z) === Biome.Marsh;
      this.deep = generated.blightAt(p.x, p.z);
    }
    // The marsh's water table is the sea's (`level` is only meaningful where there is water).
    player.drag = mudDrag(this.marsh, p.y - SEA_LEVEL, player.grounded, player.swimming);
    this.afflict(dt, this.marsh && level - p.y > 0.35, !params.god);
  }

  /** Every fixed tick off your feet (in a boat, on the bike): no mud, no leeches. */
  carried(dt: number): void {
    const p = this.g.player.pos;
    this.readIn -= dt;
    if (this.readIn <= 0) {
      this.readIn = 0.4;
      this.marsh = this.g.generated.biomeAt(p.x, p.z) === Biome.Marsh;
      this.deep = this.g.generated.blightAt(p.x, p.z);
    }
    this.g.player.drag = 1;
    this.afflict(dt, false, !this.g.params.god);
  }

  private afflict(dt: number, inWater: boolean, mortal: boolean): void {
    const { vitals } = this.g;
    const bite = this.leeches.step(dt, inWater);
    if (bite > 0) {
      if (mortal) vitals.damage(bite, 'leeches');
      if (!this.bitten) this.g.flash('Leeches. Get out of the water', true);
      this.bitten = true;
    } else if (this.leeches.soak === 0) this.bitten = false;

    const inside = this.deep > 0;
    if (inside && !this.wasIn) this.g.flash('Nothing grows here');
    this.wasIn = inside;
    const deep = this.deep >= BLIGHT.harmDeep;
    if (deep && !this.wasDeep)
      this.g.flash(
        this.hooks.lit()
          ? 'The ground is pale and warm. Keep the flame lit'
          : 'The air is thick here. A flame would keep it off',
        true,
      );
    this.wasDeep = deep;
    const harm = this.body.step(dt, this.deep, this.hooks.lit());
    if (harm > 0) {
      if (mortal) vitals.damage(harm, 'the blight');
      if (!this.harmed) this.g.flash('It is in your chest. Light something or leave', true);
      this.harmed = true;
    } else if (!deep) this.harmed = false;
  }

  /** Every frame: light, birds, frogs, the heart. */
  frame(dt: number, time: number, cam: Vector3, playing: boolean): void {
    const { tod, player, audio, generated, chips, input } = this.g;
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.5;
      // The marsh's light and its still dark water reach a little past its edge, so a pool on
      // the border does not turn to sea when you step back from it.
      this.camMarsh = 0;
      for (const [ox, oz] of NEARBY)
        if (generated.biomeAt(cam.x + ox, cam.z + oz) === Biome.Marsh) this.camMarsh = 1;
      const b = generated.blightAt(cam.x, cam.z);
      // The sky turns at the edge; the deep only thickens it.
      this.camBlight = b > 0 ? Math.min(1, 0.45 + 0.75 * b) : 0;
      this.hooks.near(PropType.Heart, cam.x, cam.z, 90, this.found);
      this.heart = null;
      let best = Infinity;
      for (let i = 0; i < this.found.length; i += 5) {
        const d = Math.hypot(this.found[i]! - cam.x, this.found[i + 2]! - cam.z);
        if (d < best) {
          best = d;
          this.heart = [this.found[i]!, this.found[i + 1]!, this.found[i + 2]!];
        }
      }
    }
    const ease = Math.min(1, dt * 0.5);
    tod.marsh += (this.camMarsh - tod.marsh) * ease;
    tod.blight += (this.camBlight - tod.blight) * ease;

    const day = tod.state.stars < 0.5;
    const loud = input.isDown('sprint');
    this.herons.update(dt, time, player.pos, playing && day && this.marsh, loud);
    if (this.herons.startled) {
      this.herons.startled = false;
      audio.caw(0.5);
    }
    this.frogs.update(dt, time, player.pos, playing && this.marsh, loud);
    const plops = this.frogs.plops;
    for (let i = 0; i < plops.length; i += 2) {
      chips.burst(plops[i]!, SEA_LEVEL + 0.05, plops[i + 1]!, '#aeb9a6', 5, 0, 1, 0, 1.4);
      audio.plop(1);
    }
    plops.length = 0;
    // Frogs call across the marsh as the light goes and through the night.
    this.croakIn -= dt;
    if (this.croakIn <= 0) {
      this.croakIn = day ? 16 + Math.random() * 20 : 3 + Math.random() * 6;
      if (playing && this.marsh && !tod.underwater && (!day || tod.state.stars > 0.15))
        audio.croak(0.2 + Math.random() * 0.4);
    }

    // The heart: its own light, slow as breathing, and a sound under hearing when you are near.
    const h = this.heart;
    if (h) {
      this.heartLight.position.set(h[0], h[1] + 4.6, h[2]);
      this.heartLight.range = 30;
      this.heartLight.intensity = 1.5 + 0.7 * Math.sin(time * 1.1);
      this.humIn -= dt;
      const d = Math.hypot(h[0] - player.pos.x, h[2] - player.pos.z);
      if (this.humIn <= 0 && d < 45) {
        this.humIn = 5.7;
        if (playing) audio.hum(1 - d / 45);
      }
    } else this.heartLight.intensity = 0;
  }

  dispose(): void {
    this.herons.dispose();
    this.frogs.dispose();
  }
}
