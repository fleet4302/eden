import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { SEA_LEVEL } from '../world/coords';
import { wavesGlsl } from '../world/waves';
import { EDEN_FOG_GLSL, EDEN_POINT_LIGHTS_GLSL, edenUniforms } from './edenLit';
import { sceneDepthUniforms } from './post';
import { SHORE_CELL, SHORE_SIZE } from './shoreMap';

/** Tunable water look (08 F5: expect iteration; everything is on lil-gui). */
export const WATER_LOOK = {
  waveScale: 1,
  /** Water depth (m) under which shoreline foam appears. */
  foamWidth: 0.7,
  /** Colour absorption per metre: shoal → coastal, and coastal → deep. */
  absorbShallow: 0.42,
  absorbDeep: 0.055,
  /** How see-through the shallows are (0 = opaque). */
  clarity: 0.5,
};

const vertexShader = /* glsl */ `
  uniform sampler2D uShoreMap;
  uniform float uTime;
  uniform float uWaveScale;
  uniform float uGridHalf;
  varying vec3 vWorldPos;
  varying float vCalm;
  varying vec2 vFlow;
  ${wavesGlsl()}
  void main() {
    vFlow = vec2(0.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // 'wavy' is 1 on the fine grid and 0 on the flat skirt that reaches the horizon.
    float edge = max(abs(position.x), abs(position.z)) / uGridHalf;
    float gridFade = 1.0 - smoothstep(0.82, 0.98, edge);
    // Calm the swell where the sea floor is close (shore map = coarse terrain height).
    float ground = texture2D(uShoreMap, wp.xz / ${(SHORE_CELL * SHORE_SIZE).toFixed(1)}).r;
    float calm = smoothstep(0.3, 7.0, -ground);
    vCalm = calm * gridFade;
    wp.xyz += edenWaves(wp.xz, uTime) * (vCalm * uWaveScale);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uSceneDepth;
  uniform vec2 uResolution;
  uniform vec2 uNearFar;
  uniform vec3 uCamForward;
  uniform vec3 uShoal;
  uniform vec3 uCoastal;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uFoamWidth;
  uniform float uCalm;
  uniform float uAbsorbShallow;
  uniform float uAbsorbDeep;
  uniform float uClarity;
  uniform float uSaturation;
  varying vec3 vWorldPos;
  varying float vCalm;
  varying vec2 vFlow;
  ${EDEN_FOG_GLSL}
  ${EDEN_POINT_LIGHTS_GLSL}

  float linearDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNearFar.x * uNearFar.y) / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
  }
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x),
               mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 V = normalize(vWorldPos - cameraPosition);
    // Water depth from the opaque scene's depth buffer (03 §7).
    float sceneZ = linearDepth(texture2D(uSceneDepth, gl_FragCoord.xy / uResolution).r);
    float fragZ = linearDepth(gl_FragCoord.z);
    float along = max(sceneZ - fragZ, 0.0) / max(dot(V, uCamForward), 0.05);
    float depth = along * max(-V.y, 0.06); // roughly vertical metres of water

    // Shoal → coastal → abyss absorption ramp. No reflections, no refraction (08 F7).
    float t1 = 1.0 - exp(-depth * uAbsorbShallow);
    float t2 = 1.0 - exp(-depth * uAbsorbDeep);
    vec3 col = mix(mix(uShoal, uCoastal, t1), uDeep, t2 * 0.85);

    // Faceted swell: flat normal from screen-space derivatives, very soft shading.
    vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    if (N.y < 0.0) N = -N;
    float facet = dot(N, normalize(uSunDir + vec3(0.0, 0.6, 0.0)));
    col *= 0.9 + 0.2 * smoothstep(0.86, 1.0, facet) * vCalm + 0.04;

    // Sparse ripple streaks: short lighter dashes drifting with the swell (illustrative, not noise).
    vec2 sp = vWorldPos.xz * mat2(0.95, 0.31, -0.31, 0.95);
    float streak = step(0.82, vnoise(vec2(sp.x * 0.24 + uTime * 0.03, sp.y * 2.1 - uTime * 0.2)))
                 * step(0.45, vnoise(sp * 0.035 + 11.0));
    float camD = distance(vWorldPos, cameraPosition);
    float nearFade = smoothstep(4.0, 12.0, camD) * (1.0 - smoothstep(30.0, 80.0, camD));
    col = mix(col, mix(col, uFoam, 0.1), streak * nearFade * vCalm);

    // Rivers: dashes that travel with the current, and white water where the surface is steep.
    float flowSpeed = length(vFlow);
    if (flowSpeed > 0.01) {
      vec2 fd = vFlow / flowSpeed;
      vec2 q = vec2(dot(vWorldPos.xz, fd), dot(vWorldPos.xz, vec2(-fd.y, fd.x)));
      float dash = step(0.87, vnoise(vec2(q.x * 0.3 - uTime * flowSpeed * 0.3, q.y * 1.7)));
      col = mix(col, uFoam, dash * 0.16 * min(flowSpeed, 2.0) * (1.0 - smoothstep(40.0, 110.0, camD)));
      float steep = 1.0 - smoothstep(0.55, 0.93, N.y);
      float churn = step(0.35, vnoise(vec2(q.x * 0.9 - uTime * flowSpeed * 0.9, q.y * 2.3)));
      col = mix(col, uFoam, steep * (0.55 + 0.45 * churn));
    }

    // Far water leans to the horizon colour (fresnel-like), then real fog finishes the job.
    float grazing = pow(1.0 - max(-V.y, 0.0), 5.0);
    col = mix(col, uFogColor, grazing * 0.35);

    // Lamps: colour × attenuation on the water body → warm light makes a sea-green pool.
    vec3 lamp = edenPointLights(vWorldPos);
    col += (uShoal * 1.6 + vec3(0.03)) * lamp * (0.8 + 0.2 * vnoise(vWorldPos.xz * 1.7 + uTime * 0.6));

    // Crisp 2-step shoreline foam, outer band broken into chunky ribbons.
    float fw = uFoamWidth * (0.75 + 0.5 * vnoise(vWorldPos.xz * 0.21));
    float band = depth / fw;
    float breakup = vnoise(vWorldPos.xz * 0.55 + vec2(uTime * 0.11, -uTime * 0.07));
    float ribbon = sin(band * 9.0 - uTime * 1.3 + breakup * 5.0);
    float foam = step(band, 0.38) + step(band, 1.0) * step(0.38, band) * step(0.15, ribbon) * step(0.35, breakup);
    foam = clamp(foam, 0.0, 1.0) * step(0.0005, sceneZ - fragZ);
    // Rollers (coast pass): lines of white water that run in over the shallows of the sea, in
    // sets that come and go. Depth is the phase, so a line keeps to a depth contour and moves
    // up the beach as time passes; round steep rock the same lines close up into a wash.
    float atSea = (1.0 - smoothstep(0.5, 1.2, abs(vWorldPos.y))) * step(length(vFlow), 0.01);
    float sets = 0.5 + 0.5 * sin(uTime * 0.21 + vnoise(vWorldPos.xz * 0.018) * 6.283);
    float crest = sin(depth * 4.4 + uTime * 1.1 + vnoise(vWorldPos.xz * 0.07) * 2.6);
    float rollZone = smoothstep(0.3, 0.7, depth) * (1.0 - smoothstep(1.8, 2.8, depth));
    float roller = step(0.972 - 0.03 * sets, crest) * rollZone * step(0.28, breakup + 0.3 * sets) * atSea;
    roller *= step(0.0005, sceneZ - fragZ) * (1.0 - smoothstep(70.0, 130.0, camD));
    // Marsh water is still: no rollers, and only a thin scum at the edge.
    foam = max(foam * (1.0 - 0.85 * uCalm), roller * (1.0 - uCalm));
    vec3 foamCol = uFoam + lamp * 0.6;
    col = mix(col, foamCol, foam);

    float alpha = mix(1.0 - uClarity, 1.0, t1);
    alpha = max(alpha, foam);
    col = edenFog(col, vWorldPos);
    alpha = mix(alpha, 1.0, edenFogAmount(vWorldPos));
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

/** Rivers and lakes: a still, sloping sheet built by the workers; same colours as the sea. */
const inlandVertexShader = /* glsl */ `
  attribute vec2 flow;
  varying vec3 vWorldPos;
  varying float vCalm;
  varying vec2 vFlow;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vCalm = 0.3;
    vFlow = flow;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/** Square grid of `cells` × `cells` plus a flat skirt out to `far` metres. */
function buildGeometry(cells: number, cellSize: number, far: number): BufferGeometry {
  const half = (cells * cellSize) / 2;
  const n = cells + 1;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) pos.push(-half + i * cellSize, 0, -half + j * cellSize);
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const a = i + j * n;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  // Skirt: 4 trapezoids from the grid edge to the horizon. Waves are faded out at the edge.
  const base = pos.length / 3;
  const c = [-half, -half, half, -half, half, half, -half, half];
  for (let k = 0; k < 4; k++) pos.push(c[k * 2]!, 0, c[k * 2 + 1]!);
  for (let k = 0; k < 4; k++)
    pos.push(Math.sign(c[k * 2]!) * far, 0, Math.sign(c[k * 2 + 1]!) * far);
  for (let k = 0; k < 4; k++) {
    const a = base + k;
    const b = base + ((k + 1) % 4);
    idx.push(a, a + 4, b, b, a + 4, b + 4);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * Stylised sea (08 R3): camera-following grid snapped to its cell size, Gerstner swell calmed
 * near shores, depth-based colour and shoreline foam from the scene depth texture, lamp pools,
 * shared fog. No planar reflections.
 */
export class Water {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly uniforms;
  private cellSize = 1.6;

  constructor(shoreMap: Texture) {
    this.uniforms = {
      ...edenUniforms,
      uShoreMap: { value: shoreMap },
      ...sceneDepthUniforms,
      uCamForward: { value: new Vector3(0, 0, -1) },
      uShoal: { value: new Color() },
      uCoastal: { value: new Color() },
      uDeep: { value: new Color() },
      uFoam: { value: new Color() },
      uWaveScale: { value: WATER_LOOK.waveScale },
      uFoamWidth: { value: WATER_LOOK.foamWidth },
      // 1 where the water is a marsh pool, not the sea: no rollers.
      uCalm: { value: 0 },
      uAbsorbShallow: { value: WATER_LOOK.absorbShallow },
      uAbsorbDeep: { value: WATER_LOOK.absorbDeep },
      uClarity: { value: WATER_LOOK.clarity },
      uGridHalf: { value: 1 },
    };
    this.mesh = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        name: 'EdenWater',
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.name = 'water';
    this.setDetail(192);
  }

  /** Material for worker-built river and lake surfaces. Shares every uniform with the sea. */
  createInlandMaterial(): ShaderMaterial {
    return new ShaderMaterial({
      name: 'EdenInlandWater',
      vertexShader: inlandVertexShader,
      fragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
    });
  }

  /** Grid cells per side. The grid always spans about 307 m. */
  setDetail(cells: number): void {
    this.cellSize = 307.2 / cells;
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildGeometry(cells, this.cellSize, 2400);
    this.uniforms.uGridHalf.value = 153.6;
  }

  update(camera: PerspectiveCamera, forward: Vector3): void {
    // Snap to whole cells so vertices sample the same world points frame to frame (no swimming).
    const s = this.cellSize;
    this.mesh.position.set(
      Math.round(camera.position.x / s) * s,
      SEA_LEVEL,
      Math.round(camera.position.z / s) * s,
    );
    this.uniforms.uCamForward.value.copy(forward);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
