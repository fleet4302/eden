import { GroundCover, PropType } from '../world/props';
import { PROP_RULES } from './gather';

/**
 * The words shown beside the crosshair for the thing you are looking at (feel pass C; user,
 * 2026-12-10: "anything that you would press use on is highlighted ... and it says pick up/use/
 * whatever is relevant"). Null means there is nothing to do with it.
 */
export function propPrompt(type: number, tool: string | null): string | null {
  // Things that are not gathered at all.
  if (type === PropType.PaintedRock) return 'Study the paintings';
  if (type === PropType.StandingStone) return 'Study the markings';
  if (type === PropType.ForestPool) return 'Drink';
  const rule = PROP_RULES[type];
  if (!rule) return null;
  const tree =
    type === PropType.Oak ||
    type === PropType.Ancient ||
    type === PropType.Pine ||
    type === PropType.Beech ||
    type === PropType.Birch ||
    type === PropType.Giant ||
    type === PropType.CharmTree ||
    type === PropType.Willow ||
    type === PropType.VeinedTree;
  if (tree) return tool === 'axe' ? 'Chop tree' : 'Needs an axe';
  if (type === PropType.Dead) return tool === 'axe' ? 'Chop dead tree' : 'Break off branches';
  if (type === PropType.Rock || type === PropType.BlackRock || type === PropType.MossBoulder)
    return tool === 'pick' ? 'Mine rock' : 'Break rock';
  if (type === PropType.Driftwood) return 'Pick up driftwood';
  if (type === PropType.Wreck) return tool === 'axe' ? 'Break up the wreck' : 'Pull planks loose';
  if (type === PropType.Jetty) return tool === 'axe' ? 'Break up the jetty' : 'Pull planks loose';
  if (type === PropType.Flotsam) return 'Search the flotsam';
  if (type === PropType.Hulk) return 'Search the hold';
  if (type === PropType.TidePool) return 'Search the tide pool';
  if (type === PropType.Log) return tool === 'axe' ? 'Chop up the log' : 'Break off branches';
  if (type === PropType.Stump) return 'Break up the stump';
  if (type === PropType.Bramble) return 'Pick the bramble';
  if (type === PropType.Camp) return 'Search the camp';
  if (type === PropType.FireRing) return 'Rake through the ashes';
  if (type === PropType.Hide) return 'Search the hide';
  if (type === PropType.Snare) return 'Take the snare';
  if (type === PropType.ReedBed) return 'Cut reeds';
  if (type === PropType.DrownedTree)
    return tool === 'axe' ? 'Chop dead tree' : 'Break off branches';
  if (type === PropType.PeatCutting) return 'Search the peat cutting';
  if (type === PropType.Boardwalk || type === PropType.Punt)
    return tool === 'axe' ? 'Break it up' : 'Pull planks loose';
  if (type === PropType.StiltHut) return 'Search the chest';
  if (type === PropType.EelTrap) return 'Empty the eel trap';
  if (type === PropType.Offering) return 'Take what was given';
  if (type === PropType.PaleGrowth) return 'Tear up the growth';
  if (type === PropType.Pod) return 'Split the pod';
  if (type === PropType.Tendril) return tool === 'axe' ? 'Cut the tendril' : 'Needs an axe';
  if (type === PropType.Farmhouse) return 'Search the table';
  if (type === PropType.Cart) return 'Search the cart';
  if (type === PropType.Carcass) return 'Search the carcass';
  if (type === PropType.Fence) return tool === 'axe' ? 'Break up the fence' : 'Pull rails loose';
  if (type === PropType.Heart) return tool === 'axe' ? 'Cut into the heart' : 'Needs an axe';
  return 'Strip bush';
}

export function coverPrompt(kind: number): string | null {
  if (kind === GroundCover.Flowers) return 'Pick flowers';
  if (kind === GroundCover.Reeds) return 'Cut reeds';
  if (kind === GroundCover.Shells) return 'Pick up shells';
  if (kind === GroundCover.Heather) return 'Pick heather';
  if (kind === GroundCover.Kelp) return 'Gather kelp';
  if (kind === GroundCover.Pebbles) return 'Pick up pebbles';
  if (kind === GroundCover.Marram) return 'Cut dune grass';
  if (kind === GroundCover.Fern) return 'Cut fern';
  if (kind === GroundCover.Mushroom) return 'Pick mushrooms';
  if (kind === GroundCover.PaleCap) return 'Pick pale caps';
  if (kind === GroundCover.LeafLitter) return 'Gather dry leaves';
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
