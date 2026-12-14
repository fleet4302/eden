import { describe, expect, it } from 'vitest';
import { type Bike, BIKE, type BikeGround, stepBike } from './Bike';

const flat: BikeGround = { height: () => 0, water: () => 0, grip: () => 1 };
const bike = (): Bike => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0 });
const ride = (b: Bike, seconds: number, pedal: number, steer: number, g: BikeGround = flat) => {
  let stopped = 0;
  for (let t = 0; t < seconds; t += 1 / 60)
    stopped = Math.max(stopped, stepBike(b, { pedal, steer }, 1 / 60, g).stopped);
  return stopped;
};

describe('the bicycle', () => {
  it('is faster than running on the flat, and coasts to a stop', () => {
    const b = bike();
    ride(b, 6, 1, 0);
    expect(b.speed).toBeCloseTo(BIKE.speed, 1);
    expect(b.speed).toBeGreaterThan(7);
    expect(b.z).toBeLessThan(-30);
    ride(b, 20, 0, 0);
    expect(b.speed).toBe(0);
  });
  it('brakes much harder than it coasts', () => {
    const a = bike();
    ride(a, 6, 1, 0);
    const z0 = a.z;
    ride(a, 3, -1, 0);
    const braked = z0 - a.z;
    const c = bike();
    ride(c, 6, 1, 0);
    const z1 = c.z;
    ride(c, 3, 0, 0);
    expect(braked).toBeLessThan((z1 - c.z) * 0.6);
  });
  it('steers the way you lean, and not at a standstill', () => {
    const b = bike();
    ride(b, 1.5, 1, 0);
    ride(b, 0.5, 1, 1);
    expect(b.x).toBeGreaterThan(0.3);
    const still = bike();
    ride(still, 2, 0, 1);
    expect(still.yaw).toBe(0);
  });
  it('sand and shallow water slow it; uphill slows it; downhill it runs away with you', () => {
    const top = (g: BikeGround) => {
      const b = bike();
      ride(b, 8, 1, 0, g);
      return b.speed;
    };
    const firm = top(flat);
    expect(top({ ...flat, grip: () => 0.45 })).toBeLessThan(firm * 0.6);
    expect(top({ ...flat, water: () => 0.4 })).toBeLessThan(firm * 0.8);
    expect(top({ ...flat, height: (_x, z) => -z * 0.25 })).toBeLessThan(firm * 0.7);
    expect(top({ ...flat, height: (_x, z) => z * 0.2 })).toBeGreaterThan(firm);
    const roll = bike();
    ride(roll, 6, 0, 0, { ...flat, height: (_x, z) => z * 0.2 });
    expect(roll.speed).toBeGreaterThan(2);
  });
  it('stops at deep water, at a wall and at the edge of the loaded world', () => {
    const river: BikeGround = { ...flat, water: (_x, z) => (z < -20 ? 2 : 0) };
    const a = bike();
    expect(ride(a, 10, 1, 0, river)).toBeGreaterThan(5);
    expect(a.z).toBeGreaterThan(-20.5);
    const wall: BikeGround = { ...flat, height: (_x, z) => (z < -15 ? 4 : 0) };
    const b = bike();
    ride(b, 10, 1, 0, wall);
    expect(b.z).toBeGreaterThan(-15.5);
    const edge: BikeGround = { ...flat, height: (_x, z) => (z < -10 ? null : 0) };
    const c = bike();
    ride(c, 10, 1, 0, edge);
    expect(c.z).toBeGreaterThan(-10.5);
  });
  it('follows the ground it rides over', () => {
    const hills: BikeGround = { ...flat, height: (_x, z) => Math.sin(z * 0.2) * 1.5 };
    const b = bike();
    ride(b, 5, 1, 0, hills);
    expect(b.y).toBeCloseTo(Math.sin(b.z * 0.2) * 1.5, 1);
  });
});
