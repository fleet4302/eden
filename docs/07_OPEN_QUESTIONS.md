# 07 — Open Questions & Defaults for the Build Agent

## Reference Screenshots & Taste Extraction — COMPLETE

- **9 gameplay captures** are stored in `reference/` (`day-sea.jpg`, `day-town.jpg`, `dusk.jpg`,
  `lighthouse.jpg`, `map.jpg`, `night-lantern.jpg`, `panic.jpg`, `ui-cargo.jpg`, `ui-fishing.jpg`).
- **9 high-res (4K–8K) official press-kit renders** are stored in `reference/presskit/` (`5_.png`,
  `6_.png`, `7_.png`, `9_.png`, `10_.png`, `12_.png`, `14_.png`, plus key art).
- **Measured live taste canvases** are built and verified in:
  - `taste/dredge-world/index.html` — measured day/dusk/night/panic palettes, sky-fog-sea lock,
    flattened facet response (`uFacetStrength = 0.32`), water depth/foam anatomy, and an interactive
    animated headland lighthouse scene.
  - `taste/dredge-ui/index.html` — measured dark oxblood/brass manifest HUD (`#171317` / `#482320` /
    `#8d7e73`), interactive 6×5 spatial cargo grid + live timing-ring minigame, top sundial + panic eye,
    parchment chart grid (`#d2c7b2` / `#73947b`), and EDEN crafting/fuel panel application.
- Both `reference/` and `taste/**/source.*` are git-ignored and **must never be committed or shipped**.

## Decisions & Active Defaults (build agent: use **bold defaults** immediately; do not block)

| # | Question | Active Default |
| --- | --- | --- |
| Q1 | Title / working name | **Keep `EDEN` in package/repo names; display title configurable in `src/data/config.ts` (default `"LANTERNFALL"`)** |
| Q2 | Camera on foot vs boat | **First person on foot + `F5` third-person toggle; high Dredge-style chase cam when Piloting a boat** |
| Q3 | Day/night cycle length | **24 min real time (16 min day/dusk, 8 min night)** |
| Q4 | Death penalty | **Drop pack cargo in a floating/shore crate beacon at death spot; respawn at last lit lighthouse or bed** |
| Q5 | Trees regrow? | **Yes, after 3 in-game days when the chunk reloads** |
| Q6 | Audio source | **Procedural WebAudio wind/wave/drone synth in MVP + hook for CC0 `.ogg` beds** |
| Q7 | Difficulty modes | **Standard mode + `"Calm Seas"` toggle in settings (disables creature attacks & caps panic)** |
| Q8 | Target hardware | **Desktop browser (WebGL2), 60 fps @ 1080p on M1 / GTX 1060; Chrome/Edge primary, Firefox supported** |
| Q9 | Git hosting / deploy | **Local git repo; static Vite build (`npm run build`) ready for Vercel / Netlify / itch.io** |
