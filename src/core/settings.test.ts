import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
  SettingsStore,
  type KV,
} from './settings';

function memKV(init: Record<string, string> = {}): KV & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('settings', () => {
  it('falls back to defaults when empty, missing or corrupt', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memKV())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memKV({ [SETTINGS_KEY]: '{nope' }))).toEqual(DEFAULT_SETTINGS);
  });
  it('round-trips', () => {
    const kv = memKV();
    saveSettings(kv, { ...DEFAULT_SETTINGS, fov: 90 });
    expect(loadSettings(kv).fov).toBe(90);
  });
  it('drops wrongly typed and unknown fields', () => {
    const kv = memKV({
      [SETTINGS_KEY]: JSON.stringify({ v: 1, data: { fov: 'wide', bogus: 1, invertY: true } }),
    });
    const s = loadSettings(kv);
    expect(s.fov).toBe(DEFAULT_SETTINGS.fov);
    expect(s.invertY).toBe(true);
    expect('bogus' in s).toBe(false);
  });
  it('rejects unknown quality values', () => {
    const kv = memKV({ [SETTINGS_KEY]: JSON.stringify({ v: 1, data: { quality: 'ultra' } }) });
    expect(loadSettings(kv).quality).toBe('high');
    const kv2 = memKV({ [SETTINGS_KEY]: JSON.stringify({ v: 1, data: { quality: 'low' } }) });
    expect(loadSettings(kv2).quality).toBe('low');
  });
  it('store persists changes', () => {
    const kv = memKV();
    const store = new SettingsStore(kv);
    store.set('renderDistance', 12);
    expect(new SettingsStore(kv).get().renderDistance).toBe(12);
  });
});
