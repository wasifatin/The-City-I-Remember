# PBR Material Textures (`public/assets/textures/`)

Each material has its own subfolder containing tileable PBR maps (`.ktx2` preferred, `.webp` fallback, max **4 MB** per texture set):

- `brick/` — Red/weathered brick masonry
- `plaster/` — Stucco / architectural lime plaster
- `roof-tiles/` — Terracotta / slate roof shingles
- `cobblestone/` — Street and plaza cobblestones
- `grass/` — Lawn / park turf
- `asphalt/` — Roadway asphalt
- `sand/` — Shoreline sand / gravel
- `wood/` — Timber planks (bridges, benches, docks)
- `metal/` — Painted / brushed iron & brass
- `water-normal/` — Seamless water normal map (only `normal.ktx2` / `normal.webp` needed)

Expected filenames inside each subfolder:
- `color.ktx2` (or `color.webp`) — sRGB base color / albedo
- `normal.ktx2` (or `normal.webp`) — OpenGL normal map (`NormalGL`)
- `roughness.ktx2` (or `roughness.webp`) — Linear roughness
- `ao.ktx2` (or `ao.webp`) — Linear ambient occlusion
- Optional: `displacement.ktx2` (or `displacement.webp`)

Recommended sources (CC0): ambientCG (`https://ambientcg.com`), Poly Haven (`https://polyhaven.com/textures`).
Run `npm run assets:textures` to batch-convert source maps from `assets-src/textures/` into 1k/2k KTX2 or WebP.
