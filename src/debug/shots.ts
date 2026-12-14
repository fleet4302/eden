import type { Beasts } from '../game/beasts';
import type { SmallLife } from '../game/smallLife';
import type { Persona } from '../game/persona';
import type { Mire } from '../game/mire';
import type { ModelLibrary } from '../render/models';
import type { TitleScreen } from '../ui/title';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Vitals } from '../gameplay/Vitals';
import type { Bags } from '../render/bags';
import type { Bike } from '../gameplay/Bike';
import type { WeatherState } from '../gameplay/Weather';
import type { Homestead } from '../gameplay/Homestead';
import type { Animals } from '../gameplay/Animals';
import type { Night } from '../gameplay/Night';
import type { FishingSession } from '../gameplay/Fishing';
import type { Boat, Boats } from '../gameplay/Boats';
import type { Viewmodel } from '../render/viewmodel';
import type { Chips } from '../render/chips';
import type { FallingTrees } from '../render/fallingTrees';
import type { GameMenu } from '../ui/menu';
import type { Crafting } from '../gameplay/Crafting';
import type { Inventory } from '../gameplay/Inventory';
import type { Gathering } from '../gameplay/gather';
import type { InventoryUi } from '../ui/inventoryUi';
import type { BuildingView } from '../render/buildings';
import type { BuildStore } from '../building/BuildStore';
import type { Builder } from '../gameplay/Builder';
import type { CaveView } from '../render/caveView';
import type { Crabs } from '../render/crabs';
import type { GeneratedWorld } from '../world/baseWorld';
import type { TimeOfDay } from '../render/TimeOfDay';
import type { InputState } from '../core/input';
import type { FlyCamera } from '../entities/FlyCamera';
import type { Player } from '../entities/Player';
import type { Terraform } from '../gameplay/Terraform';
import type { TerrainCollider } from '../physics/collider';
import type { BodyKind, LooseBody, PhysicsWorld } from '../physics/PhysicsWorld';
import type { ChunkManager } from '../world/ChunkManager';
import type { EditStore } from '../world/edits';
import type { WaterSim } from '../world/waterSim';
import type { WaterView } from '../render/waterView';
import type { PropManager } from '../render/props';
import type { PlaceholderSites } from '../world/structures/sites';

/**
 * Signature shots (02 §5): the acceptance targets for the M2 look sign-off. Each is a fixed
 * camera relative to the placeholder lighthouse/shore sites, a fixed time of day and a fixed
 * animation time, so `npm run shots` is repeatable. Boats, docks and the built outpost join
 * shots 2, 3 and 5 when M4/M6 exist (user decision, see PROGRESS).
 */
export interface ShotPose {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface ShotDef {
  id: number;
  name: string;
  /** Day fraction (0.5 = noon). */
  time: number;
  /** Seconds of wave / cloud animation. */
  simTime: number;
  /** Beam direction as [along-shore, out-to-sea] weights. */
  beam: [number, number];
  /** Reference image to compare with (path inside the repo; git-ignored, never shipped). */
  reference: string;
  pose(s: PlaceholderSites): ShotPose;
}

export const SHOTS: readonly ShotDef[] = [
  {
    id: 1,
    name: 'noon-coast',
    time: 0.5,
    simTime: 3,
    beam: [1, 0.3],
    reference: 'reference/presskit/5_.png',
    pose: ({ lighthouse: l }) => ({
      pos: [l.x + l.seaX * 64 - l.seaZ * 36, 6, l.z + l.seaZ * 64 + l.seaX * 36],
      target: [l.x - l.seaZ * 6, l.y + 9, l.z + l.seaX * 6],
    }),
  },
  {
    id: 2,
    name: 'dusk-gloam',
    time: 0.778,
    simTime: 9,
    beam: [-0.3, 1],
    reference: 'reference/dusk.jpg',
    pose: ({ lighthouse: l }) => ({
      pos: [l.x + l.seaX * 58 + l.seaZ * 42, 3.2, l.z + l.seaZ * 58 - l.seaX * 42],
      target: [l.x + l.seaX * 10, l.y + 8, l.z + l.seaZ * 10],
    }),
  },
  {
    id: 3,
    name: 'night-lamp-pool',
    time: 0.93,
    simTime: 5,
    beam: [1, 0],
    reference: 'reference/night-lantern.jpg',
    pose: ({ shore: p }) => ({
      pos: [p.x + p.seaX * 15 - p.seaZ * 9, p.y + 2.4, p.z + p.seaZ * 15 + p.seaX * 9],
      target: [p.x + p.seaX * 2.5, p.y + 1.1, p.z + p.seaZ * 2.5],
    }),
  },
  {
    id: 4,
    name: 'lighthouse-beam',
    time: 0.87,
    simTime: 2,
    beam: [1, 0.25],
    reference: 'reference/lighthouse.jpg',
    pose: ({ lighthouse: l }) => ({
      pos: [l.x + l.seaX * 50 + l.seaZ * 26, 4.5, l.z + l.seaZ * 50 - l.seaX * 26],
      target: [l.x - l.seaZ * 7, l.y + 14, l.z + l.seaX * 7],
    }),
  },
  {
    id: 5,
    name: 'dawn-cove',
    time: 0.262,
    simTime: 7,
    beam: [0, -1],
    reference: 'reference/presskit/7_.png',
    pose: ({ lighthouse: l }) => ({
      pos: [l.x + l.seaX * 62 - l.seaZ * 70, 5, l.z + l.seaZ * 62 + l.seaX * 70],
      target: [l.x + l.seaZ * 10, l.y + 4, l.z - l.seaX * 10],
    }),
  },
];

export function getShot(id: number): ShotDef | undefined {
  return SHOTS.find((s) => s.id === id);
}

export interface FlyReport {
  distance: number;
  speed: number;
  seconds: number;
  frames: number;
  avgFps: number;
  /** Frame intervals (ms): what the player feels. Depends on the GPU. */
  frameMsP95: number;
  frameMsMax: number;
  hitchesOver50ms: number;
  /** Main-thread JS per frame (ms): update + chunk uploads + render submit. */
  jsMsAvg: number;
  jsMsP95: number;
  jsMsMax: number;
  jsOver50ms: number;
  jobMsAvg: number;
  jobMsMax: number;
  columnsLoaded: number;
  /** Chunk meshes alive (each owns one geometry). */
  geometriesStart: number;
  geometriesPeak: number;
  geometriesEnd: number;
  /** Geometries three.js has on the GPU at the end. */
  gpuGeometriesEnd: number;
  heapStartMb: number | null;
  heapEndMb: number | null;
  /** Columns still missing inside 60% of the render distance, worst case seen while flying. */
  worstMissingNear: number;
  renderer: string;
}

/** Global hook the Playwright scripts poll. */
export interface EdenHook {
  ready: boolean;
  frame: number;
  shot: number | null;
  error: string | null;
  flyReport?: FlyReport;
  /** The title screen while it is up (scripts/titletest.mjs). */
  title?: TitleScreen | null;
  audio?: AudioEngine;
  worldVersion?: number;
  /** Live game objects for the M3 play test (scripts/m3test.mjs). Absent in shots/fly test. */
  game?: {
    player: Player;
    input: InputState;
    terraform: Terraform;
    edits: EditStore;
    chunks: ChunkManager;
    collider: TerrainCollider;
    fly: FlyCamera;
    water: WaterSim;
    physics: PhysicsWorld;
    props: PropManager;
    dropObject: (kind: BodyKind) => LooseBody;
    crabs: Crabs;
    gulls: { count: number; standing: number; startled: boolean };
    coast: () => number;
    poolFish: { count: number };
    caveView: CaveView;
    caveDepth: () => number;
    generated: GeneratedWorld;
    crows: { count: number; standing: number };
    sparrows: { count: number; standing: number };
    squirrels: { count: number; calm: number };
    mire: Mire;
    beasts: Beasts;
    life: SmallLife;
    persona: Persona;
    models: ModelLibrary;
    wood: () => number;
    surf: { bursts: number };
    tod: TimeOfDay;
    build: BuildStore;
    inventory: Inventory;
    gathering: Gathering;
    viewmodel: Viewmodel;
    chips: Chips;
    falling: FallingTrees;
    menu: () => GameMenu | null;
    highlight: { mesh: { visible: boolean } };
    audio: AudioEngine;
    vitals: Vitals;
    bags: Bags;
    boats: Boats;
    board: (b: Boat) => void;
    leaveBoat: () => void;
    riding: () => Boat | null;
    night: Night;
    animals: Animals;
    homestead: Homestead;
    bikes: Bike[];
    cycling: () => Bike | null;
    weather: () => WeatherState;
    weatherAt: (clock: number) => WeatherState;
    clock: (set?: number) => number;
    raining: () => boolean;
    dark: () => number;
    cast: (x: number, z: number) => void;
    fishing: () => FishingSession | null;
    depthAt: (x: number, z: number) => number;
    day: () => number;
    aim: () => { kind: string; label: string } | null;
    simTime: () => number;
    crafting: Crafting;
    invUi: () => InventoryUi | null;
    buildView: BuildingView;
    builder: Builder;
    waterView: WaterView;
    densityAt: (x: number, y: number, z: number) => number;
    waterAt: (x: number, z: number) => { level: number; flowX: number; flowZ: number };
    save: () => Promise<void>;
    steps: () => number;
    mode: () => 'walk' | 'fly';
    setMode: (m: 'walk' | 'fly') => void;
  };
}

declare global {
  interface Window {
    __EDEN__?: EdenHook;
  }
}
