import { smoothstep } from './noise';

/**
 * How much of the sea's mood reaches a place (coast pass, 2026-12-11): 1 on the shore, on the
 * cliffs above it and out at sea; 0 well inland or high in the hills. `continentalness` is the
 * world generator's land field (< 0 sea, > 0 land), `altitude` metres above sea level.
 */
export function coastFactor(continentalness: number, altitude: number): number {
  return (1 - smoothstep(0.05, 0.16, continentalness)) * (1 - smoothstep(32, 70, altitude));
}

/**
 * Sea mist for that much coast with the sun at `sunHeight` (its direction's y, -1..1): thin at
 * noon, thick at dawn, dusk and through the night.
 */
export function coastMist(coast: number, sunHeight: number): number {
  const low = 1 - Math.min(1, Math.max(0, sunHeight * 2.5));
  return coast * (0.3 + 0.55 * low);
}
