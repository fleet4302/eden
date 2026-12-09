import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { InputState } from '../core/input';
import { DEFAULT_SETTINGS } from '../core/settings';
import { FlyCamera } from './FlyCamera';

describe('FlyCamera', () => {
  it('keeps its angles when setPose only moves it', () => {
    const fly = new FlyCamera(new PerspectiveCamera());
    fly.setPose(0, 10, 0, -90, -30);
    const { yaw, pitch } = fly;
    for (let i = 0; i < 50; i++) fly.setPose(i, 10, 0);
    expect(fly.yaw).toBe(yaw);
    expect(fly.pitch).toBe(pitch);
    expect(fly.forward.x).toBeGreaterThan(0.8); // yaw -90° looks along +X
    expect(fly.forward.y).toBeCloseTo(-0.5);
  });

  it('moves along the look direction, boosts with sprint, and wheel changes speed', () => {
    const fly = new FlyCamera(new PerspectiveCamera());
    const input = new InputState();
    fly.setPose(0, 0, 0, 0, 0);
    input.press('KeyW');
    fly.update(1, input, DEFAULT_SETTINGS, false);
    expect(fly.camera.position.z).toBeCloseTo(-20);
    input.press('ShiftLeft');
    fly.update(1, input, DEFAULT_SETTINGS, false);
    expect(fly.camera.position.z).toBeCloseTo(-180);
    input.release('KeyW');
    input.release('ShiftLeft');
    input.press('KeyQ');
    fly.update(0.5, input, DEFAULT_SETTINGS, false);
    expect(fly.camera.position.y).toBeCloseTo(-10);
    input.wheel = -1;
    fly.update(0, input, DEFAULT_SETTINGS, false);
    expect(fly.speed).toBeCloseTo(24);
  });

  it('clamps pitch and honours invert-Y', () => {
    const fly = new FlyCamera(new PerspectiveCamera());
    const input = new InputState();
    input.addMouse(0, -100000);
    fly.update(0, input, DEFAULT_SETTINGS, true);
    expect(fly.pitch).toBeLessThan(Math.PI / 2);
    expect(fly.pitch).toBeGreaterThan(1.5);
    input.endFrame();
    input.addMouse(0, -100);
    fly.setPose(0, 0, 0, 0, 0);
    fly.update(0, input, { ...DEFAULT_SETTINGS, invertY: true }, true);
    expect(fly.pitch).toBeLessThan(0);
  });
});
