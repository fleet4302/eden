# 03 — Technical Architecture

## 1. Stack (decided)

- **Vite + TypeScript (strict) + vanilla three.js (WebGL2)**. Pin three to a specific version in `package.json`.
- `three-mesh-bvh`: raycasts and capsule collision against chunk meshes.
- `postprocessing` (pmndrs): vignette, grade (LUT), noise, chromatic aberration, bloom (lantern only).
- `simplex-noise` (or a hand-rolled seeded OpenSimplex2) running **inside workers**.
- `idb` (tiny IndexedDB wrapper) for saves.
- `lil-gui` + `stats-gl` for dev tooling (dev builds only).
- Tests: `vitest` for pure logic (noise determinism, surface nets, inventory packing, recipes).
- No React. UI = plain DOM/CSS overlay (inventory grids are DOM, not canvas).

## 2. Folder layout

```
src/
  main.ts                 boot, loop
  core/                   loop, time, events (typed emitter), input, settings, rng/hash
  world/
    coords.ts             world↔chunk↔voxel math (ONE source of truth)
    density.ts            density(x,y,z) + material(x,y,z): pure, shared by workers
    biomes.ts             climate → biome, biome params
    structures/           POI placement (lighthouse, wreck, dock) — deterministic
    ChunkManager.ts       streaming, priorities, disposal
    Chunk.ts              voxel buffers, meshes, edit deltas, block layer
    edits.ts              sparse density/material edits, brush ops
  workers/
    pool.ts               N workers (navigator.hardwareConcurrency-1, max 6)
    terrain.worker.ts     generate density → surface nets → mesh buffers (+ BVH)
    blocks.worker.ts      merge block-piece geometry per chunk
  meshing/
    surfaceNets.ts        pure function; unit tested
    blockShapes.ts        shape library (block, slab, stair, wedge…)
  render/
    Renderer.ts           three renderer + composer
    sky.ts                gradient sky dome driven by TimeOfDay
    fog.ts                shared fog uniforms + shader chunk injection (onBeforeCompile)
    water.ts              infinite water plane following camera
    lighting.ts           sun/moon/hemi, shadow follow, point-light pool
    post.ts               composer setup, panic effects
    TimeOfDay.ts          gradient table → all lighting/fog/sky/water uniforms
  entities/               player, boat, creatures, item drops (simple ECS-lite: plain classes + systems)
  gameplay/               inventory (spatial), crafting, recipes, fishing, panic, lighthouses, light registry
  ui/                     HUD, inventory grids, crafting panel, fishing minigame, map
  save/                   IndexedDB schema, serialize/deserialize, versioned migrations
  debug/                  gui, shots (?shot=N), chunk borders, perf overlay
```

## 3. World data model

- **Voxel size:** 1 m. **Chunk:** 32×32×32 voxels. Chunks are addressed by `(cx, cy, cz)`; vertical
  range cy ∈ [-2, 5] (-64 m … +192 m).
- **Density field:** signed float, negative = solid (SDF-ish, roughly metres to the surface).
  Stored per chunk as `Float32Array((32+3)^3)` *only while needed* (with a 1-voxel padding on the low
  side and 2 on the high side so surface nets can close seams without neighbour data).
  Quantise to `Int8` for storage/edits.
- **Material:** `Uint8Array` per voxel (terrain material id).
- **Generation is a pure function of (seed, x, y, z)**, so any worker can generate any chunk,
  including its padding, with no neighbour fetches. **This is what makes seams free.**
- **Edits:** sparse per-chunk maps `voxelIndex → {density:int8, material:uint8}` layered over the
  generated field. A brush that touches a chunk border marks the neighbours dirty → remesh.
- **Block layer (building pieces):** per chunk `Map<cellKey, PieceInstance>` where
  `PieceInstance = {shape, material, rotation(0..3), half-offsets}`. Separate from density.
  Water is a single plane, so sealed basements below sea level will show water inside them in MVP
  (known limitation; fix later with a water-mask pass).

## 4. Chunk pipeline

```
ChunkManager (main) ──request(cx,cy,cz, edits)──▶ terrain.worker
   generate density+material (padded) → apply edits → surface nets
   → flat-shaded, non-indexed positions + per-vertex colour (from material + face jitter)
   → optional serialized BVH
◀── transfer ArrayBuffers ── main: build BufferGeometry, add Mesh, register BVH
```

- **Priority queue** by distance to the player and view-frustum dot product; never more than
  `pool.size*2` jobs in flight; main thread uploads ≤ 2 chunk geometries per frame (time-sliced).
- **Skip empty/full chunks** cheaply: worker returns `EMPTY`/`SOLID` when density never crosses 0.
  Most air and deep-rock chunks cost nothing.
- **Render distance:** horizontal 8 chunks (256 m) by default (fog hides the edge); vertical: only
  cy within the player's ±2 plus anything containing the surface (track a per-column surface hint).
- **LOD:** not in MVP. Phase 2: a coarse **horizon ring** (a 2D heightmap mesh, 8 m cells, out to
  ~1.5 km) so continents' silhouettes show through fog. No surface-nets LOD stitching needed.
- **Dispose** geometries/BVHs of chunks beyond render distance + 2 (hysteresis); keep edits in memory and save.

## 5. Surface nets details

- Classic naive surface nets (one vertex per sign-changing cell, placed at the average of edge
  crossings), quads → 2 triangles, choosing the diagonal by shorter length for nicer facets.
- Output **non-indexed** geometry with **face normals** (faceted look, and per-face colour jitter is
  trivial). Memory is fine at 32³.
- Material per vertex = material of the solid voxel nearest the vertex; per face = majority.
- Add a tiny deterministic vertex jitter (±0.08 m, hash of world position, so it matches across
  seams) to break up grid regularity.

## 6. Building-piece rendering

- `blockShapes.ts` defines each shape as triangle lists in a unit cell, with per-face "occluded by
  neighbour" masks (cull faces hidden against full-block neighbours).
- Per chunk, a worker merges all pieces into one geometry per material atlas → **1 draw call per
  chunk for pieces**. Remesh on edit (it's cheap).
- Material look: vertex colour + tiny procedural detail in the shader (plank lines, stone courses via
  world-space pattern) — still flat shaded.
- Functional pieces with logic (chest, furnace, lantern, lighthouse core) are also **entities**
  registered in a per-chunk entity list.

## 7. Rendering

- **Shared fog chunk**: one `fogUniforms` object injected into every material via `onBeforeCompile`
  (terrain, pieces, props, water, creatures). Height + distance fog, colour from TimeOfDay.
  Fog "holes": lit lighthouses pass up to 8 (position, radius) into the fog uniforms to thin fog locally.
- **Sky:** inverted sphere with a gradient shader (zenith/horizon/sun glow); stars and moon at night.
- **Water:** a camera-following grid plane (radial density, about 200×200 segments, snapped to grid
  steps to avoid swimming). Shader: 3–4 summed Gerstner waves (shared TS function for buoyancy), depth
  colour from **scene depth texture** (render opaque first into a depth target), shoreline foam from
  depth difference, fog applied, fresnel to the sky colour. No planar reflections.
- **Lights:** sun/moon `DirectionalLight` with a follow shadow; `HemisphereLight` ambient; a
  **point-light pool of 8** reassigned each frame to the nearest/most important light sources
  (registry). Lights beyond the pool render as emissive + bloom only.
- **Lighthouse beam:** additive cone mesh with a soft falloff shader, depth-faded, rotating; plus a
  real SpotLight only for the nearest lighthouse.
- **Post:** RenderPass → Bloom (threshold high, lantern/emissive only) → grade/LUT → vignette → noise →
  (panic) chromatic aberration + wobble.
- **Budgets:** 60 fps on a GTX 1060 / M1 at 1080p; < 250 draw calls; < 1.5 M visible triangles;
  main-thread frame work < 6 ms; chunk job < 15 ms in a worker.

## 8. Physics and controllers

- Player: kinematic **capsule vs chunk BVHs + piece AABBs**, gravity, step-up 0.5 m, swimming
  below sea level (buoyancy, stamina), ladders.
- Raycast for interaction: BVH raycast against terrain + pieces (max 6 m reach).
- Boat: arcade rigidbody-lite (velocity, yaw rate, drag); height/pitch/roll from 4 samples of
  `waveHeight(x,z,t)`; collides with terrain by sampling density along the hull outline (shallow =
  ground, rocks = damage).
- Creatures: simple steering (seek/flee/wander) + light-registry avoidance; no navmesh in MVP.

## 9. Determinism and RNG

- `hash32(seed, ...ints)` (e.g. a murmur-style mix) is the **only** randomness for worldgen.
  `Math.random` is banned in `world/`, `workers/`, `meshing/`.
- Unit test: the same seed + chunk → byte-identical mesh buffers.

## 10. Save system

- IndexedDB DB `eden`, store per world: `meta` (seed, version, time, play-time), `player`,
  `chunkEdits` (key `cx,cy,cz` → packed edits + pieces), `entities` (chests' contents, boats,
  lighthouse states), `discovery` (recipes, map reveal bitmap per region).
- Autosave every 60 s + on `visibilitychange`; save only dirty chunks. Versioned with migrations.

## 11. Dev tooling (build it in M0, use it forever)

- URL params: `?seed=123&shot=3&time=0.8&debug=1&nofog=1`.
- lil-gui: time of day, fog density, render distance, wireframe, chunk borders, teleport, give item.
- Perf overlay: fps, draw calls, triangles, chunks loaded/queued, worker job times.
- `npm run shots`: Playwright script that loads each `?shot=N` and saves PNGs to `shots/`, for visual
  regression and look comparisons.
