import {
  DepthTexture,
  HalfFloatType,
  MeshBasicMaterial,
  NearestFilter,
  Uniform,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';

/** Scene-depth uniforms shared (by reference) by everything that reads the depth pre-pass. */
export const sceneDepthUniforms = {
  uSceneDepth: { value: null as Texture | null },
  uResolution: { value: new Vector2(1, 1) },
  uNearFar: { value: new Vector2(0.2, 2000) },
};

/** Post look knobs (08 R5). */
export const POST_LOOK = {
  bloomIntensity: 0.9,
  bloomThreshold: 1.0,
  // M6 gritty pass (was vignette 0.34, grain 0.035, contrast 1.04, saturation 1.0).
  vignette: 0.52,
  grain: 0.055,
  contrast: 1.16,
  saturation: 0.9,
  /** Blacks below this are crushed to nothing (linear light). */
  crush: 0.0012,
  /** Split tone: shadows lean sick green, highlights lean bone. 0 = off. */
  split: 0.55,
};

const gradeFragment = /* glsl */ `
  uniform float uVignette;
  uniform float uGrain;
  uniform float uContrast;
  uniform float uGradeSaturation;
  uniform float uGrainTime;
  uniform float uCrush;
  uniform float uSplit;
  float gradeHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = inputColor.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uGradeSaturation);
    // Power contrast about mid grey: darks deepen but never clip to black (night stays readable).
    c = 0.18 * pow(max(c, 0.0) / 0.18, vec3(uContrast));
    c = max(c - uCrush, 0.0) / (1.0 - uCrush);
    // Split tone: the dark end goes cold and faintly green, the bright end the colour of old bone.
    float lo = 1.0 - smoothstep(0.0, 0.22, l);
    float hi = smoothstep(0.45, 1.0, l);
    c *= mix(vec3(1.0), vec3(0.8, 1.05, 0.95), uSplit * lo);
    c *= mix(vec3(1.0), vec3(1.04, 1.0, 0.9), uSplit * hi);
    vec2 q = uv - 0.5;
    // The dark closes in from the corners.
    c *= 1.0 - uVignette * smoothstep(0.18, 0.95, dot(q, q) * 2.2);
    float n = gradeHash(uv * resolution + fract(uGrainTime) * 917.0) - 0.5;
    // Grain scales with brightness (this runs in linear light) so dark rock is not speckled.
    c *= 1.0 + n * uGrain * 2.4;
    c += n * uGrain * 0.02;
    outputColor = vec4(max(c, 0.0), inputColor.a);
  }
`;

/** Grade + vignette + film grain in one pass. Panic effects (M8) will extend this. */
class GradeEffect extends Effect {
  constructor() {
    super('EdenGrade', gradeFragment, {
      uniforms: new Map<string, Uniform>([
        ['uVignette', new Uniform(POST_LOOK.vignette)],
        ['uGrain', new Uniform(POST_LOOK.grain)],
        ['uContrast', new Uniform(POST_LOOK.contrast)],
        ['uGradeSaturation', new Uniform(POST_LOOK.saturation)],
        ['uGrainTime', new Uniform(0)],
        ['uCrush', new Uniform(POST_LOOK.crush)],
        ['uSplit', new Uniform(POST_LOOK.split)],
      ]),
    });
  }
  set(name: string, v: number): void {
    const u = this.uniforms.get(name);
    if (u) u.value = v;
  }
}

/**
 * Frame pipeline (03 §7): depth pre-pass of the opaque scene (feeds water depth colour, foam
 * and the beam's soft fade) → scene → bloom (emissives only) → grade → vignette → grain.
 */
export class Pipeline {
  readonly depthTarget: WebGLRenderTarget;
  readonly grade = new GradeEffect();
  private composer: EffectComposer;
  private bloom: BloomEffect;
  private effectPass: EffectPass;
  private readonly depthMaterial = new MeshBasicMaterial({ colorWrite: false });
  private bloomOn = true;

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    /** Transparent / unlit objects that must not write into the depth pre-pass. */
    private readonly skipInDepth: Object3D[],
    multisampling: number,
  ) {
    this.depthTarget = new WebGLRenderTarget(1, 1, { depthBuffer: true });
    this.depthTarget.texture.minFilter = this.depthTarget.texture.magFilter = NearestFilter;
    this.depthTarget.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    sceneDepthUniforms.uSceneDepth.value = this.depthTarget.depthTexture;

    this.composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling });
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new BloomEffect({
      intensity: POST_LOOK.bloomIntensity,
      luminanceThreshold: POST_LOOK.bloomThreshold,
      luminanceSmoothing: 0.12,
      mipmapBlur: true,
      radius: 0.72,
    });
    this.effectPass = new EffectPass(camera, this.bloom, this.grade);
    this.composer.addPass(this.effectPass);
  }

  setBloom(on: boolean): void {
    if (on === this.bloomOn) return;
    this.bloomOn = on;
    this.composer.removePass(this.effectPass);
    this.effectPass.dispose();
    this.effectPass = on
      ? new EffectPass(this.camera, this.bloom, this.grade)
      : new EffectPass(this.camera, this.grade);
    this.composer.addPass(this.effectPass);
  }

  setBloomIntensity(v: number): void {
    this.bloom.intensity = v;
  }

  setMultisampling(samples: number): void {
    this.composer.multisampling = samples;
  }

  /** Size in device pixels (drawing buffer). */
  setSize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.composer.setSize(cssWidth, cssHeight);
    const w = Math.max(1, Math.round(cssWidth * dpr));
    const h = Math.max(1, Math.round(cssHeight * dpr));
    this.depthTarget.setSize(w, h);
    sceneDepthUniforms.uResolution.value.set(w, h);
  }

  render(dt: number, grainTime: number): void {
    const gl = this.gl;
    this.grade.set('uGrainTime', grainTime);
    sceneDepthUniforms.uNearFar.value.set(this.camera.near, this.camera.far);
    // 1. Depth pre-pass (shadow map is refreshed here, once per frame).
    gl.shadowMap.needsUpdate = true;
    const vis = this.skipInDepth.map((o) => o.visible);
    for (const o of this.skipInDepth) o.visible = false;
    this.scene.overrideMaterial = this.depthMaterial;
    gl.setRenderTarget(this.depthTarget);
    gl.clear();
    gl.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;
    this.skipInDepth.forEach((o, i) => (o.visible = vis[i]!));
    gl.setRenderTarget(null);
    // 2. Scene + post.
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
    this.depthTarget.depthTexture?.dispose();
    this.depthTarget.dispose();
    this.depthMaterial.dispose();
  }
}
