# LANTERNFALL: where things stand (2026-12-13)

Every milestone on the roadmap now has a **first cut**: something playable and tested, with a
deliberately narrow scope. Nothing here has been played by a person yet. `docs/PROGRESS.md` has
the detail, checkpoint by checkpoint; `docs/HOW_TO_PLAY.md` has the controls.

| Milestone | First cut has | Left out on purpose |
|---|---|---|
| M8 Survival | food, water, warmth, breath, wounds, falls, death, corpse bag, day count, underwater murk | spoilage, beds to wake at, light rays and bubbles |
| Feel pass C | use prompts and outlines, real pause, title screen with three worlds, sound | movable phone buttons, torn Ledger paper edges, music |
| M9 Boats | raft and skiff: launch, board, row, steer, ground, save | docks, cargo, sails, swappable parts, stranded ships, walking on deck |
| M10 Fishing | rod, hook view, 13 species, strike and fight, cooking | bait, lures, rod tiers, nets, pots, smoker |
| M11 Night | watchers, hunters by sound, the thing below, dread, torch, lantern | lighthouses, fast travel, False Light, whispers |
| M12 Animals and guns | rabbit, deer, wolf; pistol and rifle from parts; rounds | boar, bears, humans, sights, reloads, jams, bullet drop |
| M13 Homestead | campfire, two crops, taming a rabbit | stove, pests, chests, watering |
| M14 Weather | clear, overcast, rain, fog, storm, lightning; four seasons; snow in winter | waves, ice, tree colour, daylight length |
| M15 Bicycle | build from parts, stand, ride, save | upgrades, cargo, repairs, picking it back up |
| M16 Polish | How to play panel, first-day hints | map, horizon ring, performance pass |
| Look pass: coast | sea stacks, arches and caves, tide-dark rock and sand, solid wrecks and jetties, a rare ship aground with a hold, flotsam, tide pools with swimming fish, kelp, pebbles, dune grass, shore gulls, rollers and spray, cold light and sea mist | walkable rigging, nets for pool fish, seals, storm surf |
| Look pass: forests | green forest and ancient forest as two biomes; ravines, crags, hollows with pools, glades, cart tracks; 16 new things and 4 ground covers; camps, hides, snares; standing stones to study; ground birds, squirrels, moths; shade under trees | the other biomes (moor, desert, highland, alpine); bigger animals; real water in pools; paths that lead somewhere |
| Caves | rare small cave systems in steep faces in any biome; black inside; painted wall read by torchlight to learn recipes; hearth, cache, bones, hands on the walls; signs outside the mouth | anything living in them, a guarded prize, tracks leading to them, painted sea caves |
| Look pass: marsh and blight | marsh as real wet country (pools, channels, sinkholes, mud, causeways) with reeds, willows, boardwalks, stilt huts, punts, eel traps, marker poles, offerings, herons, frogs, wisps, leeches, its own light and still dark water; blight with depth, pale growth, tendrils, ruined farms, carts, carcasses, a glowing heart, pale resin, pale animals that do not run, dread, slow harm without a flame, its own sky | anything made from pale resin, village layout (roads, wells), guardians, marsh boats you can use, alder as its own tree |
| Animal pass | 30 kinds of animal with tempers, herds and young, hours, tracks; carcasses and butchering, trophies and rugs, traps, venom; taming, livestock, riding, a dog; cave guardians; ravens, ducks, owls, seals, otters, beavers, hives, bats, whale, shark | chests against pests, saddlebags, path-finding, a play-test for guardians |
| Character creation | a screen on every new world (body, face, hair, beard, skin, build, marks, clothes, past, name), saved looks, a body in third person and as your shadow, matching hands, a mirror, unlockable clothes, the Drifter's map | reflections in water, swim and crouch animations, clothes as items, stripping bodies |

## What nobody has checked

- **How anything sounds.** The test machine has no speakers.
- **How anything feels in motion.** The test machine draws about one frame a second.
- **Balance.** Drain rates, night danger, fish fights, gun damage and crop times are first guesses.
- **Frame rate** on a real PC or phone with all of this running.

## Known rough edges, worst first

1. Guns and the bicycle sit awkwardly in view; hands show through some holds.
2. Creatures and animals walk through trees, rocks and walls (no path-finding).
3. Boats do not block you when you are off them; a bicycle cannot be picked back up.
4. Torches never burn out; campfires never need fuel.
5. Hide has few uses; copper is asked for by many recipes and may be too scarce or too common.
6. A player teleported into deep water before it loads can end up walking on the bed (tests only).
7. Coast, forest, marsh and blight sounds (gulls, crows, birdsong, frogs, the heart's hum) are made in code and unheard by anyone yet.
8. Animals of the new kinds have been seen standing and in a few scripted meetings only; nobody has hunted, herded or ridden them for real. Animal voices are made in code and unheard.
9. The player's body has no swim, jump or crouch animation; beards and scars are simple blocks.
10. Forest pools are flat discs you drink from, not water you can wade in; the hunting hide is walked through.
9. Marsh water's dark still look is chosen by where the camera stands, so the sea seen from inside a marsh goes dark too.
10. Pale resin has no use yet; blight balance (dread speed, harm rate, light reach) is a first guess.

**Old worlds are retired** (2026-12-11): the land was reshaped for the coast pass, so worlds begun before it show as empty slots on the title screen and start fresh.

## Test commands

`npm run check` (types, lint, format, 339 unit tests), `npm run build`, and the play tests:
`playtest`, `buildtest`, `itemtest`, `crafttest`, `dragtest`, `uishots`, `handshots`, `usetest`,
`titletest`, `soundtest`, `survivetest`, `boattest`, `fishtest`, `nighttest`, `hunttest`,
`hometest`, `weathertest`, `biketest`, `helpshot`, `coasttest`, `foresttest`, `cavetest`,
`marshtest`, `blighttest`. Set `EDEN_CHROME` to a Chrome path.
