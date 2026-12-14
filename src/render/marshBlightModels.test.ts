import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import * as blight from './blightModels';
import * as marsh from './marshModels';

const size = (g: BufferGeometry) => {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z, b.min.y, b.max.y] as const;
};

describe('marsh and blight models', () => {
  const all: [string, BufferGeometry][] = [
    ['reed bed', marsh.reedBedGeometry()],
    ['drowned tree', marsh.drownedTreeGeometry()],
    ['willow', marsh.willowGeometry()],
    ['peat cutting', marsh.peatCuttingGeometry()],
    ['boardwalk', marsh.boardwalkGeometry()],
    ['stilt hut', marsh.stiltHutGeometry()],
    ['eel trap', marsh.eelTrapGeometry()],
    ['punt', marsh.puntGeometry()],
    ['marker pole', marsh.markerPoleGeometry()],
    ['offering', marsh.offeringGeometry()],
    ['pale growth', blight.paleGrowthGeometry()],
    ['pod', blight.podGeometry()],
    ['veined tree', blight.veinedTreeGeometry()],
    ['tendril', blight.tendrilGeometry()],
    ['farmhouse', blight.farmhouseGeometry()],
    ['cart', blight.cartGeometry()],
    ['carcass', blight.carcassGeometry()],
    ['fence', blight.fenceGeometry()],
    ['heart', blight.heartGeometry()],
  ];
  it('are all real, coloured, lit meshes of a sane size', () => {
    for (const [name, g] of all) {
      const pos = g.getAttribute('position');
      expect(pos.count, name).toBeGreaterThan(30);
      expect(g.getAttribute('color')?.count, name).toBe(pos.count);
      expect(g.getAttribute('normal')?.count, name).toBe(pos.count);
      for (const v of pos.array) expect(Number.isFinite(v), name).toBe(true);
      const [w, h, d] = size(g);
      expect(Math.max(w, h, d), name).toBeLessThan(22);
      expect(Math.max(w, h, d), name).toBeGreaterThan(0.5);
    }
  });
  it('are the size the things should be', () => {
    const by = Object.fromEntries(all.map(([n, g]) => [n, size(g)]));
    // A willow and a tendril stand over you; a pod and an eel trap do not.
    expect(by.willow![1]).toBeGreaterThan(4);
    expect(by.tendril![1]).toBeGreaterThan(4);
    expect(by.heart![1]).toBeGreaterThan(4);
    expect(by.pod![1]).toBeLessThan(2.2);
    expect(by['eel trap']![1]).toBeLessThan(3.2);
    // You can walk into a farmhouse and under a hut's roof.
    expect(by.farmhouse![0]).toBeGreaterThan(6);
    expect(by.farmhouse![1]).toBeGreaterThan(3.5);
    expect(by['stilt hut']![4]).toBeGreaterThan(marsh.HUT_FLOOR + 1.9);
    // A boardwalk is a long low walk, with legs that reach down into the water.
    expect(Math.max(by.boardwalk![0], by.boardwalk![2])).toBeGreaterThan(
      marsh.BOARDWALK_LENGTH - 1,
    );
    expect(by.boardwalk![3]).toBeLessThan(-1);
    // The hut's chest and the farm's table are inside them.
    expect(marsh.HUT_CHEST[1]).toBeGreaterThan(marsh.HUT_FLOOR);
    expect(Math.abs(blight.FARM_TABLE[0])).toBeLessThan(3.4);
  });
  it('bleaches an animal without changing its shape', () => {
    const g = marsh.puntGeometry();
    const pale = blight.paleVersion(g, 5);
    expect(pale.getAttribute('position').count).toBe(g.getAttribute('position').count);
    const c = pale.getAttribute('color');
    // Bone: every vertex light, and none of them strongly coloured.
    for (let i = 0; i < c.count; i += 7) {
      expect(c.getX(i)).toBeGreaterThan(0.3);
      expect(Math.abs(c.getX(i) - c.getZ(i))).toBeLessThan(0.25);
    }
  });
});
