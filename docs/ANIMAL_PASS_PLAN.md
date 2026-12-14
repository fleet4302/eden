# Animal pass: plan (written 2026-12-13, before building)

The decisions below are the user's answers to five rounds of questions. The model sources were checked on 2026-12-13.
Build all of it, then show shots ("All of it, then show me"). Ask before any big decision the plan does not cover.

## What the user chose

- **New ground animals:** boar, bear, fox, badger, hare, mountain goat, elk, a big cat (lynx in highlands, lion at desert edges). Rabbit, deer and wolf stay.
- **Bears and boar:** leave you alone unless crowded. They warn first (huff, stamp, bluff charge) and attack if you keep coming or hurt them.
- **Behaviour:** tracks and signs you can follow (prints, droppings, rubbed bark); herds and families with young, and mothers defend their young; day and night routines with dens (bears den, deer bed down in cover). Smell and wind were not chosen, so leave them out.
- **Wrongness outside the blight:** rare, noticed only if you look (a deer that never blinks, a crow that watches too long). The blight's pale animals stay as they are.
- **Cave guardians:** an outsized beast that fits the biome (a great bear in forest and hill caves, a great cat in highland and desert caves). In a rare deep cave, something older and mythic: an original design, not taken from any game or myth's look.
- **Guardian prize:** a stand-in prize now (a rare relic or a blueprint). The item pass replaces it with the real reward.
- **Pests:** raccoons, mice and crows steal food left out or unguarded. Lidded chests and lit camps keep them off.
- **Taming, now:** earn trust with food over a few visits, then the animal follows; pens keep stock safe.
- **Livestock:** dog, chickens, goats, pigs (tamed from boar piglets), sheep, cattle, horse or mule.
- **Horse or mule:** ride it and pack it. Faster than walking, carries extra load, needs feed and water, and spooks at night things.
- **Dog:** follows, warns (growls at night things before you see them), tracks (follows blood trails to wounded game), and also fights beside you. It can be hurt.
- **Birds:** owls at night and hawks by day; ducks and geese on lakes; ravens that gather at kills and so show you where a carcass lies; huntable ground birds (grouse or pheasant that burst from cover).
- **Small life:** mice, voles and lizards that scatter; snakes, some venomous (the bite poisons you and must be treated; they rattle or hiss first); bees at flowers, butterflies and beetles, wild hives with honey; bats pouring out of cave mouths at dusk.
- **Water life:** seals on rocks, fish shoals in the shallows, whales blowing far offshore; rare sharks that can hurt a swimmer; otters and beavers on rivers (beavers build small dams).
- **Look and motion:** "a mix" of real animation and imported free models. Take licensed free models, change them to match the game's style, add details ("cool shit"), and make the kinds that need to stand apart clearly distinct.
- **Kills:** the carcass stays where it falls and is butchered there. It takes time, a knife does better, and the smell draws ravens, wolves and bears. Small game can also be carried home whole.
- **Trophies:** mount heads and antlers (buck heads, antlers, bear heads) on any built wall or post. Bear and wolf hides lie as rugs.
- **Old saves:** retire them. Bump `SAVE_VERSION` to 3 so worlds from before the marsh and blight pass start fresh.

## Where each animal comes from (checked file by file, 2026-12-13)

Every pack below is in `reference/` and is **CC0**; each licence file was read. Credit them anyway in a new `CREDITS.md`. Every file was opened in Blender; the triangle counts and animation lists below are what is actually in them.

| Game animal | File in `reference/` | Tris / bones | Clips it has | What to do to it |
|---|---|---|---|---|
| Wolf | Ultimate Animated Animals `glTF/Wolf.gltf` | 2,042 / 51 | Idle, Idle_2, Idle_2_HeadLow, Eating, Walk, Gallop, Gallop_Jump, Attack, Death, Idle_HitReact1-2, Jump_ToIdle | Replaces the code-built wolf. Darker coat, heavier ruff, small dark eyes (recolour `Eyes_*`). Decimate to about 1,200. |
| Fox | same pack `Fox.gltf` | 1,928 / 51 | as wolf | Duller red. |
| Doe (deer) | `Deer.gltf` | 2,178 / 46 | as below | Replaces the code-built deer. |
| Stag | `Stag.gltf` | 3,750 / 38 | Idle, Idle_2, Idle_Headlow, Eating, Walk, Gallop, Gallop_Jump, Attack_Headbutt, Attack_Kick, Death, HitReact 1-2, Jump_toIdle | Antlers vary by age (three racks). Its head and antlers are the trophy. Decimate to about 1,600. |
| Elk | Stag, scaled 1.35x, darker, maned neck, broad antlers | | as stag | Made from the stag in the convert script. |
| Horse | `Horse.gltf`, `Horse_White.gltf` | 2,262 / 50 | as stag | Livestock and mount. Add saddle and pack bags as separate meshes on the spine bone. |
| Mule | `Donkey.gltf` | 2,080 / 50 | as stag | |
| Cow, bull (cattle) | `Cow.gltf`, `Bull.gltf` | 2,500 / 42 | as stag | Muddier coats. |
| Dog | `Husky.gltf` (better than the shiba for this world) | 2,000 / 49 | as wolf | Rough, mixed coat. Collar once tamed. |
| Pig, and boar piglets | Farm Animals `Blends/Pig.blend` (**the .blend, not the FBX**: the FBX has only Idle and Jump) | 562 / 24 | Idle, Walk, WalkSlow, Run, Jump, Death | Piglets get boar stripes. |
| Sheep | Farm Animals `Blends/Sheep.blend` (same: use the .blend) | 612 / 24 | as pig | Dirty fleece. |
| Boar | `reference/boar.blend` (Teh_Bucket, CC0) | 572 / 32 | walk, attack | Missing idle, run, death and a warning stamp: author them in the convert script (keyframed bone rotations). Longer tusks, bristle crest. |
| Lynx, lion, great cat | Animal Pack Vol.2 `FBX/Cat.fbx` | 807 / 34 | Idle, Walking only | Author run, pounce, attack, death and crouch. Lynx: tufts, short tail. Lion: mane, larger. The great cat is the lion at 1.6x with scars. |
| Hawk | Animal Pack Vol.2 `FBX/Eagle.fbx` | **24,800** / 30 | Flying, Idle | Decimate hard to about 500. Hawk colours. |
| Mouse, vole | Easy Enemy `FBX/Rat.fbx` | 4,004 / 42 | Idle, Walk, Run, Jump, Attack, Death | Decimate to about 300; scale to 8-10 cm. Raccoon: not here, so build it in code. |
| Snakes | Easy Enemy `Snake.fbx` (harmless, plain) and `Snake_angry.fbx` (venomous, banded) | 1,600 / 20 | Idle, Walk, Attack, Jump | Earth colours, not candy green. |
| Bee, wasp | Easy Enemy `Wasp.fbx` | 3,736 / 39 | Flying, Attack, Death | Decimate to about 200; bees smaller and brown-gold. |
| Spider (caves) | Easy Enemy `Spider.fbx` | 2,712 / 59 | Idle, Walk, Attack, Jump, Death | Cave life; not asked for, so it is ambient only (no attack). |
| Frog | Easy Enemy `Frog.fbx` | 4,920 / 41 | Idle, Jump, Attack, Death | Optional upgrade of the marsh frogs (decimate to about 300). |
| Shark, whale, fish shoals | Animated Fish Pack `Shark`, `Whale`, `Fish1-3` | 450-690 | Swim | Cold, dark colours. |
| **Built in code** on a shared skinned rig with procedural gaits | Bear and the great bear, mountain goat, farm goat, badger, hare, raccoon, chickens, owl, duck, goose, raven, grouse, lizard, seal, otter, beaver, butterfly, beetle, bat, the mythic guardian | | | Nothing in the folder covers these. Build them in the same flat low-poly style as the Ultimate set. |

Not used: alpaca, shiba, the Farm pack's cow, horse, llama, pug and zebra (the Ultimate set is better), piranha, dolphin, manta ray. The Animated Monster Pack (bat) was not in the folder, so the bat is code-built.

**Clip names** are normalised in the convert script to: `idle`, `idle2`, `graze` (from Eating or Idle_HeadLow), `walk`, `trot` (Walk at 1.6x or Gallop at 0.6x), `run` (Gallop or Run), `leap`, `attack`, `attack2` (Kick or Headbutt), `hurt` (HitReact), `die`, and, authored where missing, `rest` (lie down, head up), `warn` (stamp, huff or rear), `drink`. The Ultimate set shares one bone naming within the set, so `rest` and `warn` are authored once for it and applied to every animal in the set.

## Pipeline (checked in this workspace on 2026-12-13)

- `pip install --break-system-packages bpy` works (Blender 5.3.1). **Quirk:** Blender aborts with "InitGoogleLogging() twice" if a script is run as `python3 script.py` or given arguments. Run it as `F=<file> python3 -c "exec(open('tools/animals/convert.py').read())"`, with the input in an environment variable. Run one process per animal.
- Getting the source files into the workspace: stage them from the PC with the device bridge (`reference/` is on the PC; the asset sites themselves are blocked from here).
- `tools/animals/convert.py` (one animal per run, settings from `tools/animals/looks.json`):
  1. Import.
  2. Recolour every material to the game palette; eyes small and dark.
  3. Add parts.
  4. Author missing clips, rename clips.
  5. Scale to real size: shoulder heights in `looks.json` (wolf 0.8 m, stag 1.3 m, horse 1.6 m and so on). The Ultimate set imports at a uniform 2 m box.
  6. Bake material colours to vertex colours, so the lit shader draws them with no textures.
  7. Decimate to budget (`un-subdivide` or planar, keeping the silhouette).
  8. Export `public/models/animals/<kind>.glb`.
  9. Write a 128 px icon render for the trophy and items.
- A static low version (one pose, about 300 triangles) is exported per animal for the distant tier.
- Unit tests read every exported .glb: clip set complete, triangle budget, height range, vertex colours present, no textures.

## Extra pieces from `reference/` this pass uses
- **Knife:** the butchering tool, from the Survival Pack.
- **Bear trap:** a hunting trap that catches boar, bear and wolves and hurts a player who steps in it, from the Survival Pack.
- **Food:** raw, cooked and burned meat and fish, eggs, cooking pots and frying pan, from the Food Pack.
- **Feed:** wheat and berries as livestock feed, from the Crops Pack.

Restyle all of them like the animals. Everything else in `reference/` waits for its own pass: see `docs/REFERENCE_ASSETS.md`.

## Systems (one file each where it fits)

- `Animals.ts` grows into per-kind behaviour tables: diet, herd size, flee or warn or attack thresholds, active hours, den or bed preference, biome table. Families: a mother with young. Hurting young makes the mother attack.
- **Warnings** before an attack (huff, stamp, bluff charge, rattle) with sounds. Bears and boar attack only if you keep coming or hurt them.
- **Tracks and signs** (`src/world/signs.ts` or under gameplay): prints decal along an animal's recent path, droppings, rubbed bark, a bed of flattened grass; fresh against old shown by colour and fading. The dog can follow a blood trail.
- **Carcasses** stay as props. Butchering is held use with a timer (faster with a knife); yields come in stages (meat, hide, bone, antlers or head). Small game can go in the pack whole. The smell spreads over time and draws ravens (circling overhead, visible from far off), then wolves and bears.
- **Trophies:** heads, antlers and skulls become items you place on walls or posts with the build system; bear and wolf hides become floor rugs.
- **Pests:** raccoons at night, mice in stores, crows by day steal unguarded food (on the ground, in open containers, on drying racks). Lidded chests and a lit fire nearby stop them.
- **Taming:** feed a wild pup, hen, goat, piglet, lamb, calf or foal on several visits (trust bar) until it follows. Pens (from the build system) keep livestock; livestock needs food and water. Products: eggs (hens), milk (goats, cows), wool (sheep). Dog: follow, stay, warn, track, fight; it has health and can die.
- **Horse or mule:** mount and dismount, faster travel, pack slots, feed and water, spooks (bolts) at night things. Reuse the vehicle code where possible.
- **Guardians:** one per guarded cave (caves already exist): the great bear or great cat by biome, the mythic one only in rare deep caves. The prize is a stand-in relic or blueprint item, placed behind the guardian. Guardians do not leave their cave.
- **Wrongness:** about 1 in 60 ordinary animals carries one quiet wrong trait (never blinks; turns its head too far; stands still too long; follows at a distance; casts no shadow). No message ever points it out.
- **Birds:**
  - owls at night: glide, call, sit on branches;
  - hawks by day: circle and stoop on small life;
  - ducks and geese on lakes: rafts that lift off together;
  - ravens: drawn to carcasses;
  - grouse or pheasant: burst from cover, can be hunted.
- **Small life:**
  - mice, voles and lizards (desert rocks) scatter;
  - snakes: venomous bite gives a poisoned state that drains health until treated (a cure item, or bandage plus rest, is a first guess and the item pass refines it); they rattle or hiss first;
  - bees, butterflies and beetles; wild hives give honey and stings;
  - bats pour from cave mouths at dusk.
- **Water life:**
  - seals hauled out on black rock and in the water;
  - fish shoals that turn away from you;
  - whales blowing far out to sea;
  - rare sharks in deep water that circle and bite swimmers;
  - otters on rivers;
  - beavers on rivers, with small stick dams placed as props.

## Order (one long run with character creation, all of it, then show)

The user chose to build **character creation in the same run**. Its plan is `docs/CHARACTER_PLAN.md`. It shares the model pipeline and the skinned-model runtime.

1. Model pipeline (`tools/models/convert.py`) and the animal imports.
2. Shared rig and the code-built animals.
3. Skinned-model runtime and the LOD budget (animals and people).
4. People parts: split heads, refit hair, retarget the missing clips, manifest.
5. Character data, profile store, `SAVE_VERSION` to 3.
6. The character screen (PC, then phone).
7. In-game body: F5, hands, shadow, mirror, reflections; clothes as items, patterns, unlocks.
8. Animal behaviour tables, families, warnings, dens.
9. Carcasses, butchering, trophies, knife, bear trap, cooking states.
10. Tracks.
11. Birds, small life, water life.
12. Pests.
13. Taming, livestock, dog, horse.
14. Guardians.
15. Wrongness.
16. Sounds.
17. Tests and play-tests (`animaltest`, `tametest`, `guardiantest`, `charactertest`), docs, full suite, save, shots.

## Risks to watch

- Frame rate on the user's old PC: the budget above is not optional.
- Imported models look cute: the restyle (eyes, colours, rougher shapes) is what makes them fit. Check every one in a screenshot next to a code-built animal.
- The scope is very large. If any part grows past what is reasonable in one run, stop and ask rather than cutting it silently.
