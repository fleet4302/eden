import type GUI from 'lil-gui';
import type Stats from 'stats-gl';
import type { Loop } from '../core/Loop';
import { QUALITIES, type SettingsStore } from '../core/settings';
import type { FlyCamera } from '../entities/FlyCamera';
import { moodState } from '../data/mood';
import { EDEN_LOOK, edenUniforms } from '../render/edenLit';
import { POST_LOOK, type Pipeline } from '../render/post';
import type { Renderer } from '../render/Renderer';
import type { TimeOfDay } from '../render/TimeOfDay';
import { WATER_LOOK, type Water } from '../render/water';

export interface DebugTools {
  gui: GUI;
  stats: Stats;
  update(): void;
  dispose(): void;
}

export interface DebugContext {
  settings: SettingsStore;
  renderer: Renderer;
  loop: Loop;
  fly: FlyCamera;
  tod: TimeOfDay;
  water: Water;
  pipeline: Pipeline;
  wireframe: (on: boolean) => void;
  chunkBorders: (on: boolean) => void;
  /** Move the camera to x,z at a safe height above the terrain. */
  teleport: (x: number, z: number) => void;
  /** Jump to the placeholder lighthouse. */
  gotoLighthouse: () => void;
  /** Delete this seed's save and reload. */
  wipeSave: () => void;
  dropLog: () => void;
  dropCrate: () => void;
  saveNow: () => void;
}

/**
 * Dev-only tooling, loaded with dynamic import in dev builds or with ?debug=1.
 * Every look parameter is here on purpose (08 F5: the look needs iteration).
 */
export async function createDebugTools(ctx: DebugContext): Promise<DebugTools> {
  const [{ default: GUIClass }, { default: StatsClass }] = await Promise.all([
    import('lil-gui'),
    import('stats-gl'),
  ]);

  const stats = new StatsClass({ trackGPU: true, horizontal: true });
  await stats.init(ctx.renderer.gl);
  stats.dom.classList.add('eden-stats');
  Object.assign(stats.dom.style, { position: 'fixed', left: '8px', top: '8px', zIndex: '20' });
  document.body.appendChild(stats.dom);

  const gui = new GUIClass({ title: 'EDEN debug' });
  gui.domElement.style.top = '330px';
  gui.domElement.style.maxHeight = 'calc(100vh - 340px)';
  const s = ctx.settings;
  const model = {
    ...s.get(),
    wireframe: false,
    chunkBorders: false,
    paused: false,
    tpX: 0,
    tpZ: 0,
  };

  const time = gui.addFolder('Time of day');
  time.add(ctx.tod, 't', 0, 1, 0.001).name('time (0.5 = noon)').listen();
  time.add(ctx.tod, 'paused').name('freeze time').listen();
  time.add(ctx.tod, 'speed', 0, 60, 0.5).name('cycle speed ×');
  const jump = (t: number) => () => ctx.tod.setTime(t);
  time.add({ f: jump(0.262) }, 'f').name('→ dawn');
  time.add({ f: jump(0.5) }, 'f').name('→ noon');
  time.add({ f: jump(0.765) }, 'f').name('→ dusk');
  time.add({ f: jump(0.93) }, 'f').name('→ night');

  const look = gui.addFolder('Look');
  look.add(edenUniforms.uFacetStrength, 'value', 0, 1, 0.01).name('facet strength');
  look.add(edenUniforms.uWrap, 'value', 0, 1, 0.01).name('light wrap');
  look.add(EDEN_LOOK, 'shadowStrength', 0, 1, 0.01).name('shadow strength');
  look.add(ctx.tod, 'fogScale', 0.2, 3, 0.05).name('fog density ×');
  look.add(moodState, 'dread', 0, 1, 0.01).name('dread (0 = old look)');
  look.add(edenUniforms.uGrime, 'value', 0, 0.8, 0.01).name('grime');
  look.add(ctx.tod, 'seaFog', 0, 1.5, 0.05).name('sea fog boost');
  look
    .add(POST_LOOK, 'bloomIntensity', 0, 3, 0.05)
    .name('bloom')
    .onChange((v: number) => ctx.pipeline.setBloomIntensity(v));
  look
    .add(POST_LOOK, 'vignette', 0, 1, 0.01)
    .onChange((v: number) => ctx.pipeline.grade.set('uVignette', v));
  look
    .add(POST_LOOK, 'grain', 0, 0.15, 0.005)
    .onChange((v: number) => ctx.pipeline.grade.set('uGrain', v));
  look
    .add(POST_LOOK, 'contrast', 0.8, 1.4, 0.01)
    .onChange((v: number) => ctx.pipeline.grade.set('uContrast', v));
  look
    .add(POST_LOOK, 'saturation', 0, 1.5, 0.01)
    .onChange((v: number) => ctx.pipeline.grade.set('uGradeSaturation', v));

  const wu = ctx.water.uniforms;
  const water = gui.addFolder('Water');
  water.add(wu.uWaveScale, 'value', 0, 3, 0.05).name('wave height ×');
  water.add(wu.uFoamWidth, 'value', 0.1, 3, 0.05).name('foam width (m)');
  water.add(wu.uAbsorbShallow, 'value', 0.05, 1.5, 0.01).name('shoal → coastal');
  water.add(wu.uAbsorbDeep, 'value', 0.005, 0.3, 0.005).name('coastal → deep');
  water.add(wu.uClarity, 'value', 0, 1, 0.01).name('shallow clarity');
  void WATER_LOOK;

  const world = gui.addFolder('World');
  world
    .add(model, 'quality', [...QUALITIES])
    .onChange((v: (typeof QUALITIES)[number]) => s.set('quality', v));
  world
    .add(model, 'renderDistance', 2, 16, 1)
    .name('render distance')
    .onChange((v: number) => s.set('renderDistance', v));
  world.add(ctx.fly, 'speed', 2, 400, 1).name('fly speed m/s').listen();
  world.add(model, 'wireframe').onChange((v: boolean) => ctx.wireframe(v));
  world
    .add(model, 'chunkBorders')
    .name('chunk borders')
    .onChange((v: boolean) => ctx.chunkBorders(v));
  world.add({ f: ctx.gotoLighthouse }, 'f').name('→ lighthouse');
  world.add(model, 'tpX').name('teleport x');
  world.add(model, 'tpZ').name('teleport z');
  world.add({ go: () => ctx.teleport(model.tpX, model.tpZ) }, 'go').name('teleport');
  world.add({ f: ctx.dropLog }, 'f').name('drop a log (G)');
  world.add({ f: ctx.dropCrate }, 'f').name('drop a crate (H)');
  world.add({ f: ctx.saveNow }, 'f').name('save now');
  world.add({ f: ctx.wipeSave }, 'f').name('wipe save + reload');

  const view = gui.addFolder('View / input');
  view.add(model, 'fov', 50, 100, 1).onChange((v: number) => s.set('fov', v));
  view
    .add(model, 'maxPixelRatio', 0.5, 3, 0.25)
    .name('max pixel ratio')
    .onChange((v: number) => s.set('maxPixelRatio', v));
  view
    .add(model, 'showPerf')
    .name('perf overlay')
    .onChange((v: boolean) => s.set('showPerf', v));
  view
    .add(model, 'mouseSensitivity', 0.1, 4, 0.05)
    .name('mouse sens')
    .onChange((v: number) => s.set('mouseSensitivity', v));
  view.add(model, 'invertY').onChange((v: boolean) => s.set('invertY', v));
  view
    .add(model, 'paused')
    .name('pause loop')
    .onChange((v: boolean) => (v ? ctx.loop.stop() : ctx.loop.start()));
  view.add({ reset: () => s.reset() }, 'reset').name('reset settings');
  water.close();
  world.close();
  view.close();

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
