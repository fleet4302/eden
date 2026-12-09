/**
 * The ONLY randomness source for worldgen (03 §9). Pure, deterministic, 32-bit.
 * Murmur3-style mixing of a seed and any number of integer coordinates.
 */

function mix(h: number, k: number): number {
  k = Math.imul(k, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  k = Math.imul(k, 0x1b873593);
  h ^= k;
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
}

function fmix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash a seed and integer inputs to an unsigned 32-bit integer. */
export function hash32(seed: number, ...ints: number[]): number {
  let h = seed | 0;
  for (const v of ints) h = mix(h, v | 0);
  return fmix(h ^ ints.length);
}

/** Hash to a float in [0, 1). */
export function hash01(seed: number, ...ints: number[]): number {
  return hash32(seed, ...ints) / 4294967296;
}

/** Hash to a float in [-1, 1). */
export function hashSigned(seed: number, ...ints: number[]): number {
  return hash01(seed, ...ints) * 2 - 1;
}

/** Small deterministic PRNG (mulberry32) for sequences seeded from hash32. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
