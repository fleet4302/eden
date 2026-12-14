import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Homestead, stage } from '../gameplay/Homestead';
import { painted } from '../world/structures/placeholders';
import { createLitMaterial } from './edenLit';
import type { LightSource, PointLightPool } from './lighting';

const at = (g: BufferGeometry, x: number, y: number, z: number, rz = 0, ry = 0) => {
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};

/** A ring of stones with crossed sticks; `lit` adds the flame. */
function fireGeometry(lit: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    parts.push(
      painted(
        at(
          new SphereGeometry(0.13 + (i % 3) * 0.02, 5, 4).scale(1, 0.7, 1),
          Math.cos(a) * 0.42,
          0.07,
          Math.sin(a) * 0.42,
        ),
        '#6c6a67',
        601 + i,
      ),
    );
  }
  for (let i = 0; i < 4; i++)
    parts.push(
      painted(
        at(new CylinderGeometry(0.035, 0.045, 0.62, 5), 0, 0.2, 0, 0.95, (i / 4) * Math.PI * 2),
        lit ? '#3a2a1c' : '#2a2622',
        610 + i,
      ),
    );
  if (lit) {
    parts.push(painted(at(new ConeGeometry(0.17, 0.5, 5), 0, 0.42, 0), '#ffb347', 620));
    parts.push(painted(at(new ConeGeometry(0.09, 0.34, 4), 0.05, 0.5, 0.03), '#ffe2a0', 621));
  }
  return mergeGeometries(parts);
}

/** A plant at one of four stages: a shoot, leaves, a small bush, a bush with fruit. */
function plantGeometry(crop: string, st: number): BufferGeometry {
  const leaf = crop === 'berry' ? '#3f5a34' : '#6a7046';
  const parts: BufferGeometry[] = [
    painted(
      at(new CylinderGeometry(0.015, 0.02, 0.1 + st * 0.08, 4), 0, (0.1 + st * 0.08) / 2, 0),
      '#5a4a30',
      630,
    ),
  ];
  const n = 1 + st * 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const r = 0.05 + st * 0.05;
    parts.push(
      painted(
        at(
          new ConeGeometry(0.05 + st * 0.03, 0.14 + st * 0.07, 4),
          Math.cos(a) * r,
          0.1 + st * 0.09 + (i % 2) * 0.04,
          Math.sin(a) * r,
        ),
        leaf,
        631 + i,
      ),
    );
  }
  if (st === 3)
    for (let i = 0; i < 4; i++)
      parts.push(
        painted(
          at(
            new SphereGeometry(0.035, 5, 4),
            Math.cos(i * 1.7) * 0.16,
            0.3 + (i % 2) * 0.08,
            Math.sin(i * 1.7) * 0.16,
          ),
          crop === 'berry' ? '#4a2338' : '#b7a98a',
          640 + i,
        ),
      );
  return mergeGeometries(parts);
}

/** Draws campfires and crops, and keeps a lamp burning over each lit fire (M13). */
export class HomesteadView {
  readonly group = new Group();
  private readonly material = createLitMaterial({ name: 'EdenHomestead' });
  private readonly geos = new Map<string, BufferGeometry>();
  private lamps: LightSource[] = [];
  private seen = -1;

  constructor(private readonly lights: PointLightPool) {}

  private geo(key: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geos.get(key);
    if (!g) {
      g = make();
      this.geos.set(key, g);
    }
    return g;
  }

  /** The model of a fire or a plant, for the outline. */
  source(kind: 'fire' | 'plot', crop = 'berry', st = 3): BufferGeometry {
    return kind === 'fire'
      ? this.geo('fire1', () => fireGeometry(true))
      : this.geo(`${crop}${st}`, () => plantGeometry(crop, st));
  }

  update(h: Homestead): void {
    if (h.version === this.seen) return;
    this.seen = h.version;
    this.group.clear();
    for (const l of this.lamps) this.lights.remove(l);
    this.lamps = [];
    for (const f of h.fires) {
      const m = new Mesh(
        this.geo(`fire${f.lit ? 1 : 0}`, () => fireGeometry(f.lit)),
        this.material,
      );
      m.position.set(f.x, f.y, f.z);
      this.group.add(m);
      if (f.lit)
        this.lamps.push(
          this.lights.add({
            position: new Vector3(f.x, f.y + 0.7, f.z),
            color: new Color('#ff9a3c'),
            range: 13,
            intensity: 2,
            priority: 1,
          }),
        );
    }
    for (const p of h.plots) {
      const st = stage(p);
      const m = new Mesh(
        this.geo(`${p.crop}${st}`, () => plantGeometry(p.crop, st)),
        this.material,
      );
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = p.x * 3.1 + p.z * 1.7;
      this.group.add(m);
    }
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    for (const l of this.lamps) this.lights.remove(l);
    this.material.dispose();
  }
}
