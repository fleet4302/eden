# 00 — HANDOFF to the build agent

You are building **EDEN** (codename): an infinite procedurally generated survival/building/crafting
game in three.js. Minecraft's freedom on smooth, diggable terrain, with the visual look and night
dread of Dredge. Continents and seas; boats, fishing and **lighthouses** are central.
The planning agent wrote these docs; the user approves direction. You write the code.

## Read in this order
1. `01_GAME_DESIGN.md` what we're making and why (pillars, loop, systems)
2. `02_ART_DIRECTION.md` **measured** palettes, time-of-day keyframes, terrain materials & UI tokens
3. **`taste/dredge-world/index.html` and `taste/dredge-ui/index.html`** — live verified taste canvases (`:root` variables, header rules, interactive UI CSS & shaders/canvas proofs). **Mandatory before M2 and M5.**
4. `08_LOOK_RESEARCH.md` how Dredge's look works + shader recipes (**required before M2**)
5. `03_TECH_ARCHITECTURE.md` stack, folders, chunk pipeline, rendering, budgets
6. `04_WORLDGEN.md` noise layers, density, biomes, structures
7. `05_ROADMAP.md` **milestones with acceptance criteria. Work strictly in order.**
8. `06_DATA_SCHEMAS.md` types to start from
9. `07_OPEN_QUESTIONS.md` active defaults (use the bold defaults immediately; don't block)

## Locked decisions (don't change without asking the user)
- Vite + TypeScript strict + vanilla three.js (WebGL2). No React/R3F. DOM/CSS UI.
- Smooth terrain via **surface nets** on a 1 m density field, 32³ chunks, generated in **web workers**,
  pure deterministic `density(seed,x,y,z)` (padded sampling → no seam stitching).
- **Faceted, vertex-coloured** look with the custom "Eden Lit" flattened lighting model (08 R1);
  no `MeshStandardMaterial`, no terrain textures/normal maps. Point lights = colour × attenuation, no N·L.
- Building = **grid-snapped pieces (1 m cells, 0.5 m sub-grid)**, separate layer from terrain density.
- Fog colour always equals horizon sky colour; one shared fog chunk on every material.
- Dredge-style **spatial grid inventory**. Recipe-list crafting with discovery.
- Single-player MVP includes boats and fishing. Full night horror (panic, creatures, light = safety).

## Working rules
- Finish a milestone's acceptance criteria before starting the next. After each milestone:
  update `docs/PROGRESS.md` (done / screenshots / known issues / next) and stop for user review at
  **M2 (look sign-off)** and **M5**.
- `npm run check` (typecheck, lint, test) must pass before you say anything is done.
- **Determinism:** no `Math.random` in `world/`, `workers/`, `meshing/`. Use `hash32`.
- All colours come from `src/data/palette.ts` / `timeOfDay.ts`; no hex literals scattered in shaders.
- Main thread never runs noise or meshing. Transfer ArrayBuffers; never structured-clone big arrays.
- Dispose every geometry/material/texture/BVH you stop using; the perf overlay must show stable memory.
- Never use Dredge's assets, names, logos, fonts, text or UI art. Original content only.
- Visual changes: run `npm run shots` and compare with `taste/` references before claiming done.
- If a doc is wrong or underspecified, make the smallest sensible choice, note it in
  `docs/PROGRESS.md` under "Decisions made", and keep going.

## Helpful installed skills (read their SKILL.md when relevant)
- `three-best-practices`: perf and three.js correctness
- `threejs-procedural-geometry`: build pieces, boats, lighthouse, props
- `threejs-procedural-fields`: noise/climate fields (M1, M9)
- `threejs-water-optics`: stylised water shader (M2)
- `threejs-lighting-and-gi`, `threejs-exposure-color-grading`, `threejs-bloom`: the look (M2)
- `threejs-shadow-systems`: follow-shadow for a streaming world
- `threejs-game-ui-designer`: HUD, inventory grid, fishing minigame UI
- `threejs-debug-profiler`, `threejs-visual-validation`, `site-check`: perf and visual QA
- `extract-taste` ("Building with a taste" section): how to consume `taste/`

## First task
Start **M0** in the repo root (`eden/`): scaffold, tooling, debug, shots script. Then M1.
