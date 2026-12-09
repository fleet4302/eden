/**
 * Shot registry for `npm run shots`. Each shot is a deterministic setup: fixed camera,
 * fixed sim time. In M0 there is only the test object. M2 replaces these with the five
 * signature shots from docs/02 §5 (same ids).
 */
export interface ShotDef {
  id: number;
  name: string;
  /** Simulation seconds to advance (in fixed steps) before capture. */
  simTime: number;
  camera: { pos: [number, number, number]; target: [number, number, number] };
}

export const SHOTS: readonly ShotDef[] = [
  { id: 1, name: 'm0-test-object', simTime: 2.5, camera: { pos: [0, 0.6, 4], target: [0, 0, 0] } },
];

export function getShot(id: number): ShotDef | undefined {
  return SHOTS.find((s) => s.id === id);
}

/** Global hook the Playwright script polls. */
export interface EdenHook {
  ready: boolean;
  frame: number;
  shot: number | null;
  error: string | null;
}

declare global {
  interface Window {
    __EDEN__?: EdenHook;
  }
}
