/**
 * Gerstner wave table shared by the water shader and gameplay (boat buoyancy in M6 samples
 * waveHeight). Gentle swell: about 0.4 m peak in open water (user choice), calmed at shores.
 */
export interface Wave {
  /** Travel direction (unit, xz). */
  dx: number;
  dz: number;
  wavelength: number;
  amplitude: number;
  /** Phase speed multiplier (1 = deep-water dispersion). */
  speed: number;
}

const dir = (deg: number) => ({
  dx: Math.cos((deg * Math.PI) / 180),
  dz: Math.sin((deg * Math.PI) / 180),
});

export const WAVES: readonly Wave[] = [
  { ...dir(18), wavelength: 34, amplitude: 0.17, speed: 1 },
  { ...dir(-31), wavelength: 21, amplitude: 0.11, speed: 1.05 },
  { ...dir(74), wavelength: 12.5, amplitude: 0.07, speed: 1.1 },
  { ...dir(-112), wavelength: 7.3, amplitude: 0.045, speed: 1.2 },
];

export const WAVE_MAX_HEIGHT = WAVES.reduce((s, w) => s + w.amplitude, 0);

const G = 9.81;
const TAU = Math.PI * 2;

/** Vertical wave displacement at world x,z and time t (seconds), scaled by `calm` (0..1). */
export function waveHeight(x: number, z: number, t: number, calm = 1): number {
  let y = 0;
  for (const w of WAVES) {
    const k = TAU / w.wavelength;
    const omega = Math.sqrt(G * k) * w.speed;
    y += w.amplitude * Math.sin(k * (w.dx * x + w.dz * z) - omega * t);
  }
  return y * calm;
}

/** GLSL twin of waveHeight (plus the Gerstner horizontal pinch), generated from the table. */
export function wavesGlsl(): string {
  const lines = WAVES.map((w) => {
    const k = TAU / w.wavelength;
    const omega = Math.sqrt(G * k) * w.speed;
    const f = (n: number) => n.toFixed(6);
    return `{ float ph = ${f(k)} * dot(vec2(${f(w.dx)}, ${f(w.dz)}), p) - ${f(omega)} * t;
      d.y += ${f(w.amplitude)} * sin(ph);
      d.xz -= vec2(${f(w.dx)}, ${f(w.dz)}) * ${f(w.amplitude * 0.6)} * cos(ph); }`;
  });
  return `vec3 edenWaves(vec2 p, float t) {\n  vec3 d = vec3(0.0);\n  ${lines.join('\n  ')}\n  return d;\n}`;
}
