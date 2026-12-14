import { describe, expect, it } from 'vitest';
import { type Boat, BOATS, Boats, stepBoat } from './Boats';

const deep = (_x: number, _z: number): number => 20;
const sail = (b: Boat, seconds: number, thrust: number, steer: number, depth = deep) => {
  let struck = 0;
  for (let t = 0; t < seconds; t += 1 / 60)
    struck = Math.max(struck, stepBoat(b, { thrust, steer }, 1 / 60, depth).struck);
  return struck;
};

describe('boats', () => {
  it('gets under way, reaches its top speed and no more, and drifts to a stop', () => {
    const b = new Boats().add('raft', 0, 0, 0);
    sail(b, 1, 1, 0);
    expect(b.speed).toBeGreaterThan(0.5);
    expect(b.speed).toBeLessThan(BOATS.raft!.speed);
    sail(b, 10, 1, 0);
    expect(b.speed).toBeCloseTo(BOATS.raft!.speed);
    expect(b.z).toBeLessThan(-20);
    expect(b.x).toBeCloseTo(0);
    sail(b, 15, 0, 0);
    expect(b.speed).toBe(0);
  });
  it('a skiff is faster and turns tighter than a raft', () => {
    const boats = new Boats();
    const raft = boats.add('raft', 0, 0, 0);
    const skiff = boats.add('skiff', 0, 0, 0);
    sail(raft, 8, 1, 1);
    sail(skiff, 8, 1, 1);
    expect(Math.abs(skiff.yaw)).toBeGreaterThan(Math.abs(raft.yaw));
    expect(skiff.speed).toBeGreaterThan(raft.speed);
  });
  it('steers the way you push, and the other way when backing', () => {
    const b = new Boats().add('skiff', 0, 0, 0);
    sail(b, 4, 1, 1);
    expect(b.x).toBeGreaterThan(0.5);
    const c = new Boats().add('skiff', 0, 0, 0);
    sail(c, 4, 1, -1);
    expect(c.x).toBeLessThan(-0.5);
  });
  it('will not go where the water is too shallow, and a hard grounding costs hull', () => {
    const b = new Boats().add('skiff', 0, 0, 0);
    // A beach 30 m ahead.
    const beach = (_x: number, z: number) => (z < -30 ? 0.1 : 5);
    const struck = sail(b, 20, 1, 0, beach);
    expect(struck).toBeGreaterThan(4);
    expect(b.z).toBeGreaterThan(-30);
    expect(b.hp).toBeLessThan(BOATS.skiff!.hp);
    // Nosing in gently costs nothing.
    const c = new Boats().add('skiff', 0, -25, 0);
    sail(c, 20, 0.3, 0, beach);
    expect(c.hp).toBe(BOATS.skiff!.hp);
    expect(c.z).toBeGreaterThan(-30);
  });
  it('finds the nearest boat in reach and saves where each one lies', () => {
    const boats = new Boats();
    const a = boats.add('raft', 0, 0, 1);
    boats.add('skiff', 50, 0, 2);
    expect(boats.near(2, 1, 4)).toBe(a);
    expect(boats.near(20, 0, 4)).toBeNull();
    a.speed = 3;
    const again = new Boats();
    again.load(boats.save());
    expect(again.list.map((b) => [b.kind, b.x, b.yaw, b.speed])).toEqual([
      ['raft', 0, 1, 0],
      ['skiff', 50, 2, 0],
    ]);
    again.load([
      { kind: 'yacht', x: 1, z: 1 },
      { kind: 'raft', x: NaN, z: 0 },
    ]);
    expect(again.list.length).toBe(0);
  });
});
