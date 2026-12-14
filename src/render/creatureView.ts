import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';

const at = (g: BufferGeometry, x: number, y: number, z: number, rz = 0, rx = 0) => {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  return g.translate(x, y, z);
};
const DARK = '#141210';

/**
 * The tall thing: three metres of coat with a head too small for it and arms that reach its
 * knees. No face. Faces +x. The same figure as on the title screen, now standing in the world.
 */
function watcherGeometry(): BufferGeometry {
  return mergeGeometries([
    painted(at(new CylinderGeometry(0.16, 0.34, 2.1, 6), 0, 1.25, 0), DARK, 401),
    painted(at(new CylinderGeometry(0.2, 0.16, 0.5, 6), 0, 2.5, 0), DARK, 402),
    painted(at(new SphereGeometry(0.16, 6, 5).scale(1, 1.3, 1), 0.03, 2.98, 0.03), '#1b1815', 403),
    painted(at(new CylinderGeometry(0.05, 0.035, 1.9, 4), 0.02, 1.72, 0.3, 0, 0.05), DARK, 404),
    painted(at(new CylinderGeometry(0.05, 0.035, 1.9, 4), 0.02, 1.72, -0.3, 0, -0.05), DARK, 405),
    painted(at(new CylinderGeometry(0.07, 0.06, 0.5, 4), 0, 0.2, 0.12), DARK, 406),
    painted(at(new CylinderGeometry(0.07, 0.06, 0.5, 4), 0, 0.2, -0.12), DARK, 407),
  ]);
}

/** The fast thing: low, long, all shoulder, with two pale points where eyes would be. Faces +x. */
function hunterGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    painted(at(new SphereGeometry(0.5, 6, 5).scale(1.5, 0.62, 0.6), 0, 0.62, 0), '#1c1a17', 411),
    painted(at(new ConeGeometry(0.22, 0.6, 5), 0.86, 0.6, 0, -Math.PI / 2), '#1c1a17', 412),
    painted(at(new ConeGeometry(0.1, 0.9, 4), -0.95, 0.66, 0, Math.PI / 2 + 0.3), '#1c1a17', 413),
  ];
  for (const [x, z] of [
    [0.45, 0.2],
    [0.45, -0.2],
    [-0.45, 0.22],
    [-0.45, -0.22],
  ] as const)
    parts.push(painted(at(new CylinderGeometry(0.06, 0.04, 0.62, 4), x, 0.3, z), '#191714', 414));
  for (const z of [0.09, -0.09])
    parts.push(painted(at(new BoxGeometry(0.05, 0.035, 0.05), 0.98, 0.68, z), '#d9d4bd', 418));
  return mergeGeometries(parts);
}

export interface Shown {
  kind: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  state?: string;
  pale?: boolean;
}

/** Draws whatever walks: the night's things now, animals later. One mesh each, reused. */
export class CreatureView {
  readonly group = new Group();
  private readonly geos = new Map<string, BufferGeometry>([
    ['watcher', watcherGeometry()],
    ['hunter', hunterGeometry()],
  ]);
  private readonly material = createLitMaterial({ name: 'EdenCreature' });
  private readonly pool: Mesh[] = [];

  /** Add a kind of creature (its model faces +x, feet at y = 0). */
  register(kind: string, geo: BufferGeometry): void {
    this.geos.set(kind, geo);
  }

  source(kind: string): BufferGeometry {
    return this.geos.get(kind) ?? this.geos.get('hunter')!;
  }

  update(list: readonly Shown[], time: number): void {
    while (this.pool.length < list.length) {
      const m = new Mesh(this.source('hunter'), this.material);
      this.group.add(m);
      this.pool.push(m);
    }
    this.pool.forEach((m, i) => {
      const c = list[i];
      m.visible = c !== undefined;
      if (!c) return;
      // Blight-born animals wear the bleached model of their kind.
      m.geometry = this.source(c.pale ? `${c.kind}-pale` : c.kind);
      const moving = c.state === 'run' || c.state === 'flee' || c.state === 'walk';
      m.position.set(c.x, c.y + (moving ? Math.abs(Math.sin(time * 11 + i)) * 0.07 : 0), c.z);
      // A watcher sways a hair even when it is "still".
      const sway = c.kind === 'watcher' ? Math.sin(time * 0.6 + i) * 0.015 : 0;
      m.rotation.set(sway, -c.heading, moving ? Math.sin(time * 11 + i) * 0.05 : 0);
    });
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    this.material.dispose();
  }
}
