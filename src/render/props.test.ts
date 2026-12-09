import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PROP_SOLID, PropType } from '../world/props';
import { PropManager } from './props';

/** One oak at local (10, 10), ground height 5, scale 1; one bush at (20, 10). */
const data = () => ({
  props: new Float32Array([10, 5, 10, 0, 1, PropType.Oak, 20, 5, 10, 0, 1, PropType.Bush]),
  grass: new Float32Array(0),
});

describe('PropManager.collide', () => {
  it('pushes a walker out of a tree trunk but lets them through a bush', () => {
    const m = new PropManager();
    m.add(0, 0, data());
    const feet = new Vector3(10.2, 5.1, 10);
    expect(m.collide(feet, 0.35)).toBe(true);
    expect(Math.hypot(feet.x - 10, feet.z - 10)).toBeCloseTo(
      PROP_SOLID[PropType.Oak]!.radius + 0.35,
    );
    const inBush = new Vector3(20.1, 5.1, 10);
    expect(m.collide(inBush, 0.35)).toBe(false);
    expect(inBush.x).toBe(20.1);
    // Far away, or high above the tree, nothing happens.
    expect(m.collide(new Vector3(14, 5, 10), 0.35)).toBe(false);
    expect(m.collide(new Vector3(10.1, 40, 10), 0.35)).toBe(false);
    m.dispose();
  });

  it('a tree whose ground was dug away no longer blocks or is drawn', () => {
    let dug = false;
    const m = new PropManager((x, _y, z) => dug && x === 10 && z === 10);
    m.add(0, 0, data());
    expect(m.stats().props).toBe(2);
    dug = true;
    m.groundChanged(10, 10, 3);
    m.update(new Vector3(0, 0, 0));
    expect(m.stats().props).toBe(1);
    expect(m.collide(new Vector3(10.2, 5.1, 10), 0.35)).toBe(false);
    m.dispose();
  });

  it('removing a column removes its plants', () => {
    const m = new PropManager();
    m.add(3, -2, data());
    expect(m.stats().columns).toBe(1);
    m.remove(3, -2);
    expect(m.stats()).toEqual({ columns: 0, props: 0, grassShown: 0 });
    m.dispose();
  });
});
