import { type BedLevels, loudness, pickTake, swell } from './mix';
import { type Bus, SOUNDS, type SoundName } from './sounds';

export interface Volumes {
  master: number;
  effects: number;
  ambience: number;
  ui: number;
}
export interface PlayOptions {
  /** Extra loudness on top of the set's own (default 1). */
  gain?: number;
  /** Playback speed; pitch follows (default 1, always jittered a few percent). */
  rate?: number;
}

/**
 * All sound (feel pass C). Recorded one-shots from public/audio, three ambience beds made from
 * noise in code (wind, sea, crickets), and the title screen's sputter and sting. Nothing plays
 * until `unlock()` has been called from a real click, tap or key (browser rule).
 */
export type VoiceName =
  | 'huff'
  | 'hiss'
  | 'roar'
  | 'growl'
  | 'flush'
  | 'neigh'
  | 'hoot'
  | 'quack'
  | 'honk'
  | 'bark'
  | 'cluck'
  | 'squeak'
  | 'bats'
  | 'blow'
  | 'slap'
  | 'buzz';
interface Voice {
  noise: boolean;
  wave: OscillatorType;
  from: number;
  to: number;
  dur: number;
  pulses: number;
  gap: number;
  band: number;
  q: number;
  gain: number;
}
const vc = (
  noise: boolean,
  wave: OscillatorType,
  from: number,
  to: number,
  dur: number,
  pulses: number,
  gap: number,
  band: number,
  q: number,
  gain: number,
): Voice => ({ noise, wave, from, to, dur, pulses, gap, band, q, gain });
const VOICES: Record<VoiceName, Voice> = {
  huff: vc(true, 'sawtooth', 70, 50, 0.35, 2, 0.5, 260, 0.9, 0.3),
  hiss: vc(true, 'sine', 0, 0, 0.7, 1, 0, 5200, 1.5, 0.12),
  roar: vc(true, 'sawtooth', 95, 48, 1.4, 1, 0, 220, 0.7, 0.5),
  growl: vc(true, 'sawtooth', 62, 55, 0.9, 1, 0, 180, 1.2, 0.22),
  flush: vc(true, 'sine', 0, 0, 0.09, 7, 0.07, 900, 0.8, 0.2),
  neigh: vc(false, 'sawtooth', 900, 380, 0.9, 1, 0, 1200, 0.8, 0.14),
  hoot: vc(false, 'sine', 340, 300, 0.4, 3, 0.55, 330, 3, 0.16),
  quack: vc(false, 'square', 420, 300, 0.12, 3, 0.2, 900, 2, 0.08),
  honk: vc(false, 'sawtooth', 330, 250, 0.25, 2, 0.35, 700, 2, 0.1),
  bark: vc(true, 'square', 300, 160, 0.14, 2, 0.24, 650, 1.2, 0.2),
  cluck: vc(false, 'square', 520, 380, 0.06, 4, 0.16, 1100, 2.5, 0.06),
  squeak: vc(false, 'sine', 3200, 2600, 0.05, 2, 0.09, 3000, 3, 0.04),
  bats: vc(true, 'sine', 0, 0, 0.04, 14, 0.05, 6500, 2, 0.07),
  blow: vc(true, 'sine', 0, 0, 1.6, 1, 0, 700, 0.6, 0.18),
  slap: vc(true, 'sine', 0, 0, 0.12, 1, 0, 400, 0.7, 0.3),
  buzz: vc(false, 'sawtooth', 210, 230, 0.8, 1, 0, 420, 4, 0.05),
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses: Record<Bus, GainNode> | null = null;
  /** Effects and ambience pass through this so going under water can muffle them. */
  private muffle: BiquadFilterNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer | 'loading'>();
  private readonly lastTake = new Map<string, number>();
  private volumes: Volumes;
  private beds: {
    wind: GainNode;
    windTone: BiquadFilterNode;
    sea: GainNode;
    night: GainNode;
    rain: GainNode;
  } | null = null;
  private want: BedLevels = { wind: 0, sea: 0, night: 0 };
  private time = 0;
  /** Sounds started since the page loaded (tests). */
  played = 0;
  readonly log: string[] = [];

  constructor(
    volumes: Volumes,
    private readonly base = `${import.meta.env.BASE_URL}audio/`,
  ) {
    this.volumes = { ...volumes };
  }

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Call from a user gesture. Safe to call again. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      const world = ctx.createBiquadFilter();
      world.type = 'lowpass';
      world.frequency.value = 20000;
      world.connect(this.master);
      this.muffle = world;
      const bus = (to: AudioNode) => {
        const g = ctx.createGain();
        g.connect(to);
        return g;
      };
      this.buses = { effects: bus(world), ambience: bus(world), ui: bus(this.master) };
      this.setVolumes(this.volumes);
      this.makeBeds(ctx);
      // The sounds heard in the first seconds should not arrive late.
      for (const n of ['ui-click', 'ui-select', 'step-grass', 'dig', 'take'] as const) this.load(n);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    if (!this.ctx || !this.master || !this.buses) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(loudness(v.master), t, 0.03);
    this.buses.effects.gain.setTargetAtTime(loudness(v.effects), t, 0.03);
    this.buses.ambience.gain.setTargetAtTime(loudness(v.ambience), t, 0.03);
    this.buses.ui.gain.setTargetAtTime(loudness(v.ui), t, 0.03);
  }

  /** 0 = clear air, 1 = head under water. */
  setMuffle(k: number): void {
    if (!this.ctx || !this.muffle) return;
    const f = 20000 * Math.pow(420 / 20000, Math.min(1, Math.max(0, k)));
    this.muffle.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }

  /** How loud wind, sea and crickets should be; they glide there. */
  setBeds(levels: BedLevels): void {
    this.want = levels;
  }

  /** Call every frame (also while paused, with the beds turned down by the caller). */
  update(dt: number): void {
    this.time += dt;
    if (!this.ctx || !this.beds) return;
    const t = this.ctx.currentTime;
    // Wind gusts: loudness and tone wander together.
    const gust = 0.6 + 0.25 * Math.sin(this.time * 0.31) + 0.15 * Math.sin(this.time * 0.83 + 1.7);
    this.beds.wind.gain.setTargetAtTime(this.want.wind * gust * 0.5, t, 0.4);
    this.beds.windTone.frequency.setTargetAtTime(260 + 520 * gust * this.want.wind, t, 0.5);
    this.beds.sea.gain.setTargetAtTime(
      this.want.sea * (0.3 + 0.7 * swell(this.time)) * 0.55,
      t,
      0.25,
    );
    this.beds.night.gain.setTargetAtTime(this.want.night * 0.16, t, 0.8);
    this.beds.rain.gain.setTargetAtTime((this.want.rain ?? 0) * 0.5, t, 0.6);
  }

  private file(name: SoundName, take: number): string {
    return `${name}-${take}.mp3`;
  }

  private load(name: SoundName): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (let i = 0; i < SOUNDS[name].takes; i++) {
      const f = this.file(name, i);
      if (this.buffers.has(f)) continue;
      this.buffers.set(f, 'loading');
      fetch(this.base + f)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${f}: ${r.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buf) => void this.buffers.set(f, buf))
        .catch(() => void this.buffers.delete(f));
    }
  }

  /** Play one take of a recorded sound. Silently does nothing until unlocked and loaded. */
  play(name: SoundName, opts: PlayOptions = {}): void {
    this.played++;
    this.log.push(name);
    if (this.log.length > 60) this.log.shift();
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const set = SOUNDS[name];
    const take = pickTake(set.takes, this.lastTake.get(name) ?? -1);
    this.lastTake.set(name, take);
    const buf = this.buffers.get(this.file(name, take));
    if (!buf || buf === 'loading') {
      this.load(name);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (opts.rate ?? 1) * (0.95 + Math.random() * 0.1);
    const g = ctx.createGain();
    g.gain.value = set.gain * (opts.gain ?? 1);
    src.connect(g).connect(this.buses[set.bus]);
    src.start();
  }

  /** A looping buffer of noise or generated signal feeding a gain. */
  private makeBeds(ctx: AudioContext): void {
    if (!this.buses) return;
    const rate = ctx.sampleRate;
    const noise = ctx.createBuffer(1, rate * 3, rate);
    const n = noise.getChannelData(0);
    // Brownish noise: each sample leans on the last.
    let last = 0;
    for (let i = 0; i < n.length; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.04) / 1.012;
      n[i] = last * 5;
    }
    const loop = (buf: AudioBuffer) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.start();
      return s;
    };
    const windTone = ctx.createBiquadFilter();
    windTone.type = 'bandpass';
    windTone.frequency.value = 400;
    windTone.Q.value = 0.6;
    const wind = ctx.createGain();
    wind.gain.value = 0;
    loop(noise).connect(windTone).connect(wind).connect(this.buses.ambience);

    const seaTone = ctx.createBiquadFilter();
    seaTone.type = 'lowpass';
    seaTone.frequency.value = 900;
    const sea = ctx.createGain();
    sea.gain.value = 0;
    const seaSrc = loop(noise);
    seaSrc.playbackRate.value = 1.7;
    seaSrc.connect(seaTone).connect(sea).connect(this.buses.ambience);

    // Crickets: a thin high tone chopped into quick pulses, in bursts with gaps.
    const chirp = ctx.createBuffer(1, rate * 4, rate);
    const c = chirp.getChannelData(0);
    for (let i = 0; i < c.length; i++) {
      const t = i / rate;
      const burst = t % 1.0 < 0.42 ? 1 : 0;
      const pulse = Math.max(0, Math.sin(t * Math.PI * 2 * 31));
      const far = (t + 0.5) % 1.37 < 0.5 ? 0.4 * Math.max(0, Math.sin(t * Math.PI * 2 * 24)) : 0;
      c[i] =
        Math.sin(t * Math.PI * 2 * 4350) * burst * pulse * pulse * 0.5 +
        Math.sin(t * Math.PI * 2 * 3720) * far * 0.5;
    }
    const night = ctx.createGain();
    night.gain.value = 0;
    loop(chirp).connect(night).connect(this.buses.ambience);
    // Rain: the hiss of the top of the noise.
    const rainTone = ctx.createBiquadFilter();
    rainTone.type = 'highpass';
    rainTone.frequency.value = 2200;
    const rain = ctx.createGain();
    rain.gain.value = 0;
    const rainSrc = loop(noise);
    rainSrc.playbackRate.value = 3.1;
    rainSrc.connect(rainTone).connect(rain).connect(this.buses.ambience);
    this.beds = { wind, windTone, sea, night, rain };
  }

  /** The lantern gutters: a dry spit of noise. */
  sputter(): void {
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    this.played++;
    this.log.push('sputter');
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      d[i] = (Math.random() * 2 - 1) * (1 - k) * (Math.random() < 0.25 ? 1 : 0.25);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    src.connect(hp).connect(g).connect(this.buses.effects);
    src.start();
  }

  /** Thunder: a long low roll, some way off. */
  thunder(): void {
    this.played++;
    this.log.push('thunder');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 3.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      last = (last + (Math.random() * 2 - 1) * 0.08) / 1.02;
      d[i] = last * 6 * Math.pow(1 - k, 1.6) * (0.6 + 0.4 * Math.sin(k * 40));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.value = 0.9;
    src.connect(lp).connect(g).connect(this.buses.ambience);
    src.start(t);
  }

  /** A gunshot: a crack, a thump, and a tail that rolls off. The rifle is deeper and longer. */
  shot(big: boolean): void {
    this.played++;
    this.log.push('shot');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * (big ? 1.1 : 0.6));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, big ? 3.2 : 4.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(big ? 5000 : 7000, t);
    lp.frequency.exponentialRampToValueAtTime(big ? 220 : 500, t + (big ? 0.7 : 0.35));
    const g = ctx.createGain();
    g.gain.value = big ? 1 : 0.8;
    src.connect(lp).connect(g).connect(this.buses.effects);
    src.start(t);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(big ? 110 : 150, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.9, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(og).connect(this.buses.effects);
    o.start(t);
    o.stop(t + 0.32);
  }

  /**
   * A gull crying (coast pass): a run of short falling calls, made here rather than recorded.
   * `near` is 0..1: a bird put up at your feet is loud, one somewhere along the shore is not.
   */
  gull(near = 1): void {
    this.played++;
    this.log.push('gull');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const t0 = ctx.currentTime;
    const calls = 3 + Math.floor(Math.random() * 3);
    const base = 1250 + Math.random() * 350;
    const out = ctx.createGain();
    out.gain.value = 0.05 + 0.1 * near;
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 2100;
    tone.Q.value = 1.6;
    tone.connect(out).connect(this.buses.ambience);
    for (let i = 0; i < calls; i++) {
      // Each call starts a little lower and comes a little slower than the last.
      const t = t0 + i * (0.3 + 0.04 * i);
      const f = base * (1 - 0.05 * i);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.8, t);
      o.frequency.linearRampToValueAtTime(f * 1.18, t + 0.07);
      o.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.26);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
      o.connect(g).connect(tone);
      o.start(t);
      o.stop(t + 0.3);
    }
  }

  /**
   * A small bird singing somewhere in the trees (forest pass): a short phrase of quick rising
   * and falling whistles, different each time. Made here, not recorded.
   */
  birdsong(near = 0.5): void {
    this.played++;
    this.log.push('birdsong');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = 0.03 + 0.05 * near;
    out.connect(this.buses.ambience);
    const base = 2600 + Math.random() * 1800;
    const notes = 3 + Math.floor(Math.random() * 5);
    let t = ctx.currentTime;
    for (let i = 0; i < notes; i++) {
      const len = 0.05 + Math.random() * 0.09;
      const f0 = base * (0.8 + Math.random() * 0.5);
      const f1 = f0 * (Math.random() < 0.5 ? 1.25 : 0.78);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + len + 0.02);
      t += len + 0.03 + Math.random() * 0.07;
    }
  }

  /** A crow: two or three harsh, flat calls. Made here, not recorded. */
  /**
   * Animal voices (animal pass), made in code like the rest: a few pulses of filtered noise or a
   * bent tone each. Unheard by their maker; tune by ear.
   */
  voice(kind: VoiceName, near = 0.7): void {
    this.played++;
    this.log.push(kind);
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const v = VOICES[kind];
    const out = ctx.createGain();
    out.gain.value = v.gain * (0.4 + 0.6 * near);
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = v.band;
    tone.Q.value = v.q;
    tone.connect(out).connect(this.buses.ambience);
    for (let i = 0; i < v.pulses; i++) {
      const t = ctx.currentTime + i * v.gap;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + v.dur * 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, t + v.dur);
      g.connect(tone);
      if (v.noise) {
        const n = ctx.createBufferSource();
        const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * v.dur), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
        n.buffer = buf;
        n.connect(g);
        n.start(t);
      }
      if (v.from > 0) {
        const o = ctx.createOscillator();
        o.type = v.wave;
        o.frequency.setValueAtTime(v.from, t);
        o.frequency.exponentialRampToValueAtTime(v.to, t + v.dur);
        o.connect(g);
        o.start(t);
        o.stop(t + v.dur + 0.02);
      }
    }
  }

  /** Something small going into still water (marsh pass): one short falling blip. */
  plop(near = 1): void {
    this.played++;
    this.log.push('plop');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(170, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 + 0.12 * near, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(this.buses.ambience);
    o.start(t);
    o.stop(t + 0.16);
  }

  /** Frogs calling across the marsh at dusk and after dark: a few low rasping pulses. */
  croak(near = 0.4): void {
    this.played++;
    this.log.push('croak');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = 0.03 + 0.07 * near;
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 520;
    tone.Q.value = 2.2;
    tone.connect(out).connect(this.buses.ambience);
    const calls = 2 + Math.floor(Math.random() * 3);
    const f = 82 + Math.random() * 30;
    for (let i = 0; i < calls; i++) {
      const t = ctx.currentTime + i * 0.31;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.25, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.7, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g).connect(tone);
      o.start(t);
      o.stop(t + 0.24);
    }
  }

  /** The heart of a blight, heard near it: one slow, very low swell. */
  hum(near = 0.5): void {
    this.played++;
    this.log.push('hum');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 + 0.2 * near, t + 0.9);
    g.gain.linearRampToValueAtTime(0, t + 2.4);
    g.connect(this.buses.ambience);
    for (const f of [41, 61.7]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 2.5);
    }
  }

  caw(near = 1): void {
    this.played++;
    this.log.push('caw');
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    const out = ctx.createGain();
    out.gain.value = 0.05 + 0.1 * near;
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 1150;
    tone.Q.value = 1.1;
    tone.connect(out).connect(this.buses.ambience);
    const calls = 2 + Math.floor(Math.random() * 2);
    const f = 380 + Math.random() * 90;
    for (let i = 0; i < calls; i++) {
      const t = ctx.currentTime + i * 0.42;
      // Two detuned saws beat against each other: the rasp in the voice.
      for (const d of [1, 1.07]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * d * 1.12, t);
        o.frequency.linearRampToValueAtTime(f * d * 0.9, t + 0.28);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.6, t + 0.03);
        g.gain.setValueAtTime(0.6, t + 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g).connect(tone);
        o.start(t);
        o.stop(t + 0.35);
      }
    }
  }

  /** Something is there: a low swell that arrives late and hangs. */
  sting(): void {
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    this.played++;
    this.log.push('sting');
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    g.connect(this.buses.effects);
    for (const [f0, f1, type] of [
      [52, 39, 'sine'],
      [78.5, 58, 'sine'],
      [104, 101, 'triangle'],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + 2.2);
      const og = ctx.createGain();
      og.gain.value = type === 'triangle' ? 0.12 : 0.5;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 2.7);
    }
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}
