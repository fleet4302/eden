/**
 * The homestead (M13, first cut): a campfire you can put down anywhere, and crops that grow
 * while you are busy elsewhere. Pure state, saved with the world; growth runs on the world clock
 * so it carries on across reloads.
 */
export interface Fire {
  x: number;
  y: number;
  z: number;
  /** False once rain has put it out; relight by using it. */
  lit: boolean;
}
export interface CropDef {
  id: string;
  name: string;
  seed: string;
  /** Seconds of world clock from planting to harvest (a game day is 1440). */
  grow: number;
  yields: readonly [string, number, number][];
}
export const CROPS: Record<string, CropDef> = {
  berry: {
    id: 'berry',
    name: 'Berry bush',
    seed: 'seed-berry',
    grow: 2 * 1440,
    yields: [
      ['berries', 4, 6],
      ['seed-berry', 1, 2],
    ],
  },
  root: {
    id: 'root',
    name: 'Reed root',
    seed: 'seed-root',
    grow: 1.5 * 1440,
    yields: [
      ['root', 2, 3],
      ['seed-root', 1, 1],
    ],
  },
};
export const cropForSeed = (item: string): CropDef | undefined =>
  Object.values(CROPS).find((c) => c.seed === item);

export interface Plot {
  crop: string;
  x: number;
  y: number;
  z: number;
  /** World clock when it went in the ground, and seconds of growing done since. */
  grown: number;
}
export const STAGES = 4;
/** 0 just planted .. 3 ready. */
export function stage(p: Plot): number {
  const def = CROPS[p.crop];
  if (!def) return 0;
  return Math.min(STAGES - 1, Math.floor((p.grown / def.grow) * (STAGES - 1)));
}
export const ripe = (p: Plot) => stage(p) === STAGES - 1;

export interface Saved {
  fires: Fire[];
  plots: Plot[];
}

export class Homestead {
  readonly fires: Fire[] = [];
  readonly plots: Plot[] = [];
  /** Bumped whenever something is added, removed or changes how it looks. */
  version = 0;

  /** Is there room to put something down here (not on top of another fire or plant)? */
  free(x: number, z: number, r = 0.8): boolean {
    return (
      !this.fires.some((f) => Math.hypot(f.x - x, f.z - z) < r + 0.4) &&
      !this.plots.some((p) => Math.hypot(p.x - x, p.z - z) < r)
    );
  }

  addFire(x: number, y: number, z: number): Fire {
    const f = { x, y, z, lit: true };
    this.fires.push(f);
    this.version++;
    return f;
  }

  plant(crop: string, x: number, y: number, z: number): Plot | null {
    if (!CROPS[crop] || !this.free(x, z)) return null;
    const p = { crop, x, y, z, grown: 0 };
    this.plots.push(p);
    this.version++;
    return p;
  }

  /**
   * Time passes. `growth` scales how fast things grow (0 in winter, 1 normally) and `rain`
   * puts out fires that have no roof (`roofed(fire)`).
   */
  update(dt: number, growth = 1, rain = false, roofed: (f: Fire) => boolean = () => false): void {
    for (const p of this.plots) {
      const before = stage(p);
      p.grown += dt * growth;
      if (stage(p) !== before) this.version++;
    }
    if (rain)
      for (const f of this.fires)
        if (f.lit && !roofed(f)) {
          f.lit = false;
          this.version++;
        }
  }

  /** Pick a ripe plot: it is cleared and you get its yield, rolled with `rand`. */
  harvest(p: Plot, rand: () => number = Math.random): [string, number][] | null {
    const def = CROPS[p.crop];
    const i = this.plots.indexOf(p);
    if (!def || i < 0 || !ripe(p)) return null;
    this.plots.splice(i, 1);
    this.version++;
    return def.yields.map(([item, lo, hi]) => [item, lo + Math.floor(rand() * (hi - lo + 1))]);
  }

  removeFire(f: Fire): void {
    const i = this.fires.indexOf(f);
    if (i >= 0) this.fires.splice(i, 1);
    this.version++;
  }

  relight(f: Fire): void {
    if (!f.lit) {
      f.lit = true;
      this.version++;
    }
  }

  /** A lit fire within `r` metres. */
  fireNear(x: number, y: number, z: number, r: number): Fire | null {
    return this.fires.find((f) => f.lit && Math.hypot(f.x - x, f.y - y, f.z - z) <= r) ?? null;
  }

  /** The fire or plot a ray passes closest to within reach. */
  pick(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
  ): { fire?: Fire; plot?: Plot } | null {
    let best: { fire?: Fire; plot?: Plot } | null = null;
    const test = (x: number, y: number, z: number, hit: { fire?: Fire; plot?: Plot }) => {
      const vx = x - ox;
      const vy = y + 0.25 - oy;
      const vz = z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > reach) return;
      if (Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along) > 0.55) return;
      best = hit;
      reach = along;
    };
    for (const f of this.fires) test(f.x, f.y, f.z, { fire: f });
    for (const p of this.plots) test(p.x, p.y, p.z, { plot: p });
    return best;
  }

  save(): Saved {
    return { fires: this.fires.map((f) => ({ ...f })), plots: this.plots.map((p) => ({ ...p })) };
  }

  load(s: Partial<Saved>): void {
    this.fires.length = 0;
    this.plots.length = 0;
    for (const f of s.fires ?? [])
      if (Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.z))
        this.fires.push({ x: f.x, y: f.y, z: f.z, lit: f.lit !== false });
    for (const p of s.plots ?? [])
      if (CROPS[p.crop] && Number.isFinite(p.x) && Number.isFinite(p.z))
        this.plots.push({
          crop: p.crop,
          x: p.x,
          y: p.y,
          z: p.z,
          grown: Math.max(0, Number(p.grown) || 0),
        });
    this.version++;
  }
}
