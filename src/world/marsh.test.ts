import { describe, expect, it } from 'vitest';
import { Biome, TerrainMat } from '../data/terrain';
import { GEN } from './biomes';
import { GeneratedWorld } from './baseWorld';
import { WorldGen } from './density';
import { placeProps, PROP_STRIDE, PropType } from './props';

/** Chunks (32 m) of a biome that are land, nearest the origin first. */
function chunksOf(gen: WorldGen, biome: number, land: (h: number) => boolean): [number, number][] {
  const out: [number, number, number][] = [];
  for (let cz = -70; cz <= 70; cz += 2)
    for (let cx = -70; cx <= 70; cx += 2) {
      const x = cx * 32 + 16;
      const z = cz * 32 + 16;
      if (gen.biomeAt(x, z) === biome && land(gen.height(x, z)))
        out.push([cx, cz, Math.hypot(cx, cz)]);
    }
  return out.sort((a, b) => a[2] - b[2]).map(([cx, cz]) => [cx, cz]);
}

function census(seed: number, gen: WorldGen, chunks: [number, number][]): Map<number, number> {
  const n = new Map<number, number>();
  for (const [cx, cz] of chunks) {
    const p = placeProps(seed, gen.sampleColumn(cx, cz)).props;
    for (let i = 0; i < p.length; i += PROP_STRIDE) n.set(p[i + 5]!, (n.get(p[i + 5]!) ?? 0) + 1);
  }
  return n;
}

describe('the marsh', () => {
  const seed = 1337;
  const gen = new WorldGen(seed);
  const chunks = chunksOf(gen, Biome.Marsh, (h) => h > -2.7 && h < 2);

  it('is flat wet country: open water, a wet margin, firm ground, and holes deeper than they look', () => {
    expect(chunks.length).toBeGreaterThan(10);
    let water = 0;
    let margin = 0;
    let firm = 0;
    let sink = 0;
    let high = 0;
    let n = 0;
    for (const [cx, cz] of chunks) {
      const col = gen.sampleColumn(cx, cz);
      for (let k = 0; k < col.height.length; k += 5) {
        if (col.biome[k] !== Biome.Marsh) continue;
        const h = col.height[k]!;
        // Marsh by climate runs out under the sea; that is not marsh.
        if (h < -8) continue;
        n++;
        if (h < -0.2) water++;
        else if (h < 0.9) margin++;
        else firm++;
        if (h < -GEN.marsh.pool.depth - 1) sink++;
        if (h > 4) high++;
      }
    }
    expect(water / n).toBeGreaterThan(0.15);
    expect(margin / n).toBeGreaterThan(0.1);
    expect(firm / n).toBeGreaterThan(0.1);
    expect(sink).toBeGreaterThan(3);
    // Sinkholes are the exception, and nothing in a marsh stands high.
    expect(sink / n).toBeLessThan(0.2);
    expect(high).toBe(0);
  });

  it('has mud under its pools, not sand', () => {
    const world = new GeneratedWorld(seed);
    let mud = 0;
    let sand = 0;
    for (const [cx, cz] of chunks.slice(0, 12))
      for (let x = 0; x < 32; x += 4)
        for (let z = 0; z < 32; z += 4) {
          const wx = cx * 32 + x;
          const wz = cz * 32 + z;
          if (gen.biomeAt(wx, wz) !== Biome.Marsh) continue;
          const h = gen.height(wx, wz);
          if (h > -0.5 || h < -3) continue;
          const m = world.material(wx, Math.floor(h), wz);
          if (m === TerrainMat.Mud) mud++;
          else if (m === TerrainMat.Sand) sand++;
        }
    expect(mud).toBeGreaterThan(10);
    expect(sand).toBe(0);
  });

  it('holds reeds, drowned trees and willows, and what people left: walks, traps, punts, poles, huts', () => {
    const n = census(seed, gen, chunks);
    const count = (t: number) => n.get(t) ?? 0;
    expect(count(PropType.ReedBed)).toBeGreaterThan(40);
    expect(count(PropType.Willow)).toBeGreaterThan(20);
    expect(count(PropType.DrownedTree)).toBeGreaterThan(5);
    expect(count(PropType.MarkerPole)).toBeGreaterThan(5);
    expect(count(PropType.PeatCutting)).toBeGreaterThan(2);
    expect(count(PropType.Boardwalk)).toBeGreaterThan(1);
    expect(count(PropType.EelTrap)).toBeGreaterThan(1);
    expect(
      count(PropType.Punt) + count(PropType.StiltHut) + count(PropType.Offering),
    ).toBeGreaterThan(2);
    // Reeds are the commonest thing in it; a hut is a rare find.
    expect(count(PropType.ReedBed)).toBeGreaterThan(count(PropType.StiltHut) * 10);
  });

  it('puts willows on firm ground and reeds in the wet', () => {
    for (const [cx, cz] of chunks.slice(0, 20)) {
      const p = placeProps(seed, gen.sampleColumn(cx, cz)).props;
      for (let i = 0; i < p.length; i += PROP_STRIDE) {
        const h = gen.height(Math.round(cx * 32 + p[i]!), Math.round(cz * 32 + p[i + 2]!));
        if (p[i + 5] === PropType.Willow) expect(h).toBeGreaterThan(0.6);
        if (p[i + 5] === PropType.ReedBed) expect(h).toBeLessThan(1.4);
      }
    }
  });
});

describe('the blight', () => {
  const seed = 7;
  const gen = new WorldGen(seed);
  const world = new GeneratedWorld(seed);
  const chunks = chunksOf(gen, Biome.Blight, (h) => h > 1);

  it('deepens from its edge to a heart, and is nothing outside', () => {
    expect(chunks.length).toBeGreaterThan(40);
    let shallow = 0;
    let deep = 0;
    for (const [cx, cz] of chunks) {
      const d = world.blightAt(cx * 32 + 16, cz * 32 + 16);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThanOrEqual(1);
      if (d < 0.3) shallow++;
      if (d > 0.7) deep++;
    }
    expect(shallow).toBeGreaterThan(5);
    expect(deep).toBeGreaterThan(5);
    // The origin is not blighted in this seed.
    expect(world.blightAt(0, 0)).toBe(0);
  });

  it('grows nothing to eat: growth, pods and veined trees, thicker and stranger inward', () => {
    const edge = chunks.filter(([cx, cz]) => world.blightAt(cx * 32 + 16, cz * 32 + 16) < 0.3);
    const core = chunks.filter(([cx, cz]) => world.blightAt(cx * 32 + 16, cz * 32 + 16) > 0.7);
    const e = census(seed, gen, edge);
    const c = census(seed, gen, core);
    const per = (m: Map<number, number>, t: number, n: number) => (m.get(t) ?? 0) / n;
    expect(per(c, PropType.PaleGrowth, core.length)).toBeGreaterThan(
      per(e, PropType.PaleGrowth, edge.length) * 1.5,
    );
    expect(c.get(PropType.Tendril) ?? 0).toBeGreaterThan(3);
    // Tendrils belong to the deep (a chunk at the edge can reach a little way in).
    expect(per(e, PropType.Tendril, edge.length)).toBeLessThan(
      per(c, PropType.Tendril, core.length) / 4,
    );
    const all = census(seed, gen, chunks);
    // Nothing green stands on blighted ground (a chunk on the border has ordinary land in it too).
    const green = new Set<number>([PropType.Bush, PropType.Oak, PropType.Beech, PropType.Willow]);
    for (const [cx, cz] of chunks.slice(0, 60)) {
      const p = placeProps(seed, gen.sampleColumn(cx, cz)).props;
      for (let i = 0; i < p.length; i += PROP_STRIDE)
        if (green.has(p[i + 5]!))
          expect(
            gen.biomeAt(Math.round(cx * 32 + p[i]!), Math.round(cz * 32 + p[i + 2]!)),
          ).not.toBe(Biome.Blight);
    }
    expect(all.get(PropType.Pod) ?? 0).toBeGreaterThan(20);
    expect(all.get(PropType.VeinedTree) ?? 0).toBeGreaterThan(50);
  });

  it('has farms and what was left on the road, and a heart or two in the deep', () => {
    const all = census(seed, gen, chunks);
    const count = (t: number) => all.get(t) ?? 0;
    expect(count(PropType.Farmhouse)).toBeGreaterThan(3);
    expect(count(PropType.Fence)).toBeGreaterThan(count(PropType.Farmhouse));
    expect(count(PropType.Cart)).toBeGreaterThan(2);
    expect(count(PropType.Carcass)).toBeGreaterThan(2);
    const hearts = count(PropType.Heart);
    expect(hearts).toBeGreaterThan(0);
    expect(hearts).toBeLessThan(chunks.length / 8);
    // Every heart stands in the deep.
    for (const [cx, cz] of chunks) {
      const p = placeProps(seed, gen.sampleColumn(cx, cz)).props;
      for (let i = 0; i < p.length; i += PROP_STRIDE)
        if (p[i + 5] === PropType.Heart)
          expect(world.blightAt(cx * 32 + p[i]!, cz * 32 + p[i + 2]!)).toBeGreaterThan(0.45);
    }
  });
});
