# 05 — Roadmap and Milestones

Build in this order. **Do not start a milestone until the previous one meets its acceptance
criteria.** Each milestone ends with: `npm run build` clean, `npm test` green, `npm run shots`
updated, `npm run playtest` passing, and a short entry in `docs/PROGRESS.md` (what was done,
screenshots, known issues).

The look pass (M2) comes early on purpose: if it doesn't look like Dredge by M2, fix that before
adding gameplay.

**Revised 2026-12-09 (user).** M0–M3 are as originally planned. Everything after M3 was re-planned
to add nature and wildlife, a grittier look, Rust-style survival, modular gun crafting, deeper
fishing and boating, weather with seasons and an off-road bike. See "Old → new numbering" at the
end; PROGRESS.md entries written before this date use the old numbers.

## Project-wide decisions (user, 2026-12-09)

- **Single-player.** The world stays seed-deterministic so co-op can be added after the last
  milestone without a rewrite. No server code is written until then.
- **Tone: uneasy and gritty.** After M2's look is signed off, the look moves toward Resident Evil
  unease inside the Dredge style: darker, dirtier, harsher contrast, more decay (see M6).
- **Scarce and loud guns.** Ammo is hard to make, shots are loud and draw creatures at night.
- **Death:** your gear drops in a corpse bag where you died; you respawn at your last lit
  lighthouse or bed and run back for it.
- **Original designs.** The bike, boats, guns, creatures and ships are our own designs; nothing
  from Dredge, Rust or Resident Evil assets, names or art.

---

### M0 — Scaffold and tooling — DONE
- Vite + TS strict + three, ESLint/Prettier, vitest, folder layout from 03 §2.
- Render loop, resize, typed event bus, input manager, settings.
- Debug: lil-gui, perf overlay, URL params, `npm run shots` (Playwright).
- **Accept:** blank scene with a test cube at 60 fps; shots script outputs a PNG; CI-style
  `npm run check` = typecheck + lint + test.

### M1 — Infinite smooth terrain — DONE
- `hash32`, seeded noise, climate fields, height splines, density/material (04 §1–3, no caves/props yet).
- Surface nets (unit-tested), worker pool, ChunkManager streaming + priorities + disposal.
- Flat-shaded vertex-coloured terrain material.
- Fly camera for testing.
- **Accept:** fly 5 km in a straight line with no hitches > 50 ms, no seams/cracks, memory stable
  (chunks dispose); the same seed gives an identical world; continents and seas both visible within
  ~3 km of spawn; determinism test passes.

### M2 — The Dredge look (vertical slice of visuals) — DONE (look signed off by the user)
- TimeOfDay gradient table driving sky, sun/moon, hemi, fog, exposure.
- Shared fog chunk (distance + height), sky dome, water shader (Gerstner, depth colour, shore
  foam), follow shadows, post stack (grade, vignette, grain, bloom).
- Placeholder ruined lighthouse (hand-placed) for shots 1, 2 and 4; volumetric beam.
- **Accept:** shots 1–5 (02 §4) side by side with `taste/` references: the user signs off on the look.
  Fog colour == horizon colour at all times of day. 60 fps check still pending on real hardware.

### M3 — Player and terraforming — DONE (user play-tested on a phone: runs smooth)
- Capsule controller (walk, sprint, jump, swim, step-up), first-person camera + F5 third person.
- Triangle-grid raycast interaction; dig/fill spherical brush with material pickup; edits + neighbour remesh.
- Save/load of edits + player (IndexedDB), autosave. Touch controls and `npm run phone`.
- **Accept:** dig a 10 m tunnel through a hill and fill a bay with sand; reload the page and it's all
  still there; no falling through terrain at chunk borders.

---

### M4 — Water: rivers, lakes, flowing water and physics — DONE (2026-12-09; not yet play-tested by the user)
Water first, so the land and plants are shaped around it once (user, 2026-12-09).
- **Rivers and lakes in the generator:** rivers carved from source to sea with a set flow direction
  and speed, lakes and ponds in basins at their own height, all deterministic from the seed.
  Main rivers are deep and gentle enough for boats end to end (a fully navigable network);
  mountain streams are not.
- **Cell water (user choice):** water is tracked per cubic metre in 3D, so it pours into holes and
  channels you dig, floods tunnels and caves, and can be dammed. Simulated on the main thread
  under a time budget (see PROGRESS.md for why not a worker), only where water is disturbed; untouched sea, lakes and rivers cost nothing. Changed water saves like
  terrain edits. Smoothed when meshed so it matches the faceted style.
- **Currents and floating:** rivers push the player, boats and floating items; things bob and tilt
  on waves.
- **Rapier physics (new dependency, user approved):** rigid bodies for falling trees, logs, crates
  and later boats and the bike. The player keeps the M3 controller. Falling leaves are particles.
- **Perf:** water simulation has a hard time budget per frame and a lower update rate on Low.
- **Accept:** follow a river from its source lake to the sea by swimming; dig a channel from a lake
  and watch a pit fill; dam a stream; flood a tunnel; a log dropped in a river floats downstream;
  all of it survives a reload; the same seed gives the same rivers (test); frame rate holds on a
  phone while water is moving.

### M5 — Nature and ambient life (done 2026-12-09; sound hooks move to M16)
Turns the bare land into a place. Data only for gathering: chopping and harvesting arrive in M8.
- **New biomes (user):** ancient forest (huge old trees, dark canopy), desert and dunes, pine
  highlands, dead or blighted land; plus the existing coast, grassland, moor, marsh, mountains, snow.
  Very diverse: dense ancient forest in places, open country, lakes and ponds elsewhere.
- **Thick grass fields (user)** on turf, thinned on Medium and off on Low.
- **Flora:** trees by biome (e.g. windswept pine, gnarled oak, dead trees in marsh and corrupted
  ground, driftwood and kelp on shore), bushes, rocks and boulders, grass tufts, flowers, reeds,
  shells and washed-up debris. Flat-shaded, faceted, vertex-coloured, same Eden Lit shader.
- **Placement:** deterministic from the seed per chunk column (worker side, `hash32` only), by
  biome, slope, height, moisture and distance from water; never on steep ground or inside digs;
  player edits remove props they bury; props are instanced (one draw call per type per chunk).
- **Wind** sway in the vertex shader (cheap); stronger toward the coast.
- **Ambient life (cosmetic, no gameplay yet):** gulls and shore birds, crabs on beaches, crows in
  inland trees, fish shadows near the shore, a few real butterflies and dragonflies.
- **Fake bugs (user):** flat sprites in a cloud that drifts with the player (midges, flies, moths
  at lamps, fireflies), picked by biome, time and nearness to water. Falling leaves the same way. Simple state machines, hard cap on active animals,
  all deterministic spawn rules, no per-frame allocation. Hooks for sound added in M16.
- **Perf:** prop budget per quality level (Low draws fewer and shorter grass); phones stay playable.
- **Accept:** shots 1–5 updated, land no longer bare, 5 distinct biomes read apart at a glance;
  prop placement is byte-identical for the same seed (test); fly test shows no hitch > 50 ms with
  props on; Low quality on a phone stays smooth.

### M6 — The gritty look pass (built 2026-12-09, awaiting user sign-off)
Moves the look from the signed-off M2 toward "uneasy". The user supplies Resident Evil-style
reference stills (stored under `reference/`, never committed); the user signs off before more
content is built in it.
- Tune, not rebuild: lower key-light level and saturation, deeper blacks, stronger vignette and
  grain, harsher contrast and a cooler/sicklier colour grade, shorter fog at dusk and night.
- **Decay and dirt:** grime and stain tints on rock and wood, moss and rot on old structures,
  leaning and broken props, crooked fences and signs of struggle (kept non-graphic).
- **Light as relief:** pools of warm light against oppressive dark; flicker on lamps; tighter
  shadows; interior spaces (tunnels, huts) darker than outside.
- All new values are sliders in the Look folder and `timeOfDay.ts`, so the user can retune.
- **Accept:** the five signature shots re-shot and compared side by side with the references; the
  user signs off ("feels uneasy to play"); still within the perf budget.

### M7 — Building (built 2026-12-09; user to try it)
As built (user answers 2026-12-09): one 1 m grid; log posts and beams make a frame, panels fill it
(walls, window walls, doorways with opening doors, half walls, fences, floors, triangles, stone
foundations whose legs reach down 3 m, stairs, roofs at three pitches) and 1 m blocks do detail.
Rust-style stability with the terrain counting as support. Build wheel, ghost, hammer. Free until
M8 adds costs and tiers. New wood is pale and weathers grey over 40 minutes of play.
Original plan, kept for reference:
- Shape library, placement ghost (green/red), rotation, 0.5 m snapping, piece removal, block-layer
  meshing worker, piece collision, save/load.
- Rust-style tiers are added in M8 (twig → wood → stone → metal) once materials exist.
- **Accept:** build a 2-storey stone hut with stairs, roof wedges, window and door, walk inside; 1 draw
  call per chunk for pieces; survives reload.

### M8 — Items, spatial inventory, crafting, gathering and survival needs (checkpoints 1 and 2 of 3 built 2026-12-09)
Checkpoints (user): 1 items, pack, gathering (built); 2 crafting, tool tiers, building costs and
upgrades (built); 3 hunger, thirst, cold, bleeding, death and the corpse bag.
Checkpoint 3 also brings breath and drowning, and makes being underwater look and sound like it
(user, 2026-12-10: "you cant really tell that youre underwater"): a murky, tinted fog that closes in
with depth, the surface seen from below, light rays near the top, muffled sound, bubbles, and a
breath meter that only shows while submerged.

**Feel pass (user, 2026-12-10; done before checkpoint 3; parts A and B of three built):** A themes, icons and the phone pack (built); B hands, tools and their actions, plus a first settings menu (built); C title screen, real pause, sound and the phone HUD. two switchable UI themes, "Ledger and
typewriter" and "Restraint" (mockups and research in `docs/ui-mockups/`), with a UI style setting;
item icons rendered from the 3D models; first-person 3D hands and tools with comic ink outlines;
real tool actions (one shovel scoop per swing, scoop and speed growing with the shovel; axe chops and
the tree tips over; pick cracks rock; hammer swings when building); title screen over the live world
at dusk; pause menu; CC0 sounds plus synthesised UI clicks; touch sizes per the research.
**Phone UI (user, 2026-12-10): a separate design, not the PC UI shrunk.** Same two themes, but laid
out from scratch for touch and landscape phones, after studying mobile 3D game UI (thumb zones,
safe areas, contextual buttons, layout editing). Its own HUD layout, a pack and crafting screen made
for fingers (full-screen, big cells, tap or drag), a build wheel you slide a thumb across, buttons
that only appear when they apply (Use near something usable, Dive only in water, Turn only when
building), and a movable/resizable button layout. Tested on a phone-sized screen with real touch
events at each checkpoint.
- Item registry (shape, stack, tags), spatial grid inventory (place/rotate/drag/split, auto-fit),
  hotbar, item drops, chopping trees and breaking props, ore, chests.
- **Recipes** with discovery, stations (workbench tiers 1–3, furnace), **blueprint research**
  (learn recipes by finding or researching items), building tiers (twig, wood, stone, metal).
- **Survival needs:** hunger, thirst, body temperature, bleeding and bandages, health HUD.
- **Death and corpse bag:** gear drops where you died; respawn at your last bed (lit lighthouses
  join in M11); bags last until looted or a long timer.
- **Accept:** from spawn with nothing: driftwood tools → stone tools → workbench → furnace → copper
  bar, all by play; die, respawn and recover the bag; inventory unit tests cover packing/rotation.

### M9 — Boats and sailing
- Boat slip piece, boat crafting tiers (raft, skiff, then larger), boarding, arcade handling,
  buoyancy, boat camera, boat cargo grid, hull HP + shallow/rock collision, docks, boat persistence.
- **Modular boats:** swap hull, sails, oars, engine, storage and lantern; each changes speed,
  handling, cargo and noise; damage and repair.
- **Stranded ships:** abandoned ships found at sea and on shores, placed deterministically; rarity
  tiers scale how powerful the ship is and how good its loot is; scenes with signs of struggle
  (bodies, scattered gear, notes) and, on rarer ones, remnants of the supernatural (wrong
  lanterns, damp footprints, writing that should not be there). You can repair and claim them.
- **Accept:** build a raft, sail 1 km along the coast and to an island, dock, walk off, reload, and the
  boat is where you left it; find and loot a stranded ship of each of 3 rarities; upgrade a boat.

### M10 — Fishing
Fishing is a first-person dive into the water, not a timing bar.
- **Cast and become the hook:** when you release the cast, the camera moves to the hook and your
  character is hidden (cheap to draw); you swim the lure through the water, steering, sinking,
  twitching to attract. Underwater view is simplified (short fog, few props) to keep frames high.
- **Catching:** fish have senses and moods; you lure one, let it nibble, set the hook, fight it.
  A catch takes about 25 seconds for common fish up to about 2 minutes for rare ones; failure
  (line snaps, fish loses interest, scared off) is possible but never frustrating.
- **Gear:** rod tiers, lines, bait, lures; nets and crab pots as passive fishing.
- Fishing-spot generation, species tables (biome × depth × time × weather later), at least 12 species
  across 4 biomes, fish as shaped cargo, cooking at the smoker, rendering oil.
- **Accept:** ≥ 12 species across ≥ 4 biomes; catching works from shore and from a boat; a common
  fish takes ~25 s and a rare one up to ~2 min in the test; fish fill the cargo grid by shape;
  frame rate in hook view is no worse than walking.

### M11 — Night, panic, creatures and lighthouses
- Panic meter + effects (post distortion, whispers, hallucinations), light registry, point-light
  pool, Fog Walker / Something Below / False Light.
- Structure placement (04 §5) for ruined lighthouses + docks; lighthouse restoration, fuel, beam,
  fog holes, fast travel, respawn; player-built lighthouse validation.
- Supernatural traces from M9 wrecks hook into the same panic system.
- **Accept:** surviving a night is tense without light and safe inside a lit radius; restore a found
  lighthouse and then build your own on another headland; fast travel between them.

### M12 — Guns, hunting, predators and hostile humans
Scarce, loud, dangerous. Guns are the strongest answer to threats, never the only one.
- **Modular gun crafting:** pistols and rifles are assembled from separately crafted parts
  (receiver, barrel, stock, sights, magazine, attachments). Each part has tiers and changes
  damage, range, recoil, spread, reload speed, jam rate and noise. Ammo is crafted in stages from
  scarce materials; calibres differ. Guns have condition, wear and repair.
- **Shooting:** hitscan with bullet drop for rifles, recoil and sway, aim-down-sights, reloading,
  hit effects, suppressed-by-design noise model (a shot is heard by creatures out to a distance).
- **Hunting:** huntable prey (deer, rabbits, boar) flee from noise and scent, drop meat, hide and
  bone; **predators** (wolves, bears) hunt in packs and in their own territory.
- **Hostile humans:** scavenger and raider groups camp at wrecks and outposts, patrol, use cover,
  call for each other; loot tables scale with danger.
- **Accept:** craft a pistol and a rifle from parts and see their stats differ; hunt a deer for
  meat and hide; survive a wolf pack and clear a scavenger camp; shots at night draw creatures;
  ammo scarcity feels right across a 30-minute test.

### M13 — Homestead: farming, cooking, pests and tameable animals
- **Farming and planting:** crops and saplings by biome and (after M14) season, watering, growth
  stages, harvest, seed saving, trees you plant and fell.
- **Cooking:** campfire, stove, preservation and spoilage; food buffs and risks.
- **Pests and thieves:** raccoons, mice, crows and others by biome and weather steal or spoil
  left-out food and unprotected crops; traps, scarecrows, lockable containers, guard animals.
- **Tameable animals:** befriend or feed some animals; companions and livestock (eggs, wool, meat).
- **Accept:** grow and harvest a crop; a night raccoon steals unprotected food and is stopped by a
  lock; tame an animal and keep it across a reload.

### M14 — Weather and seasons
Full simulation: weather patterns plus a calendar of seasons.
- **Weather:** rain, thunderstorms, wind, heavy fog, snow in cold biomes; affects visibility,
  sea waves, boat handling, temperature, fire, sound and creature behaviour.
- **Seasons:** four seasons over a longer cycle; change daylight length, temperature, snow and ice,
  crop growth, animal behaviour and migration, fish and gull populations, tree colour.
- Weather is deterministic from the seed and the world clock, so saves need only the clock.
- **Accept:** a full year can be played in accelerated test time; a storm makes boating dangerous and
  extinguishes open fires; crops die in winter without shelter; the five signature shots exist
  for each season; no frame-rate loss from weather beyond its budget.

### M15 — The off-road bicycle (and the vehicle foundation)
- An original, odd-looking off-road bicycle (not a regular road bike): fat tyres, sturdy frame,
  built from crafted parts; speed and effort depend on slope, ground and load.
- Frame, tyres, brakes, rack, lantern and cargo are upgrades; stamina cost; noise; repairs.
- Built on a small vehicle layer (rider, wheels on terrain, collision) that carts and motor vehicles
  can reuse later.
- **Accept:** craft and ride the bike across hills, sand and a shallow ford; carry cargo; park it
  and find it after a reload.

### M16 — Content, audio, polish, performance
- Remaining biomes/props/structures (wrecks, stones, sea caves), corruption overlay, horizon ring
  (distant silhouettes), map screen with fog-of-war, audio (ambience by time/biome/season/weather,
  SFX, panic layers, gunshot and creature hearing), title screen, settings, save slots, perf pass
  vs budgets (03 §7).
- **Accept:** 30-minute playtest from a fresh seed with no blockers; all budgets met.

---

## Later (post-MVP backlog)
Co-op multiplayer (authoritative server; the world is already deterministic), traders/NPC keepers,
quests and lore, carts and motor vehicles on the M15 layer,
mobile polish beyond the test controls.

## Old → new numbering
| Original | Now |
|-----|-----|
| M0–M3 | M0–M3 (unchanged) |
| — | M4 Water: rivers, lakes, cell water, Rapier (new) |
| — | M5 Nature and ambient life (new) |
| — | M6 The gritty look pass (new) |
| M4 Building | M7 Building |
| M5 Items, inventory, crafting | M8 (adds survival needs, tiers, research, death) |
| M6 Boats | M9 Boats (adds modular boats, stranded ships) |
| M7 Fishing | M10 Fishing (new hook-view system) |
| M8 Night, panic, creatures, lighthouses | M11 |
| — | M12 Guns, hunting, predators, hostile humans (new) |
| — | M13 Homestead (new) |
| — | M14 Weather and seasons (new; was a backlog item) |
| — | M15 Off-road bicycle (new) |
| M9 Content, audio, polish | M16 |
