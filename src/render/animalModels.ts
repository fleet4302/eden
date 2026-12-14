import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { painted } from '../world/structures/placeholders';

const at = (g: BufferGeometry, x: number, y: number, z: number, rz = 0) => {
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
};
const legs = (
  xs: readonly number[],
  z: number,
  len: number,
  r: number,
  hex: string,
  salt: number,
): BufferGeometry[] =>
  xs.flatMap((x, i) =>
    [z, -z].map((s, k) =>
      painted(at(new CylinderGeometry(r, r * 0.7, len, 4), x, len / 2, s), hex, salt + i * 2 + k),
    ),
  );

/** Animals face +x with their feet at y = 0 (M12). Low-poly, flat colours, like everything else. */
export function deerGeometry(): BufferGeometry {
  const coat = '#7a5a3c';
  return mergeGeometries([
    painted(at(new SphereGeometry(0.5, 7, 5).scale(1.25, 0.6, 0.5), 0, 1.02, 0), coat, 501),
    painted(at(new CylinderGeometry(0.12, 0.17, 0.62, 5), 0.62, 1.38, 0, -0.65), coat, 502),
    painted(at(new SphereGeometry(0.16, 6, 5).scale(1.5, 0.9, 0.8), 0.9, 1.68, 0), '#6b4d33', 503),
    painted(at(new ConeGeometry(0.05, 0.2, 4), 0.8, 1.86, 0.1), '#5a4029', 504),
    painted(at(new ConeGeometry(0.05, 0.2, 4), 0.8, 1.86, -0.1), '#5a4029', 505),
    painted(at(new SphereGeometry(0.09, 5, 4), -0.66, 1.1, 0), '#d9d1c0', 506),
    ...legs([0.42, -0.42], 0.15, 0.78, 0.055, '#5a4029', 507),
  ]);
}

export function rabbitGeometry(): BufferGeometry {
  const coat = '#8a7b66';
  return mergeGeometries([
    painted(at(new SphereGeometry(0.17, 6, 5).scale(1.35, 0.95, 0.85), 0, 0.18, 0), coat, 521),
    painted(at(new SphereGeometry(0.1, 6, 5), 0.2, 0.3, 0), coat, 522),
    painted(at(new BoxGeometry(0.035, 0.2, 0.03), 0.17, 0.46, 0.04), '#7a6b57', 523),
    painted(at(new BoxGeometry(0.035, 0.2, 0.03), 0.17, 0.46, -0.04), '#7a6b57', 524),
    painted(at(new SphereGeometry(0.05, 5, 4), -0.22, 0.2, 0), '#e4dccb', 525),
  ]);
}

export function wolfGeometry(): BufferGeometry {
  const coat = '#4b4a48';
  return mergeGeometries([
    painted(at(new SphereGeometry(0.4, 7, 5).scale(1.4, 0.62, 0.5), 0, 0.68, 0), coat, 541),
    painted(at(new SphereGeometry(0.2, 6, 5).scale(1.1, 1, 0.9), 0.62, 0.86, 0), coat, 542),
    painted(at(new ConeGeometry(0.1, 0.34, 5), 0.9, 0.8, 0, -Math.PI / 2), '#3b3a38', 543),
    painted(at(new ConeGeometry(0.06, 0.15, 3), 0.56, 1.08, 0.1), '#33322f', 544),
    painted(at(new ConeGeometry(0.06, 0.15, 3), 0.56, 1.08, -0.1), '#33322f', 545),
    painted(at(new ConeGeometry(0.09, 0.6, 4), -0.74, 0.6, 0, Math.PI / 2 + 0.5), '#3b3a38', 546),
    ...legs([0.34, -0.36], 0.13, 0.5, 0.05, '#3b3a38', 547),
  ]);
}
