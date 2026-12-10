import { describe, expect, it } from 'vitest';
import { APPARITIONS, FIGURE_STEPS, TitleDirector, WHISPERS } from './titleDirector';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Run for `seconds`, returning what was on show after each flicker. */
function run(d: TitleDirector, seconds: number) {
  const seen: (string | null)[] = [];
  let low = 1;
  let high = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const tick = d.update(1 / 60);
    if (tick.flicker) seen.push(d.shown);
    if (d.time > 2) {
      low = Math.min(low, d.light);
      high = Math.max(high, d.light);
    }
    expect(d.light).toBeGreaterThanOrEqual(0);
    expect(d.light).toBeLessThanOrEqual(1);
  }
  return { seen, low, high };
}

describe('title screen director', () => {
  it('the lantern is lit most of the time and nearly out when it gutters', () => {
    const { low, high, seen } = run(new TitleDirector(rng(3)), 120);
    expect(seen.length).toBeGreaterThan(8);
    expect(low).toBeLessThan(0.06);
    expect(high).toBeGreaterThan(0.8);
  });
  it('whatever appears is gone at the very next flicker', () => {
    const { seen } = run(new TitleDirector(rng(7)), 400);
    for (let i = 0; i < seen.length - 1; i++) if (seen[i]) expect(seen[i + 1]).toBeNull();
    expect(seen.some((s) => s !== null)).toBe(true);
  });
  it('never shows the same thing twice running, and gets round to all of them', () => {
    const { seen } = run(new TitleDirector(rng(11)), 1500);
    const shown = seen.filter((s) => s !== null);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).not.toBe(shown[i - 1]);
    for (const a of APPARITIONS) expect(shown).toContain(a);
  });
  it('the figure is nearer every time, then the light dies and it starts over', () => {
    const d = new TitleDirector(rng(5));
    const steps: number[] = [];
    for (let i = 0; i < FIGURE_STEPS; i++) {
      d.force('figure');
      steps.push(d.closeness);
      if (i < FIGURE_STEPS - 1) d.force(null);
    }
    expect(steps).toEqual([0, 1, 2, 3]);
    // Let the next real flicker take it away.
    let gone = false;
    for (let t = 0; t < 10 && !gone; t += 1 / 60) gone = d.update(1 / 60).flicker;
    expect(d.shown).toBeNull();
    expect(d.closeness).toBe(-1);
    expect(d.isDark).toBe(true);
    // A long dark, not a blink.
    for (let t = 0; t < 1; t += 1 / 60) d.update(1 / 60);
    expect(d.isDark).toBe(true);
  });
  it('the title only ever whispers one of its own lines', () => {
    const d = new TitleDirector(rng(2));
    d.force('title');
    expect(WHISPERS).toContain(d.whisper);
  });
});
