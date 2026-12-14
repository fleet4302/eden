import { hash32 } from '../core/hash';
import { GroundCover, PropType } from '../world/props';
import { fishItem } from './Fishing';

/** What gathering from a plant or rock takes and gives (M8). */
export interface GatherRule {
  /** Tool it needs; 'hand' means anything works. */
  needs: 'hand' | 'axe' | 'pick';
  /** Hits by hand to finish it. A fitting tool hits harder. */
  hp: number;
  /** Items you get: [item, least, most]. */
  yields: [string, number, number][];
  /** Trees also drop this many logs that fall to the ground. */
  logs?: number;
  /** Better yields with the right tool in hand. */
  withTool?: { kind: 'axe' | 'pick'; yields: [string, number, number][]; logs?: number };
}

export const PROP_RULES: Record<number, GatherRule> = {
  [PropType.Oak]: { needs: 'axe', hp: 12, yields: [['stick', 2, 4]], logs: 2 },
  [PropType.Ancient]: { needs: 'axe', hp: 30, yields: [['stick', 4, 6]], logs: 5 },
  [PropType.Pine]: { needs: 'axe', hp: 12, yields: [['stick', 2, 3]], logs: 2 },
  [PropType.Dead]: {
    needs: 'hand',
    hp: 4,
    yields: [['stick', 3, 4]],
    withTool: { kind: 'axe', yields: [['stick', 3, 5]], logs: 1 },
  },
  [PropType.Bush]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['stick', 1, 2],
      ['fibre', 2, 3],
      ['berries', 1, 3],
    ],
  },
  [PropType.Rock]: {
    needs: 'hand',
    hp: 4,
    yields: [
      ['stone', 2, 2],
      ['flint', 0, 1],
    ],
    withTool: {
      kind: 'pick',
      yields: [
        ['stone', 5, 7],
        ['flint', 1, 2],
        ['ore-copper', 0, 2],
      ],
    },
  },
  [PropType.Thorn]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['stick', 1, 1],
      ['fibre', 1, 2],
    ],
  },
  [PropType.Driftwood]: {
    needs: 'hand',
    hp: 1,
    yields: [
      ['driftwood', 1, 1],
      ['stick', 0, 1],
    ],
  },
  // Coast pass: wrecks and jetties are timber for the taking, flotsam is a small windfall.
  [PropType.Wreck]: {
    needs: 'hand',
    hp: 8,
    yields: [
      ['plank', 1, 2],
      ['cord', 0, 1],
    ],
    withTool: {
      kind: 'axe',
      yields: [
        ['plank', 3, 5],
        ['cord', 1, 2],
      ],
    },
  },
  [PropType.Jetty]: {
    needs: 'hand',
    hp: 10,
    yields: [['plank', 1, 2]],
    withTool: { kind: 'axe', yields: [['plank', 3, 4]], logs: 2 },
  },
  [PropType.Flotsam]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['cord', 1, 2],
      ['plank', 0, 2],
      ['bandage', 0, 1],
      ['round', 0, 1],
    ],
  },
  [PropType.BlackRock]: {
    needs: 'hand',
    hp: 5,
    yields: [
      ['stone', 2, 3],
      ['flint', 0, 1],
    ],
    withTool: {
      kind: 'pick',
      yields: [
        ['stone', 5, 8],
        ['flint', 1, 2],
      ],
    },
  },
  // A ship's hold: the one real windfall on a shore. She stays where she is once searched.
  [PropType.Hulk]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['plank', 2, 4],
      ['cord', 2, 3],
      ['bar-copper', 1, 2],
      ['round', 2, 5],
      ['bandage', 1, 2],
      ['lantern', 0, 1],
    ],
  },
  // Forest pass: the green wood and the ancient one.
  [PropType.Beech]: { needs: 'axe', hp: 14, yields: [['stick', 2, 4]], logs: 3 },
  [PropType.Birch]: {
    needs: 'axe',
    hp: 8,
    yields: [
      ['stick', 2, 3],
      ['fibre', 1, 2],
    ],
    logs: 1,
  },
  [PropType.Giant]: { needs: 'axe', hp: 60, yields: [['stick', 6, 8]], logs: 8 },
  [PropType.CharmTree]: {
    needs: 'axe',
    hp: 30,
    yields: [
      ['stick', 4, 6],
      ['cord', 1, 2],
    ],
    logs: 5,
  },
  [PropType.Log]: {
    needs: 'hand',
    hp: 4,
    yields: [
      ['stick', 2, 3],
      ['mushroom', 0, 2],
    ],
    withTool: {
      kind: 'axe',
      yields: [
        ['stick', 2, 4],
        ['mushroom', 0, 2],
      ],
      logs: 1,
    },
  },
  [PropType.Stump]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['stick', 1, 2],
      ['mushroom', 0, 1],
    ],
  },
  [PropType.MossBoulder]: {
    needs: 'hand',
    hp: 5,
    yields: [
      ['stone', 2, 3],
      ['fibre', 1, 1],
    ],
    withTool: {
      kind: 'pick',
      yields: [
        ['stone', 5, 8],
        ['flint', 1, 2],
        ['ore-copper', 0, 2],
      ],
    },
  },
  [PropType.Bramble]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['berries', 2, 4],
      ['fibre', 1, 2],
      ['stick', 0, 1],
    ],
  },
  // What people left: small windfalls, and the uneasy sense that they left in a hurry.
  [PropType.Camp]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['cord', 1, 2],
      ['bandage', 0, 1],
      ['torch', 0, 1],
      ['cooked-meat', 0, 1],
      ['round', 0, 1],
      ['plank', 0, 1],
    ],
  },
  [PropType.FireRing]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['stone', 2, 3],
      ['stick', 1, 2],
      ['flint', 0, 1],
    ],
  },
  [PropType.Hide]: {
    needs: 'hand',
    hp: 4,
    yields: [
      ['stick', 4, 6],
      ['cord', 1, 2],
      ['round', 0, 2],
    ],
  },
  [PropType.Snare]: {
    needs: 'hand',
    hp: 1,
    yields: [
      ['cord', 1, 1],
      ['stick', 1, 1],
      ['meat', 0, 1],
    ],
  },
  // Marsh pass.
  [PropType.ReedBed]: {
    needs: 'hand',
    hp: 1,
    yields: [
      ['reed', 2, 3],
      ['fibre', 1, 2],
      ['root', 0, 1],
    ],
  },
  [PropType.DrownedTree]: {
    needs: 'hand',
    hp: 4,
    yields: [['stick', 2, 4]],
    withTool: { kind: 'axe', yields: [['stick', 3, 5]], logs: 1 },
  },
  [PropType.Willow]: {
    needs: 'axe',
    hp: 10,
    yields: [
      ['stick', 3, 4],
      ['fibre', 1, 2],
    ],
    logs: 1,
  },
  [PropType.PeatCutting]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['stick', 1, 2],
      ['hide', 0, 1],
      ['cord', 0, 1],
      ['bar-copper', 0, 1],
    ],
  },
  [PropType.Boardwalk]: {
    needs: 'hand',
    hp: 8,
    yields: [['plank', 1, 2]],
    withTool: { kind: 'axe', yields: [['plank', 2, 4]] },
  },
  [PropType.StiltHut]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['cord', 1, 2],
      ['cooked-fish', 0, 2],
      ['bandage', 0, 1],
      ['round', 0, 2],
      ['lantern', 0, 1],
    ],
  },
  [PropType.EelTrap]: {
    needs: 'hand',
    hp: 1,
    yields: [
      [fishItem('nighteel'), 0, 2],
      ['cord', 1, 1],
    ],
  },
  [PropType.Punt]: {
    needs: 'hand',
    hp: 6,
    yields: [['plank', 1, 2]],
    withTool: { kind: 'axe', yields: [['plank', 3, 4]] },
  },
  // Things given to the water. Taking them is allowed; it does not feel allowed.
  [PropType.Offering]: {
    needs: 'hand',
    hp: 1,
    yields: [
      ['bar-copper', 1, 2],
      ['shell', 0, 1],
    ],
  },
  // Blight pass: nothing here is food. Pale resin is found nowhere else.
  [PropType.PaleGrowth]: { needs: 'hand', hp: 2, yields: [['fibre', 1, 2]] },
  [PropType.Pod]: { needs: 'hand', hp: 2, yields: [['pale-resin', 1, 2]] },
  [PropType.VeinedTree]: {
    needs: 'axe',
    hp: 12,
    yields: [
      ['stick', 2, 3],
      ['pale-resin', 0, 1],
    ],
    logs: 1,
  },
  [PropType.Tendril]: { needs: 'axe', hp: 40, yields: [['pale-resin', 3, 5]] },
  [PropType.Farmhouse]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['plank', 1, 2],
      ['cord', 0, 1],
      ['bandage', 0, 1],
      ['round', 0, 2],
      ['torch', 0, 1],
      ['bar-copper', 0, 1],
    ],
  },
  [PropType.Cart]: {
    needs: 'hand',
    hp: 3,
    yields: [
      ['plank', 1, 3],
      ['cord', 1, 2],
      ['bar-copper', 0, 1],
    ],
  },
  [PropType.Carcass]: {
    needs: 'hand',
    hp: 2,
    yields: [
      ['hide', 0, 1],
      ['pale-resin', 0, 1],
    ],
  },
  [PropType.Fence]: {
    needs: 'hand',
    hp: 4,
    yields: [['stick', 2, 3]],
    withTool: { kind: 'axe', yields: [['plank', 1, 2]] },
  },
  [PropType.Heart]: { needs: 'axe', hp: 80, yields: [['pale-resin', 6, 9]] },
  [PropType.TidePool]: {
    needs: 'hand',
    hp: 1,
    yields: [
      ['shell', 1, 2],
      [fishItem('sprat'), 1, 2],
    ],
  },
};

/** Small ground cover is simply picked. */
export const COVER_YIELDS: Record<number, [string, number, number][]> = {
  [GroundCover.Reeds]: [
    ['reed', 1, 2],
    ['fibre', 1, 1],
    ['root', 0, 1],
  ],
  [GroundCover.Shells]: [['shell', 1, 2]],
  [GroundCover.Flowers]: [['flower', 1, 1]],
  [GroundCover.Heather]: [['fibre', 1, 1]],
  [GroundCover.Kelp]: [['fibre', 1, 2]],
  [GroundCover.Pebbles]: [
    ['stone', 1, 1],
    ['flint', 0, 1],
  ],
  [GroundCover.Marram]: [['fibre', 1, 1]],
  [GroundCover.Fern]: [['fibre', 1, 2]],
  [GroundCover.Mushroom]: [['mushroom', 1, 3]],
  [GroundCover.PaleCap]: [['palecap', 1, 2]],
  [GroundCover.LeafLitter]: [['fibre', 1, 1]],
};

export const targetKey = (x: number, y: number, z: number) =>
  `${Math.round(x)},${Math.round(y)},${Math.round(z)}`;

/** Roll a yield list for one target: the same plant always gives the same. */
export function rollYields(
  list: [string, number, number][],
  x: number,
  y: number,
  z: number,
): [string, number][] {
  const out: [string, number][] = [];
  list.forEach(([item, lo, hi], i) => {
    const r = hash32(Math.round(x), Math.round(y), Math.round(z), 0x6a7 + i) / 4294967296;
    const n = lo + Math.floor(r * (hi - lo + 1));
    if (n > 0) out.push([item, n]);
  });
  return out;
}

export interface HitResult {
  /** 'need' = wrong tool; 'hit' = damaged; 'done' = finished, take the yields. */
  state: 'need' | 'hit' | 'done';
  needs?: 'axe' | 'pick';
  yields?: [string, number][];
  logs?: number;
  /** The tool did the work and should wear. */
  usedTool: boolean;
}

/**
 * Hits on plants and rocks (M8): remembers how battered each one is and which are gone for good.
 */
export class Gathering {
  private readonly damage = new Map<string, number>();
  /** Things already taken; they stay gone (saved with the world). */
  readonly gone = new Set<string>();

  isGone(x: number, y: number, z: number): boolean {
    return this.gone.has(`${x},${y},${z}`);
  }

  /** One swing at a prop with whatever is in hand. */
  hit(
    type: number,
    x: number,
    y: number,
    z: number,
    tool: { kind: string; power: number } | null,
  ): HitResult {
    const rule = PROP_RULES[type];
    if (!rule) return { state: 'need', usedTool: false };
    const fitting =
      tool !== null && (tool.kind === rule.needs || tool.kind === rule.withTool?.kind);
    if (rule.needs !== 'hand' && !fitting)
      return { state: 'need', needs: rule.needs, usedTool: false };
    const key = targetKey(x, y, z);
    const dealt = (this.damage.get(key) ?? 0) + (fitting ? tool.power * 2 : 1);
    if (dealt < rule.hp) {
      this.damage.set(key, dealt);
      return { state: 'hit', usedTool: fitting };
    }
    this.damage.delete(key);
    const best = fitting && rule.withTool ? rule.withTool : rule;
    const logs = best.logs ?? rule.logs;
    return {
      state: 'done',
      yields: rollYields(best.yields, x, y, z),
      usedTool: fitting,
      ...(logs ? { logs } : {}),
    };
  }

  /** Mark a target taken. */
  remove(x: number, y: number, z: number): void {
    this.gone.add(targetKey(x, y, z));
  }

  save(): string[] {
    return [...this.gone];
  }

  load(list: readonly string[]): void {
    this.gone.clear();
    for (const k of list) if (typeof k === 'string') this.gone.add(k);
  }
}
