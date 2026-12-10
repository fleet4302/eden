import { GroundCover, PropType } from '../world/props';
import { PROP_RULES } from './gather';

/**
 * The words shown beside the crosshair for the thing you are looking at (feel pass C; user,
 * 2026-12-10: "anything that you would press use on is highlighted ... and it says pick up/use/
 * whatever is relevant"). Null means there is nothing to do with it.
 */
export function propPrompt(type: number, tool: string | null): string | null {
  const rule = PROP_RULES[type];
  if (!rule) return null;
  const tree = type === PropType.Oak || type === PropType.Ancient || type === PropType.Pine;
  if (tree) return tool === 'axe' ? 'Chop tree' : 'Needs an axe';
  if (type === PropType.Dead) return tool === 'axe' ? 'Chop dead tree' : 'Break off branches';
  if (type === PropType.Rock) return tool === 'pick' ? 'Mine rock' : 'Break rock';
  if (type === PropType.Driftwood) return 'Pick up driftwood';
  return 'Strip bush';
}

export function coverPrompt(kind: number): string | null {
  if (kind === GroundCover.Flowers) return 'Pick flowers';
  if (kind === GroundCover.Reeds) return 'Cut reeds';
  if (kind === GroundCover.Shells) return 'Pick up shells';
  if (kind === GroundCover.Heather) return 'Pick heather';
  return null;
}

/** A quick touch that barely moved is a tap; anything else is a look drag. */
export function isTap(dx: number, dy: number, ms: number): boolean {
  return ms < 320 && Math.hypot(dx, dy) < 12;
}

/** The stick pushed right to its rim means run (the Sprint button is gone). */
export function stickSprints(x: number, y: number): boolean {
  return Math.hypot(x, y) > 0.93 && y > 0.3;
}
