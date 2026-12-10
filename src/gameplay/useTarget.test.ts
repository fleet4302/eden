import { describe, expect, it } from 'vitest';
import { GroundCover, PropType } from '../world/props';
import { PROP_RULES } from './gather';
import { coverPrompt, isTap, propPrompt, stickSprints } from './useTarget';

describe('use prompts', () => {
  it('has words for everything that can be gathered', () => {
    for (const type of Object.keys(PROP_RULES)) expect(propPrompt(Number(type), null)).toBeTruthy();
    for (const kind of Object.values(GroundCover)) expect(coverPrompt(kind)).toBeTruthy();
  });
  it('says what a tree needs until you hold it', () => {
    expect(propPrompt(PropType.Oak, null)).toBe('Needs an axe');
    expect(propPrompt(PropType.Oak, 'pick')).toBe('Needs an axe');
    expect(propPrompt(PropType.Oak, 'axe')).toBe('Chop tree');
    expect(propPrompt(PropType.Rock, 'pick')).toBe('Mine rock');
  });
  it('has nothing to say about things that cannot be used', () => {
    expect(propPrompt(9999, 'axe')).toBeNull();
    expect(coverPrompt(0)).toBeNull();
  });
});

describe('touch gestures', () => {
  it('tells a tap from a look drag', () => {
    expect(isTap(2, 3, 120)).toBe(true);
    expect(isTap(30, 0, 120)).toBe(false);
    expect(isTap(0, 0, 600)).toBe(false);
  });
  it('runs only with the stick at its rim and pushed forward', () => {
    expect(stickSprints(0, 1)).toBe(true);
    expect(stickSprints(0, 0.7)).toBe(false);
    expect(stickSprints(1, 0)).toBe(false);
    expect(stickSprints(0, -1)).toBe(false);
  });
});
