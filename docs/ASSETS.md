# Ultra Realistic Mode — Asset Shopping List & Pipeline Guide

The City I Remember runs immediately with zero downloaded assets (the built-in procedural city renders as the default fallback). Dropping any optimized `.glb`, PBR texture set, or `.hdr` file listed below into `public/assets/` activates it automatically in **Realistic** mode — no code changes required.

## Licence Policy
- **Allowed**: **CC0**, **CC-BY** (record author, URL, licence, and attribution in root `CREDITS.md`), **MIT / Apache-2.0** (decoders), and **Mixamo** (in-app use only; never resell/redistribute standalone assets).
- **Disallowed**: **NonCommercial (NC)**, **No-Derivatives (ND)**, or unlicensed/ripped assets. `npm run assets:check` rejects NC/ND entries.

---

## Asset Shopping List

### Buildings (`public/assets/models/buildings/`, max 2 MB each, textures ≤ 2048 px)

| Manifest ID | File | Recommended Source & Exact Search Terms | Target Tris | Texture Size |
| --- | --- | --- | --- | --- |
| `house` | `house.glb` (+ optional `house-lod1.glb`) | Kenney `"City Kit Suburban"` / Quaternius `"Suburban House"` / Sketchfab `"cozy brick house cc0"` | 4k–15k (LOD1: 1k–3k) | 1024–2048 |
| `cafe` | `cafe.glb` (+ optional `cafe-lod1.glb`) | Kenney `"City Kit Commercial"` / Sketchfab `"corner cafe awning cc0"` | 5k–15k (LOD1: 1k–3k) | 1024–2048 |
| `school` | `school.glb` (+ optional `school-lod1.glb`) | Kenney `"City Kit Commercial"` / Sketchfab `"small school building brick cc0"` | 6k–20k (LOD1: 1k–4k) | 1024–2048 |
| `station` | `station.glb` (+ optional `station-lod1.glb`) | Sketchfab `"vintage train station platform cc0"` / Kenney `"Train Kit"` | 8k–25k (LOD1: 2k–5k) | 1024–2048 |
| `monument` | `monument.glb` | Poly Haven / Sketchfab `"stone obelisk memorial monument cc0"` | 2k–10k | 1024–2048 |
| `lighthouse` | `lighthouse.glb` | Sketchfab `"coastal lighthouse tower cc0"` / Quaternius `"Lighthouse"` | 3k–12k | 1024–2048 |
| `observatory` | `observatory.glb` | Sketchfab `"astronomical observatory dome cc0"` | 4k–15k | 1024–2048 |
| `garden` | `garden.glb` | Poly Haven `"wooden gazebo"` / Sketchfab `"garden pergola pavilion cc0"` | 3k–12k | 1024 |
| `lake` | `lake.glb` | Poly Haven / Sketchfab `"wooden lake pier dock cc0"` | 2k–8k | 1024 |

### Nature (`public/assets/models/nature/`, max 2 MB each, textures ≤ 1024 px)

| Manifest ID | File | Recommended Source & Exact Search Terms | Target Tris | Texture Size |
| --- | --- | --- | --- | --- |
| `tree-oak` | `tree-oak.glb` (+ optional `tree-oak-lod1.glb`) | Poly Haven `"jacaranda tree"` / Quaternius `"Stylized Nature Oak"` | 3k–12k (LOD1: 500–2k) | 1024 (alpha leaf cards) |
| `tree-pine` | `tree-pine.glb` (+ optional `tree-pine-lod1.glb`) | Quaternius `"Stylized Nature Pine"` / Poly Haven `"pine tree"` | 2k–10k (LOD1: 500–1.5k) | 1024 (alpha leaf cards) |
| `bush` | `bush.glb` | Poly Haven `"shrub"` / Quaternius `"Stylized Nature Bush"` | 500–3k | 512–1024 |
| `flowers` | `flowers.glb` | Poly Haven `"flower patch"` / Kenney `"Nature Kit flowers"` | 300–2k | 512–1024 |
| `rock` | `rock.glb` | Poly Haven `"mossy rock"` / `"boulder"` | 500–3k | 1024 |

### Props & Cars (`public/assets/models/props/`, max 2 MB each, textures ≤ 1024 px)

| Manifest ID | File | Recommended Source & Exact Search Terms | Target Tris | Texture Size |
| --- | --- | --- | --- | --- |
| `bench` | `bench.glb` | Poly Haven `"park bench"` / Kenney `"City Kit bench"` | 500–3k | 1024 |
| `lamp` | `lamp.glb` | Poly Haven `"street lamp"` / `"vintage lamp post"` | 500–4k | 1024 |
| `bin` | `bin.glb` | Poly Haven `"trash can"` / Kenney `"City Kit trash"` | 300–1.5k | 512–1024 |
| `hydrant` | `hydrant.glb` | Poly Haven `"fire hydrant"` / Sketchfab `"fire hydrant cc0"` | 400–2k | 512–1024 |
| `car-01`..`car-04` | `car-01.glb` ... `car-04.glb` | Kenney `"Car Kit"` / Sketchfab `"city sedan hatchback cc0"` | 3k–12k each | 1024 |
| `fence` | `fence.glb` | Kenney `"City Kit fence"` / Poly Haven `"wooden fence"` | 200–1.5k | 512–1024 |

### Animals (`public/assets/models/animals/`, max 2 MB each, textures ≤ 1024 px)

| Manifest ID | File | Recommended Source & Exact Search Terms | Target Tris | Notes |
| --- | --- | --- | --- | --- |
| `cat` | `cat.glb` | Quaternius `"Ultimate Animated Animals Cat"` | 1k–5k | Include `Idle`, `Walk` clips |
| `dog` | `dog.glb` | Quaternius `"Ultimate Animated Animals Dog"` | 1.5k–6k | Include `Idle`, `Walk` clips |
| `pigeon` | `pigeon.glb` | Sketchfab `"pigeon animated cc0"` / Quaternius `"Bird"` | 500–2.5k | Include `Idle`, `Walk`/`Fly` clips |
| `cow` | `cow.glb` | Quaternius `"Ultimate Animated Animals Cow"` | 2k–7k | Include `Idle`, `Walk` clips |
| `goat` | `goat.glb` | Quaternius `"Farm Animal Pack Goat"` / Sketchfab `"goat cc0"` | 1.5k–6k | Include `Idle`, `Walk` clips |

### People (`public/assets/models/people/`, max 2 MB each, textures ≤ 1024 px)

| Manifest ID | File | Recommended Source & Exact Search Terms | Target Tris | Notes |
| --- | --- | --- | --- | --- |
| `citizen-01`..`06` | `citizen-01.glb` ... `citizen-06.glb` | Mixamo `"Characters"` (with `Idle`, `Walking` FBX w/ skin) or Quaternius `"Universal Base Characters"` | 3k–10k each | Normalized to `0.65` units height |
| `player` | `player.glb` | Mixamo character + `Idle`, `Walking`, `Running`, `Waving` FBX w/ skin | 5k–15k | Normalized to `0.65` units height |

### PBR Texture Sets (`public/assets/textures/<folder>/`, max 4 MB per folder)

Download **Color**, **NormalGL**, **Roughness**, and **AmbientOcclusion** (`.ktx2` preferred, `.webp` fallback).

| Manifest ID | Folder | ambientCG / Poly Haven Search Terms | Target Size |
| --- | --- | --- | --- |
| `tex-brick` | `brick/` | ambientCG `"Bricks059"` / Poly Haven `"red brick"` | 1k / 2k |
| `tex-plaster` | `plaster/` | ambientCG `"Plaster001"` / Poly Haven `"white plaster"` | 1k / 2k |
| `tex-roof-tiles` | `roof-tiles/` | ambientCG `"RoofingTiles004"` / Poly Haven `"clay roof tiles"` | 1k / 2k |
| `tex-cobblestone` | `cobblestone/` | ambientCG `"PavingStones092"` / Poly Haven `"cobblestone"` | 1k / 2k |
| `tex-grass` | `grass/` | ambientCG `"Grass004"` / Poly Haven `"park grass"` | 1k / 2k |
| `tex-asphalt` | `asphalt/` | ambientCG `"Asphalt012"` / Poly Haven `"worn asphalt"` | 1k / 2k |
| `tex-sand` | `sand/` | ambientCG `"Ground054"` / Poly Haven `"beach sand"` | 1k / 2k |
| `tex-wood` | `wood/` | ambientCG `"WoodPlanks019"` / Poly Haven `"weathered planks"` | 1k / 2k |
| `tex-metal` | `metal/` | ambientCG `"Metal032"` / Poly Haven `"brushed iron"` | 1k / 2k |
| `tex-water-normal` | `water-normal/` | Poly Haven / ambientCG `"water normal seamless"` (`normal` only) | 1k |

### HDRI Skies (`public/assets/hdri/`, max 6 MB each)

| Manifest ID | Files | Poly Haven HDRI Search Terms |
| --- | --- | --- |
| `hdri-day` | `day-2k.hdr`, `day-1k.hdr` | `"kloofendal 48d partly cloudy"` / `"clear daylight"` |
| `hdri-dusk` | `dusk-2k.hdr`, `dusk-1k.hdr` | `"sunset jhbcentral"` / `"evening meadow"` |
| `hdri-night` | `night-2k.hdr`, `night-1k.hdr` | `"moonless golf"` / `"rogland clear night"` |

---

## Optimization Toolchain & Install Steps

- **glTF-Transform CLI** (https://gltf-transform.dev):
  ```bash
  npm install -g @gltf-transform/cli
  ```
- **gltfpack / meshoptimizer** (https://github.com/zeux/meshoptimizer):
  Download prebuilt binary from the GitHub Releases page and add `gltfpack` to `PATH`.
- **KTX-Software (`toktx`)** (https://github.com/KhronosGroup/KTX-Software):
  Install the Windows/macOS/Linux installer from Releases so `toktx --version` works on `PATH`.
- **FBX → GLB conversion**:
  Use **Blender** (https://www.blender.org) — import Mixamo FBX with skin, pack animations as NLA tracks (`Idle`, `Walk`, `Run`), export `.glb` (glTF Binary).
- **WebP fallback**:
  Install `cwebp` or optimize textures manually with **Squoosh** (https://squoosh.app).

## Running the Asset Pipeline Scripts

1. Keep raw multi-MB downloads inside `/assets-src/` (git-ignored).
2. Convert source PBR images into 1k/2k KTX2 or WebP:
   ```bash
   npm run assets:textures
   ```
3. Optimize all `.glb` files in `public/assets/models/` (dedupe, prune, texture resize, Meshopt, KTX2 when `toktx` is available; originals are backed up to `assets-src/models/`):
   ```bash
   npm run assets:optimize
   ```
4. Validate manifest entries, decoders, size budgets, and `CREDITS.md` licence compliance:
   ```bash
   npm run assets:check
   # Strict check failing if any manifest entry is still missing (Phase E):
   npm run assets:check -- --require-all
   ```

## Performance Budgets

- **Per model**: ≤ **2 MB**
- **Per PBR texture set**: ≤ **4 MB**
- **Per HDRI**: ≤ **6 MB**
- **Total initial download**: ≤ **25 MB** (additional assets stream lazily)
- **Desktop Realistic tier**: **60 fps** overhead, **45+ fps** walk mode, **< 600** draw calls, **< 1.5M** visible triangles
- **Mobile**: stays on `standard` unless opted in (`1k` textures, no planar reflections, no DOF, halved instance counts)
