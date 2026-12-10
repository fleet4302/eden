import { events } from './events';

/** Persisted user settings. Bump SETTINGS_VERSION and add a migration when changing shape. */
export interface Settings {
  renderDistance: number; // chunks (horizontal)
  fov: number; // degrees
  mouseSensitivity: number;
  invertY: boolean;
  masterVolume: number; // 0..1
  /** The other three sliders (feel pass C); each multiplies the master. */
  effectsVolume: number;
  ambienceVolume: number;
  uiVolume: number;
  maxPixelRatio: number;
  showPerf: boolean;
  /** Which of the two UI themes is shown (user, 2026-12-10: switchable in settings). */
  uiStyle: UiStyle;
  quality: Quality;
}

export type UiStyle = 'ledger' | 'restraint';
export const UI_STYLES: readonly UiStyle[] = ['ledger', 'restraint'];
export type Quality = 'high' | 'medium' | 'low';
export const QUALITIES: readonly Quality[] = ['high', 'medium', 'low'];

export const SETTINGS_VERSION = 2;
export const SETTINGS_KEY = 'eden:settings';

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  renderDistance: 14,
  fov: 70,
  mouseSensitivity: 1,
  invertY: false,
  masterVolume: 0.8,
  effectsVolume: 0.9,
  ambienceVolume: 0.7,
  uiVolume: 0.7,
  maxPixelRatio: 2,
  showPerf: true,
  uiStyle: 'ledger',
  quality: 'high',
});

interface Stored {
  v: number;
  data: Partial<Settings>;
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
/** migrations[n] upgrades version n → n+1. */
const migrations: Record<number, Migration> = {
  // v2 (2026-12-09): longer clear-day view. Anyone still on the old default moves to the new one.
  1: (d) => (d.renderDistance === 8 ? { ...d, renderDistance: 14 } : d),
};

export type KV = Pick<Storage, 'getItem' | 'setItem'>;

function sanitize(raw: Record<string, unknown>): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = raw[key];
    if (typeof v === typeof DEFAULT_SETTINGS[key])
      (out as unknown as Record<string, unknown>)[key] = v;
  }
  if (!QUALITIES.includes(out.quality)) out.quality = DEFAULT_SETTINGS.quality;
  return out;
}

export function loadSettings(store: KV | null): Settings {
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const text = store.getItem(SETTINGS_KEY);
    if (!text) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(text) as Stored;
    let data = (parsed.data ?? {}) as Record<string, unknown>;
    let v = typeof parsed.v === 'number' ? parsed.v : 0;
    while (v < SETTINGS_VERSION) {
      const m = migrations[v];
      if (m) data = m(data);
      v++;
    }
    return sanitize(data);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(store: KV | null, s: Settings): void {
  if (!store) return;
  try {
    const payload: Stored = { v: SETTINGS_VERSION, data: s };
    store.setItem(SETTINGS_KEY, JSON.stringify(payload));
  } catch {
    // storage full / blocked: settings stay in memory
  }
}

function safeLocalStorage(): KV | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Live settings store: read with settings.get(), write with settings.set(). */
export class SettingsStore {
  private value: Settings;
  constructor(private readonly kv: KV | null = safeLocalStorage()) {
    this.value = loadSettings(kv);
  }
  get(): Readonly<Settings> {
    return this.value;
  }
  set<K extends keyof Settings>(key: K, v: Settings[K]): void {
    if (this.value[key] === v) return;
    this.value = { ...this.value, [key]: v };
    saveSettings(this.kv, this.value);
    events.emit('settings:changed', { key });
  }
  reset(): void {
    this.value = { ...DEFAULT_SETTINGS };
    saveSettings(this.kv, this.value);
    events.emit('settings:changed', { key: '*' });
  }
}
