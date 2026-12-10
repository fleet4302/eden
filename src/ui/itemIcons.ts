import type { BufferAttribute } from 'three';
import {
  AmbientLight,
  DirectionalLight,
  Mesh,
  MeshLambertMaterial,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { ITEM_LIST } from '../data/items';
import { itemModel } from '../render/itemModels';

/** Pixels per grid square the icons are drawn at (shown at half that or less). */
const PX = 112;
const icons = new Map<string, string>();

/** The icon of an item as an image URL, upright or turned a quarter. '' if none was made. */
export function iconUrl(id: string, rot = false): string {
  return icons.get(`${id}:${rot ? 1 : 0}`) ?? '';
}

/**
 * Draw every item's icon from its 3D model (research rule: one camera, one light, an outline, so
 * they read as a set). Runs once at boot on a small throwaway WebGL context; safe to call where
 * WebGL is missing (the pack then falls back to letters).
 */
export function bakeItemIcons(): number {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return 0;
  }
  const scene = new Scene();
  scene.add(new AmbientLight('#ffffff', 1.5));
  const key = new DirectionalLight('#fff2dc', 2.4);
  key.position.set(-2, 4, 3);
  scene.add(key);
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const out = document.createElement('canvas');
  const ctx = out.getContext('2d');
  if (!ctx) return 0;
  const size = new Vector3();
  const centre = new Vector3();
  let made = 0;
  for (const def of ITEM_LIST) {
    const model = itemModel(def.id);
    if (!model) continue;
    // The models keep colour the way the terrain does (display values): undo that for this light.
    const geo = model.clone();
    const col = geo.getAttribute('color') as BufferAttribute;
    for (let i = 0; i < col.count * 3; i++)
      (col.array as Float32Array)[i] = Math.pow(col.array[i]!, 2.2);
    const mesh = new Mesh(geo, material);
    scene.add(mesh);
    for (const rot of def.w === def.h ? [false] : [false, true]) {
      const w = (rot ? def.h : def.w) * PX;
      const h = (rot ? def.w : def.h) * PX;
      // Long items are modelled upright: lay them down when the footprint is wide.
      const wide = w > h;
      mesh.rotation.set(0, 0, wide ? -Math.PI / 2 : 0);
      mesh.updateMatrixWorld(true);
      geo.computeBoundingBox();
      const box = geo.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      box.getSize(size);
      box.getCenter(centre);
      // One fixed three-quarter view for every item.
      const dir = new Vector3(0.42, 0.36, 1).normalize();
      camera.position.copy(centre).addScaledVector(dir, 10);
      camera.lookAt(centre);
      const reach = Math.max(size.x, size.y, size.z);
      const spanX = Math.max(size.x + size.z * 0.42, 0.001);
      const spanY = Math.max(size.y + size.z * 0.36 + size.x * 0.1, 0.001);
      const fit = Math.min(w / spanX, h / spanY) * 0.84;
      camera.left = -w / fit / 2;
      camera.right = w / fit / 2;
      camera.top = h / fit / 2;
      camera.bottom = -h / fit / 2;
      camera.far = 20 + reach;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.setClearColor(0x000000, 0);
      renderer.render(scene, camera);
      // An ink outline so the shape reads on any slot colour, then the item itself.
      out.width = w;
      out.height = h;
      ctx.clearRect(0, 0, w, h);
      const src = renderer.domElement;
      ctx.globalCompositeOperation = 'source-over';
      for (let a = 0; a < 12; a++)
        ctx.drawImage(
          src,
          Math.cos((a / 12) * Math.PI * 2) * 3,
          Math.sin((a / 12) * Math.PI * 2) * 3,
        );
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#0d0c0b';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(src, 0, 0);
      icons.set(`${def.id}:${rot ? 1 : 0}`, out.toDataURL('image/png'));
      made++;
    }
    scene.remove(mesh);
    geo.dispose();
  }
  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return made;
}
