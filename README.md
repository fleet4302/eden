# LANTERNFALL _(codename: EDEN)_

An infinite, procedurally generated coastal survival-builder in **Three.js + TypeScript** — combining smooth diggable **Surface Nets** terrain, 3D flowing cell-water rivers and lakes, **Rapier** rigid-body buoyancy, and a faceted low-poly atmospheric look inspired by *Dredge*.

---

## Current Playable State (M0 – M5 Checkpoint)

- **Infinite Island & Mainland World (`M1`, `M4.1`):** Deterministic web-worker terrain meshing (32³ chunks, zero-seam 1 m surface nets) with overhanging basalt cliffs, sea stacks, deep trenches, 2.2 km far-horizon silhouettes, meandering river networks, rapids, waterfalls, and mountain basins.
- **Measured Atmospheric Look (`M2`):** Custom flattened *Eden Lit* shader (`uFacetStrength = 0.32`, N·L-free point-light lamp pools), horizon-locked sky/fog dome across a 24-minute day/night cycle, Gerstner ocean swell with depth absorption & 2-step shoreline foam, rotating headland lighthouse beam, follow shadows, and bloom/grade/grain post-processing.
- **First/Third-Person Controller & Smooth Terraforming (`M3`):** Walk, sprint, jump, swim, dive, carve tunnels and harbours, or build land bridges with a 1.5 m spherical density brush; full IndexedDB autosave per seed + mobile LAN touch controls.
- **3D Cell Water & Rapier Physics (`M4.2`, `M4.3`):** Digging into a lake bank or river channel pours 3D cell water into trenches and shafts; `@dimforge/rapier3d-compat` simulates rigid-body logs and crates floating downstream with current drag.
- **Biomes, Wind-Swayed Flora & Ambient Life (`M5` in progress):** Grassland, moor, salt marsh, ancient forest, desert, pine highlands, alpine snow, and blighted land; instanced wind-swayed trees, boulders, scrub, driftwood, and thick grass fields with solid trunk/boulder collision, fireflies, midges, falling leaves, drifting ash, gulls, and crows.

---

## Play (Quick Start on Any PC)

1. Install **[Node.js 20+](https://nodejs.org)**.
2. Clone this repo and double-click **`play.cmd`** _(or run `npm install` then `npm run play`)_.

The game builds, starts a local LAN server, and opens in your browser. Any phone or tablet on the same Wi-Fi can open the printed `http://<LAN-IP>:...` address with full touch controls.

## Controls

| Action | PC | Phone / Touch |
| --- | --- | --- |
| Move | `W A S D` | Left virtual stick |
| Look | Mouse (click canvas to lock) | Drag right half of screen |
| Jump / Swim up | `Space` | **Jump** |
| Dive / Fly down | `Q` or `C` | **Dive** |
| Sprint | `Shift` | **Sprint** |
| Dig terrain | Hold **Left Mouse** | Hold **Dig** |
| Fill terrain | Hold **Right Mouse** | Hold **Fill** |
| Cycle fill material | Mouse wheel | Tap material pill |
| First / Third person | `F5` | **View** |
| Build mode on/off | `B` | **Build** |
| Place piece (hold to keep placing) | left mouse | **Dig** |
| Build wheel (pick a group) | hold right mouse, push toward it | **Fill**, then tap |
| Next type in the group | `F` or mouse wheel | **Type** |
| Turn the piece | `R` | **Turn** |
| Open / close a door | `E`, or click it | tap **Dig** on it |
| Hit a plant or rock (gather) | hold left mouse on it | hold **Dig** on it |
| Pick up a log, reeds, shells, flowers | `E` | **Use** |
| Pack and crafting | `Tab` or `I` (drag items, right-click or `R` to turn; **Sort**; tap a recipe to make it) | **Pack** (drag items, **Turn**, **Sort**, **Close**) |
| Menu and settings (UI style, quality, look speed) | `Esc` or `P` | **Menu** |
| Hotbar slot | `1` to `6` | tap the slot |
| Starter tools _(dev)_ | `K` | - |
| Toggle debug fly cam _(dev)_ | `V` | Double-tap **Jump** |
| Drop physics log / crate _(dev)_ | `G` / `H` | Debug GUI (`?debug=1`) |
| Toggle perf HUD | `` ` `` (backtick) or `?perf=1` | `?perf=1` |

Digging with bare hands is slow and cannot break rock; better shovels come with crafting. In build mode pick **Hammer** on the wheel to remove pieces. `npm run buildtest` builds a hut and checks it. Pieces go up as twig for sticks; the Hammer group has an upgrade type (wood for planks, then stone) and a remove type. Workbench and furnace are placed from the Station group.

Worlds autosave to IndexedDB every 30 seconds and whenever you switch/close the tab.

---

## Developing & Multi-PC Workflow

- **`dev.cmd`** _(or `npm run dev` / `npm run phone`)_ — starts the Vite dev server with hot reload and the `lil-gui` tuning panel (`?debug=1`).
- **`ship.cmd "commit message"`** — runs `npm install`, `npm run check`, `npm run build`, commits, and pushes straight to `origin`.
- **Verification & visual QA:**
  - `npx playwright install chromium` _(run once on a new PC to enable headless browser tests & shots)_
  - `npm run check` — TypeScript strict check + ESLint + Prettier + Vitest suite
  - `npm run playtest` _(or `npm run playtest -- --quick`)_ — automated end-to-end browser playtest (walking, tunnelling, bay-filling, lake breaching, river buoyancy, save/reload, touch UI)
  - `npm run flytest -- --headed` — 5 km straight-line streaming, hitch, and GPU memory disposal benchmark
  - `npm run shots` — renders deterministic `1920×1080` signature shots into `shots/`
  - `npm run worldmap` — renders a top-down biome + river drainage map

---

## Agent Handoff & Documentation Map

Picking up development with an AI coding agent on another machine? Point the agent at **[`AGENTS.md`](AGENTS.md)** and **[`docs/00_HANDOFF.md`](docs/00_HANDOFF.md)** first:

- [`AGENTS.md`](AGENTS.md) — Top-level agent rules
- [`docs/00_HANDOFF.md`](docs/00_HANDOFF.md) — **Start here:** reading order, current milestone checkpoint, locked architecture rules, and new-PC setup
- [`docs/PROGRESS.md`](docs/PROGRESS.md) — Complete engineering decision log & milestone-by-milestone status (`M0` through `M5`)
- [`docs/05_ROADMAP.md`](docs/05_ROADMAP.md) — Full 16-milestone roadmap (`M0`–`M16`) with acceptance criteria
- [`docs/01_GAME_DESIGN.md`](docs/01_GAME_DESIGN.md) — Core pillars, survival loop, lighthouses, spatial cargo
- [`docs/02_ART_DIRECTION.md`](docs/02_ART_DIRECTION.md) & [`docs/08_LOOK_RESEARCH.md`](docs/08_LOOK_RESEARCH.md) — Measured palettes, time-of-day keyframes, and custom GLSL recipes
- [`docs/03_TECH_ARCHITECTURE.md`](docs/03_TECH_ARCHITECTURE.md), [`docs/04_WORLDGEN.md`](docs/04_WORLDGEN.md), [`docs/06_DATA_SCHEMAS.md`](docs/06_DATA_SCHEMAS.md), [`docs/07_OPEN_QUESTIONS.md`](docs/07_OPEN_QUESTIONS.md)
- [`taste/dredge-world/index.html`](taste/dredge-world/index.html) & [`taste/dredge-ui/index.html`](taste/dredge-ui/index.html) — Self-contained interactive visual & UI taste canvases (open directly in any browser)
