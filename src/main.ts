import './ui/styles.css';
import { Mesh, type Material } from 'three';
import { CONFIG } from './data/config';
import { events } from './core/events';
import { Input } from './core/input';
import { Loop } from './core/Loop';
import { SettingsStore } from './core/settings';
import { parseParams } from './debug/params';
import { PerfOverlay } from './debug/perf';
import { getShot, type EdenHook } from './debug/shots';
import { TestScene } from './debug/testScene';
import type { DebugTools } from './debug/gui';
import { Renderer } from './render/Renderer';
import { applyThemeVars } from './ui/theme';

const hook: EdenHook = { ready: false, frame: 0, shot: null, error: null };
window.__EDEN__ = hook;

async function boot(): Promise<void> {
  const params = parseParams(window.location.search);
  const shot = params.shot === null ? null : getShot(params.shot);
  if (params.shot !== null && !shot) throw new Error(`Unknown shot id ${params.shot}`);
  hook.shot = shot?.id ?? null;

  applyThemeVars();
  document.title = CONFIG.displayTitle;

  const container = document.getElementById('app');
  if (!container) throw new Error('#app missing');

  const settings = new SettingsStore();
  const renderer = new Renderer({
    container,
    fov: settings.get().fov,
    maxPixelRatio: settings.get().maxPixelRatio,
    deterministic: shot !== null,
  });
  const input = new Input(renderer.gl.domElement);

  const test = new TestScene();
  renderer.scene.add(...test.root);
  const cam = shot?.camera ?? { pos: [0, 0.6, 4] as const, target: [0, 0, 0] as const };
  renderer.camera.position.set(...cam.pos);
  renderer.camera.lookAt(...cam.target);

  const setWireframe = (on: boolean) =>
    renderer.scene.traverse((o) => {
      if (o instanceof Mesh) (o.material as Material & { wireframe?: boolean }).wireframe = on;
    });

  let perf: PerfOverlay | null = null;
  let debug: DebugTools | null = null;

  const loop = new Loop({
    update: (_dt, t) => {
      test.update(t);
    },
    render: (_alpha, frameDt) => {
      renderer.render();
      perf?.frame(frameDt);
      debug?.update();
      if (input.pressed('debugToggle') && perf) settings.set('showPerf', !settings.get().showPerf);
      input.endFrame();
      hook.frame++;
    },
  });

  events.on('settings:changed', () => {
    const s = settings.get();
    renderer.setFov(s.fov);
    renderer.setMaxPixelRatio(s.maxPixelRatio);
    perf?.setVisible(s.showPerf);
  });

  if (shot) {
    // Deterministic capture: no input, no overlays, fixed sim steps.
    await document.fonts.ready;
    loop.step(Math.round(shot.simTime / CONFIG.fixedStep));
    hook.ready = true;
    return;
  }

  input.attach();
  const showPerf = params.perf ?? settings.get().showPerf;
  perf = new PerfOverlay(renderer.gl);
  document.body.appendChild(perf.el);
  perf.setVisible(showPerf);

  if (import.meta.env.DEV || params.debug) {
    const { createDebugTools } = await import('./debug/gui');
    debug = await createDebugTools({ settings, renderer, loop, wireframe: setWireframe });
  }

  const hint = document.createElement('div');
  hint.className = 'eden-hint';
  hint.textContent = 'Click to capture mouse · ` toggles perf';
  document.body.appendChild(hint);
  events.on('pointerlock:changed', ({ locked }) => hint.classList.toggle('eden-hidden', locked));

  document.addEventListener('visibilitychange', () => {
    const hidden = document.hidden;
    events.emit('visibility:changed', { hidden });
    if (hidden) loop.stop();
    else loop.start();
  });

  loop.start();
  hook.ready = true;

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      loop.stop();
      input.detach();
      debug?.dispose();
      perf?.dispose();
      hint.remove();
      test.dispose();
      renderer.dispose();
      events.clear();
    });
  }
}

boot().catch((err: unknown) => {
  hook.error = err instanceof Error ? err.message : String(err);
  console.error(err);
});
