# 02 — Art Direction: Measured "Dredge Look" in three.js

> STATUS: **MEASURED & LOCKED** from 9 gameplay captures + 8K official press-kit renders
> (`reference/` and `reference/presskit/`).
> The live taste canvases in **`taste/dredge-world/index.html`** and **`taste/dredge-ui/index.html`**
> are the canonical source of truth for `:root` tokens, rules and UI CSS.
> Never ship Dredge's assets, names, logos, proprietary fonts or UI art. We rebuild the *feeling* in original code.

## 1. What makes the look (in order of impact)

1. **Fog and atmosphere do 60% of the work — and night is smoky plum-charcoal, NEVER pure black.**
   Measured night sky/fog is `#29282c` (65.4% of pixels in night scenes!), NOT `#000000`. That lifted,
   murky charcoal ground is why dark island silhouettes (`#181b1a`–`#252024`) still read against the fog.
2. **Fog colour == horizon sky colour at every single keyframe.** Any seam between water, fog and sky
   immediately breaks the look.
3. **Faceted low-poly geometry with *flattened* lighting (`uFacetStrength ≈ 0.32`, `uWrap ≈ 0.5`).**
   Crisp hard edges define rocks, cliffs and hulls, while form shading across facets spans narrow, low-contrast
   steps (`#363435` → `#414141` → `#4a4a4a`) with zero specular sheen.
4. **Turf is ochre-russet (`#7d5c3b`), never bright green; pines are deep charcoal-spruce (`#35403a` day, `#181b1a` night).**
   Surface saturation across terrain and water stays ≤ 38% HSL.
5. **Point/spot lamps are `colour × attenuation` with 0% `N·L`.** Boat headlamps and dock lanterns
   core out at warm cream `#fafaef` with a `#fedda7` halo, lifting dark water `#172727` into a soft
   sea-green pool (`#3f6654` / `#294240`).
6. **Stylised water without mirror reflections.** Shallow-to-abyss absorption ramp (`#6596a7` shoal →
   `#557e90` coastal → `#172727` night / `#0d1416` trench), plus a crisp 2-step shoreline foam ribbon
   (`#e6e8dc` day, `#5b6e74` night) and `#2bbdab` bioluminescent disturbed-water flecks at night.
7. **Post & panic:** high panic drops night fog to `#100e17`, bleeds crimson-magenta wisps (`#360c22` /
   `#b34a58`) from the water and hull, adds ~0.6% RGB chromatic split on foam/silhouettes, and spawns
   aberrant watching eyes in the fog.

## 2. Measured Time-of-Day Keyframe Table (`src/data/timeOfDay.ts`)

All values measured via `extract-taste/measure.mjs` across `5_.png` (noon), `7_.png` (dawn),
`12_.png` (crimson sunset), `dusk.jpg` / `9_.png` (gloam), `lighthouse.jpg` / `10_.png` (night),
`14_.png` (overcast storm), and `panic.jpg` (high panic):

| Role | Dawn (`06:15`) | Clear Noon (`12:00`) | Crimson Sunset (`17:45`) | Gloam / Dusk (`18:40`) | Night (`22:00`) | Overcast / Fog Bank |
| --- | --- | --- | --- | --- | --- | --- |
| **Sky zenith** | `#477279` | `#4b8db0` | `#9d6043` | `#664b44` | `#29282c` | `#47403a` |
| **Horizon / fog** | `#c9af91` | `#bbc0c3` | `#fedda7` | `#8c8686` | `#29282c` | `#9c9e9f` |
| **Sun / moon key** | `#f5d1b4` | `#fff6e5` | `#fedda7` | `#cfa38e` | `#656a75` (0.08×) | `#c8cac8` (0.45×) |
| **Hemi sky / ground** | `#9b8b7e` / `#3b332e` | `#96a7b1` / `#4a433b` | `#b27857` / `#3e2822` | `#7a6e6d` / `#2f2a2c` | `#2c2b30` / `#141618` | `#7c7d7c` / `#383735` |
| **Water shoal** | `#5a6c6d` | `#6596a7` | `#6a5646` | `#45494b` | `#294240` | `#4f6568` |
| **Water coastal** | `#3b4546` | `#557e90` | `#4d3f36` | `#2a2a2c` | `#172727` | `#395761` |
| **Water deep / trench** | `#242629` | `#26414d` | `#2a2622` | `#1c1b21` | `#0d1416` | `#223136` |
| **Shoreline foam** | `#e8d9c3` | `#e6e8dc` | `#f0d2bc` | `#cfc8be` | `#5b6e74` | `#cfd4d2` |
| **Fog 99% cutoff** | ~210 m | ~260 m | ~190 m | ~140 m | ~65 m | ~32 m |

**Emissive & special accents (constant across times of day):**
- Beacon / headlamp core: `#fafaef` → inner halo `#fedda7` → warm spill `#ffb35c`
- Lamp pool on night water: `#3f6654` (inner) → `#26332c` (outer)
- Bioluminescent disturbed water / fishing spot: `#2bbdab` (with `#1d495f` deep glow)
- Panic crimson aberration: `#b34a58` highlight / `#360c22` dark mist / `#100e17` abyss ground

## 3. Measured Terrain & Prop Materials (`src/data/palette.ts`)

Each facet receives ±3.5% deterministic per-face lightness jitter + a subtle vertical ground-darken
gradient (08 R1) so low-poly silhouettes read cleanly:

| Material | Hex | Notes |
| --- | --- | --- |
| **Turf / Highland Grass** | `#7d5c3b` | Warm ochre-russet (measured off `5_.png` & `14_.png`; NO emerald green) |
| **Moor / Dry Grass** | `#88745a` | Pale weathered straw-taupe |
| **Shingle / Wet Sand** | `#9e927e` | Desaturated pebble-sand (`#bfae86` dry crest) |
| **Peat / Salt Mud** | `#4d3f36` | Dark warm umber |
| **Coastal Rock** | `#545158` | Warm slate grey |
| **Basalt Cliff** | `#414141` | Charcoal grey (`#2f2f2f`–`#363638` in shadow/night) |
| **Pine Foliage** | `#35403a` | Muted charcoal-spruce (`#181b1a` silhouette at night) |
| **Driftwood / Timber** | `#6c533f` | Weathered hull/wreck plank brown |
| **Painted Plaster** | `#cfc6b8` | Coastal cottage / lighthouse white stripe (`#9a958b` at night) |
| **Oxblood Roof / Stripe** | `#6e2624` | Lighthouse red band & boat trim (`#4a1b1b` at night) |
| **Snow / Pale Peak** | `#d9dcd6` | High peaks > +120 m |
| **Corruption Tint** | `#463e52` | Multiply & desaturate as `strangeness` > 0.6 |

## 4. Measured UI System (`taste/dredge-ui/index.html`)

Two distinct modes, zero glassmorphism blur, zero soft drop shadows, `0–2px` sharp corners:

1. **Dark Nautical Manifest HUD** (inventory, crafting, fishing, prompts, sundial):
   - Ground `#171317`, recessed wells `#050507`, card fill `#1d1b1e`.
   - Headers & primary CTAs: deep oxblood `#482320` (hover `#612f2b`, active `#783a35`).
   - Framing: `1px solid #8d7e73` (weathered brass) and `rgba(202,186,188,0.28)` dividers.
   - Spatial cargo grid: `42–44px` square cells, `#2e3132` fill, `1px #473d3a` inset border, `2px` gap;
     focused item gets `#f2efe9` crisp border + bracket feel.
   - Fishing timing ring: `#050507` well, `#3d1d1b` ring track, `#76d37c` hit zone, `#cbbba0` `1.5px`
     inner/outer brass rings, `#fafaef` needle.
   - Habitat / zone pennants (pointed left notch): Coastal `#3c357b`, Shallow `#2f7a73`, Oceanic `#2b6388`,
     Abyssal `#6d4e75`, Trench `#7e343f`, Corrupted `#8a5629`.
   - Region arrival banners & top sundial: horizontal black gradient fade (`transparent → rgba(5,5,7,0.9) → transparent`)
     bounded by `1px` brass top/bottom rules.
2. **Parchment Survey Screens** (world map & field guide):
   - Paper ground `#d2c7b2` (aged inset `#bcb392`), `1px` `#73947b` survey grid lines (`A–S`, `1–15`),
     charted islands `#98a58c` with `2.5px` `#5c5948` coastal ink outline, body ink `#292a2b`.
3. **Open-Licence Fonts** (loaded once in `index.html`):
   - **`Barlow Condensed`** (`500, 600, 700`): HUD tabs, region banners, clock numerals, action prompts,
     pennant tags (`+0.04em` to `+0.09em` tracking, uppercase on headers/tags).
   - **`Alegreya`** (`500, 500i, 700`): landmark titles, journal/whisper cues, map island labels, crafting descriptions.

> Implementation shader recipes (lighting model, fog, water, time of day, post, beam) are in
> **`08_LOOK_RESEARCH.md`**. UI CSS and tokens can be lifted directly from **`taste/dredge-ui/index.html`**.

## 5. Signature shots (acceptance targets for M2 look sign-off)

Each milestone touching visuals must render these from fixed debug cameras (`?shot=1..5`), save PNGs
via `npm run shots`, and compare side-by-side against `taste/dredge-world/` and `reference/`:

1. **Clear noon coast (`?shot=1`):** basalt rocks (`#414141`), ochre turf (`#7d5c3b`), ruined lighthouse,
   `#557e90` sea fading seamlessly into `#bbc0c3` horizon mist (compare with `reference/presskit/5_.png`).
2. **Dusk / crimson gloam (`?shot=2`):** boat wake ribbons, `#664b44 → #8c8686` sky-fog lock, buoy and
   lighthouse lantern cores igniting (compare with `reference/dusk.jpg` & `reference/presskit/7_.png`).
3. **Night headlamp pool (`?shot=3`):** `#29282c` murky night air, `#172727` dark water, `#3f6654`
   N·L-free lamp pool ahead of the bow, `#2bbdab` disturbed-water flecks (compare with `reference/night-lantern.jpg`).
4. **Headland lighthouse beam (`?shot=4`):** striped tower on a faceted basalt cliff, `#fafaef / #fedda7`
   volumetric cone sweeping the fog (compare with `reference/lighthouse.jpg`).
5. **Carved harbour & outpost (`?shot=5`):** player-carved cliff cove with grid-snapped timber dock,
   stone hut and player-built cobble lighthouse (compare with `taste/dredge-world` Application piece).

## 6. Asset strategy

- **Everything procedural/code-built** for MVP: terrain, water, sky, building pieces, boats, lighthouse
  structures, basalt rocks, skewed stacked-cone pines, fish shapes, SVG/canvas cargo icons.
- Audio: CC0 coastal ambience (waves, gulls, timber creak) + procedural WebAudio night drones & panic whispers.
