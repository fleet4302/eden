import {
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type BufferGeometry,
  type ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../../core/hash';
import { PALETTE } from '../../data/palette';
import { Beam } from '../../render/beam';
import { createLitMaterial } from '../../render/edenLit';
import type { LightSource, PointLightPool } from '../../render/lighting';
import type { Site } from './sites';

/** Flat-shaded, vertex-coloured geometry with ±3% per-face lightness jitter. */
export function painted(geo: BufferGeometry, hex: string, salt: number): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count;
  const c = new Color(hex);
  const out = new Float32Array(n * 3);
  // Colours are stored in sRGB (the lit shader converts), same as terrain.
  const r = Math.pow(c.r, 1 / 2.2);
  const gg = Math.pow(c.g, 1 / 2.2);
  const b = Math.pow(c.b, 1 / 2.2);
  for (let i = 0; i < n; i++) {
    const tri = Math.floor(i / 3);
    const j = 1 + ((hash32(salt, tri) / 4294967296) * 2 - 1) * 0.03;
    out[i * 3] = r * j;
    out[i * 3 + 1] = gg * j;
    out[i * 3 + 2] = b * j;
  }
  g.setAttribute('color', new BufferAttribute(out, 3));
  return g;
}

export const LIGHTHOUSE = { height: 24, baseRadius: 4.3, topRadius: 2.9, stripes: 5 };

export interface PlacedLighthouse {
  group: Group;
  beam: Beam;
  light: LightSource;
  lanternMaterial: MeshBasicMaterial;
  /** World position of the lantern room centre. */
  lantern: Vector3;
  dispose(): void;
}

/**
 * M2 placeholder ruined lighthouse (hand-placed on a headland; original design). Striped
 * tapered octagonal tower, gallery, lantern room, rotating beam. M8 replaces it with the
 * generated, restorable structure built from building pieces.
 */
export function buildLighthouse(site: Site, pool: PointLightPool): PlacedLighthouse {
  const S = PALETTE.structure;
  const T = PALETTE.terrain;
  const L = LIGHTHOUSE;
  const parts: BufferGeometry[] = [];
  const cyl = (rTop: number, rBot: number, h: number, y: number, hex: string, segs = 8) => {
    const g = new CylinderGeometry(rTop, rBot, h, segs, 1);
    g.translate(0, y + h / 2, 0);
    parts.push(painted(g, hex, parts.length + 1));
  };
  // Rock footing sunk into the headland so no gap shows on uneven ground.
  cyl(L.baseRadius + 0.5, L.baseRadius + 2.6, 7.2, -6, T.basalt, 9);
  // Striped tower.
  const band = L.height / L.stripes;
  for (let i = 0; i < L.stripes; i++) {
    const r0 = L.baseRadius + (L.topRadius - L.baseRadius) * (i / L.stripes);
    const r1 = L.baseRadius + (L.topRadius - L.baseRadius) * ((i + 1) / L.stripes);
    cyl(r1, r0, band, 1 + i * band, i % 2 === 0 ? S.oxblood : S.plaster);
  }
  const top = 1 + L.height;
  cyl(L.topRadius + 1.0, L.topRadius + 0.7, 0.5, top, S.timber); // gallery deck
  cyl(L.topRadius + 1.05, L.topRadius + 1.05, 0.9, top + 0.5, S.timber, 8); // railing band
  cyl(1.75, 1.75, 0.45, top + 0.5, S.oxblood); // lantern sill
  const roof = new ConeGeometry(2.3, 2.1, 8, 1);
  roof.translate(0, top + 0.95 + 2.3 + 1.05, 0);
  parts.push(painted(roof, S.oxblood, 77));
  cyl(0.28, 0.28, 0.9, top + 0.95 + 2.3 + 2.0, S.timber, 5); // finial

  const geo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const material: ShaderMaterial = createLitMaterial({
    name: 'EdenProp',
    heightGradient: [site.y - 2, site.y + 9, 0.8],
  });
  const tower = new Mesh(geo, material);
  tower.castShadow = true;
  tower.receiveShadow = true;

  // Lantern core: unlit and brighter than white so only it (and the sun) feed the bloom.
  const lanternMaterial = new MeshBasicMaterial({ color: new Color(PALETTE.world.beaconCream) });
  const lanternY = top + 0.95 + 1.15;
  const core = new Mesh(new CylinderGeometry(1.45, 1.45, 2.3, 8, 1), lanternMaterial);
  core.position.y = lanternY;

  const beam = new Beam();
  beam.mesh.position.y = lanternY;

  const group = new Group();
  group.name = 'placeholder-lighthouse';
  group.position.set(site.x, site.y - 0.6, site.z);
  group.add(tower, core, beam.mesh);
  group.updateMatrixWorld(true);

  const lantern = new Vector3(site.x, site.y - 0.6 + lanternY, site.z);
  const light = pool.add({
    position: lantern,
    color: new Color(PALETTE.world.amber),
    range: 46,
    intensity: 1.5,
    priority: 2,
  });

  return {
    group,
    beam,
    light,
    lanternMaterial,
    lantern,
    dispose() {
      pool.remove(light);
      geo.dispose();
      material.dispose();
      core.geometry.dispose();
      lanternMaterial.dispose();
      beam.dispose();
      group.removeFromParent();
    },
  };
}

export interface PlacedLantern {
  group: Group;
  light: LightSource;
  lanternMaterial: MeshBasicMaterial;
  dispose(): void;
}

/** A weathered post with a hanging lantern at the waterline (proves the lamp-pool look). */
export function buildLanternPost(site: Site, pool: PointLightPool): PlacedLantern {
  const S = PALETTE.structure;
  const parts: BufferGeometry[] = [];
  const post = new CylinderGeometry(0.16, 0.22, 4.4, 5, 1);
  post.translate(0, 1.2, 0);
  parts.push(painted(post, S.timber, 301));
  const arm = new CylinderGeometry(0.09, 0.09, 1.3, 4, 1);
  arm.rotateZ(Math.PI / 2);
  arm.translate(0.55, 3.2, 0);
  parts.push(painted(arm, S.timber, 302));
  const cap = new ConeGeometry(0.34, 0.3, 5, 1);
  cap.translate(1.05, 3.02, 0);
  parts.push(painted(cap, S.oxblood, 303));
  const geo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const material = createLitMaterial({
    name: 'EdenProp',
    heightGradient: [site.y - 1, site.y + 2, 0.75],
  });
  const mesh = new Mesh(geo, material);
  mesh.castShadow = true;

  const lanternMaterial = new MeshBasicMaterial({ color: new Color(PALETTE.world.beaconCream) });
  const glass = new Mesh(new CylinderGeometry(0.2, 0.16, 0.42, 5, 1), lanternMaterial);
  glass.position.set(1.05, 2.66, 0);

  const group = new Group();
  group.name = 'placeholder-lantern-post';
  group.position.set(site.x, site.y, site.z);
  // Arm points out over the water.
  group.rotation.y = Math.atan2(-site.seaZ, site.seaX);
  group.add(mesh, glass);
  group.updateMatrixWorld(true);

  const lightPos = glass.getWorldPosition(new Vector3());
  const light = pool.add({
    position: lightPos,
    color: new Color(PALETTE.world.amber),
    range: 19,
    intensity: 1.15,
    priority: 1,
  });
  return {
    group,
    light,
    lanternMaterial,
    dispose() {
      pool.remove(light);
      geo.dispose();
      material.dispose();
      glass.geometry.dispose();
      lanternMaterial.dispose();
      group.removeFromParent();
    },
  };
}
