import { CONFIG } from '../data/config';

/** Parsed URL params: ?seed=123&shot=3&time=0.8&debug=1&nofog=1&perf=0 (03 §11). */
export interface UrlParams {
  seed: number;
  shot: number | null;
  time: number | null; // 0..1 time of day (used from M2)
  debug: boolean;
  nofog: boolean;
  perf: boolean | null; // null = use settings
  /** Autopilot fly test: metres to fly in a straight line (+X). */
  fly: number | null;
  /** Autopilot speed in m/s. */
  flySpeed: number;
  /** Force touch controls on (1) or off (0); null = detect. */
  touch: boolean | null;
  /** Start with this digging tool (dev and tests), e.g. ?tool=bore. */
  tool: string | null;
  /** The URL names a seed (tests and links skip the title screen). */
  seedGiven: boolean;
  /** Force the title screen on (1) or off (0); null = shown unless a seed is given. */
  title: boolean | null;
  /** No hunger, cold, drowning or fall damage (tests of other things). */
  god: boolean;
}

function num(v: string | null): number | null {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bool(v: string | null): boolean | null {
  if (v === null) return null;
  return v === '' || v === '1' || v === 'true';
}

export function parseParams(search: string): UrlParams {
  const p = new URLSearchParams(search);
  const shot = num(p.get('shot'));
  const time = num(p.get('time'));
  return {
    seed: Math.trunc(num(p.get('seed')) ?? CONFIG.defaultSeed),
    shot: shot === null ? null : Math.trunc(shot),
    time: time === null ? null : Math.min(1, Math.max(0, time)),
    debug: bool(p.get('debug')) ?? false,
    nofog: bool(p.get('nofog')) ?? false,
    perf: bool(p.get('perf')),
    fly: num(p.get('fly')),
    flySpeed: Math.max(1, num(p.get('flyspeed')) ?? 160),
    touch: bool(p.get('touch')),
    tool: p.get('tool'),
    seedGiven: num(p.get('seed')) !== null,
    title: bool(p.get('title')),
    god: bool(p.get('god')) ?? false,
  };
}
