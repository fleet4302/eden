import type { ShaderMaterial } from 'three';
import { createLitMaterial } from './edenLit';

/** Terrain uses Eden Lit with a wet, darker band at and below the waterline. */
export function createTerrainMaterial(): ShaderMaterial {
  return createLitMaterial({ name: 'EdenTerrain', heightGradient: [-1.5, 2.2, 0.72] });
}
