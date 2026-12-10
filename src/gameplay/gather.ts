import { hash32 } from '../core/hash';
import { GroundCover, PropType } from '../world/props';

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
};

/** Small ground cover is simply picked. */
export const COVER_YIELDS: Record<number, [string, number, number][]> = {
  [GroundCover.Reeds]: [
    ['reed', 1, 2],
    ['fibre', 1, 1],
  ],
  [GroundCover.Shells]: [['shell', 1, 2]],
  [GroundCover.Flowers]: [['flower', 1, 1]],
  [GroundCover.Heather]: [['fibre', 1, 1]],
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
