import { describe, expect, it } from 'vitest';
import { SQUIRREL_SHY, squirrelStep, type SquirrelState } from './squirrels';

const start = (): SquirrelState => ({ angle: 0, height: 1.5, fled: 0 });

describe('squirrels', () => {
  it('keep to the low trunk while the player is far off', () => {
    let s = start();
    for (let i = 0; i < 900; i++) s = squirrelStep(s, 30, 0, i / 60, 1, 1 / 60);
    expect(s.fled).toBe(0);
    expect(s.height).toBeGreaterThan(1);
    expect(s.height).toBeLessThan(2.7);
  });

  it('go round to the far side of the trunk and up when the player comes close', () => {
    let s = start();
    // The player stands at bearing 0 from the tree; the squirrel starts on that same side.
    for (let i = 0; i < 20; i++) s = squirrelStep(s, SQUIRREL_SHY - 1, 0, i / 60, 0, 1 / 60);
    expect(s.fled).toBeGreaterThan(0);
    expect(Math.cos(s.angle)).toBeLessThan(0.2);
    const h = s.height;
    for (let i = 0; i < 120; i++) s = squirrelStep(s, SQUIRREL_SHY - 1, 0, i / 60, 0, 1 / 60);
    expect(s.height).toBeGreaterThan(h + 4);
  });

  it('do not come back down once they have bolted', () => {
    let s = squirrelStep(start(), 2, 0, 0, 0, 1 / 60);
    const h = s.height;
    s = squirrelStep(s, 200, 0, 0.1, 0, 1 / 60);
    expect(s.height).toBeGreaterThan(h);
  });
});
