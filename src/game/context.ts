import type { Vector3 } from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import type { SoundName } from '../audio/sounds';
import type { BuildStore } from '../building/BuildStore';
import type { Input } from '../core/input';
import type { UrlParams } from '../debug/params';
import type { MoveIntent, Player } from '../entities/Player';
import type { Inventory } from '../gameplay/Inventory';
import type { Vitals } from '../gameplay/Vitals';
import type { WeatherState } from '../gameplay/Weather';
import type { TerrainCollider } from '../physics/collider';
import type { Chips } from '../render/chips';
import type { PointLightPool } from '../render/lighting';
import type { TimeOfDay } from '../render/TimeOfDay';
import type { Viewmodel } from '../render/viewmodel';
import type { GeneratedWorld } from '../world/baseWorld';

/**
 * What every gameplay system needs from the game around it. `src/main.ts` builds one of these
 * and hands it to each system in `src/game/`, so a system can be read (and tested) without the
 * two thousand lines that used to surround it.
 */
export interface GameCtx {
  readonly params: UrlParams;
  readonly touch: boolean;
  readonly player: Player;
  readonly input: Input;
  /** What the player is asking to do this tick. */
  readonly intent: MoveIntent;
  readonly collider: TerrainCollider;
  readonly generated: GeneratedWorld;
  readonly inventory: Inventory;
  readonly vitals: Vitals;
  readonly tod: TimeOfDay;
  readonly lights: PointLightPool;
  readonly buildStore: BuildStore;
  readonly audio: AudioEngine;
  readonly viewmodel: Viewmodel;
  readonly chips: Chips;
  /** Scratch vector holding the player's eye position (refreshed by whoever needs it). */
  readonly eye: Vector3;
  readonly play: (name: SoundName, gain?: number, rate?: number) => void;
  /** A line on the screen for a few seconds; `warn` colours it. */
  readonly flash: (text: string, warn?: boolean) => void;
  /** Seconds of simulated time since the page loaded. */
  readonly simTime: () => number;
  /** The sky right now. */
  readonly weather: () => WeatherState;
  /** Height of the water's surface at a point. */
  readonly levelAt: (x: number, z: number) => number;
  /** Metres of water at a point: 0 on land or where the ground is not loaded yet. */
  readonly depthAt: (x: number, z: number) => number;
  /** Something loud happened: the night's things and the animals both hear it. */
  readonly noise: (x: number, z: number, loudness: number) => void;
  /** Put gathered or dropped items in the pack, with the pick-up sound and message. */
  readonly collect: (yields: [string, number][]) => void;
}
