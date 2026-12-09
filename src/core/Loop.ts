import { CONFIG } from '../data/config';

export interface LoopCallbacks {
  /** Fixed-step simulation update (dt = CONFIG.fixedStep). */
  update(dt: number, time: number): void;
  /** Render with interpolation factor alpha in [0,1). */
  render(alpha: number, frameDt: number): void;
}

/**
 * Fixed-timestep loop with variable render. In manual mode (shots/tests) nothing
 * runs automatically; call step() to advance deterministically.
 */
export class Loop {
  /** Simulation time in seconds. */
  time = 0;
  frame = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;

  constructor(
    private readonly cb: LoopCallbacks,
    private readonly step_ = CONFIG.fixedStep,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Advance exactly `n` fixed steps then render once. Deterministic. */
  step(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.cb.update(this.step_, this.time);
      this.time += this.step_;
    }
    this.cb.render(0, this.step_ * n);
    this.frame++;
  }

  /** Pure accumulator logic (exported for tests): returns steps to run and leftover. */
  static accumulate(acc: number, frameDt: number, step: number, maxDt: number) {
    let a = acc + Math.min(frameDt, maxDt);
    let steps = 0;
    while (a >= step) {
      a -= step;
      steps++;
    }
    return { steps, acc: a };
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const frameDt = (now - this.last) / 1000;
    this.last = now;
    const r = Loop.accumulate(this.acc, frameDt, this.step_, CONFIG.maxFrameDelta);
    for (let i = 0; i < r.steps; i++) {
      this.cb.update(this.step_, this.time);
      this.time += this.step_;
    }
    this.acc = r.acc;
    this.cb.render(this.acc / this.step_, frameDt);
    this.frame++;
    this.raf = requestAnimationFrame(this.tick);
  };
}
