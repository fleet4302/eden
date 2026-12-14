/**
 * Spray where the swell meets rock (coast pass fixes, 2026-12-11; user: "rollers on beaches,
 * spray on rock"). The rollers themselves are drawn by the water shader; this throws up short
 * bursts of white water at the foot of stacks and cliffs near the camera.
 */
export interface SurfWorld {
  /** Metres of sea at a point (0 on land, or where the ground is not loaded). */
  depth(x: number, z: number): number;
  /** First thing a ray meets within `reach`, with its surface normal's y, or null. */
  ray(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dz: number,
    reach: number,
  ): { x: number; y: number; z: number; nx: number; ny: number; nz: number } | null;
  /** Throw `n` drops up from a point, leaning along (nx, nz). */
  spray(x: number, y: number, z: number, n: number, nx: number, nz: number, speed: number): void;
}

/** Seconds between tries, and how far from the camera spray is looked for (m). */
const TRY_EVERY = 0.07;
const NEAR = 6;
const FAR = 48;
/** A face steeper than this (normal y below it) counts as rock for the sea to hit. */
export const ROCK_FACE = 0.55;

export class Surf {
  private wait = 0;
  /** Bursts thrown so far (tests and the perf panel read this). */
  bursts = 0;

  constructor(
    private readonly world: SurfWorld,
    private readonly rand: () => number = Math.random,
  ) {}

  /**
   * Call every frame. `swell` 0..1 scales how hard the sea is running (calm days still lap);
   * `sea` is the height of the sea's surface.
   */
  update(dt: number, camX: number, camZ: number, sea: number, swell: number): void {
    this.wait -= dt;
    // A slow frame does not earn a storm of tries.
    let tries = 0;
    while (this.wait <= 0 && tries < 3) {
      this.wait += TRY_EVERY;
      tries++;
      this.tryOne(camX, camZ, sea, swell);
    }
    if (this.wait < -1) this.wait = 0;
  }

  private tryOne(camX: number, camZ: number, sea: number, swell: number): void {
    const a = this.rand() * Math.PI * 2;
    const r = NEAR + (FAR - NEAR) * Math.sqrt(this.rand());
    const x = camX + Math.cos(a) * r;
    const z = camZ + Math.sin(a) * r;
    // Out in open water, a little way off the rock.
    if (this.world.depth(x, z) < 0.6) return;
    // Feel four ways for a face close by, starting from a random quarter.
    const b = this.rand() * Math.PI * 2;
    let hit = null;
    for (let k = 0; k < 4 && !hit; k++) {
      const h = this.world.ray(
        x,
        sea + 0.35,
        z,
        Math.cos(b + (k * Math.PI) / 2),
        Math.sin(b + (k * Math.PI) / 2),
        3.5,
      );
      if (h && Math.abs(h.ny) <= ROCK_FACE) hit = h;
    }
    if (!hit) return;
    const power = 0.45 + 0.55 * swell;
    this.world.spray(
      hit.x + hit.nx * 0.3,
      sea + 0.1,
      hit.z + hit.nz * 0.3,
      Math.round(5 + 9 * power),
      hit.nx * 0.35,
      hit.nz * 0.35,
      2.6 + 3.4 * power,
    );
    this.bursts++;
  }
}
