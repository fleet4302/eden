import { describe, expect, it } from 'vitest';
import { Biome } from '../data/terrain';
import { ambientMix } from './ambient';

describe('ambientMix', () => {
  it('midges by day and fireflies by night in a marsh', () => {
    const day = ambientMix(Biome.Marsh, 1, 3, true);
    const night = ambientMix(Biome.Marsh, 0, 3, true);
    expect(day.midges).toBeGreaterThan(0.8);
    expect(day.fireflies).toBe(0);
    expect(night.fireflies).toBeGreaterThan(0.8);
    expect(night.midges).toBe(0);
  });

  it('leaves fall in the ancient forest and nowhere dry', () => {
    expect(ambientMix(Biome.AncientForest, 1, 10, false).leaves).toBe(1);
    expect(ambientMix(Biome.Desert, 1, 10, false).leaves).toBe(0);
    expect(ambientMix(Biome.Grassland, 1, 10, false).leaves).toBe(0);
  });

  it('nothing lives in the desert or on blighted land, where only ash drifts', () => {
    for (const d of [0, 0.5, 1]) {
      const desert = ambientMix(Biome.Desert, d, 5, true);
      expect(desert.midges + desert.fireflies + desert.leaves + desert.ash).toBe(0);
      const blight = ambientMix(Biome.Blight, d, 5, true);
      expect(blight.midges + blight.fireflies + blight.leaves).toBe(0);
      expect(blight.ash).toBe(1);
    }
  });

  it('insects thin out on high ground and every amount stays within 0..1', () => {
    expect(ambientMix(Biome.Grassland, 1, 90, true).midges).toBe(0);
    for (const b of Object.values(Biome))
      for (const d of [0, 0.3, 1])
        for (const v of Object.values(ambientMix(b, d, 5, true))) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
  });
});

describe('ambientMix (M5 remainder)', () => {
  it('butterflies over grassland by day, dragonflies only by water', () => {
    expect(ambientMix(Biome.Grassland, 1, 20, false).butterflies).toBeGreaterThan(0.5);
    expect(ambientMix(Biome.Grassland, 0, 20, false).butterflies).toBe(0);
    expect(ambientMix(Biome.Grassland, 1, 20, false).dragonflies).toBe(0);
    expect(ambientMix(Biome.Grassland, 1, 20, true).dragonflies).toBeGreaterThan(0.5);
    expect(ambientMix(Biome.Marsh, 1, 20, false).dragonflies).toBe(1);
  });

  it('fish shadows only near sea level', () => {
    expect(ambientMix(Biome.Grassland, 1, 3, true).fish).toBe(1);
    expect(ambientMix(Biome.Grassland, 0, 3, true).fish).toBeGreaterThan(0.4);
    expect(ambientMix(Biome.Grassland, 1, 40, true).fish).toBe(0);
  });
});

describe('marsh lights and blight spores', () => {
  it("will-o'-the-wisps show only over the marsh and only after dark", () => {
    expect(ambientMix(Biome.Marsh, 0, 2, true).wisps).toBe(1);
    expect(ambientMix(Biome.Marsh, 1, 2, true).wisps).toBe(0);
    expect(ambientMix(Biome.Marsh, 0.7, 2, true).wisps).toBe(0);
    for (const b of [Biome.Forest, Biome.Grassland, Biome.Blight])
      expect(ambientMix(b, 0, 2, true).wisps).toBe(0);
  });
  it('the blight gives off pale spores, more at night, and nothing else does', () => {
    const day = ambientMix(Biome.Blight, 1, 20, false).spores;
    const night = ambientMix(Biome.Blight, 0, 20, false).spores;
    expect(day).toBeGreaterThan(0.3);
    expect(night).toBeGreaterThan(day);
    expect(ambientMix(Biome.Marsh, 0, 2, true).spores).toBe(0);
  });
});
