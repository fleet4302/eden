# 04 — World Generation

All functions are pure in `(seed, x, y, z)` and live in `src/world/` so workers can import them.

## 1. Layers (2D climate fields, sampled per column)

| Field | Noise | Scale (wavelength) | Purpose |
| --- | --- | --- | --- |
| `continentalness` | fBm 5 oct, **domain-warped** | ~6000 m | < 0 ocean, > 0 land. Defines continents vs seas. |
| `erosion` | fBm 4 oct | ~1500 m | Flat moors vs jagged highlands |
| `ridges` | ridged noise | ~800 m | Mountain spines, sea stacks |
| `temperature` | fBm 3 oct | ~3000 m | Biome pick (+ latitude-free; infinite) |
| `humidity` | fBm 3 oct | ~2500 m | Biome pick |
| `strangeness` | fBm 2 oct + **distance from spawn** | ~4000 m | Corruption overlay; rises with distance |

Tuning targets: the spawn is forced onto a coast (search outward from origin for
`continentalness ∈ [0.02, 0.08]`). A typical continent is 2–6 km across; typical seas between them are
0.5–2 km with island chains (continentalness near 0 + ridges → islands/stacks).

## 2. Base height and density

```
h(x,z) = spline(continentalness)       // ocean floor -40 … coastline 0 … inland +20
       + spline(erosion) * ridges * 90 // mountains up to ~ +150
       + detail fBm (±3 m)
density(x,y,z) = (y - h(x,z))                         // negative below surface
               + overhangNoise3D(x,y,z) * cliffMask   // only on steep/coastal cliffs, ±6 m
               - caveCarve(x,y,z)                      // worm caves, limited to below h-4
```

- Use splines (piecewise-linear tables in `biomes.ts`) so designers can tune the coastline shape.
- **Coastal cliffs:** where the slope of h near sea level is high, add 3D noise → overhangs and sea
  caves (Dredge's dramatic rocks).
- **Sea stacks:** ridges × (continentalness near 0) → tall rock pillars in the shallows.
- Caves: two 3D noises, carve where both |n| < t ("spaghetti"), only inland and below y = -2 near the coast.
- Clamp density to ±8 for storage/quantisation.

## 3. Biomes and materials

Biome = f(temperature, humidity, continentalness, erosion, height). The material for a voxel depends
on biome + depth below the surface + slope:

| Biome | Where | Surface / sub-surface | Props |
| --- | --- | --- | --- |
| Shingle Coast | land, h 0–4 | sand/shingle / rock | driftwood, kelp piles, crab rocks |
| Basalt Cliffs | coast, high slope | basalt / basalt | sea birds, nests |
| Pine Highlands | cool, humid, high | grass / dirt / rock | low-poly pines |
| Peat Moor | cool, dry, flat | moor grass / mud | standing stones, heather |
| Salt Marsh | warm, wet, h -1–2 | mud / dirt | reeds, dead trees, shallow pools |
| Kelp Shallows | ocean, depth 0–15 | sand | kelp, fishing spots |
| Open Sea | depth 15–40 | sand/rock | fishing spots, wrecks |
| Deep Trench | ridges inverted, depth > 60 | basalt | abyssal fishing, glowing things |

Steep slopes (> 40°) always use rock/basalt. Peaks above +120 m are snow.
`strangeness` > 0.6 → corruption: desaturated purple tint, twisted dead trees, more aberrant fish,
denser night fog, black iron ore.

## 4. Props (trees, rocks, kelp)

- Placed in a **separate deterministic pass** per chunk column using jittered grid points (cell
  4–8 m by biome) + `hash32(seed, cellX, cellZ, PROP)` + density threshold; ground height found by
  sampling the density along y.
- Rendered as `InstancedMesh` per prop type per chunk.
- Trees are harvestable entities (chop → logs; record removal as an edit so they don't regrow…
  or regrow after N days; decide in M5).

## 5. Structures (POIs)

Deterministic "region" placement so structures never depend on chunk load order:

```
for region (rx, rz) of size R (e.g. 512 m for lighthouses):
   candidate = regionOrigin + hash-jitter within the region (keep an 64 m margin)
   accept if predicate(candidate) (sample climate fields only, cheap)
```

| Structure | Region size | Predicate | Contents |
| --- | --- | --- | --- |
| Ruined lighthouse | 768 m | coastline (continentalness ≈ 0.0–0.05) on a headland (local height max), slope ok | tower (pieces), keeper's hut, chest, oil, journal note |
| Abandoned dock | 384 m | shore, gentle slope | dock posts, shed, boat slip, crate loot |
| Shipwreck | 512 m | ocean depth 4–30 | hull pieces, loot chest, rare fishing spot |
| Standing stones | 1024 m | moor/highland | lore + panic effect |
| Sea cave | 512 m | basalt cliffs | carved via density (stamp) + loot |

- Structures are **templates** in the building-piece format (`structures/*.json`), stamped into the
  chunk's block layer + density edits (to flatten foundations) during generation. Any chunk the
  template overlaps computes the same stamp, which gives determinism without neighbour coordination.
- A "ruined" variant randomly removes 20–50% of the pieces (hashed), biased to upper floors.

## 6. Fishing spots and resources

- Fishing spots: jittered grid (64 m) in water, filtered by depth band; species table per biome × depth band × time.
- Ore: from 3D noise blobs in rock materials: copper (shallow), iron (mid), black iron (corrupted, deep).
  Exposed ore is visible as a distinct vertex-colour material in the terrain.

## 7. Water

Sea level is a constant y = 0. Inland lakes/rivers are out of MVP (marsh pools at sea level are fine).
Terrain below 0 that's open to the air is drawn under the water plane. Caves below sea level are
dry in MVP (known limitation; document it).
