import { fishItem, SPECIES } from './Fishing';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import { RECIPES, buildCost, upgradeCost } from '../data/recipes';
import { Crafting } from './Crafting';
import { Inventory } from './Inventory';

const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;
const finish = (c: Crafting) => {
  for (let i = 0; i < 2000 && c.current; i++) c.update(0.05);
};

describe('recipes', () => {
  it('only use real items and take some time', () => {
    for (const r of RECIPES) {
      expect(ITEMS[r.out[0]]).toBeDefined();
      for (const [item, n] of r.needs) {
        expect(ITEMS[item]).toBeDefined();
        expect(n).toBeGreaterThan(0);
      }
      expect(r.time).toBeGreaterThan(1);
    }
    for (const kind of ['wall', 'post', 'foundation', 'workbench'])
      expect(ITEMS[buildCost(kind)[0]]).toBeDefined();
    expect(upgradeCost('wall', 1)[0]).toBe('plank');
    expect(upgradeCost('wall', 2)[0]).toBe('stone');
  });

  it('every recipe can be reached from things you can gather', () => {
    // Raw materials come from gathering; everything else must be craftable from them.
    const have = new Set([
      'stick',
      'stone',
      'flint',
      'fibre',
      'reed',
      'shell',
      'driftwood',
      'log',
      'ore-copper',
      // Foraged (M8.3).
      'berries',
      'root',
      // Hunted (M12).
      'meat',
      'hide',
      // From animals and foraging (animal pass).
      'drumstick',
      'egg',
      'game-small',
      'game-bird',
      'flower',
      // Caught, not made (M10).
      ...SPECIES.map((f) => fishItem(f.id)),
    ]);
    for (let pass = 0; pass < 10; pass++)
      for (const r of RECIPES) if (r.needs.every(([i]) => have.has(i))) have.add(r.out[0]);
    for (const r of RECIPES) expect(r.needs.every(([i]) => have.has(i))).toBe(true);
  });
});

describe('Crafting', () => {
  it('a recipe is unknown until you have picked up what it is made from', () => {
    const inv = new Inventory();
    const c = new Crafting(inv);
    expect(c.known().length).toBe(0);
    inv.add('fibre', 3);
    expect(c.known().map((r) => r.id)).toEqual(['cord', 'bandage']);
    inv.add('stick', 2);
    inv.add('stone', 3);
    expect(c.known().some((r) => r.id === 'axe-stone')).toBe(false);
    expect(c.start(recipe('cord'))).toBe(true);
    finish(c);
    expect(c.known().some((r) => r.id === 'axe-stone')).toBe(true);
    // Using the cord up does not make you forget.
    inv.take('cord', 1);
    expect(c.known().some((r) => r.id === 'axe-stone')).toBe(true);
  });

  it('takes the materials, takes time, and gives the result', () => {
    const inv = new Inventory();
    const c = new Crafting(inv);
    inv.add('fibre', 3);
    expect(c.start(recipe('cord'))).toBe(true);
    expect(inv.count('fibre')).toBe(0);
    expect(inv.count('cord')).toBe(0);
    expect(c.blocked(recipe('cord'))).toBe('Busy');
    c.update(1);
    expect(c.progress).toBeGreaterThan(0.5);
    expect(inv.count('cord')).toBe(0);
    c.update(1);
    expect(inv.count('cord')).toBe(1);
    expect(c.current).toBeNull();
  });

  it('needs the right station nearby, and the right tool carried', () => {
    const inv = new Inventory();
    const c = new Crafting(inv);
    inv.add('log', 2);
    expect(c.blocked(recipe('plank-hand'))).toBe('Needs an axe');
    expect(c.blocked(recipe('plank-bench'))).toBe('Needs a workbench nearby');
    inv.add('axe-stone', 1);
    expect(c.start(recipe('plank-hand'))).toBe(true);
    finish(c);
    expect(inv.count('plank')).toBe(2);
    c.stations.add('workbench');
    expect(c.start(recipe('plank-bench'))).toBe(true);
    finish(c);
    expect(inv.count('plank')).toBe(6);
    expect(inv.count('axe-stone')).toBe(1);
  });

  it('gives the materials back if there is no room for the result', () => {
    const inv = new Inventory();
    const c = new Crafting(inv);
    inv.add('fibre', 3);
    expect(c.start(recipe('cord'))).toBe(true);
    // Fill every square while it is being made.
    inv.add('log', 8);
    for (let i = 0; i < inv.hotbar.length; i++)
      inv.swapHotbar(i, { item: 'log', n: 1, x: 0, y: 0, rot: false });
    finish(c);
    expect(inv.count('cord')).toBe(0);
    expect(c.note).toContain('No room');
  });

  it('a woven satchel makes the pack bigger, once', () => {
    const inv = new Inventory();
    const c = new Crafting(inv);
    c.stations.add('workbench');
    inv.add('reed', 8);
    inv.add('cord', 4);
    expect(c.start(recipe('satchel'))).toBe(true);
    finish(c);
    expect([inv.pack.w, inv.pack.h]).toEqual([8, 5]);
    inv.add('reed', 8);
    inv.add('cord', 4);
    expect(c.blocked(recipe('satchel'))).toBe('Already made');
    const b = new Inventory();
    b.load(JSON.parse(JSON.stringify(inv.save())) as ReturnType<Inventory['save']>);
    expect([b.pack.w, b.pack.h]).toEqual([8, 5]);
    expect(b.seen.has('reed')).toBe(true);
  });
});
