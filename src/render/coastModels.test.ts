import type { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  blackRockGeometry,
  flotsamGeometry,
  JETTY_DECK,
  JETTY_LENGTH,
  jettyGeometry,
  kelpGeometry,
  marramGeometry,
  pebbleGeometry,
  HULK_CARGO,
  hulkGeometry,
  poolFishGeometry,
  tidePoolGeometry,
  wreckGeometry,
} from './coastModels';

const box = (g: { computeBoundingBox(): void; boundingBox: Box3 | null }) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('coast models', () => {
  it('every model has painted, lit triangles', () => {
    for (const g of [
      wreckGeometry(),
      jettyGeometry(),
      flotsamGeometry(),
      blackRockGeometry(),
      tidePoolGeometry(),
      kelpGeometry(1),
      pebbleGeometry(2),
      marramGeometry(3),
    ]) {
      const n = g.getAttribute('position').count;
      expect(n).toBeGreaterThan(8);
      expect(n % 3).toBe(0);
      expect(g.getAttribute('color').count).toBe(n);
      expect(g.getAttribute('normal').count).toBe(n);
    }
  });

  it('the wreck is a small boat, half sunk', () => {
    const b = box(wreckGeometry());
    expect(b.max.z - b.min.z).toBeGreaterThan(5);
    expect(b.max.z - b.min.z).toBeLessThan(8);
    expect(b.min.y).toBeLessThan(0);
    expect(b.max.y).toBeGreaterThan(1);
    expect(b.max.y).toBeLessThan(3);
  });

  it('the jetty runs out along +Z with posts reaching well below the sea', () => {
    const b = box(jettyGeometry());
    expect(b.max.z).toBeGreaterThan(JETTY_LENGTH - 0.5);
    expect(b.min.z).toBeGreaterThan(-0.5);
    expect(b.min.y).toBeLessThan(-4);
    expect(b.max.y).toBeGreaterThan(JETTY_DECK);
    expect(b.max.x - b.min.x).toBeLessThan(3);
  });

  it('small things stay small and on the ground', () => {
    for (const g of [kelpGeometry(1), pebbleGeometry(2), flotsamGeometry(), tidePoolGeometry()]) {
      const b = box(g);
      expect(b.max.y).toBeLessThan(1);
      expect(b.max.x - b.min.x).toBeLessThan(3);
    }
    expect(box(marramGeometry(3)).max.y).toBeGreaterThan(0.8);
    expect(box(blackRockGeometry()).max.y).toBeGreaterThan(1.2);
  });

  it('the hulk is a ship you can walk into, with her cargo inside her', () => {
    const b = box(hulkGeometry());
    expect(b.max.z - b.min.z).toBeGreaterThan(16);
    expect(b.max.z - b.min.z).toBeLessThan(21);
    expect(b.max.x - b.min.x).toBeGreaterThan(5);
    // Settled into the bed, with the mast well above her.
    expect(b.min.y).toBeLessThan(-0.5);
    expect(b.max.y).toBeGreaterThan(6);
    expect(HULK_CARGO[0]).toBeGreaterThan(b.min.x);
    expect(HULK_CARGO[0]).toBeLessThan(b.max.x);
    expect(HULK_CARGO[1]).toBeGreaterThan(-0.5);
    expect(HULK_CARGO[1]).toBeLessThan(1.5);
    expect(Math.abs(HULK_CARGO[2])).toBeLessThan(8);
    expect(box(poolFishGeometry()).max.z).toBeLessThan(0.2);
  });
});
