# Turn LANTERNFALL's interface into cargo, not chrome

The indie UIs people praise have one thing in common. They take a single game constraint, make it the centre of the interface, and strip everything else back until it reads as part of the world. Dredge's hold forces you to fit each catch into a grid. RE4's attache case sizes items in proportion to the real thing. The Long Dark gives you glanceable survival dials that fade when nothing is wrong. For LANTERNFALL, that means the shaped-item pack should be the heart of the UI and the place where survival tension lives. The HUD should stay nearly invisible until a value needs attention, but it must never hide a value that is falling. Everything around those two systems should look like it was made from the game's own fog, rock and lantern-light. That means one signature panel shape (chamfered, faceted corners), a small indexed palette with a single warm accent, item icons rendered from the game's own models at one fixed angle, and small, quick motion and sound rather than bouncy "juice". The hard numbers come from platform and accessibility guidelines, not from games:

- Touch targets: at least 44 pt (Apple), or 48 CSS px with 8 px gaps (web.dev).
- Text contrast: 4.5:1.
- Text must scale to 200%.
- Gestures: about 8 dp of movement before a drag starts and about 500 ms for a long press.
- Haptics: no vibration on iPhone at all.

The research has two weak spots. There are no primary developer sources on the UI of most of the named games (Signalis, Darkwood, Sable, Inscryption, Valheim, Rust, Subnautica, Hollow Knight, Outer Wilds, Sons of the Forest, Project Zomboid). And no measured studies compare fading HUDs, crafting layouts or touch radials. Most specific LANTERNFALL values below are therefore the researchers' synthesis, labelled as such.

**How to read this report.** A claim followed by a linked source is sourced. A claim marked *Inference* is the researchers' or this writer's synthesis: it is reasoned from the sources but not stated by them. Games described only from general knowledge are flagged *unverified*. All of this is about technique only. LANTERNFALL must not copy any game's assets, logos, fonts or layouts.

## Standout indie UIs make one constraint the gameplay

The best-documented case is Dredge. Black Salt Games started with a plain list inventory and replaced it with a spatial grid because, in Alex Ritchie's words, the list **"didn't really contribute to gameplay"**. Players now have to fit each catch into the hold ([Game Developer](https://www.gamedeveloper.com/design/trawling-in-the-deep-how-black-salt-games-made-spooky-fishing-rpg-i-dredge-i-)). The same interview shows the team cutting anything that was tedious without adding mood:

- A fuel prototype was dropped because refuelling was tedious. Time became the core resource, so players get "the excitement of being caught out at night."
- Fishing minigames complete on their own if you do nothing.
- An accessibility toggle removes failure penalties because "Dredge isn't a fishing sim."

Dredge's dread comes from **removal and restraint**: fog that limits vision, music that stops at night leaving only creaks, waves and the occasional stinger, and lights that look inviting before they turn menacing ([Unity](https://unity.com/resources/crafting-dredge-cozy-atmospheric-horror)). The faceted look also has a practical base. Fine detail is modelled into geometry rather than textures so edges stay sharp, and models share biome-wide gradient-map textures, often only 64x64 or 128x128 ([Unity](https://unity.com/resources/crafting-dredge-cozy-atmospheric-horror)).

Resident Evil 4's attache case is the ancestor of this design. Items take up space **in proportion to their real size** and can be rotated to fill gaps "like Tetris". Opening the case pauses the action, which gives the player a moment to "stop and think". Arranging it is described as "weirdly rewarding" ([Bloody Disgusting](https://bloody-disgusting.com/video-games/3658221/resident-evil-4-perfected-inventory-system-resident-evil-25/)). The same source names the failure modes on either side:

- **False equivalence:** in RE5's slot pouch an egg takes as much room as a rocket launcher.
- **Overcomplication:** RE6 makes you manage the inventory in real time.

The case-packing idea is strong enough to carry a whole puzzle game, Save Room ([Kotaku](https://kotaku.com/resident-evil-4-save-room-attache-case-puzzle-inventory-1848875111)). The 2023 remake added one-button auto-sort, which repacks the case in about half a second ([Kotaku](https://kotaku.com/resident-evil-4-remake-auto-sort-new-feature-case-1850274535)). An academic critic says rearranging the original case **"broke the game's pacing"** ([Acagamic](https://acagamic.com/blog/2023/game-inventory-ux-design/)). So the packing puzzle is fun, but forcing it every time is not.

The Long Dark gives the clearest lesson for a survival HUD. Its UI moved away from simulated physical objects (book and backpack screens) to **minimal icons** with only a hint of chalkboard texture. It uses solid white over black, a few cool muted accents, and colour reserved for severity ([Game Developer analysis](https://gamedeveloper.com/design/long-dark-survival-game-hud-ui)). The same analysis lists where it falls short:

- Serious afflictions disappear from the screen.
- The condition bar has no trend arrow.
- Some action icons look like item icons.
- Almost every action is a filling progress bar, mocked by reviewers as **"progress bar: the game."**

Three other games show that diegetic touches (UI that exists inside the game world) work best when the information is rarely needed or is meant to be puzzled out:

- **Tunic.** The manual is collected page by page. Its texture came from a real printed copy that was folded, ripped, taped, stained and scanned. Text was still composited separately for each of 27 languages, and pages can be zoomed ([PlayStation Blog](https://blog.playstation.com/2022/09/21/the-creation-of-tunics-invaluable-in-game-manual/)).
- **Disco Elysium.** Its single column of dialogue that "tumbles up" was modelled on a Twitter feed, which pushes the writing to be snappy ([80.lv](https://80.lv/articles/disco-elysium-working-on-ui-design)).
- **Outer Wilds.** It shows ship direction with a physical 3D lever instead of screen arrows ([Indieklem](https://indieklem.substack.com/p/19-the-diegetic-dilemma-benefits)).

For the rest of the list, the research found no primary UI source. The commonly repeated descriptions below come from general knowledge and should be checked in-game or on Game UI Database before anyone relies on them:

| Game | Commonly described UI trait (unverified) | Possible lesson for LANTERNFALL |
|---|---|---|
| Signalis | Six-slot inventory, CRT/terminal styling, monochrome-plus-red | UI that looks like a device in the world |
| Darkwood | Inventory stays live (no pause), so opening it is dangerous | Not pausing is a mood lever |
| Sable | Very sparse HUD, linework that matches the art | Restraint that matches the art style |
| Inscryption | UI is physical objects on a table | Full diegesis suits a fixed camera, not free movement |
| Hollow Knight | Masks plus a soul vessel; map is bought and updates only when resting | Very small persistent HUD |
| Subnautica | PDA as an in-world device | A device in the world can frame menus |
| Sons of the Forest | Items laid out on a 3D mat | Tactile, but costly on phones |
| Valheim / Rust | Conventional grid; building tied to the hammer or building plan | Context-tied build tools |
| Project Zomboid | Dense, window-based PC UI often called clunky ([PZFans](https://pzfans.com/help_my_project_zomboid_inventory_wont_close_build_42s_sticky_loot_window/), low-authority fan site) | Warning against piling up windows |

*Inference:* Dredge and RE4 transfer most directly to LANTERNFALL. The grid pack should be where the tension lives, with proportional item footprints and rotation, and the rest of the UI should step back.

## Vitals should appear when they matter, never vanish while falling

The standard framework comes from Fagerholt and Lorentzon. It sorts HUD elements by two questions: is the element part of the fiction, and is it placed in 3D space? That gives four types ([Stonehouse, Game Developer](https://gamedeveloper.com/design/user-interface-design-in-video-games)):

| Type | In the fiction? | In 3D space? | Example |
|---|---|---|---|
| Diegetic | Yes | Yes | Metro 2033's wristwatch |
| Meta | Yes | No (on screen) | Blood splatter when hurt |
| Spatial | No | Yes | Fable 3's glowing trail |
| Non-diegetic | No | No | Most of World of Warcraft's UI |

Diegetic UI fails **"when elements are illegible in the game world, or when the player needs information the character wouldn't have"** ([Stonehouse](https://gamedeveloper.com/design/user-interface-design-in-video-games)). It also costs extra assets and animation work, and it overloads players if used everywhere. That is why praised games keep a plain fallback, as Risk of Rain 2 does with an item list alongside items shown on the character ([Indieklem](https://indieklem.substack.com/p/19-the-diegetic-dilemma-benefits)). Whether a diegetic device pauses the game is itself a mood decision: Fallout 3's wrist device pauses, Fallout 76's does not ([Indieklem](https://indieklem.substack.com/p/19-the-diegetic-dilemma-benefits)).

Fading or contextual HUDs work when the rule is "show it when it needs attention." The Long Dark keeps only one zone on screen all the time: warmth, fatigue, thirst, hunger and condition, drawn as circular icon meters with no numbers and with rising and falling arrows. Other elements appear on events, such as entering a region, wind, afflictions, or being over the weight limit ([Game Developer analysis](https://gamedeveloper.com/design/long-dark-survival-game-hud-ui)). A Palworld mod spells the rule out ([Nexus Mods](https://www.nexusmods.com/palworld/articles/339)):

- Health appears at **75% or below**.
- Hunger appears at **50% or below**, so the gauge does not nag the player to eat.
- Temperature appears only at the extremes.
- Holding crouch reveals everything, as a deliberate "check gesture".
- Visibility changes when a value changes, not on a timer. The author's reason: the game's built-in hiding was "too eager", and sprinting made gauges flash up even though nothing had changed.

The risk is a **surprise death**. The Long Dark analyst argues that drawing attention to falling health is what prevents "frustrated surprise deaths", and that serious afflictions need icons that stay until they are fixed ([Game Developer analysis](https://gamedeveloper.com/design/long-dark-survival-game-hud-ui)). Hiding status inside a menu is the other failure: Tarkov players have to open their inventory just to check hydration, which interrupts play ([Tarkov case study](https://viniciuspim.github.io/TarkovCaseStudy.html)). No study found here measures whether fading HUDs change death rates. The evidence is documented design plus expert opinion.

*Inference:* use a hybrid HUD for LANTERNFALL.

- **Need icons:** non-diegetic, fading in at a threshold set for each need. Slow needs like hunger appear later; acute ones like health and cold appear earlier.
- **Staged colours:** white, then yellow, then red, always paired with a shape or arrow change so colour is never the only signal.
- **Trend:** an arrow or pulse whenever a value is falling.
- **Afflictions:** a pinned icon until treated.
- **Urgency:** meta effects such as frost creeping in from the screen edges and a heartbeat sound.
- **In-world cues:** breath vapour, shivering, a stomach growl.
- **Check gesture:** a held key on PC, or a tap on the vitals corner on touch, reveals every meter.
- **Threshold alerts:** every threshold crossing plays a one-off sound, plus haptics where supported, because a faded UI is easy to miss on a phone.

The hotbar and vitals form the only persistent cluster.

## The pack, crafting list and build wheel need tactile, forgiving rules

### Grid pack: ghost, green/red, rotate around the grab point, auto-sort on demand

Indie developers who built Dredge-style grids agree on the basic interaction:

- **Ghost:** the held item follows the pointer as a semi-transparent copy, drawn on a layer above all other UI ([Nimue devlog](https://nimues.itch.io/going-solo/devlog/1084437/design-diary-tile-based-inventory-system-1)).
- **Fit preview:** target cells turn green when the item fits and red when it doesn't ([Munga](https://buttondown.com/chichimunga/archive/drag-rotate-and-drop/)).
- **Rotation:** items turn in 90-degree steps **around the cell the player grabbed**, so the item stays under the pointer ([Munga](https://buttondown.com/chichimunga/archive/drag-rotate-and-drop/)).
- **Swap preview:** hovering over an occupied spot previews the displaced item moving into the dragged item's old place. The swap must be checked both ways, including when the two shapes differ, and these details took "more code than expected" ([Munga](https://buttondown.com/chichimunga/archive/drag-rotate-and-drop/)).
- **One system:** the same grid should serve the backpack and containers in the world. Scarcity has to read as a choice, not an arbitrary restriction, and the layout has to be readable at a glance ([Nimue devlog](https://nimues.itch.io/going-solo/devlog/1084437/design-diary-tile-based-inventory-system-1)).

Auto-sort is the remake-era fix for pacing. The trade-off: it packs for space, so it can scatter related items ([Kotaku](https://kotaku.com/resident-evil-4-remake-auto-sort-new-feature-case-1850274535)). Whether time stops, slows or keeps running while the pack is open is a design choice with known precedents: Dark Souls keeps running, and DOOM's wheel slows time ([Acagamic](https://acagamic.com/blog/2023/game-inventory-ux-design/)).

For touch, the platform thresholds are well documented:

- Android's defaults are a **touch slop of 8 dp** (movement before a drag counts) and a **500 ms long press** ([Android ViewConfiguration](https://chromium.googlesource.com/android_tools/+/HEAD/sdk/sources/android-25/android/view/ViewConfiguration.java)).
- On the web, `touch-action: none` on a surface stops the browser from panning and zooming. When the browser takes over a gesture anyway, your code receives `pointercancel` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)).

*Inference:* the report that items "froze in place" on mobile most likely comes from missing Pointer Events handling. The fix is `touch-action: none` on the grid, `setPointerCapture` on `pointerdown`, and handling `pointercancel`.

No source documents how touch or controller players should handle grid inventories. The following scheme is the researchers' design, to be play-tested:

- **Tap-to-pick, tap-to-place** is the main path. It also serves as an accessible alternative to holding a drag.
- **Drag** starts only after about 8–10 CSS px of movement.
- **Long press (500 ms)** opens a menu: split, use, drop, inspect.
- **Ghost offset:** draw the held item above the finger so the green and red cells stay visible.
- **Rotate:** a button next to the held item.
- **Pickup:** "auto-fit" tries each rotation and takes the first space that fits. If nothing fits, show "Pack full" and leave the item in the world. Never fail silently.
- **PC controls:** click-click and press-drag-release both work. R or the mouse wheel rotates. Shift-click quick-moves an item. Right-click opens the context menu.
- **Tooltips:** name, weight, durability, and a comparison with the equipped tool.

### Crafting: a list that shows what's missing and why

The PC Gamer critique applies directly. The usual "shopping-list" crafting menu (greyed-out ingredients, pick a quantity, wait) turns crafting into **"an interface where there's nothing for me to actually do."** The writer names Valheim, Palworld, Once Human and Nightingale. Minecraft's grid recipes, Sons of the Forest's item mat and the hands-on crafting in Potion Craft and Kynseed are praised ([PC Gamer](https://pcgamer.com/games/survival-crafting/somehow-the-worst-part-of-crafting-games-is-the-crafting)). Stations can reward the player, not just gate recipes. In Rust, the Building Plan takes **15 s by hand, 7 s at a level 1 workbench and 3 s at levels 2–3** ([Facepunch wiki](https://wiki.facepunch.com/rust/item/building.planner)). Making players look up recipes every time is a known pain point ([Tarkov case study](https://viniciuspim.github.io/TarkovCaseStudy.html)).

No study compares list, grid and tree crafting layouts. *Inference:* for recipes discovered by pickup and crafted in a few seconds, a scrolling **list beside the pack** suits both PC and phone. Each row should:

- be at least 48 px tall;
- sort into "Can craft now", then "Missing items", then "Needs station" (with the station's icon);
- show ingredients as have/need ("Stone 3/5"), with the shortfall in the danger colour plus an icon;
- carry a "NEW" dot that clears once seen, backed by a pickup toast ("New recipe: Stone Axe") so players learn how discovery works;
- offer a pin that puts the recipe's checklist on the HUD.

Crafting should show a progress ring and let the player keep moving, with cancel and refund. A short hold-to-craft press or hands-working animation, with sound, answers the "nothing to do" complaint cheaply. Use category tabs. Offer search on PC only.

### Build wheel: eight fixed sectors, hold-and-release, a centre to cancel

Radial menus are one of the few UI patterns with measured evidence:

- Pie menus were about **15% faster than linear menus**, with fewer errors (Callahan et al. 1988), because the choice depends on direction, not distance ([Wikipedia: Pie menu](https://en.wikipedia.org/wiki/Pie_menu)).
- In Kurtenbach and Buxton's marking-menu study, practised gestures were about **3.5x faster than menu selection**: 0.18–0.40 s per gesture against 1.10–1.54 s. Users shifted to gestures after hundreds of selections. The study is small (2 main users, 5,237 selections) ([Buxton](https://billbuxton.com/MMUserLearn.html)).

That speed-up depends on **fixed positions**, so muscle memory can form. Sources put the practical count at 3–12 items, with 4 and 8 mapping cleanly to keys ([Wikipedia](https://en.wikipedia.org/wiki/Pie_menu)). Game-focused guidance adds ([300Mind](https://300mind.studio/blog/radial-menus-in-game-design/)):

- 6–10 options per ring;
- a centre dead zone so small movements don't flicker between sectors;
- icons paired with short labels;
- the parent ring kept visible but dimmed when a sub-ring opens;
- release-to-select;
- time slowed or kept running rather than fully paused.

Apex Legends' hold-for-this-item-type wheel shows the "only what's relevant" principle ([UX Collective](https://uxdesign.cc/the-power-of-the-radial-menu-a-love-letter-to-apex-legends-from-a-ux-designer-and-perpetual-noob-1bec9b05e805)). The Long Dark's held radial greys out options you can't use ([Game Developer analysis](https://gamedeveloper.com/design/long-dark-survival-game-hud-ui)).

*Inference:* LANTERNFALL's wheel should work like this.

- **Opening:** hold the build key. The wheel opens centred on screen, because the cursor is pointer-locked.
- **Selecting:** mouse movement picks the direction. Release selects. Releasing inside the centre (about 20–30% of the radius) cancels.
- **Sectors:** 8 fixed sectors (Foundation, Post/Beam, Wall, Floor, Roof, Door/Opening, Stairs, Fence/Block).
- **Variants:** shown on an inner arc, or cycled with the scroll wheel after selection, instead of deep nesting.
- **Centre:** shows the name, the cost (red plus an icon when short), and a small preview.
- **Quick repeat:** tap the build key to re-select the last piece.
- **Touch:** long-press Build, slide toward a sector, lift to choose. Sectors at least about 60 px along the arc, labels outside the ring so the thumb doesn't cover them, plus a tap-open, tap-pick mode for players who can't hold.

## Title and pause screens are the game's opening chapter

Main-menu writing agrees on the core point: **"Don't think of it as separate part of the game."** A menu should be a live, moving scene with a focal point, ambient sound and instant feedback ([Game Developer](https://gamedeveloper.com/design/setting-the-tone-main-menus-are-the-game)). The same piece calls Mad Max's static screenshot montage "attractive but lifeless." Spec Ops: The Line's title scene changes with story progress: day turns to night, a skyscraper burns, and finally the soldier is gone ([GamesRadar](https://gamesradar.com/the-hidden-value-of-video-game-main-menus-and-the-design-secrets-that-compel-you-to-hit-play)). The menu is seen again and again. The Outer Worlds 2 team cites data that **at least 50% of PS5 users fully shut down** rather than suspend, so "all of them are going to see it" ([PC Gamer](https://www.pcgamer.com/games/rpg/do-people-even-go-to-the-main-menu-anymore-in-their-games-the-outer-worlds-2s-player-roasting-main-menu-was-almost-sunk-by-console-gamer-habits)). The cautionary example is Black Ops 4: its heavy, crowded menu stuttered on older consoles and delayed play ([GamesRadar](https://gamesradar.com/the-hidden-value-of-video-game-main-menus-and-the-design-secrets-that-compel-you-to-hit-play)).

*Inference* (synthesised; no source gives this as a single recipe, and no developer published timing values):

1. **Scene.** Render a live three.js scene behind the title, for example a lantern-lit camp at the edge of the fog. Use a slow camera drift (about 0.5–2°/s), a reduced render scale and a frame-rate cap so it doesn't drain phones.
2. **Options.** Keep four: Continue (pre-focused), New World, Settings, Leave.
3. **Layout.** Place the text bottom-left over a darkened vignette, away from the focal point.
4. **Sound.** Browsers block autoplay, so the first tap both starts the ambient sound and serves as "press to begin".
5. **Save state.** Let the scene reflect the save: the camp grows with the player's real base, or the lantern dims as the nights add up.
6. **Transition.** Fly the camera from the menu shot into the gameplay camera while the text fades out, rather than hard-cutting to a loading screen.

For the pause menu, freeze the simulation (single-player), blur or desaturate the live frame, and show a compact column (Resume, Settings, Save & Quit to Title) so the world stays visible behind it.

## Premium feel comes from commitment, not effects

### Icons: render from the models, then flatten, outline and palette-map

A studio that made 3D inventory icons found raw renders **"very unpolished"** and hard to read at small sizes, and pure-white abstract icons hard to relate to the objects. Their advice is to aim between the two ([Chasing Carrots](https://www.chasing-carrots.com/how-to-create-inventory-icons/)):

- skip realistic material shading;
- map item colours to a **limited palette** instead of their true colours;
- use the background colour for category, not to tell items apart;
- draw raw materials as a symbol of their form;
- avoid thin light outlines, which turn grainy when shrunk; a dark outline helps small icons stand out.

An open-source art guide prefers a **bright** outline instead, because its slots sit on a dark semi-transparent panel. It also fades empty-slot placeholder icons when a slot fills ([SS3D](https://ss3d.gitbook.io/art-guide/2d/ui-elements/icons)). That conflict matters for LANTERNFALL's dark slots. Test both with a greyscale check: desaturate the screen, confirm it still reads, and make sure the interactive elements are the highest-contrast areas, because **"if everything is drawing attention, nothing will"** ([Game Developer](https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game)). Xbox guidance resolves the conflict for HUD icons: outline them in both black and white so they read on light and dark scenes ([XAG 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102)).

three.js can bake icons offscreen. Render to a `WebGLRenderTarget` with the camera aspect matched to the target, then read the pixels back with `readRenderTargetPixels` ([three.js manual](https://threejs.org/manual/en/rendertargets)).

*Inference* (an icon pipeline for 46 px):

- **Camera:** one orthographic camera at a fixed three-quarter view (about 30° up, 35–45° around), the same for every item. Fit it to each model's bounding box with 10–12% padding, which leaves a 3–4 px margin in a 46 px slot.
- **Resolution:** render at 2–3x (128 or 192 px) and let CSS scale down.
- **Lighting:** one top-left key light, a low fill, and an optional cool rim light so dark items separate from dark slots. Flat materials in the world's gradient palette, so icons feel part of the world rather than clip-art.
- **Outline:** a 2D post-process step that grows the alpha mask by 1–2 px at final size, filled with a warm near-black, plus a soft drop shadow. Lighten the slot interior by 8–12% so the dark outline still reads.
- **Caching:** store icons in IndexedDB keyed by item id and version, or pre-bake a sprite atlas at build time.
- **Colour space:** check `outputColorSpace` so icons don't come out washed out.

### Typography, colour and texture

On fonts, the licensing is clear. OFL fonts can ship in a commercial game and be served as webfonts, as long as the copyright notice and licence text ship with them and the font is never sold on its own. **Subsetting counts as modification**, which triggers renaming if the font has Reserved Font Names ([OFL FAQ](https://openfontlicense.org/ofl-faq/)). Contrast requirements are 4.5:1 for normal text and 3:1 for large text, meaning about 24 px, or about 18.5 px bold ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)). Xbox guidance adds three points ([XAG 101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101)):

- sentence case rather than all caps for readable text;
- a plain sans-serif option whenever the display font is stylised;
- line spacing of at least 1.5.

*Inference* (practitioner guidance, not fetched from a source):

- **Display font:** one characterful face, used only for 1–3-word titles. Candidates to try: a weathered serif such as IM Fell or Spectral, or a condensed industrial face such as Big Shoulders or Oswald.
- **Body font:** one sober face, such as IBM Plex Sans or Barlow. Inter is legible but is the default "app" font and reads as templated.
- **Labels:** uppercase only for short labels, tracked +0.06–0.12 em.
- **Numbers:** `font-variant-numeric: tabular-nums` so ticking counts don't change width.
- **Avoid:** fake-runic, grunge-horror and faux-sci-fi display fonts.
- **Licences:** confirm each family's licence file, because some Google Fonts families use Apache or UFL instead of OFL. Self-host the files, and ship each licence on the credits screen.

Distinctiveness comes from reuse. Beastieball's UI gets its identity from **one signature shape** (skewed parallelograms), a few slowly scrolling patterns, small reusable helper functions, and an **indexed palette** referenced by number, so every menu can be re-themed by swapping one list ([Game Developer](https://gamedeveloper.com/art/deep-dive-developing-a-clear-and-consistent-visual-language-in-the-ui-of-beastieball)).

*Inference* (palette, shapes and texture for LANTERNFALL):

- **Neutrals:** 5–6 low-chroma colours sampled from the game's fog, water and rock, running from a near-black blue-green (about 8% lightness) to a bone off-white (about 85%).
- **Accent:** **one** warm lantern amber, reserved for focus, selection and the light motif, and kept to roughly 5–10% of the screen.
- **Danger:** one desaturated rust red.
- **Tokens:** define all of these as CSS custom properties.
- **Signature shape:** chamfered, clipped corners (`clip-path: polygon(...)`) that echo the faceted world, used on every panel, slot and button.
- **Texture:** grain at about 3–6% opacity, panel backgrounds only, never at full strength under body text. Re-check contrast with the texture in place.

No source gives grain opacity values, so tune these by eye.

### Motion and sound: crisp, small, asymmetric, quiet

The sourced timing ranges:

- Material Design puts desktop transitions at **150–200 ms** and mobile at about 225 ms for things entering and 195 ms for things leaving. Above **400 ms** feels slow. Its enter curve is `cubic-bezier(0,0,.2,1)` and its exit curve is `cubic-bezier(.4,0,1,1)` ([Material](https://m1.material.io/motion/duration-easing.html)).
- web.dev recommends ease-out as the default. Bounce and elastic effects take 800–1200 ms to settle and belong in playful projects ([web.dev](https://web.dev/articles/choosing-the-right-easing)).
- web.dev also proposes opening user-triggered panels fast (about 100 ms) and closing them more slowly (about 300 ms) ([web.dev](https://web.dev/articles/asymmetric-animation-timing)). That disagrees with Material's shorter exits. Both agree that the response to the player's own input should be fast.
- Beastieball drives almost all motion with one rule: move each value a fixed fraction (0.3) toward its target every frame ([Game Developer](https://gamedeveloper.com/art/deep-dive-developing-a-clear-and-consistent-visual-language-in-the-ui-of-beastieball)).
- `prefers-reduced-motion` exists because scaling and panning can trigger vestibular disorders. Replace those effects with fades ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)).
- "Juice it or Lose it" is the canonical talk on feedback flourishes, and a later GDC talk, "Don't Juice It or Lose It", argues for restraint ([GDC Vault](https://gdcvault.com/play/1016789/Juice-It-or-Lose); [GDC Vault](https://gdcvault.com/play/1020861/Don-t-Juice-It-or)). Dredge's silence-at-night approach sides with restraint.

*Inference* (a motion spec for LANTERNFALL):

| Moment | Duration | Treatment |
|---|---|---|
| Hover | 50–90 ms | One palette step lighter |
| Press | about 60 ms | Scale to 0.96, then a slight overshoot back, no more than 1.02–1.05 |
| Pack open | 120–160 ms | Fade plus an 8 px rise, ease-out |
| Pack close | about 100–120 ms | Ease-in |
| Slot stagger on open | whole grid within about 250 ms | By row or diagonal |
| Item pickup | 180–250 ms | The receiving slot pops 1.0 → 1.15 → 1.0 with a ±4–6° wobble |
| Toasts | about 200 ms in, 2–3 s hold, about 300 ms out | Collapse duplicates ("Wood ×3") |
| Reduced motion | 100 ms or less | Fades and colour changes only; grain stops |

Sound licensing is simple if you stick to clear sources:

- Kenney's UI Audio pack is **CC0** (50 files) ([Kenney](https://www.kenney.nl/assets/ui-audio)).
- Freesound sounds must be CC0 or CC-BY, never CC-BY-NC for anything earning money, and CC-BY needs a credit line ([Freesound FAQ](https://freesound.org/help/faq)).
- Sonniss GDC bundles are royalty-free for commercial use; check the exact terms ([BPB](https://bedroomproducersblog.com/2026/03/16/sonniss-gdc-2026-bundle/)).

*Inference:* the alternative is to synthesise every UI sound in WebAudio, which makes them fully original:

- **Click:** a 5–15 ms bandpassed noise burst.
- **Error:** two falling notes.
- **Craft complete:** a metallic clink built from two sines at a ratio of about 1:2.76.

Pre-render these into buffers and unlock audio on the first gesture. Mix UI sounds about 12–18 dB below key world sounds, randomise pitch by ±3–5%, and rate-limit hover sounds. Use one material vocabulary (wood, iron, rope, glass) so every sound feels like it comes from the same place.

## Phones and accessibility supply the only hard numbers

Platform guidance sets the minimum sizes:

- **Apple:** **44x44 pt** for frequently used game controls and 28x28 pt for menus ([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/game-controls.md)).
- **web.dev:** about **48 CSS px (about 9 mm)** with about **8 px gaps** ([web.dev](https://web.dev/articles/accessible-tap-targets)).
- **Game Accessibility Guidelines:** 0.96 cm as the phone minimum and 2.4 cm as ideal ([GAG](https://gameaccessibilityguidelines.com/ensure-interactive-elements-virtual-controls-are-large-and-well-spaced-particularly-on-small-or-touch-screens/)).

Apple's layout advice for touch games ([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/game-controls.md)):

- movement on the left, with the stick appearing wherever the thumb lands;
- the camera on the right, panned by **direct touch rather than a second stick**;
- frequently used buttons near the thumb, but outside the zones where movement and camera input happen;
- menus at the top;
- controls hidden when they aren't relevant, and functions merged (walk and sprint in one control, tap versus hold);
- every control with a visible press state plus sound and haptics.

Microsoft's touch adaptation kit adds that touch "typically allows only two" simultaneous inputs, against up to four on a gamepad. It arranges controls in thumb "wheels" of up to 8 slots around a primary action. It also uses a stick-push-past-the-rim threshold to trigger sprint, and calls the lower-middle of the screen the least-used area ([Microsoft TAK](https://learn.microsoft.com/en-us/gaming/gdk/docs/features/common/game-streaming/building-touch-layouts/game-streaming-tak-designers-guide)). Call of Duty: Mobile shows how far customisation can go: drag, resize and change the opacity of every control, a fixed or floating stick, and 6 audio sliders ([Activision](https://blog.activision.com/call-of-duty/2019-10/Getting-a-Grip-on-the-Call-of-Duty-Mobile-Controls)).

Browser limits shape the phone build:

- **Haptics:** `navigator.vibrate` works on Chrome for Android but **not on iOS Safari or Firefox for Android** ([caniuse](https://caniuse.com/vibration)).
- **Fullscreen:** iOS Safari has only partial Fullscreen API support ([caniuse](https://caniuse.com/fullscreen)).
- **Orientation lock:** needs fullscreen, has limited availability ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock)), and is an open WebKit bug ([WebKit 257695](https://bugs.webkit.org/show_bug.cgi?id=257695)).
- **Pull-to-refresh:** `overscroll-behavior: none` removes it ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior)).
- **Notches:** `env(safe-area-inset-*)` keeps content clear of notches and rounded corners ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/env)).

On accessibility, the Game Accessibility Guidelines basic list is the floor ([GAG basic](https://gameaccessibilityguidelines.com/basic/)):

- large, well-spaced controls;
- remappable controls and adjustable sensitivity;
- a haptics toggle;
- **every menu reachable with the same input method as gameplay**, so the pack, crafting and wheel must work by touch alone;
- no information conveyed by colour alone or by sound alone;
- separate volume controls;
- readable default text;
- all settings saved.

The intermediate list adds four more ([GAG full list](https://gameaccessibilityguidelines.com/full-list/)):

- alternatives to holding buttons down;
- resizable interfaces;
- captions or visual cues for significant background sounds;
- an option to turn off background movement.

Xbox guidance asks for text that **scales to 200%** ([XAG 101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101)). It wants contrast measured against the lowest-contrast part of a busy background, an optional 7:1 high-contrast mode, and adjustable backing plates behind text ([XAG 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102)). Subtitles should be at least 46 px at 1080p, at most 40 characters per line, in mixed case on a backing ([GAG subtitles](https://gameaccessibilityguidelines.com/if-any-subtitles-captions-are-used-present-them-in-a-clear-easy-to-read-way/)).

*Inference:* LANTERNFALL's dark, Dredge-like palette is a contrast risk. Measure HUD text against the brightest likely scene, such as lantern glow or sky, not against the panel. Converting Xbox's physical text sizes gives a working floor of **16 CSS px for HUD body text and 14 px for labels**; check this on real devices. The proposed touch layout:

- a floating stick on the left, pushed past the rim to sprint;
- drag-to-look on the right;
- Dig as the large primary button (about 64–76 px) ringed by Fill, Jump and Use;
- Dive shown only in water, and Use only when something is targeted;
- Pack, Build, Type, View and menu as small icons in a top strip (44 px hit area);
- Turn shown only while building.

## Concrete rules for the LANTERNFALL overhaul

All rules below are the researchers' synthesis of the sources above. The "Basis" column shows what each one rests on.

| # | Rule | Basis |
|---|---|---|
| 1 | The pack grid is the UI's centrepiece. Footprints are proportional to real size, rotation is free, and the "what do I keep" choice is the tension | Dredge, RE4 |
| 2 | Drag shows a translucent ghost on the top layer, green/red cells, rotation around the grabbed cell, and a swap preview checked both ways | Nimue, Munga |
| 3 | Tap-tap and drag both work. Drag starts after 8–10 px, long press is 500 ms, and the ghost sits above the finger. Use Pointer Events, `touch-action: none` and pointer capture | Android, MDN |
| 4 | One-press auto-sort plus auto-fit on pickup. "Pack full" is always shown; pickups never fail silently | RE4 remake; inference |
| 5 | Only the hotbar and vitals persist. Needs fade in at per-need thresholds, falling values show a trend arrow, and afflictions stay pinned until treated | The Long Dark, Palworld mod |
| 6 | Severity is white, then yellow, then red, always with a shape or icon change. Every threshold crossing plays a sound (and haptics where supported) | XAG 102, GAG |
| 7 | A check gesture reveals every meter | Palworld mod |
| 8 | Crafting is a list next to the pack: can craft, then missing, then needs station. Show have/need counts, a "NEW" dot, pinning to the HUD, and craft while moving, with cancel and refund | PC Gamer, Rust, Tarkov; inference |
| 9 | Build wheel: hold, aim, release; 8 fixed sectors; centre cancels; cost and preview in the middle; unaffordable sectors greyed; tap the key to repeat the last piece; time slows rather than stops | Kurtenbach and Buxton, 300Mind |
| 10 | Title screen is a live, budget-capped scene with four options and audio unlocked by the first tap. It reflects the save and flies the camera into play | Game Developer, GamesRadar |
| 11 | Pause freezes the simulation over a blurred, desaturated live frame, with three options | Inference |
| 12 | Icons are baked from the game's models: one orthographic angle, one light, palette-mapped colours, an outline tested with a greyscale check, rendered at 2–3x | Chasing Carrots, SS3D, three.js |
| 13 | Colours are an indexed token palette: 5–6 world neutrals, one lantern amber (5–10% of the screen at most), one rust red | Beastieball |
| 14 | One signature chamfered shape is used on every panel, slot and button | Beastieball |
| 15 | Two self-hosted fonts at most, licences shipped with them, tabular numbers, sentence case for anything longer than a label | OFL FAQ, XAG 101 |
| 16 | Motion is ease-out in and ease-in out, 90–160 ms for UI, overshoot no more than 1.05, and fades only under reduced motion | Material, web.dev, MDN |
| 17 | UI sounds are synthesised or CC0, come from one material family, sit 12–18 dB under world sounds, and have their pitch randomised | Kenney, Freesound; inference |
| 18 | Touch targets are at least 48 px with 8 px+ gaps; primary buttons are 64–76 px. Edges respect `env(safe-area-inset-*)`, and the layout is editable | Apple, web.dev, GAG, CoD Mobile |
| 19 | Text is at least 16 px (labels 14 px) with 4.5:1 contrast against the brightest scene. UI scale goes to 200%, with optional backing plates | WCAG, XAG |
| 20 | Settings include separate volume sliders, a haptics toggle, hold/toggle options, remapping, sensitivity, FOV, shake/bob off, and visual cues for threats, all saved | GAG basic and intermediate |

**What to avoid:**

- Default web-app styling: 8–12 px rounded cards with soft shadows, Inter everywhere, purple-blue gradients, glassmorphism, neon glow.
- Generic line-icon packs or emoji used as item icons.
- Every element fading in at the same 300 ms.
- Bounce or confetti effects, which fight an uneasy tone.
- Slots that are all the same size regardless of the item.
- Critical status hidden inside a menu, and afflictions that disappear while still dangerous.
- Bare progress bars for long actions.
- Colour as the only signal.
- Silent failures, such as a pickup that doesn't happen with no message.
- Heavy menu scenes that stutter on phones.
- Search boxes on mobile.
- Anything copied from another game: assets, logos, fonts or recognisable layouts.

## Conclusion

The research changes what "premium" means here. It is not about adding more texture, glow or animation. It is about committing to a small set of rules and applying them everywhere: one constraint the player cares about, one shape, one palette with one accent, one icon camera, one easing rule and one sound material. Removal does as much work as addition, which is Dredge's own lesson. For LANTERNFALL, the pack and the vitals carry the dread. Everything else should load fast, read clearly on a dark phone screen, and then get out of the way.

The biggest open risk is not visual. Touch handling for the pack and wheel, and the fade thresholds that prevent surprise deaths, have no measured evidence behind them. The numbers here are informed starting points, not proven values. Plan to play-test the pack, the wheel and the HUD on a real phone early. Check the unverified game references in Game UI Database before treating them as precedent.
