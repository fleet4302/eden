import { describe, expect, it } from 'vitest';
import { Grid, type SavedStack } from './Grid';

describe('Grid', () => {
  it('stacks like items and reports what does not fit', () => {
    const g = new Grid(2, 1);
    expect(g.add('stick', 14)).toBe(0);
    expect(g.stacks.map((s) => s.n)).toEqual([10, 4]);
    expect(g.add('stick', 10)).toBe(4);
    expect(g.count('stick')).toBe(20);
    expect(g.add('stone', 1)).toBe(1);
  });

  it('turns a long item to make it fit', () => {
    const g = new Grid(3, 1);
    expect(g.add('log', 1)).toBe(0);
    expect(g.stacks[0]).toMatchObject({ x: 0, y: 0, rot: true });
    expect(g.add('log', 1)).toBe(1);
  });

  it('never lets two things overlap', () => {
    const g = new Grid(6, 4);
    g.add('log', 3);
    g.add('pick-stone', 1);
    g.add('reed', 25);
    g.add('stone', 80);
    const used = new Set<string>();
    for (let y = 0; y < g.h; y++)
      for (let x = 0; x < g.w; x++) {
        const hits = g.stacks.filter((s) => g.at(x, y) === s);
        expect(hits.length).toBeLessThanOrEqual(1);
        if (hits[0]) used.add(`${x},${y}`);
      }
    expect(used.size).toBe(24);
    expect(g.room('stone')).toBe(0);
  });

  it('takes items out across stacks, or not at all', () => {
    const g = new Grid(6, 4);
    g.add('stick', 23);
    expect(g.take('stick', 30)).toBe(false);
    expect(g.count('stick')).toBe(23);
    expect(g.take('stick', 15)).toBe(true);
    expect(g.count('stick')).toBe(8);
    expect(g.stacks.length).toBe(1);
  });

  it('moves, turns and merges stacks by hand', () => {
    const g = new Grid(4, 3);
    g.add('log', 1);
    const log = g.stacks[0]!;
    expect(g.put(log, 3, 0, false)).toBeNull();
    expect(log).toMatchObject({ x: 3, y: 0, rot: false });
    // Off the edge: stays where it was.
    g.put(log, 3, 1, false);
    expect(log).toMatchObject({ x: 3, y: 0 });
    g.add('stick', 6);
    g.add('stone', 1);
    const sticks = g.stacks.find((s) => s.item === 'stick')!;
    const loose = { item: 'stick', n: 7, x: 0, y: 0, rot: false };
    const left = g.put(loose, sticks.x, sticks.y, false);
    expect(sticks.n).toBe(10);
    expect(left?.n).toBe(3);
  });

  it('keeps the wear on a tool through a save', () => {
    const g = new Grid(6, 4);
    g.add('axe-stone', 1, 12);
    g.add('fibre', 5);
    const h = new Grid(6, 4);
    h.load(JSON.parse(JSON.stringify(g.save())) as SavedStack[]);
    expect(h.save()).toEqual(g.save());
    expect(h.stacks[0]!.uses).toBe(12);
    // Rubbish in a save is skipped, not fatal.
    h.load([['nonsense', 1, 0, 0, 0, -1]]);
    expect(h.stacks.length).toBe(0);
  });
});

describe('Grid.sort', () => {
  it('pours like stacks together, packs tightly and loses nothing', () => {
    const g = new Grid(6, 4);
    g.add('stick', 4);
    g.add('log', 1);
    g.add('stone', 3);
    // Scatter them and split the sticks by hand.
    g.stacks.push({ item: 'stick', n: 3, x: 5, y: 3, rot: false });
    g.put(
      g.stacks.find((s) => s.item === 'log')!,
      3,
      1,
      false,
    );
    const before = { stick: g.count('stick'), stone: g.count('stone'), log: g.count('log') };
    g.sort();
    expect({ stick: g.count('stick'), stone: g.count('stone'), log: g.count('log') }).toEqual(
      before,
    );
    expect(g.stacks.filter((s) => s.item === 'stick').length).toBe(1);
    // The biggest thing goes first, in the corner; nothing overlaps.
    expect(g.stacks[0]).toMatchObject({ item: 'log', x: 0, y: 0 });
    for (const s of g.stacks) expect(g.fits(s.item, s.x, s.y, s.rot, s)).toBe(true);
  });

  it('keeps tool wear', () => {
    const g = new Grid(6, 4);
    g.add('stone', 2);
    g.add('axe-stone', 1, 9);
    g.sort();
    expect(g.stacks.find((s) => s.item === 'axe-stone')!.uses).toBe(9);
  });
});
