import {
  Color,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';

export const MAX_POINT_LIGHTS = 8;

/** Look knobs measured in taste/dredge-world: facet 0.32, wrap 0.5. */
export const EDEN_LOOK = { facetStrength: 0.32, wrap: 0.5, shadowStrength: 0.55 };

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
  /** Shadows fade out between these distances from the camera (x = start, y = end). */
  uShadowFade: { value: new Vector3(70, 88, 0) },
  uSaturation: { value: 1 },
  uFogColor: { value: new Color(0.5, 0.5, 0.5) },
  /** fog = 1 − exp(−(d·k)^p): clear nearby, then a soft wall that hides the chunk edge. */
  uFogDensity: { value: 0.008 },
  uFogPower: { value: 3 },
  uFogHeightFalloff: { value: 0.035 },
  uFogHeightBoost: { value: 0.15 },
  /** xyz = position, w = range (0 = unused slot). */
  uPLPos: { value: Array.from({ length: MAX_POINT_LIGHTS }, () => new Vector4()) },
  uPLColor: { value: Array.from({ length: MAX_POINT_LIGHTS }, () => new Color(0, 0, 0)) },
  uTime: { value: 0 },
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
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  #include <common>
  #include <shadowmap_pars_vertex>
  void main() {
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <project_vertex>
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
    // Vertex colours are stored in sRGB; lighting happens in linear.
    vColor = pow(color.rgb, vec3(2.2));
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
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
  varying vec3 vColor;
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
    vec3 col = albedo * (ambient + uSunColor * facet * shadow);
    // Night flattens colour towards grey (measured: turf #7d5c3b → #2d2a26).
    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSaturation);
    // Lamps keep their full warmth: added after the desaturation.
    col += albedo * edenPointLights(vWorldPos);
    col = edenFog(max(col, 0.0), vWorldPos);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface LitOptions {
  name?: string;
  /** [startY, endY, darkestFactor] in world space. */
  heightGradient?: [number, number, number];
  tint?: Color;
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
    },
  });
  return mat;
}
