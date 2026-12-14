import { fishItem, SPECIES } from '../gameplay/Fishing';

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
  /** Eating or drinking it gives this much (M8.3). */
  food?: { food: number; water: number; health?: number };
  /** Binds a wound. */
  bandage?: boolean;
  /** Launches this kind of boat when used on open water (M9). */
  boat?: string;
  /** Casts a line when used on water (M10). */
  rod?: boolean;
  /** Held in the hand it lights this many metres around you (M11). */
  light?: number;
  /** Fires rounds (M12): which gun it is. */
  gun?: string;
  /** Put down on the ground as a campfire (M13). */
  place?: 'fire' | 'bike' | 'trap' | 'decor' | 'mirror';
  /** Cuts a carcass up properly (animal pass). */
  knife?: boolean;
  /** Draws snake venom. */
  cure?: boolean;
  /** Read it and it teaches a way of making clothes. */
  pattern?: boolean;
  /** A map: held, it points at the nearest thing worth finding. */
  map?: boolean;
  /** Planted, it grows this crop. */
  seed?: string;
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
  berries: 'Dark and sour. They stain everything.',
  root: 'Pale reed root. Filling, in a joyless way.',
  mushroom:
    'Tan caps from under the trees. Something has been nibbling them, which is a good sign.',
  palecap: 'Bone white, with a dark ring under the cap. Nothing has touched them.',
  'pale-resin': 'Amber, warm to the hand, from the blight. It has not set, and does not.',
  bandage: 'Twisted fibre and a flat leaf. It stops the worst of it.',
  raft: 'Logs and cord. It floats, which is the main thing.',
  rod: 'A stick, a cord, a bent shell hook. The rest is patience.',
  'bike-frame': 'Plank and copper, braced where it will take the knocks.',
  'bike-wheel': 'A fat wooden rim bound in hide. It rolls over what would stop a cart.',
  bike: 'Ugly, heavy, and three times as fast as walking.',
  campfire: 'Stones in a ring and something to burn. The dark stops at its edge.',
  'seed-berry': 'Pips picked out of berries. Push them into the ground and wait.',
  'seed-root': 'A cutting of reed root with an eye on it.',
  meat: 'Dark, lean, still warm. Cook it.',
  'cooked-meat': 'Burnt at the edges. You will not find better.',
  hide: 'Scraped and stiff. It keeps the wind out.',
  'gun-receiver': 'The part that holds the bang. Filed by hand, so no two are alike.',
  'gun-barrel-short': 'A short copper tube, bored as straight as you could manage.',
  'gun-barrel-long': 'A long copper tube. Straighter than the short one, you hope.',
  'gun-grip': 'Wood and cord, cut to your hand.',
  'gun-stock': 'Shaped plank, wrapped in hide where the cheek goes.',
  pistol: 'Loud enough to be heard a long way off. Think before you use it.',
  rifle: 'It reaches across a valley. So does the sound.',
  round: 'Copper, flint dust, and more work than it looks.',
  torch: 'Pitchy fibre on a stick. It holds the dark back about as far as you can spit.',
  lantern: 'Copper, shell panes, a wick. Things stay at the edge of it.',
  'cooked-fish': 'Charred outside, white inside. The best thing you own.',
  skiff: 'Planked and pitched. It goes where you point it.',
  'shovel-stone': 'Bites deeper and can worry at rock.',
  'axe-copper': 'A proper edge. It bites twice as deep.',
  'pick-copper': 'Rock gives way to this.',
  'shovel-copper': 'A wide copper blade for real digging.',
  bone: 'Split for the marrow already, by something.',
  feather: 'Barred brown. Light enough to forget you have it.',
  drumstick: 'Raw bird. Small, and worth the plucking.',
  'cooked-bird': 'Crisp skin. It is gone too soon.',
  egg: 'Warm from under her. Better cooked, fine raw.',
  'egg-fried': 'Done on a hot stone.',
  milk: 'Warm, with a taste of the animal.',
  wool: 'Greasy and full of burrs. Warm when spun.',
  honey: 'Dark comb. Worth the stings.',
  wheat: 'Ears gone wild. Stock will follow you for it.',
  'game-small': 'Limp and still warm. It can wait until camp.',
  'game-bird': 'A brace of feathers and not much else until it is plucked.',
  knife: 'A copper blade in a wooden grip. It opens a carcass properly.',
  beartrap: 'Copper jaws on a spring. It does not care whose leg.',
  poultice: 'Chewed leaf bound in fibre. It draws what a snake put in.',
  'old-relic': 'Worked metal, older than the ruins. Something thought it worth guarding.',
  pattern: 'A scrap of cloth with the cutting marked on it. Somebody dressed well once.',
  'map-hand': 'Inked from memory by someone who walked it. One mark is fresher than the rest.',
  mirror: 'Polished copper in a frame. It shows you what the island has done.',
  'trophy-stag': 'The head and the rack. It wants a wall.',
  'trophy-elk': 'A spread of antler wider than a door.',
  'trophy-goat': 'Two horns swept back and a look of contempt.',
  'trophy-boar': 'Tusks first. It died angry.',
  'trophy-bear': 'A head the size of your chest.',
  'trophy-wolf': 'The grin stays on it.',
  'trophy-lion': 'Mane and all. Nobody will believe you otherwise.',
  'trophy-greatbear': 'The old bear of the cave. It takes two hands to lift.',
  'trophy-greatcat': 'Pale as the rock it lived in.',
  'trophy-oldone': 'A crown of branching bone. There was never a face under it.',
  'rug-bear': 'A whole bearskin, claws on.',
  'rug-wolf': 'Grey, coarse, and warm underfoot.',
  'rug-lion': 'Tawny, with the mane left on.',
  'pelt-fox': 'Red going to white at the tip.',
  'pelt-lynx': 'Spotted, thick, and very soft.',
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
  def('berries', 'Berries', 1, 1, 10, '#4a2338', 'BRY', { food: { food: 12, water: 5 } }),
  def('mushroom', 'Mushrooms', 1, 1, 10, '#c9b28a', 'MSH', { food: { food: 9, water: 2 } }),
  // From the blight only. Nothing is made of it yet (the item pass will decide what).
  def('pale-resin', 'Pale resin', 1, 1, 10, '#c2a24e', 'RSN'),
  // Not food. Eating them is a mistake you can make once or twice.
  def('palecap', 'Pale caps', 1, 1, 10, '#d9d6c4', 'PCP', {
    food: { food: 3, water: 0, health: -18 },
  }),
  def('root', 'Reed root', 1, 1, 10, '#b7a98a', 'ROT', { food: { food: 20, water: 2 } }),
  def('bandage', 'Bandage', 1, 1, 5, '#b9ae93', 'BND', { bandage: true }),
  def('raft', 'Raft', 2, 3, 1, '#5c452f', 'RFT', { boat: 'raft' }),
  def('skiff', 'Skiff', 2, 4, 1, '#6f5334', 'SKF', { boat: 'skiff' }),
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
  def('bike-frame', 'Bicycle frame', 3, 2, 1, '#7a5c3c', 'BFR'),
  def('bike-wheel', 'Fat wheel', 2, 2, 2, '#22201d', 'BWH'),
  def('bike', 'Bicycle', 3, 3, 1, '#7a5c3c', 'BIK', { place: 'bike' }),
  def('campfire', 'Campfire', 2, 2, 1, '#6c6a67', 'CFR', { place: 'fire' }),
  def('seed-berry', 'Berry seeds', 1, 1, 20, '#3a1c2c', 'SDB', { seed: 'berry' }),
  def('seed-root', 'Root cutting', 1, 1, 20, '#9a8c70', 'SDR', { seed: 'root' }),
  def('meat', 'Raw meat', 1, 1, 5, '#7a2f2a', 'MEA', { food: { food: 10, water: 2 } }),
  def('cooked-meat', 'Cooked meat', 1, 1, 5, '#6b4630', 'CKM', { food: { food: 45, water: 2 } }),
  def('hide', 'Hide', 2, 2, 3, '#8a6a4a', 'HID'),
  def('gun-receiver', 'Receiver', 1, 1, 1, '#8a5a36', 'RCV'),
  def('gun-barrel-short', 'Short barrel', 1, 1, 1, '#b06f43', 'BRS'),
  def('gun-barrel-long', 'Long barrel', 1, 3, 1, '#b06f43', 'BRL'),
  def('gun-grip', 'Grip', 1, 1, 1, '#7a5c3c', 'GRP'),
  def('gun-stock', 'Stock', 1, 2, 1, '#7a5c3c', 'STK'),
  def('pistol', 'Pistol', 2, 1, 1, '#8a5a36', 'PST', { gun: 'pistol' }),
  def('rifle', 'Rifle', 1, 4, 1, '#7a5c3c', 'RFL', { gun: 'rifle' }),
  def('round', 'Round', 1, 1, 20, '#c98a3a', 'RND'),
  def('rod', 'Fishing rod', 1, 3, 1, '#7a5c3c', 'ROD', { rod: true }),
  def('torch', 'Torch', 1, 2, 1, '#c98a3a', 'TCH', { light: 8 }),
  def('lantern', 'Lantern', 1, 2, 1, '#b06f43', 'LNT', { light: 13 }),
  def('cooked-fish', 'Cooked fish', 2, 1, 5, '#b58a5a', 'CKF', { food: { food: 34, water: 4 } }),
  // Animal pass.
  def('bone', 'Bone', 1, 2, 10, '#cfc6ad', 'BON'),
  def('feather', 'Feathers', 1, 1, 20, '#6b5a48', 'FTH'),
  def('drumstick', 'Raw bird', 1, 1, 5, '#b98a72', 'BRD', { food: { food: 6, water: 1 } }),
  def('cooked-bird', 'Roast bird', 1, 1, 5, '#8a5a36', 'RBD', { food: { food: 30, water: 2 } }),
  def('egg', 'Egg', 1, 1, 10, '#d8cfb8', 'EGG', { food: { food: 12, water: 3 } }),
  def('egg-fried', 'Fried egg', 1, 1, 5, '#d9c070', 'FEG', { food: { food: 24, water: 2 } }),
  def('milk', 'Milk', 1, 1, 5, '#e2dccb', 'MLK', { food: { food: 14, water: 26 } }),
  def('wool', 'Wool', 1, 1, 10, '#bdb5a0', 'WOL'),
  def('honey', 'Honeycomb', 1, 1, 5, '#b9862f', 'HNY', { food: { food: 30, water: 0, health: 4 } }),
  def('wheat', 'Wild wheat', 1, 1, 20, '#b39a55', 'WHT'),
  def('game-small', 'Small game', 1, 2, 3, '#8a7a64', 'GAM'),
  def('game-bird', 'Game bird', 1, 2, 3, '#5a4a38', 'GBD'),
  def('knife', 'Knife', 1, 2, 1, '#b06f43', 'KNF', { knife: true, uses: 120 }),
  def('beartrap', 'Bear trap', 2, 2, 1, '#6b5a48', 'TRP', { place: 'trap' }),
  def('poultice', 'Poultice', 1, 1, 5, '#6e7046', 'PLT', { cure: true }),
  def('old-relic', 'Old relic', 1, 1, 5, '#b9a14e', 'RLC'),
  def('pattern', 'Clothing pattern', 1, 1, 5, '#a8977c', 'PTN', { pattern: true }),
  def('map-hand', 'Hand-drawn map', 1, 1, 1, '#b9a98a', 'MAP', { map: true }),
  def('mirror', 'Mirror', 1, 2, 1, '#b06f43', 'MIR', { place: 'mirror' }),
  ...(
    [
      ['trophy-stag', 'Stag head', '#7d6248'],
      ['trophy-elk', 'Elk antlers', '#6b5a48'],
      ['trophy-goat', 'Goat horns', '#cfc8b6'],
      ['trophy-boar', 'Boar head', '#3d3229'],
      ['trophy-bear', 'Bear head', '#3d2f24'],
      ['trophy-wolf', 'Wolf head', '#5d5e5a'],
      ['trophy-lion', 'Lion head', '#b08a4e'],
      ['trophy-greatbear', 'Head of the old bear', '#2a221c'],
      ['trophy-greatcat', 'Head of the pale cat', '#b9b3a0'],
      ['trophy-oldone', 'Crown of bone', '#cfc8b4'],
    ] as const
  ).map(([id, name, colour]) => def(id, name, 2, 2, 1, colour, 'TPH', { place: 'decor' })),
  ...(
    [
      ['rug-bear', 'Bearskin', '#3d2f24'],
      ['rug-wolf', 'Wolfskin', '#5d5e5a'],
      ['rug-lion', 'Lionskin', '#b08a4e'],
      ['pelt-fox', 'Fox pelt', '#a0552c'],
      ['pelt-lynx', 'Lynx pelt', '#a3936c'],
    ] as const
  ).map(([id, name, colour]) => def(id, name, 2, 2, 1, colour, 'RUG', { place: 'decor' })),
  // One item per species (M10): raw fish is poor eating until it has seen a fire.
  ...SPECIES.map((s) =>
    def(
      fishItem(s.id),
      s.name,
      s.size[0],
      s.size[1],
      s.size[0] * s.size[1] > 1 ? 1 : 5,
      s.color,
      'FSH',
      {
        food: { food: Math.round(s.food * 0.35), water: 2 },
        desc: `${s.rarity >= 3 ? 'Not many have seen one. ' : ''}Better cooked.`,
      },
    ),
  ),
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
