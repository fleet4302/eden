import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { DIG_TOOLS } from '../data/tools';
import { FallingTrees } from './fallingTrees';
import { fistGeometry, forearmGeometry, openHandGeometry } from './handModel';
import { holdFor, outlineGeometry, swingPose } from './viewmodel';

describe('viewmodel', () => {
  it('every swing starts and ends at rest and moves in between', () => {
    for (const kind of ['chop', 'dig', 'grab', 'fill', 'hammer', 'blocked'] as const) {
      for (const p of [0, 1])
        for (const v of Object.values(swingPose(kind, p)) as number[])
          expect(Math.abs(v)).toBeLessThan(1e-6);
      let moved = 0;
      for (let p = 0.05; p < 1; p += 0.05)
        for (const v of Object.values(swingPose(kind, p)) as number[]) {
          expect(Number.isFinite(v)).toBe(true);
          moved = Math.max(moved, Math.abs(v));
        }
      expect(moved).toBeGreaterThan(0.15);
    }
  });

  it('the ink shell is the same shape, a little bigger, with no gaps at the corners', () => {
    const box = new BoxGeometry(1, 1, 1).toNonIndexed();
    const shell = outlineGeometry(box, 0.1);
    shell.computeBoundingBox();
    expect(shell.boundingBox!.max.x).toBeGreaterThan(0.5);
    expect(shell.boundingBox!.max.x).toBeLessThan(0.62);
    // Every copy of a corner moved to the same place.
    const p = shell.getAttribute('position');
    const seen = new Map<string, string>();
    const src = box.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = `${src.getX(i)},${src.getY(i)},${src.getZ(i)}`;
      const v = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
      if (seen.has(k)) expect(seen.get(k)).toBe(v);
      seen.set(k, v);
    }
  });
});

describe('dig tools (scoops)', () => {
  it('a better shovel takes a bigger bite and swings no slower', () => {
    const real = DIG_TOOLS.filter((t) => t.swing > 0);
    expect(real.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < real.length; i++) {
      expect(real[i]!.bite).toBeGreaterThan(real[i - 1]!.bite);
      expect(real[i]!.swing).toBeLessThanOrEqual(real[i - 1]!.swing);
    }
    // Bare hands: a small scrape, most of a second each.
    expect(real[0]!.bite).toBeLessThan(0.3);
    expect(real[0]!.swing).toBeGreaterThan(0.6);
  });
});

describe('FallingTrees', () => {
  it('a tree tips over, speeding up, then calls back once', async () => {
    const { Mesh } = await import('three');
    const trees = new FallingTrees();
    let down = 0;
    trees.add(new Mesh(new BoxGeometry(0.3, 5, 0.3)), 0, 0, 0, 1, 0, 1, 0, () => down++);
    let t = 0;
    let early = 0;
    while (trees.count > 0 && t < 10) {
      trees.update(1 / 60);
      t += 1 / 60;
      if (Math.abs(t - 0.5) < 0.009) early = trees.group.children[0]!.rotation.x;
    }
    expect(down).toBe(1);
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(4);
    expect(early).toBeLessThan(0.3);
  });
});

describe('hands', () => {
  it('are hand-sized, coloured, and the left is a true mirror of the right', () => {
    for (const make of [fistGeometry, openHandGeometry, forearmGeometry]) {
      const r = make(1);
      const l = make(-1);
      expect(r.getAttribute('color').count).toBe(r.getAttribute('position').count);
      const br = r.boundingBox!;
      const bl = l.boundingBox!;
      expect(bl.min.x).toBeCloseTo(-br.max.x, 5);
      expect(bl.max.y).toBeCloseTo(br.max.y, 5);
      expect(br.max.y - br.min.y).toBeLessThan(0.7);
      // Mirroring must not turn the faces inside out: normals still point away from the middle.
      const p = l.getAttribute('position');
      const n = l.getAttribute('normal');
      let out = 0;
      for (let i = 0; i < p.count; i++)
        out += n.getX(i) * (p.getX(i) - (bl.min.x + bl.max.x) / 2) > -1e-6 ? 1 : -1;
      expect(out).toBeGreaterThan(0);
    }
    const fist = fistGeometry(1).boundingBox!;
    expect(fist.max.x - fist.min.x).toBeGreaterThan(0.07);
    expect(fist.max.x - fist.min.x).toBeLessThan(0.14);
  });

  it('each kind of tool has its own way of being held', () => {
    expect(holdFor(null)).toBe('bare');
    expect(holdFor('axe-stone')).toBe('axe');
    expect(holdFor('pick-copper')).toBe('pick');
    expect(holdFor('spade-wood')).toBe('shovel');
    expect(holdFor('shovel-copper')).toBe('shovel');
    expect(holdFor('hammer')).toBe('hammer');
    expect(holdFor('stone')).toBe('small');
  });
});
