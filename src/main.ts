import './ui/styles.css';
import './ui/themes.css';
import { CapsuleGeometry, Color, Group, Mesh, Vector3, type ShaderMaterial } from 'three';
import { CONFIG } from './data/config';
import { PLAYER } from './data/player';
import { BIOME_NAMES, Biome } from './data/terrain';
import { PALETTE } from './data/palette';
import { events } from './core/events';
import { Input } from './core/input';
import { Loop } from './core/Loop';
import { SETTINGS_KEY, SettingsStore, type Quality } from './core/settings';
import { ChunkBorders } from './debug/chunkBorders';
import { FlyTest } from './debug/flyTest';
import type { DebugTools } from './debug/gui';
import { parseParams } from './debug/params';
import { DIG_TOOLS } from './data/tools';
import { PerfOverlay } from './debug/perf';
import { getShot, type EdenHook } from './debug/shots';
import { FlyCamera } from './entities/FlyCamera';
import { Player, type MoveIntent } from './entities/Player';
import { Terraform } from './gameplay/Terraform';
import { TerrainCollider } from './physics/collider';
import { PhysicsWorld, type BodyKind } from './physics/PhysicsWorld';
import { LooseObjects } from './entities/LooseObjects';
import { EDEN_LOOK, createLitMaterial, edenUniforms } from './render/edenLit';
import { PointLightPool, SunShadow } from './render/lighting';
import { Pipeline } from './render/post';
import { Renderer } from './render/Renderer';
import { ShoreMap } from './render/shoreMap';
import { Sky } from './render/sky';
import { createTerrainMaterial } from './render/terrainMaterial';
import { TimeOfDay } from './render/TimeOfDay';
import { Ambient, ambientMix } from './render/ambient';
import { Crabs } from './render/crabs';
import { BuildingView } from './render/buildings';
import { BuildStore } from './building/BuildStore';
import { Builder } from './gameplay/Builder';
import { BuildWheel } from './ui/buildWheel';
import { InventoryUi } from './ui/inventoryUi';
import { GameMenu } from './ui/menu';
import { Viewmodel } from './render/viewmodel';
import { Highlight } from './render/highlight';
import { coverPrompt, propPrompt } from './gameplay/useTarget';
import { Chips } from './render/chips';
import { FallingTrees } from './render/fallingTrees';
import { PropType } from './world/props';
import { TERRAIN_COLORS } from './data/terrain';
import { Quaternion } from 'three';
import { CraftUi } from './ui/craftUi';
import { Crafting } from './gameplay/Crafting';
import { isStation, parts, type Piece, triangles } from './building/pieces';
import { Inventory } from './gameplay/Inventory';
import { Gathering, PROP_RULES } from './gameplay/gather';
import { COVER_YIELDS, rollYields } from './gameplay/gather';
import { POUCH_UNITS, itemDef } from './data/items';
import type { Action } from './core/input';
import { PropManager, type PropQuality } from './render/props';
import { Water } from './render/water';
import { WaterView } from './render/waterView';
import { defaultBackend } from './save/backend';
import { SaveManager } from './save/SaveManager';
import { adoptLegacy, loadTable, storeTable, touchSlot, type KV } from './save/slots';
import { TitleScreen } from './ui/title';
import { AudioEngine } from './audio/AudioEngine';
import { bedLevels, stride } from './audio/mix';
import type { SoundName } from './audio/sounds';
import { Hud } from './ui/hud';
import { applyThemeVars } from './ui/theme';
import { bakeItemIcons } from './ui/itemIcons';
import { TouchControls, isTouchDevice } from './ui/touch';
import { WorkerPool } from './workers/pool';
import { ChunkManager } from './world/ChunkManager';
import { FarTerrain } from './world/FarTerrain';
import { GeneratedWorld } from './world/baseWorld';
import { CHUNK_SIZE, SEA_LEVEL } from './world/coords';
import { EditStore } from './world/edits';
import { WaterSim } from './world/waterSim';
import { buildLanternPost, buildLighthouse, painted } from './world/structures/placeholders';

const hook: EdenHook = { ready: false, frame: 0, shot: null, error: null };
window.__EDEN__ = hook;

/** What each graphics quality level turns on (user decision, M2). */
const QUALITY: Record<
  Quality,
  {
    shadow: number;
    bloom: boolean;
    water: number;
    msaa: number;
    dprCap: number;
    /** Largest render distance (chunks) this level draws. */
    maxDistance: number;
    /** Distant silhouettes on or off. */
    far: boolean;
    /** Milliseconds per simulation step that moving water may use. */
    waterMs: number;
    /** How much of the plants and grass is drawn, and how far out grass shows. */
    plants: PropQuality;
  }
> = {
  high: {
    shadow: 2048,
    bloom: true,
    water: 192,
    msaa: 4,
    dprCap: 3,
    maxDistance: 16,
    far: true,
    waterMs: 1.6,
    plants: { props: 1, grass: 1, grassRange: 90 },
  },
  medium: {
    shadow: 1024,
    bloom: true,
    water: 128,
    msaa: 2,
    dprCap: 1.5,
    maxDistance: 11,
    far: true,
    waterMs: 1.2,
    plants: { props: 0.8, grass: 0.5, grassRange: 60 },
  },
  low: {
    shadow: 0,
    bloom: false,
    water: 64,
    msaa: 0,
    dprCap: 1,
    maxDistance: 7,
    far: true,
    waterMs: 0.7,
    plants: { props: 0.55, grass: 0, grassRange: 0 },
  },
};

async function boot(): Promise<void> {
  const params = parseParams(window.location.search);
  const shot = params.shot === null ? null : getShot(params.shot);
  if (params.shot !== null && !shot) throw new Error(`Unknown shot id ${params.shot}`);
  hook.shot = shot?.id ?? null;

  applyThemeVars();
  document.title = CONFIG.displayTitle;
  const container = document.getElementById('app');
  if (!container) throw new Error('#app missing');

  // Phones start on Low quality with a shorter view (user, M3); both can be changed later.
  const touchMode = params.touch ?? isTouchDevice();
  let firstRun = false;
  try {
    firstRun = localStorage.getItem(SETTINGS_KEY) === null;
  } catch {
    // storage blocked: keep defaults
  }
  const settings = new SettingsStore();
  document.body.dataset.ui = settings.get().uiStyle;
  if (touchMode && firstRun) {
    settings.set('quality', 'low');
  }
  const quality = (): Quality => (shot ? 'high' : settings.get().quality);

  // --- Sound (feel pass C) ---------------------------------------------------------------------
  const volumes = () => {
    const v = settings.get();
    return {
      master: v.masterVolume,
      effects: v.effectsVolume,
      ambience: v.ambienceVolume,
      ui: v.uiVolume,
    };
  };
  const audio = new AudioEngine(volumes());
  hook.audio = audio;
  const play = (name: SoundName, gain = 1, rate = 1) => audio.play(name, { gain, rate });
  // Browsers only let sound start from a real press.
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  // Every button in a panel clicks.
  window.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (!b || b.classList.contains('eden-tb')) return;
      play(b.classList.contains('eden-title-erase') ? 'ui-switch' : 'ui-click');
    },
    true,
  );
  events.on('settings:changed', () => audio.setVolumes(volumes()));

  // --- Title screen (feel pass C): pick one of three worlds before anything is built ----------
  const backend = defaultBackend();
  let kv: KV | null = null;
  try {
    kv = window.localStorage;
  } catch {
    // storage blocked: slots are not remembered
  }
  hook.worldVersion = CONFIG.worldVersion;
  let title: TitleScreen | null = null;
  if (!shot && params.fly === null && (params.title ?? !params.seedGiven)) {
    let table = loadTable(kv);
    // A world from before there were slots keeps its place.
    const old = await backend.loadMeta(CONFIG.defaultSeed).catch(() => null);
    if (old) table = adoptLegacy(table, CONFIG.defaultSeed, Date.now());
    const screen = new TitleScreen({
      table,
      store: (t) => storeTable(kv, t),
      wipe: (seed) => backend.wipe(seed).catch(() => undefined),
      settings: () => {
        screen.setBehind(true);
        titleMenu.toggle(true);
      },
      fixedSeed: params.seedGiven ? params.seed : null,
      touch: touchMode,
      // The flame spits when it gutters; something low arrives with whatever appears.
      onTick: (tick) => {
        audio.sputter();
        if (tick.appeared) audio.sting();
      },
      onFrame: (dt) => {
        audio.setBeds({ wind: 0.5, sea: 0, night: 0 });
        audio.update(dt);
        creakIn -= dt;
        if (creakIn <= 0) {
          creakIn = 6 + Math.random() * 9;
          play('creak', 0.5, 0.8);
        }
      },
    });
    let creakIn = 3;
    const titleMenu = new GameMenu(
      settings,
      () => (document.body.dataset.ui = settings.get().uiStyle),
      () => screen.setBehind(false),
      null,
    );
    title = screen;
    hook.title = screen;
    document.body.append(screen.el, titleMenu.el);
    params.seed = await screen.run();
    titleMenu.dispose();
  }
  const renderer = new Renderer({
    container,
    fov: settings.get().fov,
    maxPixelRatio: Math.min(settings.get().maxPixelRatio, QUALITY[quality()].dprCap),
    deterministic: shot !== null,
  });
  const { scene, camera } = renderer;
  /** Chunks drawn each way: the player's setting, capped by what the quality level allows. */
  const radius = () => Math.min(settings.get().renderDistance, QUALITY[quality()].maxDistance);
  const viewDistance = () => (radius() - 0.5) * CHUNK_SIZE;

  // --- World -------------------------------------------------------------------------
  const pool = new WorkerPool();
  const shore = new ShoreMap();
  const terrainMaterial: ShaderMaterial = createTerrainMaterial();
  const water = new Water(shore.texture);
  /** Rivers and lakes: one worker-built surface per column, all in this group. */
  const inlandWater = new Group();
  inlandWater.name = 'inland water';
  const inlandMaterial = water.createInlandMaterial();
  // Shots and the fly test always show the untouched generated world, with no player or saves.
  const playing = !shot && params.fly === null;
  const edits = new EditStore();
  /** Insects, fireflies, falling leaves, ash and birds (M5). */
  const ambient = new Ambient();
  scene.add(ambient.group);
  /** Trees, rocks, bushes and grass (M5). */
  // Items (M8): what is carried, and which plants and rocks have been gathered.
  const inventory = new Inventory();
  const gathering = new Gathering();
  let invUi: InventoryUi | null = null;
  let menu: GameMenu | null = null;
  let wasLocked = false;
  // The player's own hands, the bits that fly when something is struck, and trees coming down.
  const viewmodel = new Viewmodel();
  const highlight = new Highlight();
  const chips = new Chips();
  const falling = new FallingTrees();
  const crafting = new Crafting(inventory);
  let craftUi: CraftUi | null = null;
  let stationClock = 0;
  const props = new PropManager((x, y, z) => {
    if (gathering.isGone(x, y, z)) return true;
    // Any stored sample at or just above the roots means the ground there was changed.
    const a = edits.get(x, y, z);
    const b = edits.get(x, y + 1, z);
    return a === a || b === b;
  });
  scene.add(props.group);
  const chunks = new ChunkManager(
    scene,
    pool,
    terrainMaterial,
    params.seed,
    radius(),
    (cx, cz, h) => shore.writeColumn(cx, cz, h),
    edits,
    { parent: inlandWater, material: inlandMaterial },
    props,
  );

  // --- Atmosphere --------------------------------------------------------------------
  const sky = new Sky();
  const sun = new SunShadow(scene);
  const lights = new PointLightPool();
  const tod = new TimeOfDay(sky, water);
  const far = new FarTerrain(pool, params.seed);
  scene.add(sky.mesh, water.mesh, inlandWater, far.group);
  if (params.time !== null) {
    tod.setTime(params.time);
    tod.paused = true;
  }
  if (params.nofog) tod.fogScale = 0.02;

  // --- Placeholder structures (M2: hand-placed; M8 generates them) ------------------
  const sitesRes = await pool.run({ type: 'sites', seed: params.seed });
  if (sitesRes.type !== 'sites') throw new Error('site lookup failed');
  const sites = sitesRes.sites;
  const lighthouse = buildLighthouse(sites.lighthouse, lights);
  const lantern = buildLanternPost(sites.shore, lights);
  scene.add(lighthouse.group, lantern.group);
  const beacon = new Color(PALETTE.world.beaconCream);

  const borders = new ChunkBorders(chunks);
  scene.add(borders.lines);

  const pipeline = new Pipeline(
    renderer.gl,
    scene,
    camera,
    [
      sky.mesh,
      water.mesh,
      inlandWater,
      far.group,
      ambient.group,
      lighthouse.beam.mesh,
      borders.lines,
    ],
    QUALITY[quality()].msaa,
  );
  const applyQuality = () => {
    const q = QUALITY[quality()];
    sun.setSize(q.shadow);
    props.setQuality(q.plants);
    pipeline.setBloom(q.bloom);
    pipeline.setMultisampling(q.msaa);
    water.setDetail(q.water);
    renderer.setMaxPixelRatio(Math.min(settings.get().maxPixelRatio, q.dprCap));
  };
  events.on('resize', ({ width, height, dpr }) => pipeline.setSize(width, height, dpr));
  applyQuality();
  pipeline.setSize(renderer.size.width, renderer.size.height, renderer.size.dpr);

  // --- Camera ------------------------------------------------------------------------
  const input = new Input(renderer.gl.domElement);
  const fly = new FlyCamera(camera);
  /** Terrain (or sea) surface height at x,z, asked from a worker: no noise on the main thread. */
  const groundAt = async (x: number, z: number): Promise<number> => {
    const res = await pool.run({
      type: 'probe',
      seed: params.seed,
      points: new Float64Array([x, z]),
    });
    return res.type === 'probe' ? Math.max(res.heights[0] ?? 0, SEA_LEVEL) : SEA_LEVEL;
  };
  // --- Player, terraforming, saves (M3) ------------------------------------------------
  const collider = new TerrainCollider(chunks);
  const player = new Player();
  player.obstacles = (feet, radius) => props.collide(feet, radius);
  const generated = new GeneratedWorld(params.seed);
  /** Current density (edits over generator) at a whole-metre sample: negative = solid. */
  const densityAt = (x: number, y: number, z: number): number => {
    const e = edits.get(x, y, z);
    return e === e ? e : generated.density(x, y, z);
  };
  // Buildings (M7): pieces stand on the ground as it is now, dug, filled or bulged out.
  const buildStore = new BuildStore((x, y, z) => {
    // Pieces sit on grid corners but probe between levels: blend the two samples around y.
    const y0 = Math.floor(y);
    const a = densityAt(x, y0, z);
    if (y === y0) return a < 0;
    return a + (densityAt(x, y0 + 1, z) - a) * (y - y0) < 0;
  });
  collider.extra.push(buildStore);
  const buildView = new BuildingView(buildStore);
  scene.add(buildView.group);
  const builder = new Builder(buildStore, collider, player);
  let buildWheel: BuildWheel | null = null;
  /** Seconds until buildings near a dig are re-checked for support (0 = nothing pending). */
  let settleIn = 0;
  // Cell water (M4.2): sits on top of the generated rivers, lakes and sea.
  const waterSim = new WaterSim({
    open: (x, y, z) => densityAt(x, y, z) >= 0,
    natural: (x, y, z) => generated.density(x, y, z) >= 0,
    level: (x, z) => generated.waterLevel(x, z),
    endless: (x, z) => generated.waterEndless(x, z),
  });
  const waterView = new WaterView(
    waterSim,
    inlandWater,
    inlandMaterial,
    (cx, cz, hidden) => chunks.setStaticWaterHidden(cx, cz, hidden),
    (x, z) => generated.waterLevel(x, z),
  );
  const terraform = new Terraform(
    edits,
    generated,
    collider,
    player,
    (k) => chunks.remesh(k),
    // Water near a change in the ground wakes up and finds its new level.
    (x, y, z, r) => {
      props.groundChanged(x, z, r + 2);
      if (buildStore.near(x, y, z, r + 2)) settleIn = 0.4;
      waterSim.wake(
        Math.floor(x - r - 2),
        Math.floor(y - r - 2),
        Math.floor(z - r - 2),
        Math.ceil(x + r + 2),
        Math.ceil(y + r + 2),
        Math.ceil(z + r + 2),
      );
    },
  );
  if (params.tool && (import.meta.env.DEV || params.debug)) terraform.setTool(params.tool);
  let blockedNote = 0;

  const saves = new SaveManager(
    backend,
    params.seed,
    edits,
    () => ({
      v: 1,
      player: {
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        yaw: player.yaw,
        pitch: player.pitch,
      },
      stock: [...terraform.stock],
      selected: terraform.selected,
      time: tod.t,
      bodies: physics.save(),
      build: { clock: buildStore.clock, pieces: buildStore.save() },
      inv: inventory.save(),
      gathered: gathering.save(),
      recipesViewed: [...crafting.viewed],
    }),
    waterSim,
  );
  // Loose objects (M4.3): Rapier bodies that rest on the terrain and float in the water.
  const flowProbe = { flowX: 0, flowZ: 0 };
  const physics = await PhysicsWorld.create(chunks, (x, y, z, out) => {
    out.level = waterSim.surfaceAt(x, y - 1, z);
    generated.flowAt(Math.round(x), Math.round(z), flowProbe);
    out.flowX = flowProbe.flowX;
    out.flowZ = flowProbe.flowZ;
  });
  const loose = new LooseObjects(physics);
  scene.add(loose.group);
  /** Drop a log or crate a couple of metres in front of the view (debug). */
  const dropObject = (kind: BodyKind) => {
    const p = camera.position;
    const yaw = mode === 'walk' ? player.yaw : fly.yaw;
    const s = Math.sin(yaw / 2);
    const c = Math.cos(yaw / 2);
    const h = Math.SQRT1_2;
    // A log lies down, across the view direction; a crate just faces the same way.
    const q: [number, number, number, number] =
      kind === 'log' ? [s * h, s * h, c * h, c * h] : [0, s, 0, c];
    return physics.spawn(kind, p.x + viewForward.x * 2.4, p.y + 0.3, p.z + viewForward.z * 2.4, q);
  };
  /** 'walk' = the player; 'fly' = the free debug camera (V toggles). */
  let mode: 'walk' | 'fly' = playing ? 'walk' : 'fly';
  let thirdPerson = false;
  const viewForward = new Vector3(0, 0, -1);
  const eye = new Vector3();
  const body = new Mesh(
    painted(new CapsuleGeometry(0.3, PLAYER.height - 0.6, 3, 8), PALETTE.structure.oxblood, 901),
    createLitMaterial({ name: 'EdenPlayer' }),
  );
  body.castShadow = true;
  body.visible = false;
  scene.add(body);

  const teleport = (x: number, z: number) => {
    void groundAt(x, z).then((g) => {
      if (mode === 'walk') player.setPose(x, g + 2, z);
      else fly.setPose(x, g + 12, z);
    });
  };
  const gotoLighthouse = () => {
    const l = sites.lighthouse;
    fly.setPose(l.x + l.seaX * 70 - l.seaZ * 30, 8, l.z + l.seaZ * 70 + l.seaX * 30);
    fly.lookAt(l.x, l.y + 10, l.z);
    if (mode === 'walk') {
      const p = camera.position;
      player.setPose(p.x, p.y, p.z);
      player.yaw = fly.yaw;
      player.pitch = fly.pitch;
      player.look(0, 0, 1, false);
    }
  };
  /**
   * A dry, fairly level standing spot near the origin: the nearest probe point above the tide
   * line whose surroundings (3 m each way) are within a metre of it.
   */
  const findSpawn = async (): Promise<[number, number, number]> => {
    const centres: [number, number][] = [[0, 0]];
    // Islands sit in wide seas (user, 2026-12-09), so look out to 3 km.
    for (let r = 12; r <= 3000; r += r < 480 ? 12 : 30)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + r * 0.37;
        centres.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]);
      }
    const pts: number[] = [];
    for (const [x, z] of centres) pts.push(x, z, x + 3, z, x - 3, z, x, z + 3, x, z - 3);
    const res = await pool.run({ type: 'probe', seed: params.seed, points: new Float64Array(pts) });
    let fallback: [number, number, number] | null = null;
    if (res.type === 'probe')
      for (let i = 0; i < centres.length; i++) {
        const h = res.heights[i * 5]!;
        if (h < 1.2 || h > 60 || res.wet[i * 5]) continue;
        const at: [number, number, number] = [centres[i]![0], h + 1.5, centres[i]![1]];
        fallback ??= at;
        let level = true;
        for (let k = 1; k < 5; k++)
          if (Math.abs(res.heights[i * 5 + k]! - h) > 1 || res.wet[i * 5 + k]) level = false;
        if (level) return at;
      }
    return fallback ?? [0, Math.max((await groundAt(0, 0)) + 1.5, SEA_LEVEL), 0];
  };

  let simTime = 0;
  let beamPhase = 0;
  if (shot) {
    const pose = shot.pose(sites);
    fly.setPose(...pose.pos);
    fly.lookAt(...pose.target);
    tod.setTime(shot.time);
    tod.paused = true;
    simTime = shot.simTime;
    const l = sites.lighthouse;
    const dx = -l.seaZ * shot.beam[0] + l.seaX * shot.beam[1];
    const dz = l.seaX * shot.beam[0] + l.seaZ * shot.beam[1];
    beamPhase = Math.atan2(-dz, dx) - (simTime / 8) * Math.PI * 2;
  } else if (playing) {
    const saved = await saves.load();
    if (saved) {
      const sp = saved.player;
      player.setPose(sp.x, sp.y, sp.z);
      player.yaw = sp.yaw;
      player.pitch = sp.pitch;
      player.look(0, 0, 1, false);
      terraform.restore(saved.stock, saved.selected);
      if (saved.build) buildStore.load(saved.build.pieces, saved.build.clock);
      if (saved.inv) inventory.load(saved.inv);
      if (saved.gathered) gathering.load(saved.gathered);
      for (const id of saved.recipesViewed ?? []) crafting.viewed.add(id);
      waterSim.wakeStored();
      if (saved.bodies) physics.load(saved.bodies);
      if (params.time === null) tod.setTime(saved.time);
    } else {
      player.setPose(...(await findSpawn()), 215, -6);
    }
  } else {
    fly.setPose(0, (await groundAt(0, 0)) + 12, 0, 215, -6);
  }

  const flyTest = params.fly
    ? new FlyTest(params.fly, params.flySpeed, fly, chunks, renderer.gl)
    : null;
  let perf: PerfOverlay | null = null;
  let debug: DebugTools | null = null;

  /** Everything that depends on time of day / camera, then draw. */
  const renderFrame = (dt: number) => {
    shore.flush();
    const s = tod.apply(viewDistance());
    edenUniforms.uTime.value = simTime;
    edenUniforms.uShadowStrength.value = EDEN_LOOK.shadowStrength * s.keyVisibility;
    sun.update(camera.position, tod.lightDir);
    lights.update(camera.position, s.lamp, simTime);
    lighthouse.beam.setTime(simTime, beamPhase);
    // The beam only shows from dusk to dawn; in daylight the lamp is a faint glint.
    lighthouse.beam.uniforms.uBeam.value = Math.max(0, s.beam - 0.1) / 0.9;
    // Lantern glass glows brighter than white at night so it (and only it) blooms.
    const glow = 0.55 + 2.6 * s.lamp;
    lighthouse.lanternMaterial.color.copy(beacon).multiplyScalar(glow);
    lantern.lanternMaterial.color.copy(beacon).multiplyScalar(glow);
    water.update(camera, viewForward);
    pipeline.render(dt, simTime);
  };

  /** Put the camera at the player's eyes, or behind them in third person. */
  const placeCamera = (alpha: number) => {
    player.eye(alpha, eye);
    camera.rotation.set(player.pitch, player.yaw, 0);
    viewForward.copy(player.forward);
    if (thirdPerson) {
      const f = player.forward;
      const hit = collider.raycast(
        eye.x,
        eye.y,
        eye.z,
        -f.x,
        -f.y,
        -f.z,
        PLAYER.thirdPersonDistance,
      );
      const d = Math.max(0.4, (hit ? hit.t : PLAYER.thirdPersonDistance) - 0.3);
      camera.position.copy(eye).addScaledVector(f, -d);
      // Over the right shoulder, so the body does not cover what you aim at.
      const side = 0.6 * Math.min(1, d / 2);
      camera.position.x += Math.cos(player.yaw) * side;
      camera.position.z -= Math.sin(player.yaw) * side;
      camera.position.y += 0.3 * Math.min(1, d / 2);
      body.position.set(eye.x, eye.y - PLAYER.eyeHeight + PLAYER.height / 2, eye.z);
      body.rotation.y = player.yaw;
    } else {
      camera.position.copy(eye);
    }
    body.visible = thirdPerson;
  };

  const setMode = (next: 'walk' | 'fly') => {
    if (next === mode || !playing) return;
    mode = next;
    const p = camera.position;
    if (next === 'fly') {
      fly.setPose(p.x, p.y, p.z, (player.yaw * 180) / Math.PI, (player.pitch * 180) / Math.PI);
      body.visible = false;
    } else {
      player.setPose(p.x, p.y - PLAYER.eyeHeight, p.z);
      player.yaw = fly.yaw;
      player.pitch = fly.pitch;
      player.look(0, 0, 1, false);
    }
    hud?.setVisible(next === 'walk');
  };

  // Presses are latched per rendered frame and used by the next fixed step, so a tap is never
  // lost when a frame runs no simulation step.
  let jumpLatch = false;
  const intent: MoveIntent = {
    forward: 0,
    right: 0,
    jump: false,
    jumpPressed: false,
    descend: false,
    sprint: false,
  };
  let hud: Hud | null = null;
  let touch: TouchControls | null = null;
  let simSteps = 0;
  // Crabs feel for the beach with a short ray down onto the loaded ground.
  const crabs = new Crabs((x, z) => collider.raycast(x, 6, z, 0, -1, 0, 7)?.y ?? null);
  scene.add(crabs.group);
  if (playing) {
    scene.add(camera);
    camera.add(viewmodel.group);
    scene.add(chips.mesh, falling.group, highlight.mesh);
  }
  let doorHold = 0;
  /** A dev or test tool choice (T key, ?tool=) beats whatever is in hand. */
  let toolOverride = params.tool !== null;
  // Building is paid for from the pack, except with a dev or test tool override.
  if (!toolOverride) builder.wallet = inventory;
  let swingIn = 0;
  terraform.onSwing = (kind, seconds) => {
    const shovel = terraform.tool.id !== 'hands';
    viewmodel.swing(kind === 'dig' ? (shovel ? 'dig' : 'grab') : kind, seconds);
    if (kind === 'blocked') play('clink');
    else if (kind !== 'dig') play('pat');
  };
  terraform.onScoop = (x, y, z, material) => {
    if (terraform.tool.swing > 0) {
      chips.burst(x, y, z, TERRAIN_COLORS[material] ?? '#6b5a48', 6, 0, 1, 0, 1.8);
      play('dig', terraform.tool.id === 'hands' ? 0.6 : 1);
    }
  };
  terraform.onDug = (units) => {
    if (!toolOverride && itemDef(inventory.hand()?.item ?? 'stick').tool?.kind === 'shovel')
      inventory.wear(units * 0.25);
  };
  /** Put gathered items in the pack; says what was gained and whether some was left behind. */
  const collect = (yields: [string, number][]) => {
    const got: string[] = [];
    let left = 0;
    for (const [item, n] of yields) {
      const over = inventory.add(item, n);
      left += over;
      if (n - over > 0) got.push(`+${n - over} ${itemDef(item).name}`);
    }
    if (got.length > 0) play('take');
    if (got.length > 0 || left > 0)
      hud?.flash(
        left > 0 ? `${got.join(', ')}${got.length ? ' · ' : ''}pack full` : got.join(', '),
        left > 0,
      );
  };
  let aimIn = 0;
  type Aimed = NonNullable<ReturnType<typeof props.pick>>;
  type Cover = NonNullable<ReturnType<typeof props.pickCover>>;
  /** Something in reach that can be acted on, and the words for it. */
  type Aim = { label: string; warn?: boolean } & (
    | { kind: 'door'; piece: Piece }
    | { kind: 'log'; body: (typeof physics.bodies)[number] }
    | { kind: 'prop'; p: Aimed }
    | { kind: 'cover'; c: Cover }
  );
  /** What a ray from the eyes along `f` meets first that can be used: door, log, plant, pickings. */
  const aimTarget = (f: Vector3): Aim | null => {
    player.eye(1, eye);
    const piece = builder.doorAhead(eye, f);
    if (piece) return { kind: 'door', piece, label: piece.open ? 'Close door' : 'Open door' };
    let log: (typeof physics.bodies)[number] | null = null;
    let reach = 2.8;
    for (const b of physics.bodies) {
      if (b.kind !== 'log') continue;
      const t = b.body.translation();
      const vx = t.x - eye.x;
      const vy = t.y - eye.y;
      const vz = t.z - eye.z;
      const along = vx * f.x + vy * f.y + vz * f.z;
      if (along < 0 || along > reach) continue;
      if (Math.hypot(vx - f.x * along, vy - f.y * along, vz - f.z * along) > 1.3) continue;
      log = b;
      reach = along;
    }
    if (log) return { kind: 'log', body: log, label: 'Pick up log' };
    const ground = collider.raycast(eye.x, eye.y, eye.z, f.x, f.y, f.z, 3);
    const p = props.pick(eye.x, eye.y, eye.z, f.x, f.y, f.z, 2.6);
    if (p && !(ground && ground.t + 0.3 < p.t)) {
      const hand = inventory.hand();
      const held = hand ? (itemDef(hand.item).tool?.kind ?? null) : null;
      const label = propPrompt(p.type, held);
      if (label) return { kind: 'prop', p, label, warn: label.startsWith('Needs') };
    }
    const c = ground ? props.pickCover(ground.x, ground.y, ground.z, 0.9) : null;
    const label = c && COVER_YIELDS[c.kind] ? coverPrompt(c.kind) : null;
    return c && label ? { kind: 'cover', c, label } : null;
  };
  /** Swing at a plant or rock; the blow lands part-way through. */
  const startSwing = (p: Aimed) => {
    doorHold = 0.3;
    if (swingIn > 0) return;
    const hand = inventory.hand();
    const tool = hand ? itemDef(hand.item).tool : undefined;
    const swing = tool && tool.kind !== 'shovel' ? tool : null;
    swingIn = swing ? 0.55 : 0.6;
    viewmodel.swing(swing ? 'chop' : 'grab', swingIn);
    pendingHit = { p, swing, at: swingIn * 0.5 };
  };
  /** Open or close the door along `f`, with its sound. True if there was one. */
  const useDoor = (f: Vector3): boolean => {
    const d = builder.doorAhead(eye, f);
    if (!d) return false;
    play(d.open ? 'door-close' : 'door-open');
    return builder.useDoor(eye, f);
  };
  /** Do the thing the prompt says. `f` is the ray it was found along. */
  const act = (aim: Aim, f: Vector3) => {
    if (aim.kind === 'door') {
      if (useDoor(f)) doorHold = 0.35;
    } else if (aim.kind === 'log') {
      if (inventory.add('log', 1) === 0) {
        physics.remove(aim.body);
        play('take');
        hud?.flash('+1 Log');
      } else hud?.flash('No room for a log', true);
    } else if (aim.kind === 'cover') {
      const { c } = aim;
      collect(rollYields(COVER_YIELDS[c.kind]!, c.x, c.y, c.z));
      gathering.remove(c.x, c.y, c.z);
      props.groundChanged(c.x, c.z, 1);
    } else startSwing(aim.p);
    aimIn = 0;
  };
  const prompt = document.createElement('div');
  prompt.className = 'eden-prompt eden-hidden';
  const promptKey = document.createElement('kbd');
  const promptText = document.createElement('span');
  prompt.append(promptKey, promptText);
  let promptNow = '';
  /** Draw the amber line round what is aimed at and say what can be done with it. */
  const showAim = (aim: Aim | null) => {
    const key = !aim || aim.warn || touchMode ? '' : aim.kind === 'prop' ? 'LMB' : 'E';
    const text = aim ? `${key}|${aim.label}` : '';
    if (text !== promptNow) {
      promptNow = text;
      prompt.classList.toggle('eden-hidden', !aim);
      prompt.classList.toggle('eden-prompt-warn', aim?.warn ?? false);
      promptKey.textContent = key;
      promptKey.classList.toggle('eden-hidden', key === '');
      promptText.textContent = aim?.label ?? '';
    }
    if (!aim) highlight.hide();
    else if (aim.kind === 'prop') {
      const { p } = aim;
      highlight.prop(
        `p${p.type}`,
        () => props.propMesh(p.type).geometry,
        p.x,
        p.y,
        p.z,
        p.scale,
        p.yaw,
      );
    } else if (aim.kind === 'cover') highlight.spot(aim.c.x, aim.c.y, aim.c.z);
    else if (aim.kind === 'log') {
      const t = aim.body.body.translation();
      highlight.body(t.x, t.y, t.z, aim.body.body.rotation());
    } else {
      const d = aim.piece;
      highlight.triangles(`${d.x},${d.y},${d.z},${d.rot},${d.open}`, triangles(parts(d, false)));
    }
  };
  const tapDir = new Vector3();
  let knownRecipes = -1;
  const announced = new Set<string>();
  /** Open or close the pack (the key, the touch button, or its own Close button). */
  const togglePack = () => {
    if (!invUi) return;
    if (!invUi.toggle()) hud?.flash('No room to put that back', true);
    play(invUi.open ? 'pack-open' : 'pack-close');
    if (invUi.open && !touchMode) document.exitPointerLock();
    if (!invUi.open) crafting.markViewed();
  };
  /** Hands, once per frame: hotbar, pack, picking things up and swinging at plants and rocks. */
  const updateHands = (frameDt: number) => {
    for (let i = 0; i < inventory.hotbar.length; i++)
      if (input.pressed(`slot${i + 1}` as Action)) {
        inventory.select(i);
        play('ui-tick');
      }
    if (input.pressed('inventory')) togglePack();
    // A recipe found: say so the moment it happens.
    const known = crafting.known();
    if (known.length > knownRecipes && knownRecipes >= 0) {
      const fresh = known.find((r) => crafting.fresh(r) && !announced.has(r.id));
      if (fresh) hud?.flash(`New recipe: ${CraftUi.label(fresh)}`);
    }
    for (const r of known) announced.add(r.id);
    knownRecipes = known.length;
    document.body.classList.toggle('eden-swimming', player.swimming);
    if (invUi?.open && input.pressed('rotate')) invUi.turn();
    const hand = inventory.hand();
    const tool = hand ? itemDef(hand.item).tool : undefined;
    if (!toolOverride) terraform.setTool(tool?.dig ?? 'hands');
    terraform.capacity = terraform.tool.id === 'bore' ? Infinity : POUCH_UNITS;
    if (devMode && input.pressed('debugKit')) {
      for (const k of ['axe-stone', 'pick-stone', 'spade-wood']) inventory.add(k, 1);
      hud?.flash('Starter tools');
    }
    if (inventory.note) {
      play('metal');
      hud?.flash(inventory.note, true);
      inventory.note = null;
    }
    // Crafting: which stations are in reach, the craft in progress, the list beside the pack.
    stationClock -= frameDt;
    if (stationClock <= 0) {
      stationClock = 0.5;
      crafting.stations.clear();
      for (const k of ['workbench', 'furnace'] as const)
        if (buildStore.hasNear(k, player.pos.x, player.pos.y + 1, player.pos.z, 4.5))
          crafting.stations.add(k);
    }
    crafting.update(frameDt);
    if (crafting.note) {
      play(crafting.note.startsWith('Made') ? 'craft' : 'ui-error');
      hud?.flash(crafting.note, crafting.note.startsWith('N'));
      crafting.note = null;
    }
    if (invUi?.open) craftUi?.update();
    swingIn -= frameDt;
    if (pendingHit && swingIn <= pendingHit.at) {
      const h = pendingHit;
      pendingHit = null;
      landHit(h.p, h.swing);
    }
    if (builder.active || invUi?.open || !input.lookActive) return;
    player.eye(1, eye);
    const f = player.forward;
    const ground = collider.raycast(eye.x, eye.y, eye.z, f.x, f.y, f.z, 3);
    // A tap on a phone acts on whatever is under the finger.
    if (input.tap) {
      tapDir
        .set((input.tap.x / innerWidth) * 2 - 1, 1 - (input.tap.y / innerHeight) * 2, 0.5)
        .unproject(camera)
        .sub(camera.position)
        .normalize();
      const aim = aimTarget(tapDir);
      if (aim) act(aim, tapDir);
      return;
    }
    if (input.pressed('interact')) {
      // Doors answer to the same key in the building update.
      const aim = aimTarget(f);
      if (aim && aim.kind !== 'door' && aim.kind !== 'prop') act(aim, f);
      return;
    }
    if (!input.isDown('primary')) return;
    const p = props.pick(eye.x, eye.y, eye.z, f.x, f.y, f.z, 2.6);
    if (!p || (ground && ground.t + 0.3 < p.t)) return;
    // Swinging at a plant, not digging.
    startSwing(p);
  };
  let pendingHit: { p: Aimed; swing: { kind: string; power: number } | null; at: number } | null =
    null;
  const CHIP: Record<number, string> = {
    [PropType.Rock]: '#77746f',
    [PropType.Bush]: '#5f5c3a',
    [PropType.Thorn]: '#7d7350',
  };
  const landHit = (p: Aimed, swing: { kind: string; power: number } | null) => {
    const r = gathering.hit(p.type, p.x, p.y, p.z, swing);
    if (r.state !== 'need')
      chips.burst(
        p.x,
        p.y + Math.min(1.2, 0.9 * p.scale),
        p.z,
        CHIP[p.type] ?? '#8a6a45',
        r.state === 'done' ? 10 : 5,
      );
    const tree = PROP_RULES[p.type]?.needs === 'axe' || p.type === PropType.Dead;
    if (r.state === 'need') play('thud', 0.7);
    else if (p.type === PropType.Rock) play(swing?.kind === 'pick' ? 'mine' : 'thud');
    else if (tree) play(swing?.kind === 'axe' ? 'chop' : 'knock');
    else play('cloth', 0.9);
    if (r.usedTool) inventory.wear(1);
    if (r.state === 'need') hud?.flash(`Needs ${r.needs === 'axe' ? 'an axe' : 'a pick'}`, true);
    if (r.state !== 'done') return;
    collect(r.yields ?? []);
    gathering.remove(p.x, p.y, p.z);
    props.groundChanged(p.x, p.z, 1);
    const logs = r.logs ?? 0;
    if (logs === 0) return;
    // A felled tree tips over, away from you, and only then is it logs.
    let dx = p.x - player.pos.x;
    let dz = p.z - player.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const q = new Quaternion().setFromUnitVectors(UP_Y, new Vector3(dx, 0, dz));
    play('creak', 1, 0.7);
    falling.add(props.propMesh(p.type), p.x, p.y, p.z, p.scale, p.yaw, dx, dz, () => {
      play('plank', 1, 0.7);
      play('chop', 0.8, 0.6);
      for (let i = 0; i < logs; i++) {
        const d = 1.6 + i * 2.6;
        physics.spawn('log', p.x + dx * d, p.y + 0.7, p.z + dz * d, [q.x, q.y, q.z, q.w]);
        chips.burst(p.x + dx * d, p.y + 0.3, p.z + dz * d, '#6b5138', 6);
      }
    });
  };
  const UP_Y = new Vector3(0, 1, 0);
  /** Build mode, once per frame: keys, the wheel, the ghost, placing and removing. */
  const updateBuilding = (frameDt: number) => {
    if (input.pressed('build')) {
      builder.toggle();
      document.body.classList.toggle('eden-building', builder.active);
      if (builder.active)
        hud?.flash(touchMode ? 'Build mode' : 'Build mode: hold right mouse for the wheel');
    }
    const look = input.lookActive;
    player.eye(1, eye);
    if (!builder.active) {
      buildView.setGhost(null, false);
      // A door in reach opens to the use key, or to a tap of the dig button.
      if (look && (input.pressed('interact') || input.pressed('primary')))
        if (useDoor(player.forward)) doorHold = 0.35;
      return;
    }
    if (input.pressed('rotate')) builder.rotate();
    if (input.pressed('variant')) builder.cycleVariant(1);
    if (input.wheel !== 0) builder.cycleVariant(input.wheel);
    if (input.pressed('interact') && look) useDoor(player.forward);
    if (buildWheel) {
      if (touchMode) {
        if (input.pressed('secondary')) {
          if (buildWheel.open) buildWheel.hide();
          else buildWheel.show();
        }
      } else if (input.pressed('secondary')) buildWheel.show();
      else if (buildWheel.open && !input.isDown('secondary')) buildWheel.commit();
    }
    const busy = buildWheel?.open ?? false;
    const removed = builder.update(
      frameDt,
      eye,
      player.forward,
      look && !busy && input.isDown('primary'),
      look && !busy && input.pressed('primary'),
    );
    // A station taken down goes back in the pack.
    for (const p of removed) if (isStation(p.kind)) inventory.add(p.kind, 1);
    if (builder.acted) {
      builder.acted = false;
      play(removed.length > 0 ? 'knock' : 'plank');
      viewmodel.swing('hammer', 0.32);
    }
    if (builder.note) {
      hud?.flash(builder.note, true);
      builder.note = null;
    }
    buildView.setGhost(builder.ghost, builder.reason === null);
  };
  let ambientClock = 0;
  let ambientMixNow = ambientMix(Biome.Desert, 1, 0, false);
  let ambientBirds = 0;
  let ambientCrows = false;
  const ambientWater = { level: 0, flowX: 0, flowZ: 0 };
  const devMode = import.meta.env.DEV || params.debug;
  const waterAt = { level: SEA_LEVEL, flowX: 0, flowZ: 0 };

  const fixedUpdate = (dt: number) => {
    simSteps++;
    if (mode !== 'walk') return;
    intent.forward = input.moveForward();
    intent.right = input.moveRight();
    intent.jump = input.isDown('jump');
    intent.jumpPressed = jumpLatch;
    intent.descend = input.isDown('descend');
    intent.sprint = input.isDown('sprint');
    jumpLatch = false;
    generated.water(player.pos.x, player.pos.z, waterAt);
    // The simulated cells decide where the surface really is (a drained lake, a flooded pit).
    const surface = waterSim.surfaceAt(player.pos.x, player.pos.y, player.pos.z);
    if (Math.abs(surface - waterAt.level) > 0.4) waterAt.flowX = waterAt.flowZ = 0;
    waterAt.level = surface === -Infinity ? -1e9 : surface;
    player.fixedUpdate(
      dt,
      intent,
      collider,
      chunks.columnReady(player.pos.x, player.pos.z),
      waterAt,
    );
    // A plant or rock under the crosshair is swung at, not dug: decided here, before the dig,
    // so the first stroke does not disturb the ground it stands on.
    if (input.isDown('primary') && input.lookActive && !builder.active) {
      player.eye(1, eye);
      const f = player.forward;
      const p = props.pick(eye.x, eye.y, eye.z, f.x, f.y, f.z, 2.6);
      if (p) {
        const g = collider.raycast(eye.x, eye.y, eye.z, f.x, f.y, f.z, 3);
        if (!g || g.t + 0.3 >= p.t) doorHold = Math.max(doorHold, 0.3);
      }
    }
    // No digging while building, or in the moment a door was just used.
    const active = input.lookActive && !builder.active && doorHold <= 0;
    doorHold = Math.max(0, doorHold - dt);
    buildStore.clock += dt;
    terraform.fixedUpdate(
      dt,
      player.eye(1, eye),
      player.forward,
      active && input.isDown('primary'),
      active && input.isDown('secondary'),
    );
    if (settleIn > 0 && (settleIn -= dt) <= 0) {
      const fell = buildStore.settle();
      if (fell.length > 0)
        hud?.flash(`${fell.length} piece${fell.length > 1 ? 's' : ''} collapsed`, true);
    }
    saves.update(dt);
  };
  /** Water runs in every mode, on a strict time budget. */
  const simulateWater = () => {
    if (playing) waterSim.tick(QUALITY[quality()].waterMs);
  };
  const simulatePhysics = (dt: number) => {
    if (!playing) return;
    // Objects stay active around whoever is looking: the player, or the fly camera.
    const p = mode === 'walk' ? player.pos : camera.position;
    physics.step(dt, p.x, mode === 'walk' ? p.y : p.y - 400, p.z);
  };

  let wasPaused = false;
  let beds = { wind: 0.2, sea: 0, night: 0 };
  /** Metres walked since the last footfall, and whether the feet were on the ground last frame. */
  let strideLeft = 0;
  let wasGrounded = true;
  const lastFoot = new Vector3();
  /** Footsteps and landings, by what is underfoot. */
  const updateSteps = () => {
    const p = player.pos;
    const moved = Math.hypot(p.x - lastFoot.x, p.z - lastFoot.z);
    lastFoot.copy(p);
    const grounded = mode === 'walk' && player.grounded && !player.swimming;
    const landed = grounded && !wasGrounded;
    wasGrounded = grounded || player.swimming || mode !== 'walk';
    if (!grounded || moved > 3) return;
    strideLeft -= moved;
    if (strideLeft > 0 && !landed) return;
    strideLeft = stride(Math.hypot(player.vel.x, player.vel.z));
    const biome = generated.biomeAt(p.x, p.z);
    const set: SoundName = buildStore.pieceAt(p.x, p.y - 0.1, p.z)
      ? 'step-wood'
      : biome === Biome.Alpine
        ? 'step-snow'
        : biome === Biome.Desert || p.y < SEA_LEVEL + 2.5
          ? 'step-sand'
          : 'step-grass';
    play(set, landed ? 1.5 : 1);
  };
  /** Seconds played since the slot table was last told. */
  let playedSince = 0;
  /** Add the time played to this world's slot and make it the one Continue picks. */
  const noteSlot = () => {
    storeTable(kv, touchSlot(loadTable(kv), params.seed, playedSince, Date.now()));
    playedSince = 0;
  };
  const frame = (alpha: number, frameDt: number) => {
    const t0 = performance.now();
    // Paused: the world stands still behind the menu (feel pass C).
    const paused = menu?.open ?? false;
    if (paused !== wasPaused) {
      wasPaused = paused;
      document.body.classList.toggle('eden-paused', paused);
      play(paused ? 'ui-open' : 'ui-close');
    }
    if (paused) {
      if (input.pressed('pause')) menu!.toggle(false);
      showAim(null);
      // The world goes quiet, not silent.
      audio.setBeds({ wind: beds.wind * 0.3, sea: beds.sea * 0.3, night: beds.night * 0.3 });
      audio.update(frameDt);
      renderFrame(0);
      input.tap = null;
      input.endFrame();
      hook.frame++;
      return;
    }
    let toggleFly = input.pressed('flyToggle');
    // Dev builds on a phone: double-tap Jump to switch between walking and flying.
    if (input.jumpDoubleTap) {
      input.jumpDoubleTap = false;
      if (devMode) toggleFly = true;
    }
    if (toggleFly) setMode(mode === 'walk' ? 'fly' : 'walk');
    if (flyTest) flyTest.beforeFrame(frameDt);
    else if (mode === 'fly') {
      fly.update(frameDt, input, settings.get(), input.lookActive);
      viewForward.copy(fly.forward);
    } else {
      const s = settings.get();
      const wheelOpen = buildWheel?.open ?? false;
      if (wheelOpen && !touchMode) buildWheel!.point(input.mouseDX, input.mouseDY);
      else if (input.lookActive)
        player.look(input.mouseDX, input.mouseDY, s.mouseSensitivity, s.invertY);
      if (input.pressed('pause') && menu && !invUi?.open) menu.toggle();
      updateBuilding(frameDt);
      updateHands(frameDt);
      // Hands on screen: the hammer while building, else whatever the hotbar holds.
      viewmodel.group.visible = !thirdPerson;
      viewmodel.setItem(builder.active ? 'hammer' : (inventory.hand()?.item ?? null));
      viewmodel.update(frameDt, simTime, Math.hypot(player.vel.x, player.vel.z));
      aimIn -= frameDt;
      if (aimIn <= 0) {
        aimIn = 0.1;
        const free = playing && !builder.active && !invUi?.open && (touchMode || input.lookActive);
        showAim(free ? aimTarget(player.forward) : null);
      }
      if (input.pressed('jump')) jumpLatch = true;
      if (input.pressed('toggleCamera')) thirdPerson = !thirdPerson;
      if (input.wheel !== 0 && !builder.active) terraform.cycle(input.wheel);
      placeCamera(alpha);
      hud?.setAim(terraform.target !== null);
    }
    if (flyTest) viewForward.copy(fly.forward);
    chunks.update(camera.position, viewForward);
    far.group.visible = QUALITY[quality()].far;
    if (far.group.visible) far.update(camera.position, viewDistance());
    borders.update();
    waterView.update();
    props.update(camera.position);
    // Ambient life follows the camera; what lives here is re-read twice a second.
    ambientClock -= frameDt;
    if (ambientClock <= 0) {
      ambientClock = 0.5;
      const cp = camera.position;
      const biome = generated.biomeAt(cp.x, cp.z);
      generated.water(cp.x, cp.z, ambientWater);
      const daylight = 1 - tod.state.stars;
      ambientMixNow = ambientMix(biome, daylight, cp.y, ambientWater.level > cp.y - 6);
      const under = cp.y < ambientWater.level;
      beds = bedLevels({
        daylight,
        altitude: cp.y - SEA_LEVEL,
        // No map of the coast here: low ground counts as near the sea, water close by as on it.
        seaDistance: ambientWater.level > cp.y - 6 ? 15 : cp.y - SEA_LEVEL < 10 ? 80 : 400,
        barren: biome === Biome.Desert || biome === Biome.Alpine,
        underwater: under,
      });
      audio.setBeds(beds);
      audio.setMuffle(under ? 1 : 0);
      ambientBirds = daylight > 0.3 && biome !== Biome.Desert && biome !== Biome.Alpine ? 1 : 0;
      ambientCrows =
        biome === Biome.AncientForest ||
        biome === Biome.PineHighland ||
        biome === Biome.Blight ||
        biome === Biome.Moor;
    }
    ambient.update(
      frameDt,
      simTime,
      camera.position,
      ambientMixNow,
      ambientBirds,
      ambientCrows,
      (renderer.size.height * renderer.size.dpr) / 720,
    );
    crabs.update(frameDt, simTime, player.pos, playing);
    chips.update(frameDt);
    falling.update(frameDt);
    if (mode !== 'walk') viewmodel.group.visible = false;
    buildView.update(frameDt);
    buildWheel?.update(touchMode);
    if (devMode && input.pressed('debugTool')) {
      toolOverride = true;
      const i = DIG_TOOLS.indexOf(terraform.tool);
      terraform.tool = DIG_TOOLS[(i + 1) % DIG_TOOLS.length]!;
      hud?.flash(terraform.tool.name);
    }
    if (terraform.blocked) {
      blockedNote -= frameDt;
      if (blockedNote <= 0) {
        hud?.flash(`Too hard for ${terraform.tool.name.toLowerCase()}`, true);
        blockedNote = 2.5;
      }
    } else blockedNote = 0;
    if (devMode && input.pressed('debugLog')) dropObject('log');
    if (devMode && input.pressed('debugCrate')) dropObject('crate');
    loose.update();
    updateSteps();
    audio.update(frameDt);
    tod.update(frameDt);
    simTime += frameDt;
    playedSince += frameDt;
    renderFrame(frameDt);
    if (input.pressed('debugToggle') && perf) settings.set('showPerf', !settings.get().showPerf);
    input.tap = null;
    input.endFrame();
    hook.frame++;
    if (flyTest) {
      flyTest.afterFrame(performance.now() - t0);
      if (flyTest.report && !hook.flyReport) hook.flyReport = flyTest.report;
    }
    perf?.frame(frameDt);
    debug?.update();
  };

  const loop = new Loop({
    update: (dt) => {
      if (menu?.open) return;
      fixedUpdate(dt);
      simulateWater();
      simulatePhysics(dt);
    },
    render: (alpha, frameDt) => frame(alpha, frameDt),
  });

  events.on('settings:changed', () => {
    const s = settings.get();
    renderer.setFov(s.fov);
    chunks.setRadius(radius());
    applyQuality();
    perf?.setVisible(touchMode ? (params.perf ?? false) : s.showPerf);
  });

  if (shot) {
    // Deterministic capture: pump chunk loading until the world is complete, then draw.
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      const pump = () => {
        chunks.update(camera.position, fly.forward);
        viewForward.copy(fly.forward);
        far.update(camera.position, viewDistance());
        if (chunks.isSettled() && far.settled()) resolve();
        else setTimeout(pump, 8);
      };
      pump();
    });
    renderFrame(0);
    renderFrame(0);
    hook.ready = true;
    return;
  }

  input.attach();
  perf = new PerfOverlay(renderer.gl);
  document.body.appendChild(perf.el);
  // On phones the panel would sit on the Sprint and View buttons, so it is opt-in there.
  perf.setVisible(params.perf ?? (touchMode ? false : settings.get().showPerf));
  perf.addRow('clock', () => tod.clock());
  perf.addRow('columns', () => String(chunks.stats().columns));
  perf.addRow('chunks', () => String(chunks.stats().meshes));
  perf.addRow('queue / fly', () => `${chunks.stats().queued} / ${chunks.stats().inFlight}`);
  perf.addRow('job avg/max', () => {
    const s = chunks.stats();
    return `${s.jobMsAvg.toFixed(1)} / ${s.jobMsMax.toFixed(0)} ms`;
  });
  perf.addRow('pos', () => {
    const p = camera.position;
    return `${p.x.toFixed(0)} ${p.y.toFixed(0)} ${p.z.toFixed(0)}`;
  });
  perf.addRow('mode', () =>
    mode === 'fly'
      ? `fly ${fly.speed.toFixed(0)} m/s`
      : player.swimming
        ? 'swim'
        : player.grounded
          ? 'walk'
          : 'air',
  );
  perf.addRow('plants / grass', () => {
    const s = props.stats();
    return `${s.props} / ${s.grassShown}`;
  });
  perf.addRow(
    'biome',
    () => BIOME_NAMES[generated.biomeAt(camera.position.x, camera.position.z)] ?? '',
  );
  perf.addRow('objects', () => String(physics.bodies.length));
  perf.addRow('water awake', () => String(waterSim.awakeCount));
  perf.addRow('edits / saves', () => `${edits.size} chunks / ${saves.saves}`);

  if (touchMode) {
    touch = new TouchControls(input);
    document.body.appendChild(touch.el);
    document.body.classList.add('eden-touch-mode');
  }
  if (playing) {
    hud = new Hud(terraform);
    document.body.appendChild(hud.el);
    bakeItemIcons();
    invUi = new InventoryUi(inventory, { touch: touchMode });
    menu = new GameMenu(
      settings,
      () => (document.body.dataset.ui = settings.get().uiStyle),
      () => {
        if (!touchMode) void input.requestLock();
      },
      { get: () => thirdPerson, flip: () => (thirdPerson = !thirdPerson) },
      () => {
        void saves.save().then(() => {
          noteSlot();
          window.location.reload();
        });
      },
    );
    document.body.appendChild(prompt);
    document.body.appendChild(menu.el);
    // Letting go of the mouse with Esc brings the menu up.
    events.on('pointerlock:changed', ({ locked }) => {
      if (!locked && wasLocked && !invUi?.open && !document.hidden) menu?.toggle(true);
      wasLocked = locked;
    });
    events.on('inv:close', () => togglePack());
    document.body.appendChild(invUi.el);
    craftUi = new CraftUi(crafting, inventory);
    invUi.panel.appendChild(craftUi.el);
    buildWheel = new BuildWheel(builder);
    document.body.appendChild(buildWheel.el);
  }
  const saveNow = () =>
    saves.save().then(() => events.emit('save:done', { ok: saves.lastError === null }));
  const wipeSave = () => {
    void saves.wipe().then(() => window.location.reload());
  };
  if (playing) {
    hook.game = {
      player,
      input,
      terraform,
      edits,
      chunks,
      collider,
      fly,
      water: waterSim,
      waterView,
      physics,
      dropObject,
      props,
      build: buildStore,
      inventory,
      gathering,
      viewmodel,
      chips,
      falling,
      menu: () => menu,
      highlight,
      audio,
      aim: () => aimTarget(player.forward),
      simTime: () => simTime,
      crafting,
      invUi: () => invUi,
      buildView,
      builder,
      crabs,
      densityAt,
      waterAt: (x: number, z: number) => {
        const w = { level: 0, flowX: 0, flowZ: 0 };
        generated.water(x, z, w);
        return w;
      },
      save: saveNow,
      steps: () => simSteps,
      mode: () => mode,
      setMode,
    };
  }

  // On phones the debug panel covers the touch buttons, so it only opens with ?debug=1 there.
  if (params.debug || (import.meta.env.DEV && !touchMode)) {
    const { createDebugTools } = await import('./debug/gui');
    debug = await createDebugTools({
      settings,
      renderer,
      loop,
      fly,
      tod,
      water,
      pipeline,
      wireframe: (on) => (terrainMaterial.wireframe = on),
      chunkBorders: (on) => (borders.lines.visible = on),
      teleport,
      gotoLighthouse,
      wipeSave,
      dropLog: () => void dropObject('log'),
      dropCrate: () => void dropObject('crate'),
      saveNow: () => void saveNow(),
    });
  }

  const hint = document.createElement('div');
  hint.className = 'eden-hint';
  hint.textContent = playing
    ? 'Click to play · WASD move · Space jump · Shift sprint · Left mouse dig · Right mouse fill · Wheel material · F5 view · V fly'
    : 'Click to fly · WASD move · Space up · Q down · Shift boost · Wheel speed';
  document.body.appendChild(hint);
  if (flyTest || touchMode) hint.classList.add('eden-hidden');
  events.on('pointerlock:changed', ({ locked }) => hint.classList.toggle('eden-hidden', locked));

  document.addEventListener('visibilitychange', () => {
    const hidden = document.hidden;
    events.emit('visibility:changed', { hidden });
    // Leaving the tab (or closing it) saves first (user, M3).
    if (hidden && playing) void saves.save();
    if (hidden) loop.stop();
    else loop.start();
  });

  if (playing) {
    window.addEventListener('pagehide', () => void saves.save());
    let lastSaves = 0;
    window.setInterval(() => {
      if (saves.saves !== lastSaves || saves.lastError) {
        if (saves.saves !== lastSaves) noteSlot();
        lastSaves = saves.saves;
        events.emit('save:done', { ok: saves.lastError === null });
      }
    }, 1000);
  }

  loop.start();
  hook.ready = true;
  if (title) {
    // Hold the lantern up until there is ground under the player, then let the world in.
    const screen = title;
    const t0 = performance.now();
    const wait = window.setInterval(() => {
      if (!(player.grounded || player.swimming) && performance.now() - t0 < 20000) return;
      window.clearInterval(wait);
      screen.finish();
      hook.title = null;
    }, 200);
  }

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      loop.stop();
      input.detach();
      debug?.dispose();
      perf?.dispose();
      hint.remove();
      hud?.dispose();
      touch?.dispose();
      lighthouse.dispose();
      lantern.dispose();
      chunks.dispose();
      pool.dispose();
      borders.dispose();
      water.dispose();
      waterView.dispose();
      props.dispose();
      ambient.dispose();
      buildView.dispose();
      buildWheel?.dispose();
      invUi?.dispose();
      menu?.dispose();
      viewmodel.dispose();
      chips.dispose();
      craftUi?.dispose();
      crabs.dispose();
      loose.dispose();
      physics.dispose();
      inlandMaterial.dispose();
      far.dispose();
      sky.dispose();
      sun.dispose();
      shore.dispose();
      pipeline.dispose();
      terrainMaterial.dispose();
      renderer.dispose();
      events.clear();
    });
  }
}

boot().catch((err: unknown) => {
  hook.error = err instanceof Error ? err.message : String(err);
  console.error(err);
});
