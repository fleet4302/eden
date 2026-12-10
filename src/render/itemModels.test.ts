import { describe, expect, it } from 'vitest';
import { ITEM_LIST } from '../data/items';
import { itemModel } from './itemModels';

describe('item models', () => {
  it('every item has a model with colour, a sensible size and a line of description', () => {
    for (const def of ITEM_LIST) {
      const g = itemModel(def.id);
      expect(g, def.id).not.toBeNull();
      expect(g!.getAttribute('color').count).toBe(g!.getAttribute('position').count);
      const b = g!.boundingBox!;
      const tall = b.max.y - b.min.y;
      const wide = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
      expect(tall).toBeGreaterThan(0.15);
      expect(Math.max(tall, wide)).toBeLessThan(3);
      // Long on the grid means long in the hand.
      if (def.h > def.w) expect(tall).toBeGreaterThan(wide);
      expect(def.desc.length).toBeGreaterThan(10);
      expect(itemModel(def.id)).toBe(g);
    }
  });
});
