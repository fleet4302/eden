import { SAVE_VERSION } from './backend';

/**
 * The three worlds the title screen keeps (feel pass C; user, 2026-12-10: "Three slots"). Each
 * slot is just a seed and a little bookkeeping; the world itself is saved under its seed as
 * before. Kept in localStorage next to the settings.
 */
export interface Slot {
  seed: number;
  /** Which shape of world it was begun in (SAVE_VERSION). Older worlds are retired. */
  world: number;
  /** When it was begun and last played (ms since 1970). */
  started: number;
  last: number;
  /** Seconds actually played (not paused). */
  played: number;
}
export interface SlotTable {
  v: 1;
  slots: (Slot | null)[];
  /** The slot played most recently, or -1. */
  last: number;
}

export const SLOT_KEY = 'eden:slots';
export const SLOT_COUNT = 3;
export type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function emptyTable(): SlotTable {
  return { v: 1, slots: Array.from({ length: SLOT_COUNT }, () => null), last: -1 };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Read whatever is stored, dropping anything malformed instead of failing. */
export function parseTable(raw: string | null): SlotTable {
  const out = emptyTable();
  if (!raw) return out;
  try {
    const t = JSON.parse(raw) as Partial<SlotTable>;
    if (!Array.isArray(t.slots)) return out;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = t.slots[i] as Partial<Slot> | null | undefined;
      // A slot from an older shape of world reads as empty: its lantern is simply unlit.
      if (s && num(s.seed) && s.world === SAVE_VERSION)
        out.slots[i] = {
          seed: Math.trunc(s.seed),
          world: SAVE_VERSION,
          started: num(s.started) ? s.started : 0,
          last: num(s.last) ? s.last : 0,
          played: num(s.played) ? Math.max(0, s.played) : 0,
        };
    }
    if (num(t.last) && out.slots[t.last]) out.last = t.last;
  } catch {
    // unreadable: start clean
  }
  return out;
}

export function loadTable(kv: KV | null): SlotTable {
  try {
    return parseTable(kv?.getItem(SLOT_KEY) ?? null);
  } catch {
    return emptyTable();
  }
}

export function storeTable(kv: KV | null, t: SlotTable): void {
  try {
    kv?.setItem(SLOT_KEY, JSON.stringify(t));
  } catch {
    // storage blocked or full: the worlds themselves are saved elsewhere
  }
}

/** A world saved before slots existed takes the first free slot, so nothing is lost. */
export function adoptLegacy(t: SlotTable, seed: number, now: number): SlotTable {
  if (t.slots.some((s) => s?.seed === seed)) return t;
  const free = t.slots.indexOf(null);
  if (free < 0) return t;
  const slots = t.slots.slice();
  slots[free] = { seed, world: SAVE_VERSION, started: now, last: now, played: 0 };
  return { v: 1, slots, last: t.last < 0 ? free : t.last };
}

/** A seed no other slot uses. */
export function newSeed(t: SlotTable, rand: () => number = Math.random): number {
  for (;;) {
    const seed = 1 + Math.floor(rand() * 2147483000);
    if (!t.slots.some((s) => s?.seed === seed)) return seed;
  }
}

export function beginSlot(t: SlotTable, i: number, seed: number, now: number): SlotTable {
  const slots = t.slots.slice();
  slots[i] = { seed, world: SAVE_VERSION, started: now, last: now, played: 0 };
  return { v: 1, slots, last: i };
}

export function eraseSlot(t: SlotTable, i: number): SlotTable {
  const slots = t.slots.slice();
  slots[i] = null;
  let last = t.last === i ? -1 : t.last;
  if (last < 0) {
    // Continue falls back to whichever was played most recently.
    let best = -1;
    slots.forEach((s, k) => {
      if (s && s.last > best) {
        best = s.last;
        last = k;
      }
    });
  }
  return { v: 1, slots, last };
}

/** Note time played in the slot holding `seed` and make it the one Continue picks. */
export function touchSlot(t: SlotTable, seed: number, seconds: number, now: number): SlotTable {
  const i = t.slots.findIndex((s) => s?.seed === seed);
  if (i < 0) return t;
  const slots = t.slots.slice();
  const s = slots[i]!;
  slots[i] = { ...s, played: s.played + Math.max(0, seconds), last: now };
  return { v: 1, slots, last: i };
}

/** "Just begun", "12 min", "2 h 10 min". */
export function playedText(seconds: number): string {
  const min = Math.floor(seconds / 60);
  if (min < 1) return 'Just begun';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export const SLOT_NUMERALS = ['I', 'II', 'III'] as const;
