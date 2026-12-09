import type GUI from 'lil-gui';
import type Stats from 'stats-gl';
import type { SettingsStore } from '../core/settings';
import type { Renderer } from '../render/Renderer';
import type { Loop } from '../core/Loop';

export interface DebugTools {
  gui: GUI;
  stats: Stats;
  update(): void;
  dispose(): void;
}

/**
 * Dev-only tooling, loaded with dynamic import so it never ships in the main bundle path
 * unless ?debug=1 or a dev build. Folders get added per milestone (time of day in M2,
 * render distance/teleport in M1, give item in M5...).
 */
export async function createDebugTools(ctx: {
  settings: SettingsStore;
  renderer: Renderer;
  loop: Loop;
  wireframe: (on: boolean) => void;
}): Promise<DebugTools> {
  const [{ default: GUIClass }, { default: StatsClass }] = await Promise.all([
    import('lil-gui'),
    import('stats-gl'),
  ]);

  const stats = new StatsClass({ trackGPU: true, horizontal: true });
  await stats.init(ctx.renderer.gl);
  Object.assign(stats.dom.style, { position: 'fixed', left: '8px', top: '8px', zIndex: '20' });
  document.body.appendChild(stats.dom);

  const gui = new GUIClass({ title: 'EDEN debug' });
  gui.domElement.style.top = '210px';
  const s = ctx.settings;
  const model = { ...s.get(), wireframe: false, paused: false };

  const view = gui.addFolder('View');
  view.add(model, 'fov', 50, 100, 1).onChange((v: number) => s.set('fov', v));
  view
    .add(model, 'maxPixelRatio', 0.5, 3, 0.25)
    .name('max pixel ratio')
    .onChange((v: number) => s.set('maxPixelRatio', v));
  view
    .add(model, 'renderDistance', 2, 16, 1)
    .name('render distance')
    .onChange((v: number) => s.set('renderDistance', v));
  view.add(model, 'wireframe').onChange((v: boolean) => ctx.wireframe(v));
  view
    .add(model, 'showPerf')
    .name('perf overlay')
    .onChange((v: boolean) => s.set('showPerf', v));

  const sim = gui.addFolder('Sim');
  sim.add(model, 'paused').onChange((v: boolean) => (v ? ctx.loop.stop() : ctx.loop.start()));
  sim.add({ step: () => ctx.loop.step(1) }, 'step').name('step 1 frame');

  const input = gui.addFolder('Input');
  input
    .add(model, 'mouseSensitivity', 0.1, 4, 0.05)
    .name('mouse sens')
    .onChange((v: number) => s.set('mouseSensitivity', v));
  input.add(model, 'invertY').onChange((v: boolean) => s.set('invertY', v));

  gui.add({ reset: () => s.reset() }, 'reset').name('reset settings');
  sim.close();
  input.close();

  return {
    gui,
    stats,
    update: () => stats.update(),
    dispose: () => {
      gui.destroy();
      stats.dispose();
      stats.dom.remove();
    },
  };
}
