# 08 — Look Research: how Dredge gets its look, and how we rebuild it in three.js

> Research pass by the planner. Confidence: **[S]** = stated by the developers or in a developer
> write-up; **[C]** = community analysis; **[E]** = our engineering recommendation.
> Sources: Unity case study of DREDGE, Game Developer interviews/postmortem (Joel Mason; Mikey
> Bastiaens on The Pale Reach shaders), Reddit shader analysis. The search tool became unavailable
> partway through, so the GDC/80.lv deep dives were not reached; the user's screenshots + extract-taste
> fill that gap.

## 1. Findings

| # | Finding | Conf. | What it means for us |
| --- | --- | --- | --- |
| F1 | Shape is carried by **crisp, hard-edged geometry**, "deceptively high-poly in places" where silhouettes matter; inspired by 2D illustration. | S | Faceted surface nets are right. Spend triangles on **silhouettes** (cliff edges, lighthouse, boat) and not on flat areas. |
| F2 | Texturing is **clean stylised gradients / hand-painted**, not PBR noise; atlased. | S | Vertex colours + **world-space gradient** (darker low, lighter high on each face/prop) instead of textures. One atlas/palette texture at most. |
| F3 | Lighting is **flattened**: custom lighting that leans on light colour × attenuation and downplays N·L form shading. | C | Use a **custom lighting model** (below), not stock `MeshStandardMaterial`. Facets still read, but softly. |
| F4 | Water: a big **multi-channel mask** drives foam/ripples, depth visibility, and gameplay (calm water near shores, monsters emerging). | S | Our equivalent: **scene-depth texture** for depth/foam + a procedural **shore-distance** term to calm waves near land. |
| F5 | Water look/feel took **~6 months of weekly tweaks**. | S | Budget for it: put every water parameter on lil-gui and in `timeOfDay.ts`; expect iteration after M2. |
| F6 | **Water physics never pushes the boat**; position is the player's choice. | S | Matches 03 §8: buoyancy is visual only (bob/pitch/roll). No drift. |
| F7 | Transparency/refraction shaders are **used sparingly** (perf on Switch). | S | Water is the only refractive/transparent big surface. No refraction pass: fake depth with colour. |
| F8 | Distant islands and monsters **emerge from fog/depth** and never pop. | S | Fog must reach 100% before the chunk unload distance; underwater shapes fade with depth (water colour over them). |
| F9 | Panic drives **colour grade, vignette and chromatic aberration** through camera volumes. | C | Our post stack takes a single `panic01` uniform that drives all of them. |
| F10 | Biome mood comes from **per-region fog colour/density and water tone**. | S | Biomes contribute an offset to the TimeOfDay result (blend over ~100 m). |

## 2. Recipes (implementation guidance for the build agent)

### R1 — "Eden Lit" material (replaces MeshStandard everywhere) [E]
Use `MeshLambertMaterial` or `ShaderMaterial` patched via `onBeforeCompile`, or a small custom shader shared by terrain, pieces and props:

```glsl
// inputs: vColor (vertex colour), N = face normal (flat), world pos, uniforms from TimeOfDay
float ndl     = dot(N, uSunDir);
float wrapped = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);   // uWrap ≈ 0.5
float facet   = mix(1.0, wrapped, uFacetStrength);               // uFacetStrength ≈ 0.35 (flat look); tune
float shadow  = getShadowMask();                                  // follow-shadow, softened
vec3  ambient = mix(uHemiGround, uHemiSky, N.y * 0.5 + 0.5);
vec3  light   = ambient + uSunColor * facet * mix(1.0, shadow, uShadowStrength);
// point lights: colour × attenuation only, NO N·L (F3): bubbles of warm light
for (int i = 0; i < 8; i++) light += uPL[i].color * attenuation(uPL[i], wpos);
vec3  col     = vColor * light;
col = applyHeightGradient(col, wpos.y);   // F2: slight darkening toward the base of objects
col = applyEdenFog(col, wpos);            // shared fog
```

- `uFacetStrength` is the most important look knob: 0 = fully flat (Dredge-like), 1 = full
  Lambert (generic low-poly). Start at 0.35; compare with the screenshots.
- Point lights without N·L give Dredge's "pool of lamp light" look and are cheaper. Use a custom
  uniform array for the 8-light pool, not three's light system (avoids shader recompiles when the count changes).

### R2 — Fog [E]
```glsl
float d     = length(wpos - cameraPos);
float fogD  = 1.0 - exp(-pow(d * uFogDensity, 2.0));                 // exp²
float fogH  = exp(-max(wpos.y - uSeaLevel, 0.0) * uHeightFalloff);  // denser near the sea
float fog   = clamp(fogD * mix(1.0, 1.0 + uHeightBoost, fogH), 0.0, 1.0);
fog *= fogHoleFactor(wpos);   // lit lighthouses thin the fog (up to 8 holes)
col  = mix(col, uFogColor, fog);   // uFogColor == sky horizon colour, always
```
- Sky shader uses the **same** `uFogColor` at the horizon, blended up to zenith; the sea fades to it too.
- Fog banks: a slow 2D noise in world xz modulates `uFogDensity` locally (cheap, no volumetrics).
- Unload distance > the distance where fog reaches 0.99 (F8). Check this in the debug overlay.

### R3 — Water [E]
- Geometry: camera-following radial grid, snapped. Vertex: sum of 3–4 Gerstner waves, amplitude ×
  `shoreCalm` (F4). Compute `shoreCalm` from the scene depth difference in the fragment shader for
  colour; for vertices, use a coarse per-chunk "min terrain height" texture or simply scale
  amplitude by distance-to-terrain sampled from a low-res heightmap the ChunkManager keeps (64×64
  around the player, updated as chunks load).
- Fragment:
  - `waterDepth = linearSceneDepth − linearFragDepth` (needs a depth pre-pass target).
  - Colour: `mix(uShallow, uDeep, 1 − exp(−waterDepth · uAbsorb))`. Deep water goes to near black (abyss).
  - Shore foam: `smoothstep(uFoamW, 0, waterDepth)` broken up by scrolling noise → soft stylised line.
  - Fresnel toward `uFogColor`/sky, **no reflections**. A specular sun glint only as a soft blob by day.
  - Lantern light on the water: the same 8-light pool, attenuation only, plus a slight noise sparkle.
  - Fog applied last.
- **Wake:** a trail ribbon mesh behind the boat (fading alpha), no simulation.
- Underwater shapes (Something Below): drawn **before** the water, so water colour and depth
  absorption hide them naturally (F8).

### R4 — Time of day [E]
- `timeOfDay.ts` = an array of keyframes (t ∈ 0..1) each with: zenith, horizon/fog, sun colour+intensity,
  sun elevation, hemi sky/ground, fog density, water shallow/deep/foam, exposure, grade LUT weight.
- Linear interpolation in **linear colour space**; biome offsets (F10) added after.
- Keyframes: midnight 0.0, pre-dawn 0.2, dawn 0.25, morning 0.3, noon 0.5, golden 0.68, dusk 0.73,
  blue hour 0.77, night 0.82. Dusk and dawn are short and saturated; night is long and flat.

### R5 — Post and panic [E]
Order: Render → Bloom (luminance threshold ≈ 0.9, only emissives/lanterns cross it) → LUT grade
(day LUT ↔ night LUT by time) → panic pass → vignette → grain.
`panic01` drives: desaturation (0 → 40%), vignette darkness (0.35 → 0.8), chromatic aberration
offset (0 → 0.006), slow UV wobble (sin noise, 0 → 0.003), and at > 0.8 a periodic pulse.
Use `prefers-reduced-motion` / a setting to disable wobble.

### R6 — Lighthouse beam [E]
Open cone mesh (no caps) from the lantern, additive, `depthWrite=false`; fragment alpha = radial
falloff × length falloff × `(1 − fog-visibility)`-boost so it *glows more in fog*; soft-particle
fade against scene depth to avoid hard intersections. Rotates at 1 rev / 8 s. A ground/sea "sweep
spot" (projected decal or the nearest SpotLight) sells it.

### R7 — Geometry style rules [E]
- Terrain triangles ~1 m, vertex jitter ±0.08 m (already in 03).
- Props: chunky, asymmetric, slightly exaggerated (F1). Pines = 3–4 stacked skewed cones, rocks =
  low-poly icospheres with random vertex scale, kelp = bent ribbons.
- Every prop gets the height gradient (F2) and the shared fog/lighting material. **One material per
  category**, vertex colours for variation, so draw calls stay instanced.

## 3. What still needs the screenshots
- Exact colours per time of day, fog density by eye (how far you see at noon vs night).
- How flat the lighting really is (`uFacetStrength`), and shadow darkness.
- Foam width/shape, water shallow→deep ramp.
- UI: panel colours, borders, type, cargo-grid line style.
These go into `taste/dredge-world/` and `taste/dredge-ui/`, and then into `src/data/palette.ts` + `timeOfDay.ts`.
