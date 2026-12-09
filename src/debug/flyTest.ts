import type { WebGLRenderer } from 'three';
import type { FlyCamera } from '../entities/FlyCamera';
import type { ChunkManager } from '../world/ChunkManager';
import type { FlyReport } from './shots';

const ALTITUDE = 120;

function heapMb(): number | null {
  const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return m ? m.usedJSHeapSize / 1048576 : null;
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
}

/**
 * Autopilot for the M1 acceptance test: waits for the world to settle, then flies `distance`
 * metres in a straight line (+X) and records frame times, main-thread time and memory.
 */
export class FlyTest {
  done = false;
  report: FlyReport | null = null;
  private started = false;
  private t = 0;
  private frameMs: number[] = [];
  private jsMs: number[] = [];
  private geoStart = 0;
  private geoPeak = 0;
  private heapStart: number | null = null;
  private worstMissing = 0;

  constructor(
    private readonly distance: number,
    private readonly speed: number,
    private readonly cam: FlyCamera,
    private readonly chunks: ChunkManager,
    private readonly gl: WebGLRenderer,
  ) {
    cam.setPose(0, ALTITUDE, 0, -90, -32);
  }

  /** Call at the start of each frame, before the world updates. */
  beforeFrame(frameDt: number): void {
    if (this.done) return;
    if (!this.started) {
      // Wait for the initial area to finish loading so only streaming is measured.
      if (this.chunks.stats().columns === 0 || !this.chunks.isSettled()) return;
      this.started = true;
      this.geoStart = this.chunks.stats().meshes;
      this.heapStart = heapMb();
      return;
    }
    this.t += frameDt;
    this.frameMs.push(frameDt * 1000);
    const x = Math.min(this.distance, this.t * this.speed);
    this.cam.setPose(x, ALTITUDE, 0);
  }

  /** Call at the end of each frame with the main-thread time it took. */
  afterFrame(jsMs: number): void {
    if (!this.started || this.done) return;
    this.jsMs.push(jsMs);
    this.geoPeak = Math.max(this.geoPeak, this.chunks.stats().meshes);
    this.worstMissing = Math.max(this.worstMissing, this.chunks.missingNear(0.6));
    if (this.t * this.speed < this.distance) return;
    this.done = true;
    const f = [...this.frameMs].sort((a, b) => a - b);
    const j = [...this.jsMs].sort((a, b) => a - b);
    const st = this.chunks.stats();
    const dbg = this.gl.getContext().getExtension('WEBGL_debug_renderer_info');
    this.report = {
      distance: this.distance,
      speed: this.speed,
      seconds: this.t,
      frames: f.length,
      avgFps: f.length / this.t,
      frameMsP95: percentile(f, 0.95),
      frameMsMax: f[f.length - 1] ?? 0,
      hitchesOver50ms: f.filter((v) => v > 50).length,
      jsMsAvg: j.reduce((a, b) => a + b, 0) / Math.max(1, j.length),
      jsMsP95: percentile(j, 0.95),
      jsMsMax: j[j.length - 1] ?? 0,
      jsOver50ms: j.filter((v) => v > 50).length,
      jobMsAvg: st.jobMsAvg,
      jobMsMax: st.jobMsMax,
      columnsLoaded: st.jobsDone,
      geometriesStart: this.geoStart,
      geometriesPeak: this.geoPeak,
      geometriesEnd: this.chunks.stats().meshes,
      gpuGeometriesEnd: this.gl.info.memory.geometries,
      heapStartMb: this.heapStart,
      heapEndMb: heapMb(),
      worstMissingNear: this.worstMissing,
      renderer: dbg
        ? String(this.gl.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : 'unknown',
    };
  }
}
