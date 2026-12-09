import type { WorldGen } from '../density';

export interface Site {
  x: number;
  y: number;
  z: number;
  /** Unit xz vector pointing out to sea from the site. */
  seaX: number;
  seaZ: number;
}

export interface PlaceholderSites {
  lighthouse: Site;
  /** A spot at the waterline near the lighthouse (lantern post, night shot). */
  shore: Site;
}

const RING = 16;

/** Fraction of 16 points on a circle of radius r that are sea, and the mean direction to them. */
function seaAround(gen: WorldGen, x: number, z: number, r: number) {
  let n = 0;
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    if (gen.height(x + dx * r, z + dz * r) < -1) {
      n++;
      sx += dx;
      sz += dz;
    }
  }
  const len = Math.hypot(sx, sz) || 1;
  return { fraction: n / RING, seaX: sx / len, seaZ: sz / len };
}

/**
 * M2 placeholder placement: the best headland near the origin for the hand-placed lighthouse,
 * and a waterline spot beside it. Deterministic (pure in seed). M8 replaces this with the
 * region-based structure placement from 04 §5.
 */
export function findPlaceholderSites(gen: WorldGen): PlaceholderSites {
  const STEP = 16;
  let best: Site | null = null;
  let bestScore = -1;
  for (let ring = 1; ring <= 110 && !(best && ring * STEP > 900); ring++) {
    for (let k = -ring; k <= ring; k++) {
      for (const [gx, gz] of [
        [k, -ring],
        [k, ring],
        [-ring, k],
        [ring, k],
      ] as const) {
        const x = gx * STEP;
        const z = gz * STEP;
        const h = gen.height(x, z);
        if (h < 11 || h > 34) continue;
        // Reasonably level footing for the tower.
        if (Math.abs(gen.height(x + 5, z) - h) > 3.5 || Math.abs(gen.height(x, z + 5) - h) > 3.5)
          continue;
        const near = seaAround(gen, x, z, 60);
        const far = seaAround(gen, x, z, 110);
        // A headland: sea on most sides, but still attached to land.
        if (near.fraction < 0.4 || far.fraction > 0.9) continue;
        const score = near.fraction + far.fraction * 0.5 - (ring * STEP) / 4000;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y: h, z, seaX: far.seaX || near.seaX, seaZ: far.seaZ || near.seaZ };
        }
      }
    }
  }
  const lighthouse: Site = best ?? {
    x: 0,
    y: Math.max(gen.height(0, 0), 2),
    z: 0,
    seaX: 1,
    seaZ: 0,
  };

  // Waterline spot: scan a fan of directions around the lighthouse for gentle ground at ~1 m.
  let shore: Site | null = null;
  let shoreScore = Infinity;
  for (let r = 20; r <= 220; r += 4) {
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const x = Math.round(lighthouse.x + Math.cos(a) * r);
      const z = Math.round(lighthouse.z + Math.sin(a) * r);
      const h = gen.height(x, z);
      if (h < 0.7 || h > 1.8) continue;
      const s = seaAround(gen, x, z, 14);
      if (s.fraction < 0.25 || s.fraction > 0.7) continue;
      const score = r + Math.abs(h - 1.2) * 30;
      if (score < shoreScore) {
        shoreScore = score;
        shore = { x, y: h, z, seaX: s.seaX, seaZ: s.seaZ };
      }
    }
    if (shore && r > shoreScore + 30) break;
  }
  return {
    lighthouse,
    shore: shore ?? {
      x: lighthouse.x + lighthouse.seaX * 30,
      y: 1,
      z: lighthouse.z + lighthouse.seaZ * 30,
      seaX: lighthouse.seaX,
      seaZ: lighthouse.seaZ,
    },
  };
}
