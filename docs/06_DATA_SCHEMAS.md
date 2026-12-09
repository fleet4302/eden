# 06 — Data Schemas (starting point; extend, don't break)

```ts
// ---------- Terrain ----------
export const enum TerrainMat { Air=0, Grass, MoorGrass, Dirt, Sand, Mud, Rock, Basalt, Snow,
  OreCopper, OreIron, OreBlackIron }

// ---------- Building pieces ----------
type ShapeId = 'block'|'slab'|'stair'|'wedge'|'pillar'|'wall'|'floor'|'window'|'door'|'fence'|'ladder';
type PieceMat = 'driftwood'|'plank'|'cobble'|'cutstone'|'brick'|'thatch'|'slate'|'iron';
interface PieceInstance {
  shape: ShapeId; mat: PieceMat;
  rot: 0|1|2|3;             // yaw in 90° steps
  flip?: boolean;           // upside-down stairs/wedges
  sub: [0|1, 0|1, 0|1];     // 0.5 m sub-grid offset inside the 1 m cell
  entityId?: string;        // functional pieces (chest, furnace, lantern, lighthouseCore)
}

// ---------- Items ----------
interface ItemDef {
  id: string; name: string;
  shape: number[][];        // 1 = occupied, e.g. [[1,1],[1,0]] (L shape); pack grid units
  maxStack: number;         // 1 for fish/tools
  tags: string[];           // 'fuel','food','tool:pick','fish','ore'...
  tool?: { kind:'pick'|'shovel'|'axe'|'rod'|'net'; tier:number; durability:number };
  food?: { hunger:number; panic?:number };
  places?: { piece?: ShapeId; mat?: PieceMat; entity?: string };
}
interface ItemStack { id: string; count: number; durability?: number; aberrant?: boolean }
interface GridInventory {
  w: number; h: number;
  entries: { stack: ItemStack; x: number; y: number; rot: 0|1|2|3 }[];
}

// ---------- Crafting ----------
interface Recipe {
  id: string; station: 'hand'|'workbench'|'furnace'|'smoker'|'shipwright'|'lensGrinder';
  inputs: { id?: string; tag?: string; count: number }[];
  output: { id: string; count: number };
  unlockedBy: string[];     // item ids whose first pickup unlocks the recipe
  time?: number;            // seconds at a station
}

// ---------- Fish ----------
interface FishDef extends ItemDef {
  biomes: string[]; depth: [number, number]; time: ('day'|'dusk'|'night')[];
  equipment: 'rod'|'net'|'pot'|'deepline'; difficulty: number;   // ring speed/arc
  aberrantChance: number; oil: number;
}

// ---------- Lighthouse ----------
interface LighthouseState {
  id: string;               // 'ruin:rx,rz' for generated, uuid for built
  pos: [number,number,number];
  kind: 'ruin'|'built'; status: 'dark'|'lit';
  fuel: number;             // seconds of burn
  safeRadius: number; fogRadius: number; name?: string;
}

// ---------- Save ----------
interface SaveMeta { version: number; seed: number; created: number; playTime: number; dayTime: number; dayCount: number }
interface ChunkSave { key: string; densityEdits: Uint8Array /* packed idx,int8,mat */; pieces: [number, PieceInstance][] }
```

Data files live in `src/data/*.ts` (typed constants, not JSON, for type safety):
`items.ts`, `recipes.ts`, `fish.ts`, `biomes.ts`, `pieces.ts`, `palette.ts` (ALL colours, sourced from
`taste/` once it exists), `timeOfDay.ts` (the gradient table).
