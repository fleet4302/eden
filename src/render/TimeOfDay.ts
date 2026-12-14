import { Color, Vector3 } from 'three';
import { PALETTE } from '../data/palette';
import { edenUniforms } from './edenLit';
import type { Sky } from './sky';
import { MOOD, moodState } from '../data/mood';
import {
  advanceTime,
  applyMood,
  sampleTimeOfDay,
  wrap01,
  type Rgb,
  type TodState,
} from './todSample';
import type { Water } from './water';

/** Fog reaches 99% at `cutoff` metres when density = (−ln 0.01)^(1/power) / cutoff. */
const fog99 = (power: number) => Math.pow(-Math.log(0.01), 1 / power);

const set = (c: Color, v: Rgb) => c.setRGB(v[0], v[1], v[2]);
/** Scratch for the coast's cold tint. */
const COLD = new Color();

/**
 * Drives every atmosphere uniform from the keyframe table (08 R4): sky, sun/moon, hemisphere
 * fill, fog, water tones, stars, lamp and beam strength. One source of truth per frame.
 */
export class TimeOfDay {
  /** Day fraction: 0 midnight, 0.5 noon. */
  t = 0.42;
  paused = false;
  /** Debug multiplier on the cycle speed. */
  speed = 1;
  /** Debug multiplier on fog density. */
  fogScale = 1;
  state: TodState = sampleTimeOfDay(this.t);
  /** Sea-fog boost before the mood's mist is added (debug slider). */
  seaFog = 0.15;
  /**
   * The coast's own weather (coast pass): `chill` 0..1 cools and pales the light near the sea,
   * `mist` 0..1 lays low sea fog over it. The game eases both as you walk to and from a shore.
   */
  chill = 0;
  mist = 0;
  /**
   * Shade under trees (forest pass), 0..1: the sun is cut down, the fill goes green and the
   * distance closes in. About 0.45 in the green forest, 1 in the ancient one (user: "dim
   * enough as to make you want a torch but it's not entirely necessary").
   */
  shade = 0;
  /** How deep in a cave the camera is, 0..1: sun and sky are shut out, the distance is black. */
  cave = 0;
  /**
   * In the marsh, 0..1 (marsh pass; user: "low mist and green-grey light"): the light goes
   * green-grey, a low mist lies on the water and the distance closes in a little.
   */
  marsh = 0;
  /**
   * How deep in the blight the camera is, 0..1 (blight pass; user: "blight has its own sky"):
   * the sky goes a sick ochre under a lid of cloud, the sun is a pale coin, colour drains.
   */
  blight = 0;
  readonly lightDir = new Vector3();
  private readonly moonColor = new Color(PALETTE.world.moon);

  constructor(
    private readonly sky: Sky,
    private readonly water: Water,
  ) {}

  /** The camera is below the water's surface. */
  underwater = false;

  setTime(t: number): void {
    this.t = wrap01(t);
  }

  update(dt: number): void {
    if (!this.paused) this.t = advanceTime(this.t, dt * this.speed);
  }

  /** Write all uniforms. `viewDistance` caps the fog so it always hides the chunk edge (08 F8). */
  apply(viewDistance: number): TodState {
    const s = applyMood(sampleTimeOfDay(this.t), moodState.dread);
    this.state = s;
    const u = edenUniforms;
    this.lightDir.set(s.lightDir[0], s.lightDir[1], s.lightDir[2]);
    u.uSunDir.value.copy(this.lightDir);
    set(u.uSunColor.value, s.sun);
    set(u.uHemiSky.value, s.hemiSky);
    set(u.uHemiGround.value, s.hemiGround);
    set(u.uFogColor.value, s.fog);
    u.uSaturation.value =
      s.saturation * (1 - 0.22 * this.chill) * (1 - 0.12 * this.marsh) * (1 - 0.45 * this.blight);
    if (this.chill > 0) {
      // Cold sea light: less red, a touch dimmer; the fog and sky fill lean blue-grey.
      const c = this.chill;
      u.uSunColor.value.multiply(COLD.set(1 - 0.2 * c, 1 - 0.09 * c, 1 - 0.01 * c));
      u.uFogColor.value.multiply(COLD.set(1 - 0.09 * c, 1 - 0.03 * c, 1 + 0.03 * c));
      u.uHemiSky.value.multiply(COLD.set(1 - 0.1 * c, 1 - 0.03 * c, 1 + 0.04 * c));
    }
    if (this.shade > 0) {
      const k = this.shade;
      u.uSunColor.value.multiplyScalar(1 - 0.5 * k);
      u.uHemiSky.value.multiply(COLD.set(1 - 0.3 * k, 1 - 0.16 * k, 1 - 0.34 * k));
      u.uHemiGround.value.multiplyScalar(1 - 0.1 * k);
      u.uFogColor.value.multiply(COLD.set(1 - 0.32 * k, 1 - 0.2 * k, 1 - 0.36 * k));
    }
    if (this.marsh > 0) {
      const k = this.marsh;
      u.uSunColor.value.multiply(COLD.set(1 - 0.24 * k, 1 - 0.1 * k, 1 - 0.26 * k));
      u.uHemiSky.value.multiply(COLD.set(1 - 0.16 * k, 1 - 0.02 * k, 1 - 0.14 * k));
      u.uFogColor.value.multiply(COLD.set(1 - 0.14 * k, 1 - 0.03 * k, 1 - 0.13 * k));
    }
    if (this.blight > 0) {
      // Its own light: weak, the colour of old paper, from no one direction.
      const k = this.blight;
      u.uSunColor.value.multiply(COLD.set(1 - 0.42 * k, 1 - 0.47 * k, 1 - 0.62 * k));
      u.uHemiSky.value.lerp(COLD.set(0.5, 0.44, 0.27).multiplyScalar(1 - 0.8 * s.stars), 0.6 * k);
      u.uHemiGround.value.multiplyScalar(1 + 0.25 * k);
      u.uFogColor.value.lerp(
        COLD.set(0.47, 0.41, 0.24).multiplyScalar(1 - 0.82 * s.stars),
        0.8 * k,
      );
    }
    // Night murk rolls in gradually (power 2). Clear days stay crisp up close and end in a
    // soft mist wall that islands emerge from (power 5), which also hides the chunk edge.
    u.uFogPower.value = 2 + 3 * Math.min(1, Math.max(0, (s.fogCutoff - 120) / 90));
    u.uFogDensity.value =
      (fog99(u.uFogPower.value) / Math.min(s.fogCutoff, viewDistance)) *
      this.fogScale *
      (1 + 0.55 * this.mist) *
      (1 + 0.6 * this.shade) *
      (1 + 0.3 * this.marsh) *
      (1 + 0.5 * this.blight);

    // Head under water (M8.3): everything beyond a few metres is lost in green murk.
    if (this.underwater) {
      const day = 0.25 + 0.75 * (1 - s.stars);
      u.uFogColor.value.setRGB(0.02 * day, 0.11 * day, 0.12 * day);
      u.uFogPower.value = 1.4;
      u.uFogDensity.value = fog99(1.4) / 13;
    }

    // In a cave: what you carry loses the sun, and what lies ahead fades to black, not to sky.
    u.uSkyDim.value = this.cave;
    if (this.cave > 0) u.uFogColor.value.multiplyScalar(1 - 0.93 * this.cave);

    // Low mist hugs the ground and the sea.
    u.uFogHeightBoost.value =
      this.seaFog + MOOD.mist * moodState.dread + 0.6 * this.mist + 0.9 * this.marsh;

    // Far land shows as silhouettes on clear days and all but vanishes in the night murk.
    u.uFarHaze.value.x = 0.1 + 0.65 * Math.min(1, Math.max(0, (s.fogCutoff - 120) / 300));

    const k = this.sky.uniforms;
    set(k.uZenith.value, s.zenith);
    set(k.uCloud.value, s.cloud);
    k.uCloudCover.value = s.cloudCover;
    if (this.blight > 0) {
      // The blight's sky: ochre overhead, a lid of yellow-grey cloud, the same by night but dim.
      const b = this.blight;
      const lum = 1 - 0.85 * s.stars;
      k.uZenith.value.lerp(COLD.set(0.36, 0.3, 0.14).multiplyScalar(lum), 0.85 * b);
      k.uCloud.value.lerp(COLD.set(0.52, 0.46, 0.29).multiplyScalar(lum), 0.85 * b);
      k.uCloudCover.value = Math.min(1, s.cloudCover + 0.45 * b);
    }
    k.uStars.value = s.stars;
    k.uSkySunDir.value.set(s.sunDir[0], s.sunDir[1], s.sunDir[2]);
    k.uSkyMoonDir.value.set(s.moonDir[0], s.moonDir[1], s.moonDir[2]);
    // Sun disc takes the key colour at full strength while the sun is up.
    const up = Math.min(1, Math.max(0, s.sunDir[1] * 8 + 0.4));
    const m = Math.max(s.sun[0], s.sun[1], s.sun[2], 1e-4);
    k.uSunDisc.value.setRGB((s.sun[0] / m) * up, (s.sun[1] / m) * up, (s.sun[2] / m) * up);
    if (!s.isDay) set(k.uSunDisc.value, [0, 0, 0]);
    // Through the blight's sky the sun is a pale coin with no warmth in it.
    if (this.blight > 0)
      k.uSunDisc.value.lerp(COLD.set(0.75 * up, 0.72 * up, 0.6 * up), this.blight);
    k.uMoonDisc.value.copy(this.moonColor).multiplyScalar(0.55 * s.stars + 0.1);

    const w = this.water.uniforms;
    set(w.uShoal.value, s.waterShoal);
    set(w.uCoastal.value, s.waterCoastal);
    set(w.uDeep.value, s.waterDeep);
    set(w.uFoam.value, s.foam);
    // Marsh water is still (no rollers come in over a pool) and dark with peat.
    w.uCalm.value = this.marsh;
    if (this.marsh > 0) {
      const day = 0.3 + 0.7 * (1 - s.stars);
      w.uShoal.value.lerp(COLD.set(0.2 * day, 0.19 * day, 0.1 * day), 0.8 * this.marsh);
      w.uCoastal.value.lerp(COLD.set(0.1 * day, 0.11 * day, 0.07 * day), 0.85 * this.marsh);
      w.uDeep.value.lerp(COLD.set(0.04 * day, 0.05 * day, 0.04 * day), 0.85 * this.marsh);
      w.uFoam.value.lerp(COLD.set(0.42 * day, 0.46 * day, 0.33 * day), this.marsh);
    }
    return s;
  }

  /** "HH:MM" on a 24 h clock, for the debug panel. */
  clock(): string {
    const mins = Math.floor(this.t * 24 * 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
