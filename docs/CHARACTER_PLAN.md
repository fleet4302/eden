# Character creation: plan (written 2026-12-13, before building)

The user's idea: "when you make a world it loads and then when you spawn it shows a screen to make your character". It is built **in the same run as the animal pass** (`docs/ANIMAL_PASS_PLAN.md`). The two share the model pipeline and the skinned-model runtime.

## What the user chose
- **What you can change:**
  - body (man or woman, build), face, hair, beard, skin tone;
  - height and weight;
  - scars, tattoos and dirt;
  - clothes at the start.
- **Base model:** the Ultimate Modular Men and Women packs in `reference/` (CC0).
- **Where you see yourself:** third person (F5), your first-person hands (skin and sleeves match), your shadow (in first person too), reflections in still water, and a mirror you can build.
- **When the screen appears:** after the world loads, before your first step, for a **new world only**.
- **Look of the screen:** a dark room lit by one lantern (like the title screen), your character slowly turning, the options beside it in the chosen UI theme.
- **Clothes:** fully mix and match (hat, top, legs, feet, back).
  - Worn survivor pieces are open from the start.
  - Every other piece in the packs is an **unlockable**, unlocked three ways: finding its pattern in the world (wrecks, farmhouses, caves), reaching milestones (nights survived, a guardian killed, a boat built), and rare finds worn by bodies (take it off them).
  - An unlocked piece is **yours in every new world's character screen**. Inside a world you can also craft it.
- **Name and background:** both. A background gives **one starting item and a small skill edge**.
- **Height and weight:** small trade-offs (not looks only).
- **Death:** you come back as the same character. The old body stays with the corpse bag.
- **Mirror:** changes hair, beard, dirt and clothes. Body, face, height and background stay fixed.
- **Shortcuts:** a randomise button, locking a part while randomising, and saving looks to reuse in future worlds.
- **Phone:** its own layout (big swatches, tabs along the bottom, drag to turn the character).

## What the packs actually contain (opened in Blender 2026-12-13)
- **Skeleton:** men and women share one 62-bone skeleton with the same bone names (Root, Body, Hips, Abdomen, Torso, Chest, Neck, Head, Shoulders, arms, wrists, full fingers, legs). Proportions differ, though: the men's hips are at 0.89 m and the women's at 1.00 m, with the head at 1.59 m in both. So **a part set belongs to one body**: men's parts on the men's body, women's on the women's. Animations work on both, because three.js binds clips by bone name.
- **Animations:** 24, the same in both packs.
  - Movement: Idle, Idle_Neutral, Walk, Run, Run_Back, Run_Left, Run_Right, Roll.
  - Hurt and death: Death, HitRecieve, HitRecieve_2.
  - Actions: Interact, Wave, Punch_Left, Punch_Right, Kick_Left, Kick_Right.
  - Weapons: Idle_Gun, Idle_Gun_Pointing, Idle_Gun_Shoot, Gun_Shoot, Run_Shoot, Idle_Sword, Sword_Slash.

  **Missing:** swim, crouch, jump, climb, sit, sleep, and tool swings (axe, pick, shovel, hammer). The **Universal Animation Library** in `reference/` (CC0, 45 clips as `.glb`, including swimming, crawling, sitting and jumps) is built for a different skeleton. **Retarget** the missing clips onto `CharacterArmature` in the convert script with a bone-name map, and author the tool swings by hand-keying (or adapt Sword_Slash and Punch).
- **Men's parts:**
  - Each outfit's **head** is one mesh holding the face, hair, eyebrows and any hat, as separate materials: `Skin`, `Eye`, `Eyebrows`, `Hair` or `Hair_White`, `Moustache`, plus hat colours such as the farmer's `Beige`/`Red` and the worker's `Worker_Yellow`. The convert script **splits each head by material** into face, hair, brows, hat, and moustache or beard pieces.
  - Outfits: Adventurer (with a backpack), Beach, Casual, Casual2, Farmer, King, Punk, SpaceSuit, Suit, Swat, Worker, and a Horse_Head mask. Bodies are 1,400 to 3,500 triangles; heads 800 to 4,800.
- **Women's parts:** outfits Adventurer, Casual, Formal, Medieval, Punk, SciFi, Soldier, Suit, Witch, Worker. The heads split the same way (`Hair_Brown`, `Hair_Blond`, `Hair_Black` as their own materials).
- **Full helmets** (SpaceSuit, Swat, SciFi) are worn as a "hat" that hides the hair.
- **More hair:** the **Universal Base Characters** pack has eight separate hair pieces: Long, Buns, Buzzed, BuzzedFemale, SimpleParted, Beard, and two eyebrow sets. They are textured and finer. Refit them onto the modular heads in the convert script (scale and offset per body, weighted to the `Head` bone), flatten them to a single colour, and decimate them. Add a few code-made beards (stubble as a darker skin band, short beard, full beard) so that there are at least six hair and five beard choices per body.

## Build

### Parts and the pipeline
`tools/models/convert.py` (the animal convert script, grown) handles the people:
- **Split heads** into face, hair, brows, hat and beard.
- **Restyle** everything: duller, darker, worn colours; patches and tears on the survivor pieces. Clothes colours are recolourable: each piece has 1 to 3 dye slots.
- **Bake** colours to vertex colours.
- **Decimate**: about 4,000 triangles for a whole player body.
- **Export** to `public/models/people/<body>/<slot>/<piece>.glb`, with one shared animation file per body: `public/models/people/<body>/anims.glb`, holding the 24 pack clips plus the retargeted and authored ones.
- **Write a manifest** (`public/models/people/manifest.json`): every piece with its slot, body, dye slots, whether it is open from the start, how it unlocks, and its craft recipe.

**Starting (worn survivor) set:**
- Men: Farmer, Worker, Adventurer, Casual, Casual2 tops, legs and feet, plus the farmer's hat and the worker's helmet.
- Women: Adventurer, Casual, Worker, Medieval pieces.

  All dirtied and patched.

**Unlockables:** every other piece, including Suit, Formal, King, Witch, Punk, Beach, Soldier, Swat, SciFi and SpaceSuit, the backpack and the horse-head mask. The odd ones (king's crown, spacesuit, horse-head mask) are deliberately rare finds on bodies and in deep caves.

### Character data (`src/character/`)
- `Character` record: name, background, body (man or woman), face, skin tone, hair and hair colour, brows, beard, height, weight, marks list, worn pieces with dyes, dirt level.
- It is **saved in the world save**, because you respawn as the same character. Bump `SAVE_VERSION` to 3, which the user already approved.
- **Profile store** (localStorage, outside any world): unlocked pieces and saved looks. Wrap it in try/catch like the settings store.
- **Height:** 0.9 to 1.08 times. Scale the leg and spine bones (not the whole model) so that the head and hands stay sensible.
- **Weight:** 0.85 to 1.25. Widen the Abdomen, Torso, Chest, upper arm and thigh bones on X and Z.
- **Trade-offs** (small, shown in the screen as plain lines):
  - **Taller:** reaches higher (build and climb reach +0.15 m at most), a slightly longer stride (top speed up to +4%), but seen from further by animals and night things (up to +10%).
  - **Heavier:** takes the cold better (up to 15% slower chill) and carries more (one extra pack row at the top end), but sprints for less time (up to −12% stamina).
  - **Shorter and lighter:** the reverse.
- **Marks:**
  - Scars and tattoos are thin flat-colour decal pieces (a few triangles each), weighted to the nearest bone, chosen from a small set per place: face, neck, forearms, hands, chest.
  - Dirt is a vertex-colour darkening that grows on hands, feet and knees. It rises with work and falls with washing in water (a small new loop).
- **Skin tones:** 8. **Hair colours:** 8, greying included.

### Backgrounds (one item plus a small edge)
Edges for systems that do not exist yet switch on when those systems are built.

| Background | Starting item | Edge |
|---|---|---|
| Hunter | knife | butchering 25% faster; animal tracks stay visible longer |
| Fisher | line and hook | bites come 20% sooner |
| Carpenter | hammer | building pieces cost 10% less wood |
| Medic | two bandages | healing from bandages and rest 25% stronger |
| Farmer | a handful of seeds | crops grow 15% faster (when farming exists) |
| Sailor | coil of rope | boats row and sail 10% faster |
| Drifter | a hand-drawn map of the area around the start, marked with the nearest thing worth finding (cave, camp, wreck, hut or cache); when that is found it marks the next | carries one extra pack row |

### The screen (`src/ui/characterScreen.ts`)
- It appears once a **new** world has loaded and before control is given. The world stays paused behind it. Loading a world that already exists skips it.
- **Scene:** a dark room and one lantern (reuse the title screen's lantern light and flicker), the character on a slow turntable, drag to rotate. The camera moves closer for the Face, Hair and Marks tabs.
- **Tabs:** Body (man or woman, height, weight, skin), Face, Hair and beard, Marks, Clothes (slot list, locked pieces shown with a padlock and how to unlock them, dye swatches), Background, Name.
- **Bottom bar:** Randomise (with a lock toggle on each tab), Save look, Load look, and Begin.
- **Randomise** rolls a believable survivor: starting clothes only, sensible colour pairs.
- Both UI themes (ledger and restraint) are styled.
- **Phone:** its own layout. The character takes the top half, the tabs and options sit in the bottom half as big swatches, a thumb-sized Begin button is at the bottom right, and the screen respects safe areas.

### In the game
- **Third person (F5):** the full body and animations: idle, walk, run, strafes, roll, swim, crouch, jump, tool swings, hurt, death. It is driven by the player's speed and state.
- **First-person hands:** the existing viewmodel hands, tinted to the skin tone, with sleeves in the top's colour, the comic ink outline kept, and the marks on the forearms shown.
- **Shadow in first person:** the body is drawn into the shadow map only (invisible to the camera).
- **Reflections in still water:** marsh pools, forest pools and puddles reflect at low resolution, and only when one is within about 15 m and in view. Switched off on Low quality and phones. **Risk:** frame rate on the old PC, so it must be measured.
- **Mirror:** a new build piece (wall-mounted). Using it opens the same screen limited to the Hair, Marks (dirt only) and Clothes tabs.
- **Clothes in the world:**
  - Worn pieces are items with an equipment slot.
  - Patterns are a new loot item ("pattern: worker's jacket") that unlocks the piece for good and adds its recipe (cloth, hide and cord).
  - Bodies in wrecks and huts can be stripped.
  - Milestones are tracked in the profile store.
- **Corpse bag:** shows your name. You respawn as the same character in your starting clothes, or the clothes you saved as your spawn kit (not asked; plain starting clothes is the default).
- **Later:** the raiders reuse this whole system with random looks.

## Tests
- **Unit:** every piece in the manifest loads, binds to the skeleton, and has its slot and dye slots; a randomised character is always complete and only uses unlocked pieces; the height and weight trade-offs stay within their limits; the profile store survives a missing or corrupt value.
- **Play-test `charactertest`:** new world → the screen appears → randomise, change every tab, name and background → Begin → the save holds the character → F5 shows the same look → the hands match → reload the world, and the screen does not appear again → the mirror changes the hair → death and respawn as the same character. Screenshots of each tab on PC and phone.
