import { TerrainMat } from './terrain';

/**
 * Digging tools (user, 2026-12-09: bare hands should feel like scraping a small hole with a tiny
 * shovel, not a tunnel bore; better shovels dig wider and faster). Until items exist (M8) the
 * player always has bare hands; the dev key T steps through the tiers.
 */
export interface DigTool {
  id: string;
  name: string;
  /** Brush radius in metres. */
  radius: number;
  /** How fast soft ground gives way while held (m/s of surface movement). */
  speed: number;
  /** Arm's reach with this tool (m). */
  reach: number;
  /** Speed multiplier on rock, basalt and ore. 0 = cannot break it at all. */
  hard: number;
  /**
   * Seconds one swing takes, and how far one scoop moves the surface (m). Digging is one scoop
   * per swing (user, 2026-12-10); a better shovel takes a bigger bite and swings a little quicker.
   * 0 = no swings: the tool carves continuously while held (the dev bore).
   */
  swing: number;
  bite: number;
}

export const DIG_TOOLS: readonly DigTool[] = [
  {
    id: 'hands',
    name: 'Bare hands',
    radius: 0.7,
    speed: 0.3,
    reach: 2.4,
    hard: 0,
    swing: 0.8,
    bite: 0.12,
  },
  {
    id: 'spade-wood',
    name: 'Driftwood spade',
    radius: 0.8,
    speed: 0.6,
    reach: 2.8,
    hard: 0,
    swing: 0.78,
    bite: 0.2,
  },
  {
    id: 'shovel-stone',
    name: 'Stone shovel',
    radius: 0.9,
    speed: 1.0,
    reach: 3,
    hard: 0.08,
    swing: 0.72,
    bite: 0.28,
  },
  {
    id: 'shovel-iron',
    name: 'Copper shovel',
    radius: 1.1,
    speed: 1.7,
    reach: 3.2,
    hard: 0.2,
    swing: 0.64,
    bite: 0.38,
  },
  {
    id: 'shovel-steel',
    name: 'Steel shovel',
    radius: 1.3,
    speed: 2.6,
    reach: 3.4,
    hard: 0.35,
    swing: 0.58,
    bite: 0.5,
  },
  // Dev and tests only: the old M3 brush.
  { id: 'bore', name: 'Bore (dev)', radius: 1.5, speed: 5, reach: 6, hard: 1, swing: 0, bite: 0 },
];

const HARD: ReadonlySet<number> = new Set([
  TerrainMat.Rock,
  TerrainMat.Basalt,
  TerrainMat.OreCopper,
  TerrainMat.OreIron,
  TerrainMat.OreBlackIron,
]);
/** Loose ground that moves a little easier than turf. */
const LOOSE: ReadonlySet<number> = new Set([
  TerrainMat.Sand,
  TerrainMat.DesertSand,
  TerrainMat.Mud,
  TerrainMat.Snow,
  TerrainMat.Ash,
]);

export function toolById(id: string): DigTool {
  return DIG_TOOLS.find((t) => t.id === id) ?? DIG_TOOLS[0]!;
}

/** Surface speed (m/s) of `tool` digging into `material`. 0 means the tool cannot break it. */
export function digSpeed(tool: DigTool, material: number): number {
  if (HARD.has(material)) return tool.speed * tool.hard;
  return tool.speed * (LOOSE.has(material) ? 1.35 : 1);
}
