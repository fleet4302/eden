import { describe, expect, it } from 'vitest';
import { cropForSeed, CROPS, Homestead, ripe, stage } from './Homestead';

describe('homestead', () => {
  it('a seed grows through its stages over about two game days and is then ripe', () => {
    const h = new Homestead();
    const p = h.plant('berry', 0, 0, 0)!;
    expect(stage(p)).toBe(0);
    h.update(1440);
    expect(stage(p)).toBe(1);
    expect(ripe(p)).toBe(false);
    h.update(1440);
    expect(ripe(p)).toBe(true);
    h.update(99999);
    expect(stage(p)).toBe(3);
  });
  it('nothing grows when growth is nil (winter), and it picks up where it left off', () => {
    const h = new Homestead();
    const p = h.plant('root', 0, 0, 0)!;
    h.update(5000, 0);
    expect(stage(p)).toBe(0);
    h.update(CROPS.root!.grow);
    expect(ripe(p)).toBe(true);
  });
  it('harvest gives the crop and seed for next time, only when ripe, and clears the plot', () => {
    const h = new Homestead();
    const p = h.plant('berry', 0, 0, 0)!;
    expect(h.harvest(p)).toBeNull();
    h.update(CROPS.berry!.grow);
    const got = h.harvest(p, () => 0)!;
    expect(got).toEqual([
      ['berries', 4],
      ['seed-berry', 1],
    ]);
    expect(h.harvest(p)).toBeNull();
    expect(h.plots.length).toBe(0);
    expect(cropForSeed('seed-berry')?.id).toBe('berry');
    expect(cropForSeed('stone')).toBeUndefined();
  });
  it('things need room: no planting on a plant or a fire', () => {
    const h = new Homestead();
    h.addFire(0, 0, 0);
    expect(h.plant('berry', 0.5, 0, 0)).toBeNull();
    expect(h.plant('berry', 3, 0, 0)).not.toBeNull();
    expect(h.plant('berry', 3.3, 0, 0)).toBeNull();
    expect(h.plant('turnip', 9, 0, 0)).toBeNull();
  });
  it('rain puts out a fire in the open but not one under a roof; a dead fire warms nobody until relit', () => {
    const h = new Homestead();
    const open = h.addFire(0, 0, 0);
    const roofed = h.addFire(10, 0, 0);
    h.update(1, 1, true, (f) => f === roofed);
    expect(open.lit).toBe(false);
    expect(roofed.lit).toBe(true);
    expect(h.fireNear(0, 0, 1, 4)).toBeNull();
    expect(h.fireNear(10, 0, 1, 4)).toBe(roofed);
    h.relight(open);
    expect(h.fireNear(0, 0, 1, 4)).toBe(open);
  });
  it('a look finds the nearer of a fire and a plot; everything survives a save', () => {
    const h = new Homestead();
    const f = h.addFire(3, 0, 0);
    const p = h.plant('root', 6, 0, 0)!;
    expect(h.pick(0, 0.3, 0, 1, 0, 0, 10)).toEqual({ fire: f });
    expect(h.pick(4.5, 0.3, 0, 1, 0, 0, 10)).toEqual({ plot: p });
    expect(h.pick(0, 0.3, 0, 0, 0, 1, 10)).toBeNull();
    h.update(700);
    const again = new Homestead();
    again.load(JSON.parse(JSON.stringify(h.save())) as ReturnType<Homestead['save']>);
    expect(again.save()).toEqual(h.save());
    again.load({ plots: [{ crop: 'nope', x: 0, y: 0, z: 0, grown: 0 }] });
    expect(again.plots.length).toBe(0);
  });
});
