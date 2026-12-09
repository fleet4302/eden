# 00 — HANDOFF to the Build Agent

You are building **LANTERNFALL** (repo/codename: **EDEN**): an infinite procedurally generated
survival, terraforming, building and sailing game in **Three.js + TypeScript**. Smooth diggable
terrain, 3D flowing cell-water rivers and lakes, Rapier physics, and a faceted atmospheric look
inspired by *Dredge* (moving toward a grittier, uneasy survival tone in M6+).

---

## Current Checkpoint (Read First When Switching PCs)

- **Completed:**
  - **M0** — Scaffold, strict TS/ESLint/Prettier/Vitest, debug GUI, perf HUD, `shots` pipeline
  - **M1** — Seeded Simplex/fBm/ridged worldgen, 32³ padded Surface Nets meshing in Web Workers, chunk streaming & disposal
  - **M2** — Measured Dredge-style look (`Eden Lit` shader, horizon-locked fog & sky dome, 24-min day/night table, Gerstner water + shore foam + lamp pools, shadows, bloom/grade/grain post, headland lighthouse beam) + `FarTerrain` 2.2 km silhouettes
  - **M3** — Capsule player controller (1st/3rd person, swim/dive), triangle-grid collision, smooth dig/fill brush + chunk edit remeshing, IndexedDB autosave, LAN mobile touch controls
  - **M4** — Deterministic river/lake drainage network (`rivers.ts`), 3D cell-water simulation (`waterSim.ts` / `waterView.ts`), and `@dimforge/rapier3d-compat` rigid-body buoyancy & currents (`PhysicsWorld.ts`)
  - **M5 (Steps 1–5 done)** — 8 biomes, worker-placed instanced trees/bushes/rocks/scrub/driftwood & grass tufts, vertex wind sway, trunk/boulder collision, edit-clearing, ambient insects/fireflies/leaves/ash, wheeling gulls & crows
- **Next task to resume:**
  1. Read the latest entries at the bottom of **`docs/PROGRESS.md`** and **`docs/05_ROADMAP.md`**.
  2. Finish the **M5 remainder** (beach crabs, shallow fish shadows, butterflies/dragonflies, flowers/reeds/shells/debris, ambient sound hooks + M5 acceptance checks), **OR** proceed into **M6 (The gritty look pass)** once the user provides any gritty reference stills.
- **First-time setup on a new PC:**
  ```powershell
  npm install
  npx playwright install chromium
  npm run check
  ```
  *(Note: `reference/` and `taste/**/source.*` are intentionally git-ignored and never committed; all measured hex tokens, CSS rules, and interactive visual proofs are preserved inside `docs/02_ART_DIRECTION.md`, `taste/dredge-world/index.html`, and `taste/dredge-ui/index.html`.)*

---

## Read in this order
1. **`docs/PROGRESS.md`** — **authoritative log** of every milestone completed and every architectural/design evolution since M0 (overrides earlier doc assumptions where noted)
2. **`docs/05_ROADMAP.md`** — revised 16-milestone roadmap (`M0`–`M16`) with acceptance criteria. Work strictly in order.
3. `docs/01_GAME_DESIGN.md` — core pillars, loop, lighthouses, spatial cargo
4. `docs/02_ART_DIRECTION.md` — **measured** palettes, time-of-day keyframes, terrain materials & UI tokens
5. **`taste/dredge-world/index.html` and `taste/dredge-ui/index.html`** — live verified taste canvases (`:root` variables, header rules, interactive UI CSS & canvas proofs). **Mandatory before visual or UI work.**
6. `docs/08_LOOK_RESEARCH.md` — shader recipes for flattened facet lighting, fog, water, post, beam
7. `docs/03_TECH_ARCHITECTURE.md` & `docs/04_WORLDGEN.md` & `docs/06_DATA_SCHEMAS.md` — baseline architecture & types (cross-check `PROGRESS.md` for M3–M5 evolutions such as `TriGrid`, island world scale, `FarTerrain`, cell water, and Rapier)
8. `docs/07_OPEN_QUESTIONS.md` — active defaults (use bold defaults; don't block)

## Locked decisions (don't change without asking the user)
- Vite + TypeScript strict + vanilla three.js (WebGL2). No React/R3F. DOM/CSS UI.
- Smooth terrain via **surface nets** on a 1 m density field, 32³ chunks, meshed in **web workers**, pure deterministic generator (`hash32` / seeded noise).
- **Faceted, vertex-coloured** look with the custom "Eden Lit" flattened lighting model (`src/render/edenLit.ts`); no `MeshStandardMaterial`, no terrain textures/normal maps. Point lights = colour × attenuation, no N·L.
- Building (M7) = **grid-snapped pieces (1 m cells, 0.5 m sub-grid)**, separate layer from terrain density.
- Fog colour always equals horizon sky colour; one shared fog chunk on every material.
- Dredge-style **spatial grid inventory** (M8).
- Never commit, copy or ship copyrighted assets, names, logos, fonts or reference screenshots (`reference/`, `taste/*/source.*`, `Claude outputs/`). Original code and procedural assets only.

## Working rules
- Finish a milestone's acceptance criteria before starting the next; log everything in `docs/PROGRESS.md`.
- `npm run check` (typecheck, lint, format:check, test) and `npm run build` must pass before committing or claiming done.
- **Determinism:** ESLint bans `Math.random` in `src/world/`, `src/workers/`, `src/meshing/`. Use `hash32`.
- All colours live in `src/data/palette.ts` / `src/data/timeOfDay.ts`; no stray hex literals in shaders or CSS.
- Dispose every geometry/material/texture/collider when chunks unload.
- Use `ship.cmd "message"` (or `git push`) to keep GitHub synced across PCs.

## Helpful skills (if installed on the host agent)
- `three-best-practices`, `threejs-procedural-geometry`, `threejs-procedural-fields`, `threejs-water-optics`, `threejs-lighting-and-gi`, `threejs-exposure-color-grading`, `threejs-bloom`, `threejs-shadow-systems`, `threejs-game-ui-designer`, `threejs-debug-profiler`, `threejs-visual-validation`, `site-check`, `extract-taste`.
