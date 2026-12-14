import { fishItem, SPECIES } from '../gameplay/Fishing';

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
  /** 'fire' is a campfire or a furnace: anything you can cook on. */
  station?: 'workbench' | 'furnace' | 'fire';
  /** A tool kind you must be carrying (it is not used up). */
  tool?: 'axe' | 'pick';
  /** Seconds. */
  time: number;
  effect?: 'bigger-pack';
  name?: string;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'cord', out: ['cord', 1], needs: [['fibre', 3]], time: 1.5 },
  { id: 'bandage', out: ['bandage', 1], needs: [['fibre', 4]], time: 2 },
  {
    id: 'raft',
    out: ['raft', 1],
    needs: [
      ['log', 3],
      ['cord', 3],
    ],
    time: 6,
  },
  {
    id: 'skiff',
    out: ['skiff', 1],
    needs: [
      ['plank', 10],
      ['cord', 4],
      ['bar-copper', 2],
    ],
    station: 'workbench',
    time: 10,
  },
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
  {
    id: 'bike-frame',
    out: ['bike-frame', 1],
    needs: [
      ['plank', 4],
      ['bar-copper', 2],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'bike-wheel',
    out: ['bike-wheel', 1],
    needs: [
      ['plank', 2],
      ['hide', 1],
      ['cord', 2],
    ],
    station: 'workbench',
    time: 6,
  },
  {
    id: 'bike',
    out: ['bike', 1],
    needs: [
      ['bike-frame', 1],
      ['bike-wheel', 2],
      ['cord', 2],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'campfire',
    out: ['campfire', 1],
    needs: [
      ['stick', 4],
      ['stone', 3],
    ],
    time: 3,
  },
  {
    id: 'seed-berry',
    name: 'Save berry seeds',
    out: ['seed-berry', 2],
    needs: [['berries', 2]],
    time: 1.5,
  },
  {
    id: 'seed-root',
    name: 'Cut a root for planting',
    out: ['seed-root', 1],
    needs: [['root', 1]],
    time: 1.5,
  },
  {
    id: 'cook-meat',
    name: 'Cook meat',
    out: ['cooked-meat', 1],
    needs: [['meat', 1]],
    station: 'fire',
    time: 4,
  },
  // Animal pass.
  {
    id: 'cook-bird',
    name: 'Roast bird',
    out: ['cooked-bird', 1],
    needs: [['drumstick', 1]],
    station: 'fire',
    time: 4,
  },
  {
    id: 'fry-egg',
    name: 'Fry egg',
    out: ['egg-fried', 1],
    needs: [['egg', 1]],
    station: 'fire',
    time: 2,
  },
  {
    id: 'dress-game',
    name: 'Dress small game',
    out: ['meat', 2],
    needs: [['game-small', 1]],
    time: 4,
  },
  {
    id: 'pluck-bird',
    name: 'Pluck game bird',
    out: ['drumstick', 2],
    needs: [['game-bird', 1]],
    time: 4,
  },
  {
    id: 'knife',
    out: ['knife', 1],
    needs: [
      ['bar-copper', 1],
      ['stick', 1],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 6,
  },
  {
    id: 'beartrap',
    out: ['beartrap', 1],
    needs: [
      ['bar-copper', 3],
      ['cord', 2],
    ],
    station: 'workbench',
    time: 10,
  },
  {
    id: 'poultice',
    out: ['poultice', 1],
    needs: [
      ['flower', 2],
      ['fibre', 1],
    ],
    time: 3,
  },
  {
    id: 'mirror',
    out: ['mirror', 1],
    needs: [
      ['bar-copper', 2],
      ['plank', 1],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'gun-receiver',
    out: ['gun-receiver', 1],
    needs: [
      ['bar-copper', 3],
      ['flint', 1],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'gun-barrel-short',
    out: ['gun-barrel-short', 1],
    needs: [['bar-copper', 2]],
    station: 'furnace',
    time: 6,
  },
  {
    id: 'gun-barrel-long',
    out: ['gun-barrel-long', 1],
    needs: [['bar-copper', 4]],
    station: 'furnace',
    time: 10,
  },
  {
    id: 'gun-grip',
    out: ['gun-grip', 1],
    needs: [
      ['plank', 1],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 3,
  },
  {
    id: 'gun-stock',
    out: ['gun-stock', 1],
    needs: [
      ['plank', 3],
      ['hide', 1],
    ],
    station: 'workbench',
    time: 6,
  },
  {
    id: 'pistol',
    out: ['pistol', 1],
    needs: [
      ['gun-receiver', 1],
      ['gun-barrel-short', 1],
      ['gun-grip', 1],
    ],
    station: 'workbench',
    time: 6,
  },
  {
    id: 'rifle',
    out: ['rifle', 1],
    needs: [
      ['gun-receiver', 1],
      ['gun-barrel-long', 1],
      ['gun-stock', 1],
    ],
    station: 'workbench',
    time: 8,
  },
  {
    id: 'round',
    out: ['round', 4],
    needs: [
      ['bar-copper', 1],
      ['flint', 2],
    ],
    station: 'workbench',
    time: 5,
  },
  {
    id: 'torch',
    out: ['torch', 1],
    needs: [
      ['stick', 1],
      ['fibre', 2],
    ],
    time: 2,
  },
  {
    id: 'lantern',
    out: ['lantern', 1],
    needs: [
      ['bar-copper', 1],
      ['shell', 2],
      ['cord', 1],
    ],
    station: 'workbench',
    time: 6,
  },
  {
    id: 'rod',
    out: ['rod', 1],
    needs: [
      ['stick', 2],
      ['cord', 2],
      ['shell', 1],
    ],
    time: 4,
  },
  // Any fish cooks at the furnace; bigger fish make more meals.
  ...SPECIES.map((s): Recipe => ({
    id: `cook-${s.id}`,
    name: `Cook ${s.name.toLowerCase()}`,
    out: ['cooked-fish', Math.max(1, Math.round(s.food / 28))],
    needs: [[fishItem(s.id), 1]],
    station: 'fire',
    time: 4,
  })),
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
