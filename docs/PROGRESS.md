# PROGRESS

## Status
- [x] Planning docs & architecture (`docs/00`–`08`)
- [x] Reference imagery & press-kit 8K renders collected (`reference/`, git-ignored)
- [x] Measured `extract-taste` canvases built & passed `measure.mjs check` (`taste/dredge-world`, `taste/dredge-ui`)
- [x] M0 Scaffold and tooling (2026-12-08; user confirmed check, shots and 60 FPS on Windows)
- [x] M1 Infinite smooth terrain (2026-12-08; user fly-test on GPU: 59.6 fps avg, 1 frame of 1,863 over 50 ms — accepted by user)
- [~] M2 The Dredge look — built 2026-12-08, **awaiting user sign-off** (and a 60 fps check on the user's GPU)
- [ ] M3 Player and terraforming
- [ ] M4 Building
- [ ] M5 Items, inventory, crafting  ← user review
- [ ] M6 Boats
- [ ] M7 Fishing
- [ ] M8 Night, panic, creatures, lighthouses
- [ ] M9 Content, audio, polish

## Decisions made
_(build agent: log any choice not covered by the docs here)_
- **M0 / TypeScript 6.0.3, not 7.x:** typescript-eslint 8.75 supports TS < 6.1, so TS is pinned to 6.0.3 to keep type-aware linting.
- **M0 / Exact version pins:** three 0.187.0, vite 8.4.2, vitest 5.1.2, eslint 10.16, playwright 1.65.2, stats-gl 4.2.3, lil-gui 0.21.0.
- **M0 / Shot ids:** `?shot=1` is the M0 test object for now. M2 replaces the registry in `src/debug/shots.ts` with the five signature shots from 02 §5 (same ids).
- **M0 / Test object:** IcosahedronGeometry(1,1), flat-shaded MeshLambertMaterial in coastal rock `#545158`, amber `#fedda7` key light, hemi `#96a7b1` / `#141618`, clear colour `#29282c` (user-specified). Temporary; Eden Lit replaces Lambert in M2.
- **M0 / Colours in CSS:** palette.ts is the only source; `ui/theme.ts` writes `--ui-*` / `--world-*` CSS vars at boot, so CSS has no hex literals.
- **M0 / Determinism guard:** ESLint `no-restricted-syntax` bans `Math.random` in `src/world`, `src/workers`, `src/meshing`.
- **M0 / Debug tools:** lil-gui + stats-gl load via dynamic import in dev builds or with `?debug=1`. Custom perf panel always available (toggle with the backquote key or `?perf=0/1`).
- **M0 / Settings:** versioned localStorage (`eden:settings`, v1) with a migration table; unknown or wrongly typed fields are dropped.
- **M0 / Shots:** `scripts/shots.mjs` starts Vite itself, captures `#eden-canvas` at 1920×1080 DPR 1 after fixed sim steps, fails on any console or page error, then samples 3 s of live FPS into `shots/perf.json`. `EDEN_CHROME` env overrides the browser path.

- **M1 / Spawn (user):** world origin, wherever it is (not the forced-coast search in 04 §1). Seed 1337 happens to start on a coast; other seeds may start inland or at sea. M3 must pick a safe standing spot near the origin.
- **M1 / Continents:** 04 §1's plain fBm made land and sea percolate into one web. Continents are now the blobs of a warped fBm and seas are the bands where it is near zero (`GEN.continent.channel`), widened by a low-frequency `openSea` field, plus an `islands` field. Measured on a 24 km map: land ~64%, sea crossings median 0.8 km (p75 1.5 km), land crossings up to ~5 km. Tune in `src/world/biomes.ts`; view with `npm run worldmap`.
- **M1 / Erosion wavelength 3500 m (docs: 1500):** 1500 m scattered lone peaks everywhere; 3500 m gives coherent highland regions with ridged spines inside.
- **M1 / Coast profile:** two splines (beach, cliff) blended by a `cliffiness` field, so some coasts are shingle and some are basalt cliffs. Sea stacks are height pillars in the shallow band just offshore.
- **M1 / Padding 34 samples (docs: 35):** indices -1..32 are enough for chunk-owned edges; one high pad, not two.
- **M1 / One worker job per chunk COLUMN:** the worker computes the 2D fields once and meshes every vertical chunk containing surface (empty/solid chunks are skipped from the column's height range). `cys` in the request allows single-chunk remeshes for M3 edits. Jobs take ~3–6 ms.
- **M1 / Exact seams:** vertex offsets are stored per cell and snapped to 1/1024 m, so shared vertices are bit-identical between chunks.
- **M1 / Vertex format:** Float32 positions (kept on CPU for the M3 BVH), Int8 normalised normals, Uint8 sRGB colours. Bounding spheres come from the worker.
- **M1 / Upload budget is time, not count:** 2.5 ms per frame (cap 24 columns). The docs' "2 per frame" starved streaming at low frame rates.
- **M1 / Fly-down is Q or C, not Ctrl:** Ctrl+W closes the browser tab. `crouch` is rebound to C for the same reason.
- **M1 / Dirt colour:** not measured in 02; uses timber brown `#6c533f`.
- **M1 / Placeholders (replace in M2):** `render/placeholderSea.ts` (flat sheet), three.js linear fog in the noon fog colour, background = fog colour, `EdenTerrain` shader (hemi + flattened sun, facet 0.32, no shadows).
- **M1 / BVH deferred to M3 (user).** `ChunkMeshData` has a marked slot for it.
- **M2 / Shots without boats or buildings (user):** shots 2 and 3 have no boat, wake or headlamp; shot 3 uses a placeholder lantern post at the waterline for the lamp pool; shot 5 is a natural dawn coast (the carved harbour, dock, hut and built lighthouse return after M4/M6).
- **M2 / M1 perf accepted as is (user):** one 66.5 ms frame and 27 ms average worker jobs on the user's PC were accepted. Worker refill no longer waits for the next frame.
- **M2 / `postprocessing` 6.39.6 added (user approved).** Bloom + one custom grade effect (saturation, contrast, vignette, grain). Grain is driven by our own time uniform so shots stay deterministic. Panic effects are M8.
- **M2 / Fog curve:** `1 − exp(−(d·k)^p)`, not exp². p = 5 on clear days (crisp nearby, then a soft mist wall that hides the chunk edge at render distance 8) down to p = 2 at night. exp² made noon look hazy at 100 m.
- **M2 / Night fog cutoff 120 m (02 says ~65 m):** at 65 m the lighthouse shot (02 §5 #4) is a blank wall. Tunable in `src/data/timeOfDay.ts`.
- **M2 / Light levels per keyframe:** `level`, `keyShare`, `saturation` in `timeOfDay.ts`. The table's hemi/key colours are used as tints; brightness comes from `level`, tuned toward the per-mode surface colours in `taste/dredge-world` (night keeps ~58% light but only 28% saturation).
- **M2 / Unmeasured colours:** dawn/sunset cloud tints, moon disc, lighthouse plaster/timber are derived from 02 values, not measured.
- **M2 / Shadows:** three's PCF directional shadow, one 2048 map over 180 m, texel-snapped follow; faded out before its edge; strength 0.55 scaled by how high the sun/moon is. Shadow map refreshes once per frame in the depth pre-pass.
- **M2 / Depth pre-pass:** opaque scene is drawn once more into a depth texture for water depth colour, shoreline foam and the beam's soft fade.
- **M2 / Shore map:** workers return 8×8 coarse heights per column into a 128×128 wrap-around texture (4 m cells); the water vertex shader calms waves near land with it. Reusable for boats in M6.
- **M2 / Material borders (user):** a border-noise field nudges every material threshold, so rock/grass/sand meet along a broken natural line; faces stay one flat colour.
- **M2 / Quality setting (user):** High = 2048 shadows, bloom, 4× MSAA, 192² water. Medium = 1024, bloom, 2×, 128². Low = no shadows, no bloom, no MSAA, 64², pixel ratio 1.
- **M2 / Placeholder structures:** `world/structures/sites.ts` picks a headland near the origin (worker-side); `placeholders.ts` builds an original striped lighthouse with rotating beam and a lantern post. Both are replaced by generated, restorable structures in M8. No sweeping SpotLight yet (beam is visual only).
- **M2 / Clouds:** flat Voronoi-polygon shapes in the sky shader (faceted, illustrative), drifting slowly.
- **M3 / User decisions:** first person with F5 third person (placeholder capsule body); hold left mouse to carve smoothly, right mouse to fill; fixed 1.5 m brush (radius); dug material counted per type and filling spends it (real inventory in M4); bare hands dig everything; unbreakable floor (samples at y ≤ -62); swim = float at the surface, Space up, dive key down, no breath yet; no fall damage or health; one save per seed, autosave every 30 s and when the tab is hidden or closed; V toggles the debug fly camera; touch controls + `npm run phone` for testing on a phone over wifi (never published).
- **M3 / Dive key is Q or C, not Ctrl:** same reason as M1 (Ctrl+W closes the tab). Touch has a Dive button.
- **M3 / Edits are overrides, not deltas:** `world/edits.ts` keeps, per edited chunk, a 32³ Float32 density (NaN = generator) and a 32³ Uint8 placed-material id. The generated world is never stored. The brush moves each sample toward a sphere's signed distance by at most `BRUSH.speed`·dt, so holding carves smoothly; density is kept within 1.5 m of the surface so later edits behave.
- **M3 / Main thread reads the generator for the brush:** `world/baseWorld.ts` runs `WorldGen` for the few columns under the brush (cached), because digging must know the current density and material. Meshing still happens only in workers; the padded edit block (34³) for each affected chunk is sent with the job.
- **M3 / Collision uses a per-chunk triangle grid, built lazily on the main thread (docs: BVH in workers):** `physics/triGrid.ts` (4 m cells) is built the first time something collides with a chunk (well under 1 ms) and dropped with the mesh. Terrain triangles are small and uniform, so a grid matches a BVH here with no new dependency and no extra worker payload. Swap for a BVH if large structure meshes need it (M8).
- **M3 / Player body:** capsule that starts one step-height (0.45 m) above the feet + five ground rays that lift the feet, so ledges are walked up smoothly. Walk 4.5, sprint 7.5, swim 3 m/s, jump ≈ 1.2 m. Ground steeper than about 57° is not walkable. Values in `data/player.ts`.
- **M3 / Player waits for terrain:** physics does not run until the column under the player is loaded, and anyone who still leaves the world is put back on the surface.
- **M3 / Spawn:** nearest probe point to the origin that is above the tide line and level within 1 m over 3 m (M1 note). Seed 1337 spawns at about (-9, 21, 8).
- **M3 / Save format v1 (IndexedDB `eden-save`):** store `chunks` keyed `seed|cx,cy,cz` → `{cx,cy,cz,dens,mat}`; store `meta` keyed by seed → player pose, held materials, selected material, time of day. Uncompressed (about 160 kB per edited chunk); compress in M9 if saves get large. Shots and the fly test never load or write saves.
- **M3 / Phones:** touch controls show on coarse-pointer devices or with `?touch=1`; first run on a phone sets quality Low and render distance 6.
- **Roadmap / Re-planned after M3 (user, 2026-12-09):** `05_ROADMAP.md` now has M4 nature + ambient life, M5 gritty look pass, M6 building, M7 items + survival needs + death/corpse bag, M8 boats (modular, stranded ships), M9 fishing (you steer the hook), M10 night/panic/creatures/lighthouses, M11 guns/hunting/predators/hostile humans, M12 homestead (farming, cooking, pests, taming), M13 weather + seasons, M14 off-road bicycle, M15 polish. Earlier log entries use the old numbers (old M4 → M6 and so on; table at the end of the roadmap). Single-player for now, multiplayer-ready world. Guns are scarce and loud; modular gun crafting. Death drops gear in a corpse bag.
- **Roadmap / Second re-plan (user, 2026-12-09):** water comes first. M4 = rivers, lakes, **cell water** (3D, pours into digs, floods caves; user chose it over column water knowing it costs more to run and build) and **Rapier** physics (new dependency, approved). M5 = nature (adds ancient forest, desert, pine highlands, blighted land, thick grass, fake sprite bugs). Everything after shifts by one: gritty look M6, building M7, items M8, boats M9, fishing M10, night M11, guns M12, homestead M13, weather M14, bike M15, polish M16.
- **M3 / Passed (user):** played on a phone over wifi, runs smooth. The debug panel covered the touch buttons; on touch devices it now opens only with `?debug=1`.
- **M4 / Delivered in three checkpoints (user):** 1) rivers and lakes in the world, 2) cell water that pours and floods, 3) Rapier physics and floating. Sea and rivers never run dry, lakes and ponds can; rapids, small falls and big waterfalls; no drowning until health exists (M8).
- **M4.1 / River network (`world/rivers.ts`):** a 128 m grid; each cell owns a node at the lowest of 4 hashed points; a node drains to the lowest lower node in the nearest ring that has one (up to 3 cells, which cuts gorges through ridges); closed basins become lakes. Order = longest upstream chain (capped at 9); water from order 3, boat-sized from order 5 (10 m wide, 2.6 m deep). Water level = node ground − 1 m, so it always falls downstream. Stretches are meandering 9-point polylines; drops over 2.5 m become rapids, over 8 m a waterfall at one spot. Channels, valleys and low banks are carved into the generated height. All tuning in `RIVER`.
- **M4.1 / Inland water is drawn from worker-built sheets** (`meshing/waterMesh.ts`, one mesh per column, 1 m quads at the generated water level with a flow attribute) using the sea's fragment shader plus flow dashes and white water on steep surfaces. Checkpoint 2 replaces this with meshes from the cell-water simulation.
- **M4.1 / World version 2:** saves live in IndexedDB `eden-save-w2`; older saves are ignored.

## Log
### M0 — Scaffold and tooling (2026-12-08, Opus)
**Done:** Vite 8 + TS strict (noUncheckedIndexedAccess, exactOptionalPropertyTypes) + three 0.187; ESLint (type-aware) + Prettier (single quotes, semis, 100 cols); vitest; 03 §2 folder layout. Core: fixed-step `Loop` (60 Hz, clamped, deterministic `step()`), typed `EventBus`, `InputState`/`Input` action map + pointer lock, `SettingsStore`, `hash32`/`hash01`/`makeRng`. Render: `Renderer` (ResizeObserver, DPR cap, sRGB). Debug: URL params (`seed, shot, time, debug, nofog, perf`), perf overlay (fps, frame ms, draws, tris, geo/tex, heap), lil-gui (view/sim/input/reset), stats-gl GPU timing, `npm run shots`. Fonts self-hosted (Barlow Condensed 500/600/700, Alegreya 600/700).
**Verified (cloud workspace, Linux, software GL):** `npm run check` green (typecheck, lint, prettier, 25 tests in 6 files); `npm run build` clean; `npm run shots` writes `shots/shot-1-m0-test-object.png`, byte-identical across runs; live page 60 fps at 1280×720 with zero console errors.
**Screenshots:** `shots/shot-1-m0-test-object.png` (git-ignored; regenerate with `npm run shots`).
**Known issues:** Debug "paused" is cleared when the tab regains focus (visibility handler restarts the loop). Main bundle is ~546 kB because of three; fine for now, revisit in M9. Not yet verified on the user's Windows GPU.
**Next:** M1 — infinite smooth terrain.

### M1 — Infinite smooth terrain (2026-12-08, Fable)
**Done:** seeded simplex 2D/3D + fBm/ridged (`world/noise.ts`); `WorldGen` (`world/density.ts`): continentalness, erosion, ridges, temperature, humidity, height splines, 3D overhangs on cliffs, sea stacks, trenches, materials by biome/depth/slope; surface nets (`meshing/surfaceNets.ts`) and the flat-shaded chunk mesher with ±3.5% face jitter and ±0.08 m vertex jitter (`meshing/chunkMesh.ts`); worker + pool; `ChunkManager` (priority by distance and view direction, in-flight cap, time-sliced uploads, disposal with hysteresis); terrain material; fly camera; perf rows; debug World folder (render distance, fly speed, fog, wireframe, chunk borders, teleport); `npm run worldmap`; `npm run flytest`.
**Verified (cloud workspace, 2 cores, software GL):** `npm run check` green (45 tests in 10 files, incl. byte-identical meshes, no open edges across chunk borders on overhang terrain, `fillDensity` == `density()`, land and sea within 3 km of spawn); `npm run build` clean and the production build runs with workers; 4 shots byte-identical across runs; 5 km fly test at 40 m/s: main thread max 14 ms (0 frames over 50 ms), chunk meshes 285 → 276 with GPU geometries matching, heap 50 → 55 MB, no missing columns near the camera, zero console errors.
**Not verified here:** real frame times (software renderer, 8 fps) and the full 160 m/s speed (one worker on this machine cannot keep up while the CPU also rasterises). Needs `npm run flytest -- --headed` on the user's GPU.
**Screenshots:** `shots/shot-1..4-m1-*.png`, `shots/worldmap-1337.png`.
**Known issues:** material borders (rock/grass) are hard, blocky patches on slopes; grass facets are faint (by design at facet 0.32; M2 tunes). ~280 chunk meshes loaded at render distance 8 (about 100 drawn after culling). Stale `src/debug/testScene.ts` must be deleted on the PC. Debug "paused" still clears on tab refocus.
**Next:** M2 — the Dredge look (user sign-off).

### M2 — The Dredge look (2026-12-08, Fable) — look signed off by the user from the comparison sheet; 60 fps check pending real hardware
**Done:** keyframe table `data/timeOfDay.ts` + pure sampler `render/todSample.ts` (dawn, noon, sunset, gloam, night; 24 min cycle = 16 day + 8 night) and the `TimeOfDay` driver; shared atmosphere uniforms and the Eden Lit material (`render/edenLit.ts`: flattened sun, hemisphere fill, shadows, night desaturation, N·L-free point-light pool of 8, height gradient, shared fog); sky dome (gradient locked to fog colour at the horizon, sun, moon, stars, flat clouds); water (`render/water.ts`: Gerstner swell from `world/waves.ts`, calm at shores, depth colour ramp, 2-step chunky foam, lamp pools, ripple streaks, no reflections); follow shadow + light pool (`render/lighting.ts`); pipeline (`render/post.ts`: depth pre-pass → scene → bloom → grade/vignette/grain); placeholder lighthouse with beam and lantern post; noise-broken material borders; quality setting; debug panel folders for Time of day, Look, Water; five signature shots and side-by-side comparison sheets (`shots/compare-N-*.png`).
**Verified (cloud workspace, software GL):** `npm run check` green (57 tests in 13 files); `npm run build` clean; five shots byte-identical across two runs; no console errors; main thread max 35 ms in a short fly test. Fog colour == horizon colour by construction (sky and fog read the same uniform) and tested in `todSample.test.ts`.
**Not verified here:** 60 fps with shadows, depth pre-pass and post on a real GPU; streaming at full fly speed (this machine renders 4 fps in software, so terrain lags behind the camera here).
**Bug found and fixed:** with MSAA, the beam's `pow()` got a slightly negative input at triangle edges, produced NaN, and bloom smeared it into a fully black frame at dawn/dusk. Inputs are now clamped.
**Known issues:** no trees or props yet, so land is bare compared with the references (props are the new M4 (nature pass)). Night terrain beyond ~60 m is almost lost in the murk. Ripple streaks on water can look blocky up close. Lighthouse footing is a plain dark plinth. Stale files to delete on the PC: `src/render/placeholderSea.ts`, `src/debug/testScene.ts`.
**Next:** user look sign-off, then M3 — player and terraforming.

### M3 — Player and terraforming (2026-12-08, Fable)
**Done:** `Player` (walk, sprint, jump, step-up, swim, interpolated camera, first/third person); `TerrainCollider` + `TriGrid` (capsule push-out, raycasts across chunks); `EditStore` + brush; edits in the mesher, worker protocol and `ChunkManager` (edit remesh of touched chunks and their neighbours, old mesh kept until the new one arrives, edits baked into streamed columns); `Terraform` (aim, dig, fill, per-material counts, wheel or tap to choose fill material); `SaveManager` + IndexedDB/memory backends; HUD (crosshair, material list, save note); touch controls; `npm run phone`; `npm run playtest`; debug panel: save now, wipe save.
**Verified (cloud workspace, software GL):** `npm run check` green (83 tests in 16 files); `npm run build` clean; `npm run shots` unchanged and error-free; `npm run playtest` all 23 checks pass on seed 1337: 149 m of walking/sprinting/jumping over 5 chunk columns with the chest never inside ground, a 14 m tunnel with a roof, 128 units counted, a shallow bay filled above the water line with sand, everything identical after save + reload, touch stick/drag/Dig button work at phone size, no console errors.
**Not verified here:** real frame rate (the user's current PC has no GPU; M2 and M3 both still need a 60 fps check on real hardware) and feel on a real phone.
**Screenshots:** `shots/m3-1..7-*.png`.
**Known issues:** dig and fill advance only as fast as chunk remeshes come back, so at very low frame rates (this workspace, 3 fps) filling is slow; expected to be smooth on real hardware but unmeasured. Filled sea floor does not update the water's shore-calming map. Third-person body is a plain capsule. No edit preview marker beyond the crosshair. Placed turf/snow is just a colour (no regrowth). Stale files to delete on the PC: `src/render/placeholderSea.ts`, `src/debug/testScene.ts`.
**Next:** M4.

### M4 checkpoint 1 — Rivers and lakes (2026-12-09, Fable)
**Done:** `RiverNet` (deterministic drainage network, lakes, meanders, rapids and falls, carving); water level and flow in `Climate` and `ColumnData`; river and lake bed materials; worker-built inland water surfaces; inland water material; player floats at river and lake level and is carried by the current; spawn avoids water; `npm run worldmap` draws rivers and lakes; play test covers a lake and a river.
**Verified (cloud workspace, software GL):** `npm run check` green (91 tests in 18 files, incl. water always runs downhill, over 70% of land drains to the sea, order only grows downstream, deterministic regardless of query order, water never below its bed, surfaces meet exactly across columns); `npm run build` clean; `npm run playtest` 26/26 (floats in a lake at 22 m, river carries a swimmer 6.7 m in 6 s, plus all M3 checks); no console errors. Column jobs went from about 2 ms to about 4 ms cold here.
**Not verified here:** frame rate on real hardware; how waterfalls look up close (none within 1 km of the seed 1337 spawn; the nearest fast water is about 1 km west).
**Screenshots:** `shots/m3-8-lake.png`, `shots/m3-9-river.png`, `shots/worldmap-1337.png`.
**Known issues:** water does not react to digging yet (checkpoint 2). Rivers are straight sheets with no waves. Lakes can sit right on a clifftop by the sea without spilling. The filled-bay and tunnel checks still pass, but digging into a lake bed just leaves a dry hole for now. Signature shots moved slightly where valleys were carved; re-run `npm run shots`.
**Next:** M4 checkpoint 2, cell water.
