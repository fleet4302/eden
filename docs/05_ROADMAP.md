# 05 — Roadmap and Milestones

Build in this order. **Do not start a milestone until the previous one meets its acceptance
criteria.** Each milestone ends with: `npm run build` clean, `npm test` green, `npm run shots`
updated, and a short entry in `docs/PROGRESS.md` (what was done, screenshots, known issues).

The look pass (M2) comes early on purpose: if it doesn't look like Dredge by M2, fix that before
adding gameplay.

---

### M0 — Scaffold and tooling
- Vite + TS strict + three, ESLint/Prettier, vitest, folder layout from 03 §2.
- Render loop, resize, typed event bus, input manager, settings.
- Debug: lil-gui, perf overlay, URL params, `npm run shots` (Playwright).
- **Accept:** blank scene with a test cube at 60 fps; shots script outputs a PNG; CI-style
  `npm run check` = typecheck + lint + test.

### M1 — Infinite smooth terrain
- `hash32`, seeded noise, climate fields, height splines, density/material (04 §1–3, no caves/props yet).
- Surface nets (unit-tested), worker pool, ChunkManager streaming + priorities + disposal.
- Flat-shaded vertex-coloured terrain material.
- Fly camera for testing.
- **Accept:** fly 5 km in a straight line with no hitches > 50 ms, no seams/cracks, memory stable
  (chunks dispose); the same seed gives an identical world; continents and seas both visible within
  ~3 km of spawn; determinism test passes.

### M2 — The Dredge look (vertical slice of visuals)
- TimeOfDay gradient table driving sky, sun/moon, hemi, fog, exposure.
- Shared fog chunk (distance + height), sky dome, water shader (Gerstner, depth colour, shore
  foam), follow shadows, post stack (grade, vignette, grain, bloom).
- Placeholder ruined lighthouse (hand-placed) for shots 1, 2 and 4; volumetric beam.
- **Accept:** shots 1–5 (02 §4) side by side with `taste/` references: the user signs off on the look.
  Fog colour == horizon colour at all times of day. Still 60 fps.

### M3 — Player and terraforming
- Capsule controller (walk, sprint, jump, swim, step-up), first-person camera + F5 third person.
- BVH raycast interaction; dig/fill spherical brush with material pickup; edits + neighbour remesh.
- Save/load of edits + player (IndexedDB), autosave.
- **Accept:** dig a 10 m tunnel through a hill and fill a bay with sand; reload the page and it's all
  still there; no falling through terrain at chunk borders.

### M4 — Building
- Shape library, placement ghost (green/red), rotation, 0.5 m snapping, piece removal, block-layer
  meshing worker, piece collision, save/load.
- **Accept:** build a 2-storey stone hut with stairs, roof wedges, window and door, walk inside; 1 draw
  call per chunk for pieces; survives reload.

### M5 — Items, spatial inventory, crafting, gathering
- Item registry (shape, stack, tags), spatial grid inventory (place/rotate/drag/split, auto-fit),
  hotbar, item drops, chopping trees/props, ore, recipes with discovery, stations (workbench, furnace),
  chests. Hunger/health HUD.
- **Accept:** from spawn with nothing: driftwood tools → stone tools → workbench → furnace → copper
  bar, all by play. Inventory unit tests cover packing/rotation.

### M6 — Boats and sailing
- Boat slip piece, boat crafting tiers (raft, skiff), boarding, arcade handling, buoyancy, boat
  camera, boat cargo grid, hull HP + shallow/rock collision, docks, boat persistence.
- **Accept:** build a raft, sail 1 km along the coast and to an island, dock, walk off, reload, and the
  boat is where you left it.

### M7 — Fishing
- Fishing-spot generation, equipment, timing-ring minigame, species tables (biome × depth × time),
  fish as shaped cargo, cooking at the smoker, rendering oil.
- **Accept:** ≥ 12 species across ≥ 4 biomes; catching works from shore and boat; fish fill the cargo
  grid by shape.

### M8 — Night, panic, creatures, lighthouses
- Panic meter + effects (post distortion, whispers, hallucinations), light registry, point-light
  pool, Fog Walker / Something Below / False Light.
- Structure placement (04 §5) for ruined lighthouses + docks; lighthouse restoration, fuel, beam,
  fog holes, fast travel, respawn; player-built lighthouse validation.
- **Accept:** surviving a night is tense without light and safe inside a lit radius; restore a found
  lighthouse and then build your own on another headland; fast travel between them.

### M9 — Content, audio, polish, performance
- Remaining biomes/props/structures (wrecks, stones, sea caves), corruption overlay, horizon ring
  (distant silhouettes), map screen with fog-of-war, audio (ambience by time/biome, SFX, panic
  layers), title screen, settings, save slots, perf pass vs budgets (03 §7).
- **Accept:** 30-minute playtest from a fresh seed with no blockers; all budgets met.

---

## Later (post-MVP backlog)
Traders/NPC keepers, quests and lore, weather storms, rivers/lakes, water-filled caves, multiplayer
(authoritative server; the world design is already deterministic), mobile controls.
