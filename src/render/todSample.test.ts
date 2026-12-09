import { describe, expect, it } from 'vitest';
import { DAY_CYCLE, TIME_OF_DAY } from '../data/timeOfDay';
import { advanceTime, hexToLinear, sampleTimeOfDay } from './todSample';

describe('time of day', () => {
  it('keyframes are sorted and cover the whole day', () => {
    expect(TIME_OF_DAY[0]!.t).toBe(0);
    expect(TIME_OF_DAY[TIME_OF_DAY.length - 1]!.t).toBe(1);
    for (let i = 1; i < TIME_OF_DAY.length; i++)
      expect(TIME_OF_DAY[i]!.t).toBeGreaterThan(TIME_OF_DAY[i - 1]!.t);
  });

  it('hits the measured colours exactly at the keyframes', () => {
    const noon = sampleTimeOfDay(0.5);
    expect(noon.fog).toEqual(hexToLinear('#bbc0c3'));
    expect(noon.waterCoastal).toEqual(hexToLinear('#557e90'));
    const night = sampleTimeOfDay(0.92);
    expect(night.fog).toEqual(hexToLinear('#29282c'));
    expect(night.zenith).toEqual(night.fog); // night sky is one flat murk
  });

  it('is continuous all day and wraps at midnight', () => {
    let prev = sampleTimeOfDay(0);
    for (let i = 1; i <= 2000; i++) {
      const s = sampleTimeOfDay(i / 2000);
      for (const k of ['fog', 'zenith', 'sun', 'hemiSky', 'waterCoastal'] as const)
        for (let c = 0; c < 3; c++) expect(Math.abs(s[k][c]! - prev[k][c]!)).toBeLessThan(0.03);
      expect(Math.abs(s.fogCutoff - prev.fogCutoff)).toBeLessThan(6);
      prev = s;
    }
    expect(sampleTimeOfDay(1).fog).toEqual(sampleTimeOfDay(0).fog);
  });

  it('light directions are unit vectors and the key light is never below the horizon', () => {
    for (let i = 0; i < 500; i++) {
      const s = sampleTimeOfDay(i / 500);
      expect(Math.hypot(...s.lightDir)).toBeCloseTo(1, 5);
      expect(s.lightDir[1]).toBeGreaterThan(-0.001);
    }
    expect(sampleTimeOfDay(0.5).isDay).toBe(true);
    expect(sampleTimeOfDay(0.5).sunDir[1]).toBeGreaterThan(0.7);
    expect(sampleTimeOfDay(0.0).isDay).toBe(false);
  });

  it('noon light on an up-facing surface is about 1 (albedo reads as measured)', () => {
    const s = sampleTimeOfDay(0.5);
    const total = Math.max(...s.sun) + Math.max(...s.hemiSky);
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThan(1.1);
    const n = sampleTimeOfDay(0.95);
    expect(Math.max(...n.sun) + Math.max(...n.hemiSky)).toBeLessThan(0.7);
  });

  it('a full day takes 24 real minutes: 16 day, 8 night', () => {
    let t = DAY_CYCLE.dayStart;
    let secs = 0;
    while (t < DAY_CYCLE.dayEnd && secs < 5000) {
      t = advanceTime(t, 1);
      secs++;
      if (t < DAY_CYCLE.dayStart) break;
    }
    expect(Math.abs(secs - 960)).toBeLessThan(3);
    let night = 0;
    while ((t >= DAY_CYCLE.dayEnd || t < DAY_CYCLE.dayStart) && night < 5000) {
      t = advanceTime(t, 1);
      night++;
    }
    expect(Math.abs(night - 480)).toBeLessThan(3);
  });
});
