import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import { GroundCover, PropType } from '../world/props';
import { COVER_YIELDS, Gathering, PROP_RULES, rollYields } from './gather';
import { Inventory } from './Inventory';

const axe = { kind: 'axe', power: 2 };

describe('gathering', () => {
  it('bare hands cannot fell a living tree; an axe can, and it drops logs', () => {
    const g = new Gathering();
    expect(g.hit(PropType.Oak, 5, 3, 5, null)).toMatchObject({ state: 'need', needs: 'axe' });
    let swings = 1;
    let r = g.hit(PropType.Oak, 5, 3, 5, axe);
    for (; r.state === 'hit' && swings < 50; swings++) r = g.hit(PropType.Oak, 5, 3, 5, axe);
    expect(r.state).toBe('done');
    expect(swings).toBe(3);
    expect(r.logs).toBe(2);
    expect(r.usedTool).toBe(true);
  });

  it('hands strip a bush and pry stones loose; a pick gets more from a rock', () => {
    const g = new Gathering();
    expect(g.hit(PropType.Bush, 1, 2, 3, null).state).toBe('hit');
    const bush = g.hit(PropType.Bush, 1, 2, 3, null);
    expect(bush.state).toBe('done');
    expect(bush.yields!.some(([i]) => i === 'fibre')).toBe(true);
    const total = (r: { yields?: [string, number][] }) => r.yields!.reduce((a, [, n]) => a + n, 0);
    let byHand = g.hit(PropType.Rock, 9, 2, 9, null);
    while (byHand.state === 'hit') byHand = g.hit(PropType.Rock, 9, 2, 9, null);
    let byPick = g.hit(PropType.Rock, 9, 2, 9, { kind: 'pick', power: 2 });
    while (byPick.state === 'hit')
      byPick = g.hit(PropType.Rock, 9, 2, 9, { kind: 'pick', power: 2 });
    expect(total(byPick)).toBeGreaterThan(total(byHand));
  });

  it('yields are real items, within their ranges, and the same every time', () => {
    for (const rule of Object.values(PROP_RULES))
      for (const list of [rule.yields, rule.withTool?.yields ?? []])
        for (const [item, lo, hi] of list) {
          expect(ITEMS[item]).toBeDefined();
          expect(lo).toBeLessThanOrEqual(hi);
        }
    for (const list of Object.values(COVER_YIELDS))
      for (const [item] of list) expect(ITEMS[item]).toBeDefined();
    const list = COVER_YIELDS[GroundCover.Reeds]!;
    expect(rollYields(list, 4, 5, 6)).toEqual(rollYields(list, 4, 5, 6));
    for (let i = 0; i < 50; i++)
      for (const [, n] of rollYields(list, i, 0, -i)) expect(n).toBeLessThanOrEqual(2);
  });

  it('what was taken stays gone through a save', () => {
    const g = new Gathering();
    g.remove(4.2, 7.9, -3.4);
    expect(g.isGone(4, 8, -3)).toBe(true);
    const h = new Gathering();
    h.load(g.save());
    expect(h.isGone(4, 8, -3)).toBe(true);
    expect(h.isGone(5, 8, -3)).toBe(false);
  });
});

describe('Inventory', () => {
  it('tools go to the hotbar, wear out and break for good', () => {
    const inv = new Inventory();
    expect(inv.add('axe-stone', 1)).toBe(0);
    expect(inv.hand()?.item).toBe('axe-stone');
    const uses = inv.hand()!.uses!;
    for (let i = 0; i < uses - 1; i++) inv.wear();
    expect(inv.hand()?.uses).toBe(1);
    inv.wear();
    expect(inv.hand()).toBeNull();
    expect(inv.note).toBe('Stone axe broke');
    expect(inv.count('axe-stone')).toBe(0);
  });

  it('counts and takes across the pack and hotbar, and survives a save', () => {
    const inv = new Inventory();
    inv.add('stick', 14);
    inv.swapHotbar(2, { item: 'stick', n: 5, x: 0, y: 0, rot: false });
    expect(inv.count('stick')).toBe(19);
    expect(inv.take('stick', 30)).toBe(false);
    expect(inv.take('stick', 16)).toBe(true);
    expect(inv.count('stick')).toBe(3);
    inv.add('spade-wood', 1, 7);
    const b = new Inventory();
    b.load(JSON.parse(JSON.stringify(inv.save())) as ReturnType<Inventory['save']>);
    expect(b.save()).toEqual(inv.save());
    expect(b.count('stick')).toBe(3);
  });

  it('says how much more will fit', () => {
    const inv = new Inventory();
    expect(inv.room('log')).toBe(8);
    inv.add('log', 8);
    expect(inv.room('log')).toBe(0);
    expect(inv.add('log', 1)).toBe(1);
  });
});
