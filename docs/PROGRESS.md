# PROGRESS

## Status
- [x] Planning docs & architecture (`docs/00`–`08`)
- [x] Reference imagery & press-kit 8K renders collected (`reference/`, git-ignored)
- [x] Measured `extract-taste` canvases built & passed `measure.mjs check` (`taste/dredge-world`, `taste/dredge-ui`)
- [x] M0 Scaffold and tooling (2026-12-08, pending user play-test on Windows)
- [ ] M1 Infinite smooth terrain
- [ ] M2 The Dredge look  ← user sign-off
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

## Log
### M0 — Scaffold and tooling (2026-12-08, Opus)
**Done:** Vite 8 + TS strict (noUncheckedIndexedAccess, exactOptionalPropertyTypes) + three 0.187; ESLint (type-aware) + Prettier (single quotes, semis, 100 cols); vitest; 03 §2 folder layout. Core: fixed-step `Loop` (60 Hz, clamped, deterministic `step()`), typed `EventBus`, `InputState`/`Input` action map + pointer lock, `SettingsStore`, `hash32`/`hash01`/`makeRng`. Render: `Renderer` (ResizeObserver, DPR cap, sRGB). Debug: URL params (`seed, shot, time, debug, nofog, perf`), perf overlay (fps, frame ms, draws, tris, geo/tex, heap), lil-gui (view/sim/input/reset), stats-gl GPU timing, `npm run shots`. Fonts self-hosted (Barlow Condensed 500/600/700, Alegreya 600/700).
**Verified (cloud workspace, Linux, software GL):** `npm run check` green (typecheck, lint, prettier, 25 tests in 6 files); `npm run build` clean; `npm run shots` writes `shots/shot-1-m0-test-object.png`, byte-identical across runs; live page 60 fps at 1280×720 with zero console errors.
**Screenshots:** `shots/shot-1-m0-test-object.png` (git-ignored; regenerate with `npm run shots`).
**Known issues:** Debug "paused" is cleared when the tab regains focus (visibility handler restarts the loop). Main bundle is ~546 kB because of three; fine for now, revisit in M9. Not yet verified on the user's Windows GPU.
**Next:** M1 — infinite smooth terrain.
