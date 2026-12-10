import { describe, expect, it } from 'vitest';
import { Biome } from '../data/terrain';
import { WorldGen } from './density';
import { GRASS_STRIDE, GroundCover, PROP_STRIDE, PropType, placeProps } from './props';
import { NO_WATER } from './rivers';

const seed = 1337;
const gen = new WorldGen(seed);

/** Columns of a given biome near the origin (searched on a coarse grid). */
function columnsOf(biome: number, want: number) {
  const out = [];
  for (let z = -6000; z <= 6000 && out.length < want; z += 160)
    for (let x = -6000; x <= 6000 && out.length < want; x += 160) {
      const c = gen.sampleClimate(x, z);
      if (c.height < 4 || WorldGen.biome(c.temperature, c.humidity, c.height, c.blight) !== biome)
        continue;
      out.push(gen.sampleColumn(Math.floor(x / 32), Math.floor(z / 32)));
    }
  return out;
}

describe('placeProps', () => {
  it('is deterministic', () => {
    const col = columnsOf(Biome.AncientForest, 1)[0]!;
    const a = placeProps(seed, col);
    const b = placeProps(seed, new WorldGen(seed).sampleColumn(col.cx, col.cz));
    expect(a.props.length).toBeGreaterThan(0);
    expect([...b.props]).toEqual([...a.props]);
    expect([...b.grass]).toEqual([...a.grass]);
    expect([...placeProps(seed + 1, col).props]).not.toEqual([...a.props]);
  });

  it('never puts anything in water, in the sea or on steep ground', () => {
    let checked = 0;
    for (let cz = -40; cz <= 40; cz += 3)
      for (let cx = -40; cx <= 40; cx += 3) {
        const col = gen.sampleColumn(cx, cz);
        const p = placeProps(seed, col);
        for (const [arr, stride] of [
          [p.props, PROP_STRIDE],
          [p.grass, GRASS_STRIDE],
        ] as const)
          for (let i = 0; i < arr.length; i += stride) {
            const x = cx * 32 + arr[i]!;
            const z = cz * 32 + arr[i + 2]!;
            expect(arr[i]).toBeGreaterThanOrEqual(0);
            expect(arr[i]).toBeLessThan(32);
            const c = gen.sampleClimate(Math.round(x), Math.round(z));
            expect(c.water).toBe(NO_WATER);
            expect(c.height).toBeGreaterThan(0.3);
            // Stands on the ground (within the 0.25 m it is sunk, plus slope across a metre).
            expect(Math.abs(arr[i + 1]! - c.height)).toBeLessThan(1.6);
            checked++;
          }
      }
    expect(checked).toBeGreaterThan(500);
  });

  it('each biome grows what belongs there', () => {
    const count = (biome: number) => {
      const n = new Array<number>(8).fill(0);
      let grass = 0;
      const cols = columnsOf(biome, 6);
      expect(cols.length).toBeGreaterThan(0);
      for (const col of cols) {
        const p = placeProps(seed, col);
        for (let i = 0; i < p.props.length; i += PROP_STRIDE) n[p.props[i + 5]!]!++;
        grass += p.grass.length / GRASS_STRIDE;
      }
      return { n, grass: grass / cols.length, trees: n[0]! + n[1]! + n[2]! };
    };
    const forest = count(Biome.AncientForest);
    const desert = count(Biome.Desert);
    const pine = count(Biome.PineHighland);
    const blight = count(Biome.Blight);
    const grassland = count(Biome.Grassland);
    expect(forest.n[PropType.Ancient]).toBeGreaterThan(5);
    expect(forest.trees).toBeGreaterThan(desert.trees * 5 + 10);
    expect(desert.n[PropType.Thorn]).toBeGreaterThan(0);
    expect(desert.n[PropType.Pine]).toBe(0);
    expect(pine.n[PropType.Pine]).toBeGreaterThan(pine.n[PropType.Oak]! + 5);
    // (A column picked by its middle can overlap a neighbouring biome a little.)
    expect(blight.trees).toBeLessThan(blight.n[PropType.Dead]!);
    expect(blight.n[PropType.Dead]).toBeGreaterThan(0);
    // Thick grass on grassland, next to none in the desert.
    expect(grassland.grass).toBeGreaterThan(400);
    expect(desert.grass).toBeLessThan(grassland.grass / 6);
  });

  it('reeds stand by fresh water or in marsh, shells on the beach, flowers inland', () => {
    const seen = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let cz = -60; cz <= 60; cz += 3)
      for (let cx = -60; cx <= 60; cx += 3) {
        const col = gen.sampleColumn(cx, cz);
        const g = placeProps(seed, col).grass;
        for (let i = 0; i < g.length; i += GRASS_STRIDE) {
          const kind = g[i + 5]!;
          seen[kind]!++;
          const x = Math.round(cx * 32 + g[i]!);
          const z = Math.round(cz * 32 + g[i + 2]!);
          const c = gen.sampleClimate(x, z);
          if (kind === GroundCover.Shells) expect(c.height).toBeLessThan(2.4);
          if (kind === GroundCover.Flowers || kind === GroundCover.Heather)
            expect(c.height).toBeGreaterThanOrEqual(2.4);
          if (kind === GroundCover.Reeds) {
            const si = Math.round(g[i]!) + 1 + (Math.round(g[i + 2]!) + 1) * 34;
            const marsh = col.biome[si] === Biome.Marsh;
            const wet = [si - 1, si + 1, si - 34, si + 34].some(
              (q) => (col.water[q] ?? NO_WATER) > (col.height[q] ?? 0),
            );
            expect(wet || marsh).toBe(true);
          }
        }
      }
    expect(seen[GroundCover.Shells]).toBeGreaterThan(5);
    expect(seen[GroundCover.Flowers]! + seen[GroundCover.Heather]!).toBeGreaterThan(50);
    expect(seen[GroundCover.Reeds]).toBeGreaterThan(10);
  }, 30000);
});
