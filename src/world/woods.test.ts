import { describe, expect, it } from 'vitest';
import { Biome, TerrainMat } from '../data/terrain';
import { groundColour } from '../meshing/chunkMesh';
import { ambientMix } from '../render/ambient';
import { WorldGen } from './density';
import {
  GRASS_STRIDE,
  GroundCover,
  isGlade,
  patch,
  PROP_STRIDE,
  PROP_TYPES,
  PropType,
  placeProps,
} from './props';

const seed = 1337;
const gen = new WorldGen(seed);

/** Every column of a biome on a coarse grid round the origin, up to `want`. */
function columnsOf(biome: number, want: number) {
  const out = [];
  for (let z = -7000; z <= 7000 && out.length < want; z += 96)
    for (let x = -7000; x <= 7000 && out.length < want; x += 96) {
      const c = gen.sampleClimate(x, z);
      if (c.height < 5 || WorldGen.biome(c.temperature, c.humidity, c.height, c.blight) !== biome)
        continue;
      out.push(gen.sampleColumn(Math.floor(x / 32), Math.floor(z / 32)));
    }
  return out;
}

function census(biome: number, want: number) {
  const n = new Array<number>(PROP_TYPES).fill(0);
  const cover = new Array<number>(20).fill(0);
  const cols = columnsOf(biome, want);
  for (const col of cols) {
    const p = placeProps(seed, col);
    for (let i = 0; i < p.props.length; i += PROP_STRIDE) n[p.props[i + 5]!]!++;
    for (let i = 0; i < p.grass.length; i += GRASS_STRIDE) cover[p.grass[i + 5]!]!++;
  }
  return { n, cover, cols: cols.length };
}

describe('the woods (forest pass)', () => {
  const forest = census(Biome.Forest, 220);
  const ancient = census(Biome.AncientForest, 220);

  it('both kinds of wood exist, and they are different woods', () => {
    expect(forest.cols).toBeGreaterThan(60);
    expect(ancient.cols).toBeGreaterThan(60);
    // The green forest: beech, oak and birch, no giants.
    expect(forest.n[PropType.Beech]!).toBeGreaterThan(forest.cols * 2);
    expect(forest.n[PropType.Birch]!).toBeGreaterThan(forest.cols);
    // (A column on the border of the two woods can hold a few of the other's trees.)
    expect(forest.n[PropType.Giant]!).toBeLessThan(forest.n[PropType.Beech]! / 30);
    // The ancient one: giants and the old many-armed trees, no birch.
    expect(ancient.n[PropType.Giant]!).toBeGreaterThan(ancient.cols * 0.5);
    expect(ancient.n[PropType.Ancient]!).toBeGreaterThan(ancient.n[PropType.Giant]!);
    expect(ancient.n[PropType.Birch]!).toBeLessThan(ancient.n[PropType.Ancient]! / 30);
    expect(ancient.n[PropType.CharmTree]!).toBeGreaterThan(0);
    expect(ancient.n[PropType.CharmTree]!).toBeLessThan(ancient.n[PropType.Ancient]! / 4);
  });

  it('the floor is full: logs, stumps, boulders, bramble, ferns, fungi, leaves', () => {
    for (const w of [forest, ancient]) {
      for (const t of [PropType.Log, PropType.Stump, PropType.MossBoulder, PropType.Bramble])
        expect(w.n[t]!, `prop ${t}`).toBeGreaterThan(w.cols * 0.2);
      for (const k of [GroundCover.Fern, GroundCover.LeafLitter, GroundCover.Mushroom])
        expect(w.cover[k]!, `cover ${k}`).toBeGreaterThan(w.cols * 2);
      expect(w.cover[GroundCover.PaleCap]!).toBeGreaterThan(0);
      // More that is good to eat than is not.
      expect(w.cover[GroundCover.Mushroom]!).toBeGreaterThan(w.cover[GroundCover.PaleCap]!);
    }
    expect(ancient.cover[GroundCover.Fern]! / ancient.cols).toBeGreaterThan(
      forest.cover[GroundCover.Fern]! / forest.cols,
    );
  });

  it('people were here, thinly: camps, hides, snares, fire rings, marker stones, old signs', () => {
    const all = forest.n.map((v, i) => v + ancient.n[i]!);
    const cols = forest.cols + ancient.cols;
    for (const t of [
      PropType.Camp,
      PropType.Hide,
      PropType.Snare,
      PropType.FireRing,
      PropType.Waymarker,
      PropType.StandingStone,
      PropType.ForestPool,
    ]) {
      expect(all[t]!, `prop ${t}`).toBeGreaterThan(0);
      // Finds, not furniture: well under one of each per column.
      expect(all[t]!, `prop ${t}`).toBeLessThan(cols * (t === PropType.ForestPool ? 3 : 0.5));
    }
  });

  it('paintings are not left out of doors: they are in caves', () => {
    expect(forest.n[PropType.PaintedRock]! + ancient.n[PropType.PaintedRock]!).toBe(0);
  });

  it('a cart track is kept clear and a glade is open', () => {
    let onTrack = 0;
    let trackSamples = 0;
    let inGlade = 0;
    let gladeTrees = 0;
    let outTrees = 0;
    let outside = 0;
    const tree = (t: number) =>
      t === PropType.Beech || t === PropType.Oak || t === PropType.Birch || t === PropType.Giant;
    for (const col of columnsOf(Biome.Forest, 160)) {
      for (let i = 0; i < 34 * 34; i++) if (col.track[i]! > 0.3) trackSamples++;
      const p = placeProps(seed, col).props;
      for (let i = 0; i < p.length; i += PROP_STRIDE) {
        const lx = Math.round(p[i]!) + 1;
        const lz = Math.round(p[i + 2]!) + 1;
        const type = p[i + 5]!;
        if (col.track[lx + lz * 34]! > 0.3 && type !== PropType.Waymarker) onTrack++;
        const open = isGlade(seed, col.cx * 32 + p[i]!, col.cz * 32 + p[i + 2]!);
        if (tree(type)) {
          if (open) gladeTrees++;
          else outTrees++;
        }
      }
      for (let k = 0; k < 16; k++) {
        if (isGlade(seed, col.cx * 32 + (k % 4) * 8 + 4, col.cz * 32 + Math.floor(k / 4) * 8 + 4))
          inGlade++;
        else outside++;
      }
    }
    expect(trackSamples).toBeGreaterThan(100);
    expect(onTrack).toBe(0);
    // Glades are a minority of the wood, and bare of trees.
    expect(inGlade).toBeGreaterThan(0);
    expect(inGlade).toBeLessThan(outside / 2);
    // (Bar the odd one where the wood gives way to other country inside a glade.)
    expect(gladeTrees).toBeLessThan(outTrees / 100);
    expect(outTrees).toBeGreaterThan(500);
  });

  it('patch is smooth and stays in range', () => {
    let last = patch(seed, 0, 0, 40, 7);
    for (let x = 0.5; x < 400; x += 0.5) {
      const v = patch(seed, x, 13, 40, 7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(v - last)).toBeLessThan(0.05);
      last = v;
    }
  });

  it('the land is shaped: ravines, crags and hollows only in the woods', () => {
    let ravineDrop = 0;
    let crag = 0;
    let hollow = 0;
    for (const col of columnsOf(Biome.Forest, 200)) {
      for (let i = 0; i < 34 * 34; i += 5) {
        if (col.crag[i]! > 0.8) crag++;
        if (col.hollow[i]! > 0.8) hollow++;
      }
      ravineDrop = Math.max(ravineDrop, col.hMax - col.hMin);
    }
    expect(crag).toBeGreaterThan(20);
    expect(hollow).toBeGreaterThan(20);
    expect(ravineDrop).toBeGreaterThan(8);
    for (const col of columnsOf(Biome.Moor, 30))
      for (let i = 0; i < 34 * 34; i += 9) {
        expect(col.crag[i]).toBe(0);
        expect(col.track[i]).toBe(0);
      }
  });

  it('each wood has its own ground: green turf with leaf drifts; dark floor with moss', () => {
    const turf = groundColour(TerrainMat.Grass, Biome.Forest, 0, 0, true);
    const litter = groundColour(TerrainMat.Grass, Biome.Forest, -0.8, 0, true);
    const plain = groundColour(TerrainMat.Grass, Biome.Grassland, 0, 0, true);
    // Greener than open grassland.
    expect(turf[1] - turf[0]).toBeGreaterThan(plain[1] - plain[0] + 20);
    expect(litter).not.toEqual(turf);
    const floor = groundColour(TerrainMat.ForestFloor, Biome.AncientForest, -0.5, 0, true);
    const moss = groundColour(TerrainMat.ForestFloor, Biome.AncientForest, 0.6, 0, true);
    expect(floor[0] + floor[1] + floor[2]).toBeLessThan(turf[0] + turf[1] + turf[2]);
    expect(moss[1]).toBeGreaterThan(floor[1]);
    // Moss lies on top of rock in the old wood, not on its sheer faces.
    const top = groundColour(TerrainMat.Rock, Biome.AncientForest, 0, 0, true);
    const face = groundColour(TerrainMat.Rock, Biome.AncientForest, 0, 0, false);
    expect(top).not.toEqual(face);
    // Ruts either side of the middle of a track.
    const rut = groundColour(TerrainMat.Dirt, Biome.Forest, 0, 0.7, true);
    const mid = groundColour(TerrainMat.Dirt, Biome.Forest, 0, 0.95, true);
    expect(rut).not.toEqual(mid);
  });

  it('moths come out in the woods at dusk, not at noon or in the open', () => {
    expect(ambientMix(Biome.Forest, 0.5, 10, false).moths).toBeGreaterThan(0.5);
    expect(ambientMix(Biome.AncientForest, 0.5, 10, false).moths).toBeGreaterThan(0.5);
    expect(ambientMix(Biome.Forest, 1, 10, false).moths).toBe(0);
    expect(ambientMix(Biome.Grassland, 0.5, 10, false).moths).toBe(0);
    // And the green forest has butterflies by day.
    expect(ambientMix(Biome.Forest, 1, 10, false).butterflies).toBeGreaterThan(0.5);
  });
});
