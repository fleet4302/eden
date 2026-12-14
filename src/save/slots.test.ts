import { describe, expect, it } from 'vitest';
import { SAVE_VERSION } from './backend';
import {
  adoptLegacy,
  beginSlot,
  emptyTable,
  eraseSlot,
  loadTable,
  newSeed,
  parseTable,
  playedText,
  SLOT_KEY,
  storeTable,
  touchSlot,
} from './slots';

describe('world slots', () => {
  it('starts with three empty slots and nothing to continue', () => {
    const t = emptyTable();
    expect(t.slots).toEqual([null, null, null]);
    expect(t.last).toBe(-1);
  });
  it('survives rubbish in storage', () => {
    expect(parseTable('not json')).toEqual(emptyTable());
    expect(parseTable('{"slots":7}')).toEqual(emptyTable());
    const t = parseTable(
      `{"slots":[{"seed":"x"},{"seed":42,"world":${SAVE_VERSION},"played":-5}],"last":0}`,
    );
    expect(t.slots[0]).toBeNull();
    expect(t.slots[1]).toEqual({
      seed: 42,
      world: SAVE_VERSION,
      started: 0,
      last: 0,
      played: 0,
    });
    expect(t.last).toBe(-1);
  });
  it('round-trips through storage', () => {
    const store = new Map<string, string>();
    const kv = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const t = beginSlot(emptyTable(), 1, 99, 1000);
    storeTable(kv, t);
    expect(store.has(SLOT_KEY)).toBe(true);
    expect(loadTable(kv)).toEqual(t);
    expect(loadTable(null)).toEqual(emptyTable());
  });
  it('an old single world takes the first free slot, once', () => {
    const a = adoptLegacy(emptyTable(), 1337, 5);
    expect(a.slots[0]?.seed).toBe(1337);
    expect(a.last).toBe(0);
    expect(adoptLegacy(a, 1337, 9)).toBe(a);
    const full = beginSlot(beginSlot(beginSlot(emptyTable(), 0, 1, 0), 1, 2, 0), 2, 3, 0);
    expect(adoptLegacy(full, 1337, 5)).toBe(full);
  });
  it('a new seed never collides with a used slot', () => {
    const t = beginSlot(emptyTable(), 0, 1 + Math.floor(0.5 * 2147483000), 0);
    const rolls = [0.5, 0.5, 0.25];
    expect(newSeed(t, () => rolls.shift()!)).toBe(1 + Math.floor(0.25 * 2147483000));
  });
  it('playing a world adds up its time and makes it the one to continue', () => {
    let t = beginSlot(beginSlot(emptyTable(), 0, 11, 100), 2, 33, 200);
    expect(t.last).toBe(2);
    t = touchSlot(t, 11, 90, 300);
    t = touchSlot(t, 11, 45, 400);
    expect(t.slots[0]).toMatchObject({ played: 135, last: 400 });
    expect(t.last).toBe(0);
    expect(touchSlot(t, 777, 10, 500)).toBe(t);
  });
  it('erasing a slot empties it and Continue falls back to the next most recent', () => {
    let t = beginSlot(beginSlot(emptyTable(), 0, 11, 100), 2, 33, 200);
    t = eraseSlot(t, 2);
    expect(t.slots[2]).toBeNull();
    expect(t.last).toBe(0);
    expect(eraseSlot(t, 0).last).toBe(-1);
  });
  it('says how long a world has been played', () => {
    expect(playedText(20)).toBe('Just begun');
    expect(playedText(12 * 60 + 5)).toBe('12 min');
    expect(playedText(2 * 3600)).toBe('2 h');
    expect(playedText(2 * 3600 + 10 * 60)).toBe('2 h 10 min');
  });

  it('a slot from an older shape of world reads as empty', () => {
    const old = parseTable('{"slots":[{"seed":7,"started":1,"last":2,"played":300}],"last":0}');
    expect(old.slots[0]).toBeNull();
    expect(old.last).toBe(-1);
    const stale = parseTable(
      `{"slots":[{"seed":7,"world":${SAVE_VERSION - 1},"played":300}],"last":0}`,
    );
    expect(stale.slots[0]).toBeNull();
    const now = beginSlot(emptyTable(), 1, 99, 5);
    expect(parseTable(JSON.stringify(now)).slots[1]?.seed).toBe(99);
  });
});
