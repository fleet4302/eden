import { describe, expect, it } from 'vitest';
import { TerrainMat } from './terrain';
import { DIG_TOOLS, digSpeed, toolById } from './tools';

describe('dig tools', () => {
  const real = DIG_TOOLS.filter((t) => t.id !== 'bore');

  it('bare hands are the default and scrape slowly, in a small hole', () => {
    const hands = toolById('nonsense');
    expect(hands.id).toBe('hands');
    expect(hands.radius).toBeLessThanOrEqual(0.75);
    // A hand-sized hole (0.7 m) takes over two seconds in turf.
    expect(hands.radius / digSpeed(hands, TerrainMat.Grass)).toBeGreaterThan(2);
  });

  it('bare hands cannot break rock or ore', () => {
    const hands = toolById('hands');
    for (const m of [TerrainMat.Rock, TerrainMat.Basalt, TerrainMat.OreIron])
      expect(digSpeed(hands, m)).toBe(0);
  });

  it('every better tool digs wider, faster and reaches further', () => {
    for (let i = 1; i < real.length; i++) {
      expect(real[i]!.radius).toBeGreaterThan(real[i - 1]!.radius);
      expect(real[i]!.speed).toBeGreaterThan(real[i - 1]!.speed);
      expect(real[i]!.reach).toBeGreaterThanOrEqual(real[i - 1]!.reach);
      expect(real[i]!.hard).toBeGreaterThanOrEqual(real[i - 1]!.hard);
    }
  });

  it('sand moves easier than turf, rock much slower', () => {
    const iron = toolById('shovel-iron');
    expect(digSpeed(iron, TerrainMat.Sand)).toBeGreaterThan(digSpeed(iron, TerrainMat.Grass));
    expect(digSpeed(iron, TerrainMat.Rock)).toBeLessThan(digSpeed(iron, TerrainMat.Grass) * 0.3);
  });
});
