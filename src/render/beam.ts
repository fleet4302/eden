import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { PALETTE } from '../data/palette';
import { EDEN_FOG_GLSL, edenUniforms } from './edenLit';
import { sceneDepthUniforms } from './post';

export const BEAM = { length: 95, startRadius: 0.9, endRadius: 8.5, secondsPerTurn: 8 };

const vertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vAlong;
  void main() {
    vAlong = uv.y;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uSceneDepth;
  uniform vec2 uResolution;
  uniform vec2 uNearFar;
  uniform vec3 uBeamColor;
  uniform float uBeam;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vAlong;
  ${EDEN_FOG_GLSL}
  float linearDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uNearFar.x * uNearFar.y) / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
  }
  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Soft cone: brightest where we look through its middle, fading at the silhouette.
    float rim = pow(abs(dot(normalize(vWorldNormal), V)), 1.7);
    // Clamp: multisampling can extrapolate varyings past 0..1, and pow() of a negative is NaN,
    // which bloom would then smear over the whole frame.
    float len = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.35);
    // Soft-particle fade where the cone meets terrain or water.
    float sceneZ = linearDepth(texture2D(uSceneDepth, gl_FragCoord.xy / uResolution).r);
    float soft = clamp((sceneZ - linearDepth(gl_FragCoord.z)) / 5.0, 0.0, 1.0);
    // Glows more in thick fog (08 R6), but still fades out with distance from the viewer.
    float fogAmt = edenFogAmount(vWorldPos);
    float a = rim * len * soft * uBeam * 0.85 * (1.0 - fogAmt * 0.75);
    gl_FragColor = vec4(uBeamColor * a, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Volumetric-looking lighthouse beam: additive open cone, rotating (08 R6). */
export class Beam {
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;
  readonly uniforms = {
    ...edenUniforms,
    ...sceneDepthUniforms,
    uBeamColor: { value: new Color(PALETTE.world.amber) },
    uBeam: { value: 1 },
  };

  constructor() {
    const geo = new CylinderGeometry(BEAM.endRadius, BEAM.startRadius, BEAM.length, 28, 1, true);
    // Lay it along +X with the narrow end at the origin; uv.y = 0 at the lantern.
    geo.translate(0, BEAM.length / 2, 0);
    geo.rotateZ(-Math.PI / 2);
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        name: 'EdenBeam',
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.name = 'lighthouse-beam';
  }

  /** Angle in radians at time t (1 turn per BEAM.secondsPerTurn). */
  setTime(t: number, phase = 0): void {
    this.mesh.rotation.y = phase + (t / BEAM.secondsPerTurn) * Math.PI * 2;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
