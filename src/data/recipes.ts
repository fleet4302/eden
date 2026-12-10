/**
 * Recipes (M8.2; user, 2026-12-09): basic things by hand anywhere, the rest at a workbench or a
 * furnace, each taking a little time. A recipe shows up once you have picked up everything it is
 * made from.
 */
export interface Recipe {
  id: string;
  /** What you get: an item and how many. `effect` recipes change the player instead. */
  out: [string, number];
  needs: [string, number][];
  station?: 'workbench' | 'furnace';
  /** A tool kind you must be carrying (it is not used up). */
  tool?: 'axe' | 'pick';
  /** Seconds. */
  time: number;
  effect?: 'bigger-pack';
  name?: string;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'cord', out: ['cord', 1], needs: [['fibre', 3]], time: 1.5 },
  {
    id: 'spade-wood',
    out: ['spade-wood', 1],
    needs: [
      ['driftwood', 2],
      ['cord', 1],
    ],
    time: 3,
  },
  {
    id: 'axe-stone',
    out: ['axe-stone', 1],
    needs: [
      ['stick', 1],
      ['stone', 2],
      ['cord', 1],
    ],
    time: 3,
  },
  {
    id: 'pick-stone',
    out: ['pick-stone', 1],
    needs: [
      ['stick', 2],
      ['stone', 3],
      ['cord', 1],
    ],
    time: 3,
  },
  {
    id: 'shovel-stone',
    out: ['shovel-stone', 1],
    needs: [
      ['stick', 2],
      ['stone', 2],
      ['cord', 1],
    ],
    time: 3,
  },
  {
    id: 'plank-hand',
    out: ['plank', 2],
    needs: [['log', 1]],
    tool: 'axe',
    time: 4,
    name: 'Planks (split by axe)',
  },
  {
    id: 'plank-bench',
    out: ['plank', 4],
    needs: [['log', 1]],
    station: 'workbench',
    time: 2.5,
    name: 'Planks (sawn)',
  },
  {
    id: 'workbench',
    out: ['workbench', 1],
    needs: [
      ['plank', 6],
      ['stick', 4],
      ['cord', 2],
    ],
    time: 6,
  },
  {
    id: 'furnace',
    out: ['furnace', 1],
    needs: [
      ['stone', 12],
      ['plank', 4],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'satchel',
    out: ['cord', 0],
    needs: [
      ['reed', 8],
      ['cord', 4],
    ],
    station: 'workbench',
    time: 6,
    effect: 'bigger-pack',
    name: 'Woven satchel (bigger pack)',
  },
  {
    id: 'bar-copper',
    out: ['bar-copper', 1],
    needs: [
      ['ore-copper', 2],
      ['stick', 2],
    ],
    station: 'furnace',
    time: 6,
  },
  {
    id: 'axe-copper',
    out: ['axe-copper', 1],
    needs: [
      ['bar-copper', 2],
      ['stick', 1],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 5,
  },
  {
    id: 'pick-copper',
    out: ['pick-copper', 1],
    needs: [
      ['bar-copper', 3],
      ['stick', 2],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 5,
  },
  {
    id: 'shovel-copper',
    out: ['shovel-copper', 1],
    needs: [
      ['bar-copper', 2],
      ['stick', 2],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 5,
  },
];

/** Building costs (user: Rust-style tiers). Pieces go up as twig, then the hammer upgrades them. */
export const TIER_NAMES = ['Twig', 'Wood', 'Stone'] as const;
export function buildCost(kind: string): [string, number] {
  if (kind === 'workbench' || kind === 'furnace') return [kind, 1];
  if (kind === 'post' || kind === 'beam') return ['stick', 1];
  if (kind === 'block' || kind === 'foundation' || kind === 'trifoundation') return ['stick', 3];
  return ['stick', 2];
}
/** What it takes to raise a piece to `tier` (1 wood, 2 stone). */
export function upgradeCost(kind: string, tier: number): [string, number] {
  const small = kind === 'post' || kind === 'beam';
  return tier === 1 ? ['plank', small ? 1 : 2] : ['stone', small ? 2 : 4];
}
