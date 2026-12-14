import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  LineSegments,
  type Vector3,
} from 'three';

const COUNT = 1100;
const BOX = 26;
const TALL = 18;

/**
 * Rain and snow (M14): a box of streaks that travels with the camera. Each drop falls, slants
 * with the wind and wraps round, so the air is always full without tracking a whole sky.
 */
export class WeatherView {
  readonly lines: LineSegments;
  private readonly pos: Float32Array;
  private readonly seeds: Float32Array;
  private readonly material: LineBasicMaterial;
  private fall = 0;

  constructor() {
    this.pos = new Float32Array(COUNT * 6);
    this.seeds = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT * 3; i++) this.seeds[i] = Math.random();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.material = new LineBasicMaterial({
      color: new Color('#aebcc4'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.lines = new LineSegments(g, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 5;
  }

  /** `amount` 0..1 of rain or snow, `wind` 0..1, `roofed`: the camera is under cover. */
  update(
    dt: number,
    cam: Vector3,
    amount: number,
    wind: number,
    snow: boolean,
    roofed: boolean,
  ): void {
    const on = amount > 0.03 && !roofed;
    this.lines.visible = on;
    if (!on) return;
    const speed = snow ? 1.6 : 15;
    this.fall += dt * speed;
    const slant = (snow ? 0.8 : 0.22) * wind;
    const len = snow ? 0.05 : 0.5 + 0.3 * amount;
    const shown = Math.floor(COUNT * Math.min(1, amount * 1.2));
    this.material.opacity = snow ? 0.85 : 0.22 + 0.25 * amount;
    this.material.color.set(snow ? '#e9eef0' : '#aebcc4');
    const p = this.pos;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 6;
      if (i >= shown) {
        p[k] = p[k + 3] = 0;
        p[k + 1] = p[k + 4] = -9999;
        p[k + 2] = p[k + 5] = 0;
        continue;
      }
      const sx = this.seeds[i * 3]!;
      const sy = this.seeds[i * 3 + 1]!;
      const sz = this.seeds[i * 3 + 2]!;
      // Wrap inside a box centred on the camera.
      const y = TALL - ((sy * TALL + this.fall * (0.8 + sx * 0.4)) % TALL);
      const drift = (TALL - y) * slant + (snow ? Math.sin(this.fall * 0.7 + i) * 0.3 : 0);
      const wx = ((((sx * BOX + drift - cam.x) % BOX) + BOX) % BOX) - BOX / 2;
      const wz = ((((sz * BOX - cam.z) % BOX) + BOX) % BOX) - BOX / 2;
      const x = cam.x + wx;
      const yy = cam.y - TALL * 0.4 + y;
      const z = cam.z + wz;
      p[k] = x;
      p[k + 1] = yy;
      p[k + 2] = z;
      p[k + 3] = x - slant * len;
      p[k + 4] = yy + len;
      p[k + 5] = z;
    }
    (this.lines.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.lines.geometry.dispose();
    this.material.dispose();
  }
}
