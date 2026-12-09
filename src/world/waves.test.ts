import { describe, expect, it } from 'vitest';
import { WAVES, WAVE_MAX_HEIGHT, waveHeight, wavesGlsl } from './waves';

describe('waves', () => {
  it('is a gentle swell: peak under half a metre', () => {
    expect(WAVE_MAX_HEIGHT).toBeLessThan(0.5);
    let peak = 0;
    for (let i = 0; i < 20000; i++)
      peak = Math.max(peak, Math.abs(waveHeight(i * 1.37, i * -0.73, i * 0.05)));
    expect(peak).toBeLessThanOrEqual(WAVE_MAX_HEIGHT + 1e-9);
    expect(peak).toBeGreaterThan(0.25);
  });
  it('is deterministic, moves with time and calms to zero', () => {
    expect(waveHeight(10, 20, 3)).toBe(waveHeight(10, 20, 3));
    expect(waveHeight(10, 20, 3)).not.toBe(waveHeight(10, 20, 3.5));
    expect(Math.abs(waveHeight(10, 20, 3, 0))).toBe(0);
  });
  it('generates one GLSL term per wave', () => {
    expect(wavesGlsl().match(/sin\(ph\)/g)?.length).toBe(WAVES.length);
  });
});
