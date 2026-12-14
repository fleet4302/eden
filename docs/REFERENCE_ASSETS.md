# What is in `reference/`, and where it goes (reviewed 2026-12-13)

The user added a large set of free packs to `reference/` and asked for every piece to be looked at: where it can be used, how it can be made better, and how it goes in properly.

Rules that apply to all of it:
- `reference/` is git-ignored. Raw packs never ship. Only converted, restyled `.glb` files under `public/models/` ship, each listed in `CREDITS.md`.
- Every pack below is by Quaternius and **CC0** (each licence file was read). The one exception is `boar.blend` by Teh_Bucket, which is also CC0.
- **Never use anything from `presskit/` or the loose screenshots** (`day-sea.jpg`, `day-town.jpg`, `dusk.jpg`, `lighthouse.jpg`, `map.jpg`, `night-lantern.jpg`, `panic.jpg`, `ui-cargo.jpg`, `ui-fishing.jpg`). They are another game's press art and screenshots, kept only as mood reference. No asset, colour pick, layout or logo from them goes in the game.
- **The game's look:**
  - flat-shaded low poly;
  - colour in vertex colours, drawn by the game's own lit shader;
  - muted, gritty, uneasy.

  The packs are brighter and friendlier than that. **Every model is restyled on the way in** (palette recolour, darker values, worn or broken variants, no cartoon eyes) by the one convert script (`tools/animals/convert.py` grows into `tools/models/convert.py`).

## Pack by pack

### Animals → the animal pass (now)
See `docs/ANIMAL_PASS_PLAN.md`. Packs:
- Ultimate Animated Animals (July 2021): the best of them, with 12-13 clips each.
- Farm Animals: use the `.blend` files, because the FBX files lack walk and run.
- Animal Pack Vol.2: cat, eagle, dog, wolf.
- Easy Animated Enemy Pack: rat, snakes, frog, spider, wasp.
- Animated Fish Pack.
- `boar.blend`.

### Survival Pack (Sept 2020): 47 props, flat colours, a close match to the game's style
Contents: axe, small axe, backpack, bandages, batteries, bear trap (open and closed), bonfire (with fire), cans (closed, open, broken, red), compass (open and closed), two first-aid kits, flare gun, gas can, knife, matches and matchbox, pans and pots, phone, pistol, propane tank, radio, raft and paddle, revolver, shotguns, shovel, tent, torch, trash can, water bottle, wood log, wooden torch.
- **Animal pass (now):**
  - knife: the butchering tool, as viewmodel and world item;
  - bear trap: a hunting trap that catches boar, bear and wolves, and hurts the player who steps in it.
- **Later:**
  - Item pass: an upgrade to the hand-held axe, small axe and shovel viewmodels. The user called the current tools "an okay start" and allowed free tool models. Keep the comic ink outline the viewmodel already draws.
  - Item pass: loot for wrecks, farmhouses, stilt huts and camps (cans, compass, matches, first-aid kits, water bottle, batteries, radio, gas can).
  - Fishing/boats: raft and paddle as the first boat tier.
  - Building: tent as a sleeping spot.
  - Guns: flare gun as a signal and light.
- **Make it better:** wear and rust colours; dents on cans; a broken compass variant.

### Ultimate Gun Pack (July 2019): about 40 guns, flat colours
Contents: pistols, revolvers, shotguns (pump, sawn-off, short stock), bolt and semi-auto sniper rifles, assault rifles, bullpups, SMGs. The attachments come as separate pieces: scopes, suppressors, grips, bipods and stocks.
- **Guns pass (later):** the user wants guns that are "scarce and loud" with "modular in-depth part crafting". The separate attachment pieces are the start of that.
- **Make it better:**
  - Keep to what fits a ruined world: revolvers, old pistols, pump and sawn-off shotguns, bolt-action rifles, maybe one battered semi-auto.
  - Leave out the bullpups and modern black rifles, or keep them as near-mythic finds.
  - Make wood and blued steel look worn.
  - Split each gun into parts in the convert script (receiver, barrel, stock, grip, magazine, sight) so that crafting swaps real meshes.

### Ultimate Food Pack (Oct 2019): 99 items
- **Animal pass (now)**, as butchering and cooking outputs:
  - raw, cooked and burned versions of steak, bacon, sausage and burger patty;
  - chicken leg, fish, fish bone;
  - eggs: whole, white, fried, burned;
  - cooking pots, plain and with soup; frying pan.

  Raw to cooked to burned is the cooking loop the survival design already wants.
- **Later:**
  - Farming and cooking: apple, carrot, mushroom (whole and sliced), pumpkin, tomato, turnip, lettuce, bread, jars, bottles.
  - Skip, because they are wrong for the world: sushi, donuts, ice cream, pizza, burgers in buns, ketchup and mayo, soda, waffles, popsicles.
- **Make it better:** duller, browner food; grey burned states; meat cut to match what was butchered (venison, boar and bear cuts as recolours).

### Nature Crops Pack (Jan 2020): 48 models, with growth stages
Contents: apple, beet, berries, carrot, corn, lettuce, mushroom, orange, pumpkin, rice, tomato, watermelon, wheat, bamboo, cactus, palm. Each has a "crop" (growing) model and a "harvested" model.
- **Farming pass (later):** this is the farming system's art. Use the plants that suit a temperate island: beet, carrot, corn, wheat, lettuce, pumpkin, tomato, berries, apple, mushroom. Leave out rice, watermelon, bamboo, orange and palm unless a warm biome wants them.
- **Animal pass (now), small:** wheat and berries as livestock feed, which taming needs.
- **Make it better:** blight-struck variants (grey, curled) for crops near the blight; a dead crop for when a pest eats it.

### Ultimate Nature Pack (Jun 2019): flat-shaded, the closest match to the game's style
Contents: birch, common tree, pine and willow, each with autumn, snow and dead variants (and dead-and-snowy); bushes, berry bushes, snowy bushes; cactus, cactus flower, corn, wheat; flowers and grasses; lily pad; palm; rocks (plain, moss, snow); tree stumps and logs (plain, moss, snow).
- **Seasons and weather (later):** the autumn and snow variants are a ready seasonal set for "weather with full seasons".
- **Biome passes:** cactus and palm for the desert edge; lily pads on marsh pools (they could go in now as a small marsh touch-up, but the user did not ask for it, so wait).
- **Make it better:** the game's own code-built trees already match the island's look. Use these as **variety and seasons**, not replacements, and recolour them to the biome palettes.

### Stylized Nature MegaKit (free version, 68 models, at the top of `reference/`: `FBX/`, `glTF/`, `Textures/`, `Preview_*.jpg`, `License_Standard.txt`)
Contents: common, dead, twisted and pine trees; bushes; ferns; clover; flowers and petals; grasses (common and wispy); mushrooms, including **Laetiporus** (a shelf fungus that grows on trunks); pebbles; stone path pieces; medium rocks; plants.
- **Fit:** the weakest of the packs. It is painterly, bright, uses textures with normal maps, and looks like a cosy adventure game. It cannot go in as it is.
- **Use, selectively:**
  - twisted trees as extra shapes for the ancient forest;
  - dead trees for blight and marsh;
  - stone path pieces as broken paving round ruined farms and on old cart tracks;
  - Laetiporus shelf fungus on trunks and logs (a foraging find);
  - ferns.

  Bake their textures down to vertex colours in the game palette. The shader stays texture-free.
- **When:** the next look or places pass. Not the animal pass.

### People: Ultimate Modular Men (Feb 2022), Ultimate Modular Women (April 2022), Universal Base Characters (2025), Universal Animation Library (Standard, 45 clips), RPG Characters (Nov 2020)
- **Modular Men and Women:**
  - rigged and animated low-poly people with swappable heads, bodies, legs and feet;
  - outfits include farmer, worker, adventurer, punk, casual, beach, suit, SWAT, spacesuit, king and a horse-head mask;
  - flat colours, so a good fit.

  Uses:
  - **Human scavengers and raiders** (in the survival design): farmer, worker, adventurer, casual and punk parts, dirtied and torn, mixed per raider.
  - **Bodies** in wrecks, stilt huts and farmhouses (the boating design wants "bodies").
  - The player's own third-person body (F5).

  Leave out the king, spacesuit, suit, beach and SWAT outfits, except as rare oddities. The horse-head mask is a good unsettling find.
- **Universal Animation Library:** 45 humanoid clips (locomotion in eight directions, combat, swimming, crawling, sitting, deaths). It comes as `.glb`, with a root-motion version. It is built for the Universal Base Characters rig. To use it on the Modular people, retarget in Blender in the convert script (doable, a real task); otherwise use the Modular packs' own `Animations.fbx`.
- **Universal Base Characters:** textured, realistic proportions, nude bases with hair; more detailed than the game's style. Possible later as a higher-detail body for raiders, if the Modular people look too toy-like. Not now.
- **RPG Characters:** chibi fantasy heroes. They do not fit. Do not use.
- **When:** the fighting or places pass (raiders, bodies), asked first as always.

## What goes into the animal pass now
- The animals listed in `ANIMAL_PASS_PLAN.md`.
- Knife (butchering) and bear trap (Survival Pack).
- Raw, cooked and burned meat and fish, eggs, pots and pan (Food Pack).
- Wheat and berries as feed (Crops Pack).

Everything else above waits for its own pass, where the questions get asked first.
