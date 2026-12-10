import type { Color } from 'three';
import { DirectionalLight, Matrix4, Vector3, type Scene } from 'three';
import { edenUniforms, MAX_POINT_LIGHTS } from './edenLit';

/** Half-size of the area the follow-shadow covers around the camera (metres). */
const SHADOW_HALF = 90;
const SHADOW_DEPTH = 420;

/**
 * Sun/moon directional light used ONLY for its shadow map (colour comes from edenUniforms).
 * The shadow frustum follows the camera and is snapped to whole shadow texels so the shadow
 * edges do not shimmer while moving (03 §7).
 */
export class SunShadow {
  readonly light = new DirectionalLight(0xffffff, 1);
  private readonly basis = new Matrix4();
  private readonly inv = new Matrix4();
  private readonly v = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly zero = new Vector3();
  private size = 2048;

  constructor(scene: Scene) {
    const l = this.light;
    l.castShadow = true;
    const cam = l.shadow.camera;
    cam.left = -SHADOW_HALF;
    cam.right = SHADOW_HALF;
    cam.top = SHADOW_HALF;
    cam.bottom = -SHADOW_HALF;
    cam.near = 1;
    cam.far = SHADOW_DEPTH;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.55;
    l.shadow.radius = 2.5;
    this.setSize(2048);
    scene.add(l, l.target);
    edenUniforms.uShadowFade.value.set(SHADOW_HALF * 0.74, SHADOW_HALF * 0.96, 0);
  }

  /** 0 disables shadows. */
  setSize(size: number): void {
    this.light.castShadow = size > 0;
    if (size === 0 || size === this.size) return;
    this.size = size;
    this.light.shadow.mapSize.set(size, size);
    this.light.shadow.map?.dispose();
    this.light.shadow.map = null;
  }

  update(camPos: Vector3, dirToLight: Vector3): void {
    // Light-space basis; snap the focus point to the shadow texel grid in that space.
    this.basis.lookAt(dirToLight, this.zero, this.up);
    this.inv.copy(this.basis).invert();
    const texel = (SHADOW_HALF * 2) / this.size;
    this.v.copy(camPos).applyMatrix4(this.inv);
    this.v.x = Math.round(this.v.x / texel) * texel;
    this.v.y = Math.round(this.v.y / texel) * texel;
    this.v.z = Math.round(this.v.z / texel) * texel;
    this.v.applyMatrix4(this.basis);
    this.light.target.position.copy(this.v);
    this.light.position.copy(this.v).addScaledVector(dirToLight, SHADOW_DEPTH * 0.5);
    this.light.target.updateMatrixWorld();
    this.light.updateMatrixWorld();
  }

  dispose(): void {
    this.light.shadow.map?.dispose();
    this.light.removeFromParent();
    this.light.target.removeFromParent();
  }
}

export interface LightSource {
  position: Vector3;
  color: Color;
  /** Metres. */
  range: number;
  /** Multiplier on colour; scaled again by the time-of-day lamp strength. */
  intensity: number;
  /** Higher wins a pool slot when more than 8 lights are near. */
  priority?: number;
}

/**
 * Light registry + pool of 8 (03 §7). Each frame the 8 most important nearby lights are written
 * into the shared uniform arrays. M8 builds the gameplay light registry on top of this.
 */
export class PointLightPool {
  private sources = new Set<LightSource>();
  private sorted: LightSource[] = [];

  add(src: LightSource): LightSource {
    this.sources.add(src);
    return src;
  }

  remove(src: LightSource): void {
    this.sources.delete(src);
  }

  /**
   * `time` (seconds) drives a slow, uneven flicker so every lamp looks like a flame that might
   * go out (M6).
   */
  update(camPos: Vector3, lampStrength: number, time = 0): void {
    const score = (s: LightSource) =>
      Math.max(0, s.position.distanceTo(camPos) - s.range) - (s.priority ?? 0) * 50;
    this.sorted = [...this.sources].sort((a, b) => score(a) - score(b));
    const pos = edenUniforms.uPLPos.value;
    const col = edenUniforms.uPLColor.value;
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const s = this.sorted[i];
      if (!s) {
        pos[i]!.set(0, 0, 0, 0);
        continue;
      }
      pos[i]!.set(s.position.x, s.position.y, s.position.z, s.range);
      const ph = s.position.x * 0.7 + s.position.z * 1.3;
      const flicker =
        0.86 +
        0.08 * Math.sin(time * 9.1 + ph) +
        0.06 * Math.sin(time * 23.7 + ph * 2.1) * Math.sin(time * 1.9 + ph);
      col[i]!.copy(s.color).multiplyScalar(s.intensity * lampStrength * flicker);
    }
  }
}
