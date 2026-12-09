# 01 — Game Design Document (codename: EDEN)

> Infinite, procedurally generated survival-building game. Minecraft's dig/build/craft freedom,
> Dredge's look, mood and night-time dread. Big continents, dangerous seas; sailing matters;
> **lighthouses are the heart of the game**.

## 1. Pillars (every feature must serve at least one)

1. **Light the coast.** Darkness and fog are the enemy; every lighthouse you restore or build
   permanently pushes the fog back and makes the world yours.
2. **Shape the land.** Smooth, diggable terrain plus grid-snapped building. You can carve a harbour
   out of a cliff and build a stone lighthouse on top.
3. **The sea is the road and the risk.** Continents are huge, but the fastest and richest routes are
   by boat, and the sea at night is where the horror lives.
4. **Cozy by day, dread by night.** Day: calm, warm, productive. Night: fog closes in, panic rises,
   things move in the water.

## 2. Core loop

```
Day:   explore → gather (dig, chop, fish) → haul back (limited spatial cargo) → craft → build/upgrade
Dusk:  race home / to a lit lighthouse
Night: stay in the light (safe, craft, cook, sort cargo)  OR  risk it (rare aberrant fish, wrecks, relics)
Meta:  restore/build lighthouses → fog recedes, fast travel, respawn points → reach farther coasts
```

## 3. Player

| Stat | Behaviour |
| --- | --- |
| Health | Damage from falls, creatures, drowning. Regenerates when fed and resting near light. |
| Panic | Rises in darkness, fog, away from light, and while awake long past dusk. Falls in light/by day/sleeping. Effects at thresholds: whispers → screen distortion → hallucinated rocks/creatures → real creature spawns targeting you. (Directly Dredge-inspired.) |
| Hunger | Slow drain; eat cooked fish, crops, rations. Keep it simple: no thirst. |
| Stamina | Sprint, swim, climb. |

**Camera (decision pending, see 07_OPEN_QUESTIONS):** recommended first person on foot (Minecraft
building precision) with an F5 third-person toggle; **boat uses a high Dredge-style chase cam**.

## 4. World

- Infinite in X/Z, vertical range about -64 m to +192 m. Sea level = 0.
- **Continents** (huge, thousands of metres) separated by **seas** with island chains, reefs and trenches.
- Smooth terrain (surface nets), faceted flat-shaded low-poly look.
- Biomes (first pass): Shingle Coast, Kelp Shallows, Pine Highlands, Peat Moor, Salt Marsh,
  Basalt Cliffs, Open Sea, Deep Trench, plus a "Wrong Place" corruption overlay that gets stronger
  farther from spawn (see 04_WORLDGEN).
- Points of interest: **ruined lighthouses**, abandoned docks/villages, shipwrecks, standing stones,
  sea caves, fishing grounds (bubbling water), drifting debris.

## 5. Lighthouses (signature system)

| State | What it does |
| --- | --- |
| **Ruined** (found) | Dark, partly collapsed tower generated as a structure. Loot inside. |
| **Restored** | Repair with materials + fuel (oil from fish, later a lens). Becomes a **base**: respawn point, fast travel node, shared storage chest, night safe radius (~64 m), fog pushed back (~256 m), map reveal. |
| **Built** | Player builds a tower from any building pieces, then places a crafted **Lighthouse Lantern** core at least 12 m above ground. Validation: core plus enough enclosed height. Same benefits as a restored one. |

- Lighthouses need **fuel** (oil). When fuel runs out they dim (safe radius shrinks), which gives the
  player a reason to keep fishing and keep coming back.
- Rotating beam: a visible volumetric cone sweeping the fog. This is the key image of the game.

## 6. Building and terraforming

- **Terraform:** shovel/pick digs or fills a spherical brush on the density field (smooth). Material
  is kept per voxel (dig sand and you get sand).
- **Build pieces:** grid-snapped on a **0.5 m sub-grid inside 1 m cells**. Shapes: block, slab, stair,
  wedge (roof), pillar, thin wall, floor plank, window frame, door, fence, ladder.
  Materials: driftwood, plank, cobble, cut stone, brick, thatch, slate, iron.
  Pieces snap to each other and sit on terrain (placement ghost turns red if it isn't supported;
  no structural-integrity sim in MVP).
- Functional pieces: workbench, furnace, smoker, chest, bed, lantern, torch, dock post, boat slip,
  lighthouse lantern.

## 7. Items, inventory and crafting

- **Spatial grid inventory (Dredge cargo style).** Every item has a shape (1×1, 1×2, L, 2×2 …) and
  can rotate. Player pack starts at 5×4; boat hold starts at 6×5; chests are 8×6. This makes hauling
  a real decision.
- Stackables (ore, planks) stack inside their cell up to a limit; fish never stack (each catch has a shape).
- **Crafting:** recipe list, not a pattern grid. Recipes unlock when you first pick up an ingredient
  ("discovery"). Stations gate tiers: hand → workbench → furnace → shipwright → lens-grinder.
- Tool tiers: driftwood → stone → copper → iron → "black iron" (from the corrupted far reaches).

## 8. Sailing

- Boats are built at a **Boat Slip** you place at the shore. Hull tiers: raft → skiff → trawler → steamer.
- Arcade handling (Dredge style). Waves are visual only; buoyancy is a cheap 4-point sample of the
  same wave function used by the water shader.
- Boat has: cargo grid, lantern (toggle; also attracts creatures), hull HP (rocks and creatures),
  engine/sail upgrade slots, fishing equipment slots.
- Hop on and off at docks or any shore. The boat persists where you left it.

## 9. Fishing

- Fishing spots are bubbling patches (deterministic by seed and biome, respawning).
- Minigame: Dredge-style timing ring (tap when the needle hits the green arc; equipment changes
  arc size and speed). Different equipment for shallow, coastal, deep and abyssal fish.
- Fish species depend on biome × depth × time of day. **Aberrant variants** at night/high panic: worth
  more, sometimes cursed.
- Uses: food (cook), oil (render at smoker → lighthouse fuel), trade (later), bait.

## 10. Night and horror

- The day/night cycle is 24 minutes (16 day, 8 night; tunable).
- At night fog density rises, palette shifts to blue-black, and only lights see far.
- **Creatures (MVP set):**
  - *Fog Walker* (land): tall silhouette; approaches when you're out of light and panic is high;
    flees light.
  - *Something Below* (sea): a long shape under the boat; rams the hull if your lantern is on in deep water.
  - *False Light* (sea/coast): fake lighthouse glow that lures you onto rocks.
- **Light = safety.** A light registry (lanterns, torches, lighthouses, campfires) defines safe zones;
  creatures can't enter radius × intensity.

## 11. Progression (soft, emergent)

Driftwood tools → stone shelter + workbench → first boat (raft) → first ruined lighthouse restored →
copper/iron → trawler → cross to a second continent → deep trench fishing → black iron → own
lighthouse network across the sea.

## 12. Out of scope for MVP

Multiplayer, NPC traders, quests/story, redstone-style logic, structural physics, weather storms
(fog banks are in scope), mobile/touch.

## 13. Name ideas (EDEN is a codename)

| Name | Why |
| --- | --- |
| **Lanternfall** | Lighthouses plus night, and sounds like a game |
| **Brackwater** | Salt-meets-fresh, murky, coastal |
| **Gloamreach** | Twilight ("gloaming") plus far coasts |
| **Last Light** | The core fantasy, but very common |
| **Saltmarrow** | Grim, folk-horror tone |
| **Keeper** | You are a lighthouse keeper of an infinite coast |
