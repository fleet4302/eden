/**
 * Guns (M12, first cut): scarce, loud, strong. A pistol and a rifle are each put together from
 * separately made parts, and every shot spends a round that took copper and flint to make.
 * Pure numbers: what a gun does and where a shot goes.
 */
export interface GunDef {
  id: string;
  name: string;
  damage: number;
  /** Metres at which it still hits what you aim at. */
  range: number;
  /** Cone half-angle in radians. */
  spread: number;
  /** Kick to the view, radians, and seconds before the next shot. */
  recoil: number;
  cycle: number;
  /** How far the shot is heard, as night noise (a chop is 0.8). */
  noise: number;
  parts: readonly string[];
}
export const GUNS: Record<string, GunDef> = {
  pistol: {
    id: 'pistol',
    name: 'Pistol',
    damage: 22,
    range: 45,
    spread: 0.028,
    recoil: 0.07,
    cycle: 0.55,
    noise: 5,
    parts: ['gun-receiver', 'gun-barrel-short', 'gun-grip'],
  },
  rifle: {
    id: 'rifle',
    name: 'Rifle',
    damage: 48,
    range: 160,
    spread: 0.006,
    recoil: 0.11,
    cycle: 1.35,
    noise: 7,
    parts: ['gun-receiver', 'gun-barrel-long', 'gun-stock'],
  },
};
export const ROUND = 'round';

/** The direction a shot actually leaves in: the aim, nudged inside the gun's cone. */
export function shotDirection(
  def: GunDef,
  fx: number,
  fy: number,
  fz: number,
  rand: () => number = Math.random,
): [number, number, number] {
  // Two vectors square to the aim.
  let ux = -fz;
  const uy = 0;
  let uz = fx;
  const ul = Math.hypot(ux, uz);
  if (ul < 1e-6) {
    ux = 1;
    uz = 0;
  } else {
    ux /= ul;
    uz /= ul;
  }
  const vx = fy * uz - fz * uy;
  const vy = fz * ux - fx * uz;
  const vz = fx * uy - fy * ux;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(rand()) * def.spread;
  const dx = fx + (ux * Math.cos(a) + vx * Math.sin(a)) * r;
  const dy = fy + (uy * Math.cos(a) + vy * Math.sin(a)) * r;
  const dz = fz + (uz * Math.cos(a) + vz * Math.sin(a)) * r;
  const l = Math.hypot(dx, dy, dz);
  return [dx / l, dy / l, dz / l];
}

/** Damage at a distance: full to half range, then falling away to nothing at 1.5 times range. */
export function damageAt(def: GunDef, distance: number): number {
  if (distance <= def.range * 0.5) return def.damage;
  if (distance >= def.range * 1.5) return 0;
  return def.damage * (1 - (distance - def.range * 0.5) / def.range);
}
