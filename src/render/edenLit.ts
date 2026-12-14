import {
  Color,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';

export const MAX_POINT_LIGHTS = 8;

/** Look knobs measured in taste/dredge-world: facet 0.32, wrap 0.5. */
// M6 gritty pass: harder facets and shadows (was 0.32 / 0.55) and grime on every surface.
export const EDEN_LOOK = { facetStrength: 0.46, wrap: 0.42, shadowStrength: 0.74, grime: 0.3 };

/**
 * ONE set of atmosphere uniforms shared (by reference) by every material: terrain, props,
 * water, sky, beam. TimeOfDay writes them once per frame. Fog colour == sky horizon colour
 * because both read uFogColor.
 */
export const edenUniforms = {
  uSunDir: { value: new Vector3(0.4, 0.8, 0.4).normalize() },
  uSunColor: { value: new Color(1, 1, 1) },
  uHemiSky: { value: new Color(0.3, 0.3, 0.3) },
  uHemiGround: { value: new Color(0.1, 0.1, 0.1) },
  uFacetStrength: { value: EDEN_LOOK.facetStrength },
  uWrap: { value: EDEN_LOOK.wrap },
  uShadowStrength: { value: EDEN_LOOK.shadowStrength },
  /** How dark the stains and damp patches on surfaces get (0 = clean). */
  uGrime: { value: EDEN_LOOK.grime },
  /** Shadows fade out between these distances from the camera (x = start, y = end). */
  uShadowFade: { value: new Vector3(70, 88, 0) },
  uSaturation: { value: 1 },
  uFogColor: { value: new Color(0.5, 0.5, 0.5) },
  /** fog = 1 − exp(−(d·k)^p): clear nearby, then a soft wall that hides the chunk edge. */
  uFogDensity: { value: 0.008 },
  uFogPower: { value: 3 },
  uFogHeightFalloff: { value: 0.035 },
  uFogHeightBoost: { value: 0.15 },
  /**
   * Far land shows through the haze as a dark silhouette (user, 2026-12-09). x = strength 0..1,
   * y = distance (m) over which it fades away.
   */
  uFarHaze: { value: new Vector3(0.7, 1500, 0) },
  /** xyz = position, w = range (0 = unused slot). */
  uPLPos: { value: Array.from({ length: MAX_POINT_LIGHTS }, () => new Vector4()) },
  uPLColor: { value: Array.from({ length: MAX_POINT_LIGHTS }, () => new Color(0, 0, 0)) },
  uTime: { value: 0 },
  /**
   * How deep in a cave the camera is, 0..1 (caves, 2026-12-11). Things close to the camera
   * lose the sun and sky by this much, so your own hands go dark with the walls round you.
   */
  uSkyDim: { value: 0 },
} satisfies Record<string, IUniform>;

/** Fog (08 R2) — include in every fragment shader that draws world geometry. */
export const EDEN_FOG_GLSL = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uFogPower;
  uniform float uFogHeightFalloff;
  uniform float uFogHeightBoost;
  float edenFogAmount(vec3 wpos) {
    float d = length(wpos - cameraPosition);
    float fogD = 1.0 - exp(-pow(d * uFogDensity, uFogPower));
    float fogH = exp(-max(wpos.y, 0.0) * uFogHeightFalloff); // denser near the sea
    return clamp(fogD * mix(1.0, 1.0 + uFogHeightBoost, fogH), 0.0, 1.0);
  }
  vec3 edenFog(vec3 col, vec3 wpos) {
    return mix(col, uFogColor, edenFogAmount(wpos));
  }
  uniform vec3 uFarHaze;
  /** What land turns into inside the fog: a darker shade of the fog that thins with distance. */
  vec3 edenLandHaze(vec3 wpos, float facet) {
    float d = length(wpos.xz - cameraPosition.xz);
    float vis = uFarHaze.x * exp(-d / uFarHaze.y) * (0.45 + 0.55 * smoothstep(-1.0, 22.0, wpos.y));
    return mix(uFogColor, uFogColor * mix(0.4, 0.62, facet), vis);
  }
  /** Fog for land: fades to its own silhouette instead of vanishing. */
  vec3 edenLandFog(vec3 col, vec3 wpos, float facet) {
    return mix(col, edenLandHaze(wpos, facet), edenFogAmount(wpos));
  }
`;

/** Point-light pool (08 R1): colour × attenuation, deliberately NO N·L. */
export const EDEN_POINT_LIGHTS_GLSL = /* glsl */ `
  uniform vec4 uPLPos[${MAX_POINT_LIGHTS}];
  uniform vec3 uPLColor[${MAX_POINT_LIGHTS}];
  vec3 edenPointLights(vec3 wpos) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${MAX_POINT_LIGHTS}; i++) {
      float range = uPLPos[i].w;
      if (range <= 0.0) continue;
      float a = clamp(1.0 - distance(wpos, uPLPos[i].xyz) / range, 0.0, 1.0);
      sum += uPLColor[i] * a * a;
    }
    return sum;
  }
`;

const vertexShader = /* glsl */ `
  attribute vec4 color;
  varying vec3 vColor;
  /** Share of the sun and sky that reaches this vertex (colour alpha; 1 unless in a cave). */
  varying float vSky;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  /** x = how far the top of a plant leans in the wind (m per m of height), y = gust speed. */
  uniform vec2 uSway;
  uniform float uTime;
  #include <common>
  #include <skinning_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    // Skinned models (animals, people): the normal after the bones have had their say.
    vec3 instNormal = objectNormal;
    #ifdef USE_INSTANCING
      instNormal = mat3(instanceMatrix) * normal;
      if (uSway.x > 0.0) {
        // Wind: plants lean with height, each on its own phase taken from where it stands.
        vec3 root = instanceMatrix[3].xyz;
        float phase = root.x * 0.37 + root.z * 0.23;
        float h = max(position.y, 0.0);
        float lean = uSway.x * h * h * 0.12;
        transformed.x += lean * sin(uTime * uSway.y + phase);
        transformed.z += lean * 0.6 * sin(uTime * uSway.y * 0.83 + phase * 1.7);
      }
    #endif
    #include <project_vertex>
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
    // Vertex colours are stored in sRGB; lighting happens in linear.
    vColor = pow(color.rgb, vec3(2.2));
    vSky = color.a;
    vWorldNormal = normalize(mat3(modelMatrix) * instNormal);
    vec4 wpos = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      wpos = instanceMatrix * wpos;
    #endif
    vWorldPos = (modelMatrix * wpos).xyz;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHemiSky;
  uniform vec3 uHemiGround;
  uniform float uFacetStrength;
  uniform float uWrap;
  uniform float uShadowStrength;
  uniform vec3 uShadowFade;
  uniform float uSaturation;
  /** x = y where the gradient starts, y = y where it ends, z = darkest factor. */
  uniform vec3 uHeightGradient;
  uniform vec3 uTint;
  uniform float uSkyDim;
  varying vec3 vColor;
  varying float vSky;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${EDEN_FOG_GLSL}
  ${EDEN_POINT_LIGHTS_GLSL}
  uniform float uGrime;
  float grimeHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  /** Smooth 3D value noise, 0..1. */
  float grimeNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(grimeHash(i), grimeHash(i + vec3(1, 0, 0)), f.x),
          mix(grimeHash(i + vec3(0, 1, 0)), grimeHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(grimeHash(i + vec3(0, 0, 1)), grimeHash(i + vec3(1, 0, 1)), f.x),
          mix(grimeHash(i + vec3(0, 1, 1)), grimeHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  void main() {
    vec3 N = normalize(vWorldNormal);
    float ndl = dot(N, uSunDir);
    float wrapped = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
    float facet = mix(1.0, wrapped, uFacetStrength);
    float camDist = distance(vWorldPos, cameraPosition);
    float shadowAmt = uShadowStrength * (1.0 - smoothstep(uShadowFade.x, uShadowFade.y, camDist));
    float shadow = mix(1.0, getShadowMask(), shadowAmt);
    vec3 ambient = mix(uHemiGround, uHemiSky, N.y * 0.5 + 0.5);
    vec3 albedo = vColor * uTint;
    // F2: darker towards the base (wet rock at the waterline, grounded props).
    albedo *= mix(uHeightGradient.z, 1.0, smoothstep(uHeightGradient.x, uHeightGradient.y, vWorldPos.y));
    // Grime: slow dark stains across everything, heavier low down and in hollows facing away
    // from the sky, so nothing looks freshly made.
    float stain = grimeNoise(vWorldPos * 0.11) * 0.65 + grimeNoise(vWorldPos * 0.43 + 7.3) * 0.35;
    float dirt = smoothstep(0.38, 0.72, stain) * (0.6 + 0.4 * (1.0 - clamp(N.y, 0.0, 1.0)));
    albedo *= 1.0 - uGrime * dirt;
    // Sun and sky reach only as far as the rock lets them: not into a cave, and not onto what
    // you carry while you stand in one. Lamps (below) are untouched.
    float sky = vSky * (1.0 - uSkyDim * (1.0 - smoothstep(5.0, 14.0, camDist)));
    vec3 col = albedo * (ambient + uSunColor * facet * shadow) * sky;
    // Night flattens colour towards grey (measured: turf #7d5c3b → #2d2a26).
    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSaturation);
    // Lamps keep their full warmth: added after the desaturation.
    col += albedo * edenPointLights(vWorldPos);
    col = edenLandFog(max(col, 0.0), vWorldPos, clamp(N.y, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface LitOptions {
  name?: string;
  /** [startY, endY, darkestFactor] in world space. */
  heightGradient?: [number, number, number];
  tint?: Color;
  /** Wind sway for instanced plants: [lean, speed]. Leave out for things that stand still. */
  sway?: [number, number];
}

/**
 * "Eden Lit" (08 R1): the one lighting model for terrain, building pieces and props. Flat
 * vertex colours, flattened sun term, hemisphere fill, soft follow-shadow, N·L-free lamps,
 * shared fog. Never MeshStandardMaterial.
 */
export function createLitMaterial(opts: LitOptions = {}): ShaderMaterial {
  const g = opts.heightGradient ?? [0, 1, 1];
  const mat = new ShaderMaterial({
    name: opts.name ?? 'EdenLit',
    vertexShader,
    fragmentShader,
    lights: true,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.lights),
      ...edenUniforms,
      uHeightGradient: { value: new Vector3(g[0], g[1], g[2]) },
      uTint: { value: opts.tint ?? new Color(1, 1, 1) },
      uSway: { value: new Vector2(opts.sway?.[0] ?? 0, opts.sway?.[1] ?? 1) },
    },
  });
  return mat;
}
