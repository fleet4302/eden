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
  readonly lightDir = new Vector3();
  private readonly moonColor = new Color(PALETTE.world.moon);

  constructor(
    private readonly sky: Sky,
    private readonly water: Water,
  ) {}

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
    u.uSaturation.value = s.saturation;
    // Night murk rolls in gradually (power 2). Clear days stay crisp up close and end in a
    // soft mist wall that islands emerge from (power 5), which also hides the chunk edge.
    u.uFogPower.value = 2 + 3 * Math.min(1, Math.max(0, (s.fogCutoff - 120) / 90));
    u.uFogDensity.value =
      (fog99(u.uFogPower.value) / Math.min(s.fogCutoff, viewDistance)) * this.fogScale;

    // Low mist hugs the ground and the sea.
    u.uFogHeightBoost.value = this.seaFog + MOOD.mist * moodState.dread;

    // Far land shows as silhouettes on clear days and all but vanishes in the night murk.
    u.uFarHaze.value.x = 0.1 + 0.65 * Math.min(1, Math.max(0, (s.fogCutoff - 120) / 300));

    const k = this.sky.uniforms;
    set(k.uZenith.value, s.zenith);
    set(k.uCloud.value, s.cloud);
    k.uCloudCover.value = s.cloudCover;
    k.uStars.value = s.stars;
    k.uSkySunDir.value.set(s.sunDir[0], s.sunDir[1], s.sunDir[2]);
    k.uSkyMoonDir.value.set(s.moonDir[0], s.moonDir[1], s.moonDir[2]);
    // Sun disc takes the key colour at full strength while the sun is up.
    const up = Math.min(1, Math.max(0, s.sunDir[1] * 8 + 0.4));
    const m = Math.max(s.sun[0], s.sun[1], s.sun[2], 1e-4);
    k.uSunDisc.value.setRGB((s.sun[0] / m) * up, (s.sun[1] / m) * up, (s.sun[2] / m) * up);
    if (!s.isDay) set(k.uSunDisc.value, [0, 0, 0]);
    k.uMoonDisc.value.copy(this.moonColor).multiplyScalar(0.55 * s.stars + 0.1);

    const w = this.water.uniforms;
    set(w.uShoal.value, s.waterShoal);
    set(w.uCoastal.value, s.waterCoastal);
    set(w.uDeep.value, s.waterDeep);
    set(w.uFoam.value, s.foam);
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
