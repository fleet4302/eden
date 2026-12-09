import './ui/styles.css';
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
import { PropManager, type PropQuality } from './render/props';
import { Water } from './render/water';
import { WaterView } from './render/waterView';
import { defaultBackend } from './save/backend';
import { SaveManager } from './save/SaveManager';
import { Hud } from './ui/hud';
import { applyThemeVars } from './ui/theme';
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
  if (touchMode && firstRun) {
    settings.set('quality', 'low');
  }
  const quality = (): Quality => (shot ? 'high' : settings.get().quality);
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
  const props = new PropManager((x, y, z) => {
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

  const saves = new SaveManager(
    defaultBackend(),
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
    lights.update(camera.position, s.lamp);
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
    const active = input.lookActive;
    terraform.fixedUpdate(
      dt,
      player.eye(1, eye),
      player.forward,
      active && input.isDown('primary'),
      active && input.isDown('secondary'),
    );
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

  const frame = (alpha: number, frameDt: number) => {
    const t0 = performance.now();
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
      if (input.lookActive)
        player.look(input.mouseDX, input.mouseDY, s.mouseSensitivity, s.invertY);
      if (input.pressed('jump')) jumpLatch = true;
      if (input.pressed('toggleCamera')) thirdPerson = !thirdPerson;
      if (input.wheel !== 0) terraform.cycle(input.wheel);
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
    if (devMode && input.pressed('debugLog')) dropObject('log');
    if (devMode && input.pressed('debugCrate')) dropObject('crate');
    loose.update();
    tod.update(frameDt);
    simTime += frameDt;
    renderFrame(frameDt);
    if (input.pressed('debugToggle') && perf) settings.set('showPerf', !settings.get().showPerf);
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
        lastSaves = saves.saves;
        events.emit('save:done', { ok: saves.lastError === null });
      }
    }, 1000);
  }

  loop.start();
  hook.ready = true;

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
