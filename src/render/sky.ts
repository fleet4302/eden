import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { edenUniforms } from './edenLit';

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww; // always at the far plane
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uFogColor;
  uniform vec3 uZenith;
  uniform vec3 uSunDisc;
  uniform vec3 uMoonDisc;
  uniform vec3 uSkySunDir;
  uniform vec3 uSkyMoonDir;
  uniform vec3 uCloud;
  uniform float uCloudCover;
  uniform float uStars;
  uniform float uTime;
  varying vec3 vDir;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x),
               mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
  }
  // Flat, faceted cloud shapes: Voronoi cells switched on or off as whole polygons.
  // Returns x = coverage (0/1), y = tone variation per cell.
  vec2 clouds(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    float best = 9.0;
    vec2 bestId = vec2(0.0);
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 id = cell + o;
        vec2 pt = o + hash22(id) - f;
        float d = dot(pt, pt);
        if (d < best) { best = d; bestId = id; }
      }
    float mass = vnoise(bestId * 0.11) * 0.7 + vnoise(bestId * 0.31) * 0.3;
    float on = step(1.0 - uCloudCover * 0.98, mass + (hash12(bestId) - 0.5) * 0.12);
    return vec2(on, hash12(bestId + 7.3));
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    // Horizon == fog colour (locked rule); blends up to the zenith colour.
    float up = pow(smoothstep(0.0, 0.62, h), 0.75);
    vec3 col = mix(uFogColor, uZenith, up);

    // Stars (night only), fading out towards the murk at the horizon.
    float starAmt = smoothstep(0.12, 0.8, uStars);
    if (starAmt > 0.0 && h > 0.0) {
      vec2 sp = dir.xz / (abs(h) + 0.35) * 120.0;
      vec2 sid = floor(sp);
      float star = step(0.9945, hash12(sid)) * (1.0 - smoothstep(0.12, 0.38, length(fract(sp) - 0.5)));
      col += vec3(0.5, 0.54, 0.6) * star * starAmt * smoothstep(0.14, 0.5, h) * (0.35 + 0.65 * hash12(sid + 3.1));
    }

    // Sun: soft warm glow + crisp disc. Moon: small pale disc.
    float sd = dot(dir, uSkySunDir);
    col += uSunDisc * (pow(max(sd, 0.0), 14.0) * 0.16 + pow(max(sd, 0.0), 220.0) * 0.5);
    col = mix(col, uSunDisc * 2.6, smoothstep(0.99925, 0.9995, sd));
    float md = dot(dir, uSkyMoonDir);
    col = mix(col, uMoonDisc, smoothstep(0.99955, 0.9997, md) * step(0.0, uSkyMoonDir.y));

    // Clouds on a flat layer above the camera, drifting slowly.
    if (h > 0.015) {
      vec2 cp = dir.xz / (h + 0.16) * 1.35 + vec2(uTime * 0.004, uTime * 0.0015);
      vec2 c = clouds(cp * vec2(2.1, 4.6));
      vec3 cc = uCloud * mix(0.9, 1.06, c.y);
      // Sunlit rims: clouds near the sun pick up its colour.
      cc += uSunDisc * pow(max(sd, 0.0), 6.0) * 0.22;
      float fade = smoothstep(0.015, 0.2, h);
      col = mix(col, mix(uFogColor, cc, fade * 0.92), c.x * fade);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Gradient sky dome with sun, moon, stars and flat stylised clouds (03 §7, 08 R2). */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  readonly uniforms = {
    uFogColor: edenUniforms.uFogColor,
    uTime: edenUniforms.uTime,
    uZenith: { value: new Color() },
    uSunDisc: { value: new Color() },
    uMoonDisc: { value: new Color() },
    uSkySunDir: { value: new Vector3(0, 1, 0) },
    uSkyMoonDir: { value: new Vector3(0, -1, 0) },
    uCloud: { value: new Color() },
    uCloudCover: { value: 0.4 },
    uStars: { value: 0 },
  };

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(1, 48, 24),
      new ShaderMaterial({
        name: 'EdenSky',
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
        side: BackSide,
        depthWrite: false,
        depthTest: true,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.mesh.name = 'sky';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
