import { describe, expect, it } from 'vitest';
import { InputState } from './input';

describe('InputState', () => {
  it('maps keys to actions with pressed/held/released edges', () => {
    const i = new InputState();
    i.press('KeyW');
    expect(i.pressed('moveForward')).toBe(true);
    expect(i.isDown('moveForward')).toBe(true);
    i.endFrame();
    expect(i.pressed('moveForward')).toBe(false);
    expect(i.isDown('moveForward')).toBe(true);
    i.release('KeyW');
    expect(i.released('moveForward')).toBe(true);
    expect(i.isDown('moveForward')).toBe(false);
  });
  it('supports alternate bindings and axes', () => {
    const i = new InputState();
    i.press('ArrowRight');
    expect(i.axis('moveLeft', 'moveRight')).toBe(1);
    i.press('KeyA');
    expect(i.axis('moveLeft', 'moveRight')).toBe(0);
  });
  it('rebinds actions', () => {
    const i = new InputState();
    i.rebind('jump', ['KeyJ']);
    i.press('Space');
    expect(i.isDown('jump')).toBe(false);
    i.press('KeyJ');
    expect(i.isDown('jump')).toBe(true);
  });
  it('accumulates mouse deltas per frame and releaseAll clears held keys', () => {
    const i = new InputState();
    i.addMouse(3, -2);
    i.addMouse(1, 1);
    expect([i.mouseDX, i.mouseDY]).toEqual([4, -1]);
    i.endFrame();
    expect([i.mouseDX, i.mouseDY]).toEqual([0, 0]);
    i.press('ShiftLeft');
    i.releaseAll();
    expect(i.isDown('sprint')).toBe(false);
  });
});
