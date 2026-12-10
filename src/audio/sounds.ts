/**
 * Every recorded sound in the game (feel pass C). All are CC0 recordings by Kenney
 * (kenney.nl): Impact Sounds, RPG Audio and Interface Sounds, converted to small mono MP3s in
 * public/audio (see public/audio/CREDITS.txt). Wind, sea, crickets and the title screen's
 * sputter and sting are made in code (src/audio/AudioEngine.ts).
 */
export type Bus = 'effects' | 'ambience' | 'ui';
export interface SoundSet {
  /** Number of takes: files are `<name>-<n>.mp3`. One is picked at random each time. */
  takes: number;
  bus: Bus;
  gain: number;
}

export const SOUNDS = {
  'step-grass': { takes: 5, bus: 'effects', gain: 0.5 },
  'step-stone': { takes: 5, bus: 'effects', gain: 0.5 },
  'step-snow': { takes: 5, bus: 'effects', gain: 0.5 },
  'step-wood': { takes: 5, bus: 'effects', gain: 0.55 },
  'step-sand': { takes: 5, bus: 'effects', gain: 0.4 },
  dig: { takes: 5, bus: 'effects', gain: 0.9 },
  pat: { takes: 4, bus: 'effects', gain: 0.7 },
  chop: { takes: 5, bus: 'effects', gain: 1 },
  knock: { takes: 4, bus: 'effects', gain: 0.8 },
  plank: { takes: 4, bus: 'effects', gain: 0.9 },
  mine: { takes: 5, bus: 'effects', gain: 0.9 },
  thud: { takes: 4, bus: 'effects', gain: 0.8 },
  clink: { takes: 4, bus: 'effects', gain: 0.7 },
  metal: { takes: 3, bus: 'effects', gain: 0.6 },
  creak: { takes: 3, bus: 'effects', gain: 0.7 },
  'door-open': { takes: 2, bus: 'effects', gain: 0.8 },
  'door-close': { takes: 4, bus: 'effects', gain: 0.8 },
  cloth: { takes: 4, bus: 'effects', gain: 0.6 },
  take: { takes: 3, bus: 'effects', gain: 0.7 },
  'pack-open': { takes: 1, bus: 'ui', gain: 0.6 },
  'pack-close': { takes: 1, bus: 'ui', gain: 0.6 },
  craft: { takes: 3, bus: 'effects', gain: 0.7 },
  latch: { takes: 1, bus: 'effects', gain: 0.7 },
  page: { takes: 3, bus: 'ui', gain: 0.5 },
  'ui-click': { takes: 3, bus: 'ui', gain: 0.5 },
  'ui-select': { takes: 3, bus: 'ui', gain: 0.45 },
  'ui-switch': { takes: 2, bus: 'ui', gain: 0.5 },
  'ui-drop': { takes: 2, bus: 'ui', gain: 0.5 },
  'ui-error': { takes: 1, bus: 'ui', gain: 0.5 },
  'ui-open': { takes: 1, bus: 'ui', gain: 0.5 },
  'ui-close': { takes: 1, bus: 'ui', gain: 0.5 },
  'ui-tick': { takes: 2, bus: 'ui', gain: 0.35 },
  'ui-scratch': { takes: 3, bus: 'ui', gain: 0.4 },
} as const satisfies Record<string, SoundSet>;
export type SoundName = keyof typeof SOUNDS;
