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
    this.beds = { wind, windTone, sea, night };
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
