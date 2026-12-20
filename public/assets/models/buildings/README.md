# Building Models (`public/assets/models/buildings/`)

Drop optimized `.glb` files here (max **2 MB** per model, Meshopt or Draco compressed, Y-up, meters or normalized automatically by `RealModel`):

- `house.glb` — Residential memory house / cottage (also accepts `house-lod1.glb`)
- `cafe.glb` — Corner tea stall / café
- `school.glb` — Neighborhood school / library (also used as base fallback for college/university if unprovided)
- `station.glb` — Train station / twilight platform pavilion
- `monument.glb` — Memorial column / civic monument
- `lighthouse.glb` — Coastal harbor lighthouse
- `observatory.glb` — Small dome observatory
- `garden.glb` — Garden gazebo / pergola pavilion
- `lake.glb` — Pond dock / wooden pier structure

Recommended sources (CC0 or CC-BY only, no NC/ND): Poly Haven, Quaternius, Kenney, Sketchfab.
Run `npm run assets:optimize` and `npm run assets:check` after adding files, and log attribution in root `CREDITS.md`.
