/**
 * Every item (M8). Items have a shape on the pack grid (user, 2026-12-09: a grid where things
 * take space and you turn them to fit), stack up to `stack`, and tools wear out for good.
 */
export interface ItemDef {
  id: string;
  name: string;
  /** Size on the grid, in squares. */
  w: number;
  h: number;
  stack: number;
  /** Swatch colour and a short label for the pack. */
  color: string;
  glyph: string;
  /** One line for the tooltip, in the game's voice. */
  desc: string;
  /** Tools: what they work on, how hard they hit, and how many uses they last. */
  tool?: { kind: 'axe' | 'pick' | 'shovel'; power: number; dig?: string };
  uses?: number;
}

const DESC: Record<string, string> = {
  stick: 'Dry enough to snap. Good for handles, kindling and twig walls.',
  stone: 'A fist of grey rock. Heavier than it looks.',
  flint: 'Dark and glassy. It keeps an edge.',
  fibre: 'Stripped from stems. Twists into cord.',
  reed: 'Hollow, straight and tough once dry.',
  shell: 'Tide-worn and hollow. Something lived in it once.',
  flower: 'Pale, and it does not smell of much.',
  driftwood: 'Salt-grey and light. The sea was done with it.',
  log: 'A length of trunk. Awkward to carry.',
  cord: 'Twisted fibre. Holds a tool head on, mostly.',
  plank: 'Split along the grain. Walls, floors, benches.',
  'ore-copper': 'Green-stained rock with metal in it.',
  'bar-copper': 'Still warm, in your head at least.',
  workbench: 'Somewhere to work that is not the ground.',
  furnace: 'Stacked stone with a hungry mouth.',
  'axe-stone': 'A stone lashed to a stick. Trees notice.',
  'pick-stone': 'Breaks boulders, slowly.',
  'spade-wood': 'A driftwood blade. Better than fingernails.',
  'shovel-stone': 'Bites deeper and can worry at rock.',
  'axe-copper': 'A proper edge. It bites twice as deep.',
  'pick-copper': 'Rock gives way to this.',
  'shovel-copper': 'A wide copper blade for real digging.',
};

const def = (
  id: string,
  name: string,
  w: number,
  h: number,
  stack: number,
  color: string,
  glyph: string,
  extra: Partial<ItemDef> = {},
): ItemDef => ({ id, name, w, h, stack, color, glyph, desc: DESC[id] ?? '', ...extra });

export const ITEM_LIST: readonly ItemDef[] = [
  def('stick', 'Stick', 1, 1, 10, '#7a5c3c', 'STK'),
  def('stone', 'Stone', 1, 1, 10, '#6c6a67', 'STN'),
  def('flint', 'Flint', 1, 1, 10, '#3b3d42', 'FLT'),
  def('fibre', 'Plant fibre', 1, 1, 20, '#6e7046', 'FIB'),
  def('reed', 'Reed', 1, 2, 10, '#5a5a38', 'RED'),
  def('shell', 'Shell', 1, 1, 10, '#c9c1b0', 'SHL'),
  def('flower', 'Pale flower', 1, 1, 10, '#cfc8b4', 'FLW'),
  def('driftwood', 'Driftwood', 1, 2, 5, '#8a8078', 'DFT'),
  def('log', 'Log', 1, 3, 1, '#5c452f', 'LOG'),
  def('cord', 'Cord', 1, 1, 10, '#8a7a52', 'CRD'),
  def('plank', 'Plank', 1, 2, 10, '#a5834f', 'PLK'),
  def('ore-copper', 'Copper ore', 1, 1, 10, '#5d7a6b', 'ORE'),
  def('bar-copper', 'Copper bar', 1, 1, 10, '#b06f43', 'BAR'),
  def('workbench', 'Workbench', 2, 2, 1, '#7d6646', 'WKB'),
  def('furnace', 'Furnace', 2, 2, 1, '#5b5957', 'FRN'),
  def('axe-stone', 'Stone axe', 1, 2, 1, '#8c8a86', 'AXE', {
    tool: { kind: 'axe', power: 2 },
    uses: 70,
  }),
  def('pick-stone', 'Stone pick', 2, 2, 1, '#8c8a86', 'PIK', {
    tool: { kind: 'pick', power: 2 },
    uses: 70,
  }),
  def('spade-wood', 'Driftwood spade', 1, 3, 1, '#9a8f84', 'SPD', {
    tool: { kind: 'shovel', power: 1, dig: 'spade-wood' },
    uses: 120,
  }),
  def('shovel-stone', 'Stone shovel', 1, 3, 1, '#77756f', 'SHV', {
    tool: { kind: 'shovel', power: 1, dig: 'shovel-stone' },
    uses: 220,
  }),
  def('axe-copper', 'Copper axe', 1, 2, 1, '#b06f43', 'AXE', {
    tool: { kind: 'axe', power: 4 },
    uses: 220,
  }),
  def('pick-copper', 'Copper pick', 2, 2, 1, '#b06f43', 'PIK', {
    tool: { kind: 'pick', power: 4 },
    uses: 220,
  }),
  def('shovel-copper', 'Copper shovel', 1, 3, 1, '#b06f43', 'SHV', {
    tool: { kind: 'shovel', power: 1, dig: 'shovel-iron' },
    uses: 500,
  }),
];

export const ITEMS: Readonly<Record<string, ItemDef>> = Object.fromEntries(
  ITEM_LIST.map((i) => [i.id, i]),
);

export function itemDef(id: string): ItemDef {
  const d = ITEMS[id];
  if (!d) throw new Error(`Unknown item ${id}`);
  return d;
}

/** The starting pack (user: small, upgradeable), and the size a woven satchel gives. */
export const PACK = { w: 6, h: 4, hotbar: 6 } as const;
export const PACK_BIG = { w: 8, h: 5 } as const;
/** Dug earth the pouch holds, in units (1 unit = 1 m³). */
export const POUCH_UNITS = 40;
