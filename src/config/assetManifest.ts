import generatedManifestJson from '@/config/assetManifest.generated.json';

export type AssetKind = 'model' | 'texture' | 'hdri';

export interface GeneratedAssetManifest {
  hdri?: Record<string, { '1k'?: string; '2k'?: string }>;
  textures?: Record<
    string,
    { color?: string; normal?: string; roughness?: string; ao?: string; displacement?: string }
  >;
  models?: Record<string, string>;
}

export const GENERATED_MANIFEST: GeneratedAssetManifest = generatedManifestJson;

export type AssetCategory =
  | 'buildings'
  | 'nature'
  | 'props'
  | 'animals'
  | 'people'
  | 'textures'
  | 'hdri';

/**
 * Only licences compatible with public web-app deployment are allowed.
 * NonCommercial (NC) and No-Derivatives (ND) are disallowed by policy and rejected by assets:check.
 */
export type AllowedAssetLicense =
  | 'CC0'
  | 'CC-BY'
  | 'Mixamo'
  | 'MIT'
  | 'Apache-2.0'
  | 'pending';

export interface AssetLodPaths {
  /** Low-detail mesh path used in overhead view or far distance. */
  low?: string;
  /** Optional mobile resolution path (e.g. 1k HDRI). */
  mobile?: string;
}

export interface TextureMapPaths {
  color?: string;
  normal?: string;
  roughness?: string;
  ao?: string;
  displacement?: string;
  /** Fallback image extension when .ktx2 is absent (defaults to .webp). */
  fallbackExtension?: 'webp' | 'png' | 'jpg';
}

export interface AssetManifestEntry {
  id: string;
  kind: AssetKind;
  category: AssetCategory;
  /** Public URL relative to site root (served from public/assets/...). */
  path: string;
  /** Optional lower-detail or mobile variant paths. */
  lod?: AssetLodPaths;
  /** Optional PBR texture channel paths (for kind === 'texture'). */
  maps?: TextureMapPaths;
  /** Uniform scale multiplier applied after targetHeight normalization (or raw when targetHeight unset). */
  scale: number;
  /** Optional normalized target height in world units (for consistent scale across packs). */
  targetHeight?: number;
  /** Euler XYZ offset in radians so models align with world forward (+Z). */
  rotationOffset: [number, number, number];
  /** Vertical offset in world units after centering bottom on Y=0. */
  groundOffset: number;
  /** Collision / footprint radius in world units (feeds walkableMap.ts in Phase C). */
  footprintRadius: number;
  /** Material environment reflection multiplier. */
  envMapIntensity?: number;
  /** Target max byte budget for assets:check. */
  maxSizeBytes: number;
  /** Optional repeat tiling hint for texture entries. */
  repeat?: [number, number];
  license: AllowedAssetLicense;
  author: string;
  sourceUrl: string;
}

const MB = 1024 * 1024;

export const ASSET_BUDGETS = {
  maxModelBytes: 2 * MB,
  maxTextureSetBytes: 4 * MB,
  maxHdriBytes: 6 * MB,
  maxInitialDownloadBytes: 25 * MB,
  maxDrawCallsDesktop: 600,
  maxTrianglesVisibleDesktop: 1_500_000,
  targetFpsOverheadDesktop: 60,
  targetFpsWalkDesktop: 45,
  downgradeFrameMsThreshold: 22,
  downgradeSustainedMs: 3000,
} as const;

const modelEntry = (
  id: string,
  category: 'buildings' | 'nature' | 'props' | 'animals' | 'people',
  file: string,
  opts: Partial<AssetManifestEntry> & { footprintRadius: number }
): AssetManifestEntry => ({
  id,
  kind: 'model',
  category,
  path: `/assets/models/${category}/${file}`,
  scale: 1,
  rotationOffset: [0, 0, 0],
  groundOffset: 0,
  envMapIntensity: 1,
  maxSizeBytes: ASSET_BUDGETS.maxModelBytes,
  license: 'pending',
  author: 'Unassigned (drop file into public/assets)',
  sourceUrl: '',
  ...opts,
});

const textureEntry = (
  id: string,
  folder: string,
  opts: Partial<AssetManifestEntry> = {}
): AssetManifestEntry => ({
  id: `tex-${id}`,
  kind: 'texture',
  category: 'textures',
  path: `/assets/textures/${folder}/color.ktx2`,
  maps:
    id === 'water-normal'
      ? { normal: `/assets/textures/${folder}/normal.ktx2`, fallbackExtension: 'webp' }
      : {
          color: `/assets/textures/${folder}/color.ktx2`,
          normal: `/assets/textures/${folder}/normal.ktx2`,
          roughness: `/assets/textures/${folder}/roughness.ktx2`,
          ao: `/assets/textures/${folder}/ao.ktx2`,
          fallbackExtension: 'webp',
        },
  scale: 1,
  rotationOffset: [0, 0, 0],
  groundOffset: 0,
  footprintRadius: 0,
  maxSizeBytes: ASSET_BUDGETS.maxTextureSetBytes,
  repeat: [2, 2],
  license: 'pending',
  author: 'Unassigned (drop PBR maps into public/assets)',
  sourceUrl: '',
  ...opts,
});

const hdriEntry = (
  id: 'day' | 'dusk' | 'night' | 'cobblestone-street-night' | 'ladybrand-heritage-house' | 'symmetrical-garden',
  opts: Partial<AssetManifestEntry> & { file?: string; mobileFallback?: string } = {}
): AssetManifestEntry => ({
  id: `hdri-${id}`,
  kind: 'hdri',
  category: 'hdri',
  path: `/assets/hdri/${opts.file ?? `${id}-2k.hdr`}`,
  lod: { mobile: `/assets/hdri/${opts.mobileFallback ?? `${id}-1k.hdr`}` },
  scale: 1,
  rotationOffset: [0, 0, 0],
  groundOffset: 0,
  footprintRadius: 0,
  maxSizeBytes: ASSET_BUDGETS.maxHdriBytes,
  license: opts.license ?? 'pending',
  author: opts.author ?? 'Unassigned (drop Poly Haven CC0 HDRI into public/assets/hdri)',
  sourceUrl: opts.sourceUrl ?? 'https://polyhaven.com/hdris',
  ...opts,
});

export const ASSET_MANIFEST_ENTRIES = [
  // Buildings
  modelEntry('house', 'buildings', 'house.glb', {
    lod: { low: '/assets/models/buildings/house-lod1.glb' },
    targetHeight: 1.7,
    footprintRadius: 0.95,
  }),
  modelEntry('cafe', 'buildings', 'cafe.glb', {
    lod: { low: '/assets/models/buildings/cafe-lod1.glb' },
    targetHeight: 1.5,
    footprintRadius: 0.9,
  }),
  modelEntry('school', 'buildings', 'school.glb', {
    lod: { low: '/assets/models/buildings/school-lod1.glb' },
    targetHeight: 2.1,
    footprintRadius: 1.35,
  }),
  modelEntry('station', 'buildings', 'station.glb', {
    lod: { low: '/assets/models/buildings/station-lod1.glb' },
    targetHeight: 2.0,
    footprintRadius: 1.45,
  }),
  modelEntry('monument', 'buildings', 'monument.glb', {
    targetHeight: 2.6,
    footprintRadius: 0.95,
  }),
  modelEntry('lighthouse', 'buildings', 'lighthouse.glb', {
    targetHeight: 3.1,
    footprintRadius: 0.9,
  }),
  modelEntry('observatory', 'buildings', 'observatory.glb', {
    targetHeight: 2.3,
    footprintRadius: 1.1,
  }),
  modelEntry('garden', 'buildings', 'garden.glb', {
    targetHeight: 1.4,
    footprintRadius: 1.15,
  }),
  modelEntry('lake', 'buildings', 'lake.glb', {
    targetHeight: 0.9,
    footprintRadius: 1.4,
  }),

  // Nature
  modelEntry('tree', 'nature', 'tree.glb', {
    targetHeight: 2.75,
    footprintRadius: 0.42,
    license: 'CC-BY',
    author: 'User-provided big old tree GLB',
  }),
  modelEntry('tree-oak', 'nature', 'tree-oak.glb', {
    lod: { low: '/assets/models/nature/tree-oak-lod1.glb' },
    targetHeight: 2.25,
    footprintRadius: 0.34,
    license: 'CC-BY',
    author: 'User-provided low-poly tree GLB',
  }),
  modelEntry('tree-pine', 'nature', 'tree-pine.glb', {
    lod: { low: '/assets/models/nature/tree-pine-lod1.glb' },
    targetHeight: 2.35,
    footprintRadius: 0.32,
    license: 'CC-BY',
    author: 'User-provided low-poly tree GLB',
  }),
  modelEntry('palm-tree', 'nature', 'palm-tree.glb', {
    targetHeight: 2.45,
    footprintRadius: 0.28,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Palm_Tree.usdz (user-provided)',
  }),
  modelEntry('bush', 'nature', 'bush.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.35,
  }),
  modelEntry('flowers', 'nature', 'flowers.glb', {
    targetHeight: 0.3,
    footprintRadius: 0.15,
  }),
  modelEntry('rock', 'nature', 'rock.glb', {
    targetHeight: 0.48,
    footprintRadius: 0.35,
  }),

  // Props & Vehicles
  modelEntry('bench', 'props', 'bench.glb', {
    targetHeight: 0.38,
    footprintRadius: 0.3,
  }),
  modelEntry('lamp', 'props', 'lamp.glb', {
    targetHeight: 1.9,
    footprintRadius: 0.18,
  }),
  modelEntry('bin', 'props', 'bin.glb', {
    targetHeight: 0.42,
    footprintRadius: 0.16,
  }),
  modelEntry('hydrant', 'props', 'hydrant.glb', {
    targetHeight: 0.36,
    footprintRadius: 0.12,
  }),
  modelEntry('car-01', 'props', 'car-01.glb', {
    targetHeight: 0.58,
    footprintRadius: 0.72,
    envMapIntensity: 1.15,
    license: 'CC-BY',
    author: 'User-provided Zhiguli Soviet car pack',
  }),
  modelEntry('car-02', 'props', 'car-02.glb', {
    targetHeight: 0.58,
    footprintRadius: 0.72,
    envMapIntensity: 1.15,
    license: 'CC-BY',
    author: 'User-provided Zhiguli Soviet car pack',
  }),
  modelEntry('car-03', 'props', 'car-03.glb', {
    targetHeight: 0.58,
    footprintRadius: 0.72,
    envMapIntensity: 1.15,
    license: 'CC-BY',
    author: 'User-provided Zhiguli Soviet car pack',
  }),
  modelEntry('car-04', 'props', 'car-04.glb', {
    targetHeight: 0.58,
    footprintRadius: 0.72,
    envMapIntensity: 1.15,
    license: 'CC-BY',
    author: 'User-provided Zhiguli Soviet car pack',
  }),
  modelEntry('fence', 'props', 'fence.glb', {
    targetHeight: 0.48,
    footprintRadius: 0.12,
  }),

  // Animals
  modelEntry('cat', 'animals', 'cat.glb', {
    targetHeight: 0.24,
    footprintRadius: 0.22,
  }),
  modelEntry('cat-sumpi', 'animals', 'cat-sumpi.glb', {
    targetHeight: 0.24,
    footprintRadius: 0.22,
    license: 'CC-BY',
    author: 'cat_by_sumpitueslag (user-provided)',
  }),
  modelEntry('cat-realistic', 'animals', 'cat-realistic.glb', {
    targetHeight: 0.24,
    footprintRadius: 0.22,
    license: 'CC-BY',
    author: 'realistic_cat (user-provided)',
  }),
  modelEntry('dog', 'animals', 'dog.glb', {
    targetHeight: 0.34,
    footprintRadius: 0.26,
  }),
  modelEntry('dog-husky-standing', 'animals', 'dog-husky-standing.glb', {
    targetHeight: 0.38,
    footprintRadius: 0.26,
    license: 'CC-BY',
    author: 'all_elements_scene husky (user-provided)',
  }),
  modelEntry('dog-husky-sitting', 'animals', 'dog-husky-sitting.glb', {
    targetHeight: 0.36,
    footprintRadius: 0.22,
    license: 'CC-BY',
    author: 'all_elements_scene husky (user-provided)',
  }),
  modelEntry('dog-husky-lying', 'animals', 'dog-husky-lying.glb', {
    targetHeight: 0.25,
    footprintRadius: 0.28,
    license: 'CC-BY',
    author: 'all_elements_scene husky (user-provided)',
  }),
  modelEntry('pigeon', 'animals', 'pigeon.glb', {
    targetHeight: 0.16,
    footprintRadius: 0.14,
  }),
  modelEntry('pigeon-gascogne', 'animals', 'pigeon-gascogne.glb', {
    targetHeight: 0.16,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'Gascogne pigeon (user-provided)',
  }),
  modelEntry('cow', 'animals', 'cow.glb', {
    targetHeight: 0.68,
    footprintRadius: 0.46,
  }),
  modelEntry('cow-realistic', 'animals', 'cow-realistic.glb', {
    targetHeight: 0.68,
    footprintRadius: 0.46,
    license: 'CC-BY',
    author: 'realistic cow (user-provided)',
  }),
  modelEntry('goat', 'animals', 'goat.glb', {
    targetHeight: 0.44,
    footprintRadius: 0.3,
  }),
  modelEntry('goat-paper', 'animals', 'goat-paper.glb', {
    targetHeight: 0.36,
    footprintRadius: 0.22,
    license: 'CC-BY',
    author: 'Paper Mario Sticker Star Goat (user-provided)',
  }),

  // People (uploaded low-poly citizen pack)
  modelEntry('citizen-01', 'people', 'citizen-01.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('citizen-02', 'people', 'citizen-02.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('citizen-03', 'people', 'citizen-03.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('citizen-04', 'people', 'citizen-04.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('citizen-05', 'people', 'citizen-05.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('citizen-06', 'people', 'citizen-06.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
    license: 'CC-BY',
    author: 'User-provided citizen NPC pack',
  }),
  modelEntry('player', 'people', 'player.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.14,
  }),
  modelEntry('player-bodyguard', 'people', 'player-bodyguard.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'bodyguard NPC (user-provided)',
  }),
  modelEntry('boy-rider', 'people', 'boy-rider.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.16,
    license: 'CC-BY',
    author: 'small boy rider (user-provided)',
  }),
  modelEntry('house-stylized', 'buildings', 'house-stylized.glb', {
    targetHeight: 2.5,
    footprintRadius: 0.93,
    license: 'CC-BY',
    author: 'Low_Poly_3D_Stylized_House (user-provided)',
  }),
  modelEntry('house-family', 'buildings', 'house-family.glb', {
    targetHeight: 1.28,
    footprintRadius: 1.18,
    license: 'CC-BY',
    author: 'residential_family_house (user-provided)',
  }),
  modelEntry('house-weathered', 'buildings', 'house-weathered.glb', {
    targetHeight: 1.71,
    footprintRadius: 1.05,
    license: 'CC-BY',
    author: 'game_ready_weathered_house (user-provided)',
  }),
  modelEntry('station-sholashahar', 'buildings', 'station-sholashahar.glb', {
    targetHeight: 1.71,
    footprintRadius: 4.5,
    license: 'CC-BY',
    author: 'Sholashahar_Rail_Station_Chittagong (user-provided)',
  }),
  modelEntry('fountain-water', 'props', 'fountain-water.glb', {
    targetHeight: 2.42,
    footprintRadius: 1.65,
    license: 'CC-BY',
    author: 'fountain_water_simulation (user-provided)',
  }),
  modelEntry('statue-dream', 'props', 'statue-dream.glb', {
    targetHeight: 2.65,
    footprintRadius: 0.72,
    license: 'CC-BY',
    author: 'Statue.usdz (user-provided)',
  }),
  modelEntry('shaheed-minar', 'props', 'shaheed-minar.glb', {
    targetHeight: 2.05,
    footprintRadius: 1.55,
    envMapIntensity: 0.78,
    license: 'CC-BY',
    author: 'Central_Shaheed_Minar_Dhaka_Bangladesh_3D.usdz (user-provided)',
  }),
  modelEntry('lamp-moscow', 'props', 'lamp-moscow.glb', {
    targetHeight: 1.68,
    footprintRadius: 0.24,
    license: 'CC-BY',
    author: 'moscow-lamp-post (user-provided)',
  }),
  modelEntry('train-steam-loco', 'props', 'train-steam-loco.glb', {
    targetHeight: 0.56,
    footprintRadius: 1.35,
    envMapIntensity: 0.85,
    maxSizeBytes: 3 * MB,
    license: 'CC-BY',
    author: 'Steam_Train_Valley_Railroad_97 (user-provided)',
  }),
  modelEntry('train-heritage-wagon', 'props', 'train-heritage-wagon.glb', {
    targetHeight: 0.56,
    footprintRadius: 1.15,
    envMapIntensity: 0.85,
    license: 'CC-BY',
    author: 'Train_Wagon (user-provided)',
  }),
  modelEntry('train-pack-loco', 'props', 'train-pack-loco.glb', {
    targetHeight: 0.58,
    footprintRadius: 0.85,
    envMapIntensity: 0.85,
    license: 'CC-BY',
    author: 'train-pack-lowpoly (user-provided)',
  }),
  modelEntry('train-pack-wagon-1', 'props', 'train-pack-wagon-1.glb', {
    targetHeight: 0.52,
    footprintRadius: 0.9,
    envMapIntensity: 0.85,
    license: 'CC-BY',
    author: 'train-pack-lowpoly (user-provided)',
  }),
  modelEntry('train-pack-wagon-2', 'props', 'train-pack-wagon-2.glb', {
    targetHeight: 0.54,
    footprintRadius: 0.8,
    envMapIntensity: 0.85,
    license: 'CC-BY',
    author: 'train-pack-lowpoly (user-provided)',
  }),
  modelEntry('rail-track-segment', 'props', 'rail-track-segment.glb', {
    targetHeight: 0.077,
    footprintRadius: 0.82,
    envMapIntensity: 0.78,
    license: 'CC-BY',
    author: 'train-track-modular-pack (user-provided)',
  }),
  modelEntry('garden-chair-table', 'props', 'garden-chair-table.glb', {
    targetHeight: 0.35,
    footprintRadius: 0.52,
    envMapIntensity: 0.75,
    license: 'CC-BY',
    author: 'Garden_Wooden_Chair__Garden_wooden_Table (user-provided)',
  }),
  modelEntry('wooden-bridge', 'props', 'wooden-bridge.glb', {
    targetHeight: 1.227,
    footprintRadius: 2.1,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Wooden_Bridge (user-provided)',
  }),
  modelEntry('wooden-boat', 'props', 'wooden-boat.glb', {
    targetHeight: 0.305,
    footprintRadius: 0.9,
    envMapIntensity: 0.82,
    maxSizeBytes: 3 * MB,
    license: 'CC-BY',
    author: 'Wooden_Boat_Remake (user-provided)',
  }),
  modelEntry('shop-01', 'buildings', 'shop-01.glb', {
    targetHeight: 1.48,
    footprintRadius: 0.95,
    envMapIntensity: 0.75,
    maxSizeBytes: 3 * MB,
    license: 'CC-BY',
    author: 'shop.glb (user-provided)',
  }),
  modelEntry('shop-02', 'buildings', 'shop-02.glb', {
    targetHeight: 1.56,
    footprintRadius: 1.35,
    envMapIntensity: 0.78,
    maxSizeBytes: 3 * MB,
    license: 'CC-BY',
    author: 'shop_(1).glb (user-provided)',
  }),
  modelEntry('dream-house-ancient', 'buildings', 'dream-house-ancient.glb', {
    targetHeight: 1.18,
    footprintRadius: 1.25,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Ancient_Houses.usdz (user-provided)',
  }),
  modelEntry('dream-house-3d', 'buildings', 'dream-house-3d.glb', {
    targetHeight: 1.42,
    footprintRadius: 1.2,
    envMapIntensity: 0.78,
    maxSizeBytes: 3 * MB,
    license: 'CC-BY',
    author: 'house_3d.usdz (user-provided)',
  }),
  modelEntry('concrete-bldg-1', 'buildings', 'concrete-bldg-1.glb', {
    targetHeight: 1.75,
    footprintRadius: 1.15,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Old_Concrete_Building_Pack__Lowpoly.usdz (user-provided)',
  }),
  modelEntry('concrete-bldg-4', 'buildings', 'concrete-bldg-4.glb', {
    targetHeight: 1.75,
    footprintRadius: 1.25,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Old_Concrete_Building_Pack__Lowpoly.usdz (user-provided)',
  }),
  modelEntry('concrete-bldg-5', 'buildings', 'concrete-bldg-5.glb', {
    targetHeight: 1.75,
    footprintRadius: 1.12,
    envMapIntensity: 0.72,
    license: 'CC-BY',
    author: 'Old_Concrete_Building_Pack__Lowpoly.usdz (user-provided)',
  }),
  modelEntry('learning-police-station', 'buildings', 'learning-police-station.glb', {
    targetHeight: 1.07,
    footprintRadius: 1.45,
    envMapIntensity: 0.75,
    license: 'CC-BY',
    author: 'Police_Station.usdz (user-provided)',
  }),
  modelEntry('learning-neoclassical', 'buildings', 'learning-neoclassical.glb', {
    targetHeight: 1.41,
    footprintRadius: 1.4,
    envMapIntensity: 0.75,
    license: 'CC-BY',
    author: 'Neoclassical_apartment_building.usdz (user-provided)',
  }),
  modelEntry('learning-realistic-pbr', 'buildings', 'learning-realistic-pbr.glb', {
    targetHeight: 2.3,
    footprintRadius: 1.0,
    envMapIntensity: 0.78,
    license: 'CC-BY',
    author: 'Realistic_Building_PBR.usdz (user-provided)',
  }),
  modelEntry('playset-structure', 'props', 'playset-structure.glb', {
    targetHeight: 2.1,
    footprintRadius: 1.85,
    envMapIntensity: 0.75,
    license: 'CC-BY',
    author: 'Playset_Structure.usdz (user-provided)',
  }),
  modelEntry('child-boy-hoodie', 'people', 'child-boy-hoodie.glb', {
    targetHeight: 0.46,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'all_elements_scene (user-provided)',
  }),
  modelEntry('child-girl-dress', 'people', 'child-girl-dress.glb', {
    targetHeight: 0.46,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'all_elements_scene (user-provided)',
  }),
  modelEntry('child-boy-tshirt', 'people', 'child-boy-tshirt.glb', {
    targetHeight: 0.46,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'all_elements_scene (user-provided)',
  }),
  modelEntry('child-girl-jeans', 'people', 'child-girl-jeans.glb', {
    targetHeight: 0.46,
    footprintRadius: 0.14,
    license: 'CC-BY',
    author: 'all_elements_scene (user-provided)',
  }),
  modelEntry('bicycle', 'props', 'bicycle.glb', {
    targetHeight: 0.5,
    footprintRadius: 0.42,
    license: 'CC-BY',
    author: 'city bicycle (user-provided)',
  }),

  // PBR Textures
  textureEntry('brick', 'brick', { repeat: [2, 2] }),
  textureEntry('plaster', 'plaster', { repeat: [2, 2] }),
  textureEntry('roof-tiles', 'roof-tiles', { repeat: [3, 3] }),
  textureEntry('cobblestone', 'cobblestone', { repeat: [10, 10] }),
  textureEntry('grass', 'grass', { repeat: [8, 8] }),
  textureEntry('asphalt', 'asphalt', { repeat: [6, 6] }),
  textureEntry('sand', 'sand', { repeat: [8, 8] }),
  textureEntry('wood', 'wood', { repeat: [3, 3] }),
  textureEntry('metal', 'metal', { repeat: [2, 2] }),
  textureEntry('rock', 'rock', { repeat: [2, 2] }),
  textureEntry('water-normal', 'water-normal', {
    path: '/assets/textures/water-normal/normal.ktx2',
    repeat: [6, 6],
  }),

  // HDRI Skies & Location Environments
  hdriEntry('day'),
  hdriEntry('dusk'),
  hdriEntry('night'),
  hdriEntry('cobblestone-street-night', {
    file: 'cobblestone-street-night-2k.hdr',
    mobileFallback: 'night-1k.hdr',
    maxSizeBytes: 8 * MB,
    license: 'CC0',
    author: 'Poly Haven contributors',
    sourceUrl: 'https://polyhaven.com/a/cobblestone_street_night',
  }),
  hdriEntry('ladybrand-heritage-house', {
    file: 'ladybrand-heritage-house-2k.hdr',
    mobileFallback: 'day-1k.hdr',
    maxSizeBytes: 8 * MB,
    license: 'CC0',
    author: 'Poly Haven contributors',
    sourceUrl: 'https://polyhaven.com/a/ladybrand_heritage_house',
  }),
  hdriEntry('symmetrical-garden', {
    file: 'symmetrical-garden-02-2k.hdr',
    mobileFallback: 'day-1k.hdr',
    maxSizeBytes: 8 * MB,
    license: 'CC0',
    author: 'Poly Haven contributors',
    sourceUrl: 'https://polyhaven.com/a/symmetrical_garden_02',
  }),
] as const satisfies readonly AssetManifestEntry[];

export type AssetId = (typeof ASSET_MANIFEST_ENTRIES)[number]['id'];

function mergeWithGeneratedManifest(
  baseEntries: readonly AssetManifestEntry[],
  generated: GeneratedAssetManifest
): Record<AssetId, AssetManifestEntry> {
  const merged: Record<string, AssetManifestEntry> = {};
  for (const entry of baseEntries) {
    merged[entry.id] = {
      ...entry,
      lod: entry.lod ? { ...entry.lod } : undefined,
      maps: entry.maps ? { ...entry.maps } : undefined,
    };
  }

  // Merge HDRIs using exact site-root paths from generated manifest (2k desktop, 1k mobile/standard)
  for (const [name, variants] of Object.entries(generated.hdri ?? {})) {
    const id = `hdri-${name}`;
    const existing = merged[id];
    const path2k = variants['2k'] ?? variants['1k'];
    if (!path2k) continue;
    merged[id] = {
      ...(existing ?? hdriEntry(name as 'day' | 'dusk' | 'night')),
      id,
      kind: 'hdri',
      category: 'hdri',
      path: path2k,
      lod: { ...(existing?.lod ?? {}), mobile: variants['1k'] ?? path2k },
      license: 'CC0',
      author: existing?.author ?? 'Poly Haven contributors',
      sourceUrl: existing?.sourceUrl || 'https://polyhaven.com/hdris',
    };
  }

  // Merge PBR texture sets using exact site-root .webp paths as-is
  for (const [name, maps] of Object.entries(generated.textures ?? {})) {
    const id = `tex-${name}`;
    const existing = merged[id];
    const primary = maps.color ?? maps.normal ?? existing?.path;
    if (!primary) continue;
    merged[id] = {
      ...(existing ?? textureEntry(name, name)),
      id,
      kind: 'texture',
      category: 'textures',
      path: primary,
      maps: {
        ...(existing?.maps ?? {}),
        ...maps,
        fallbackExtension: 'webp',
      },
      license: 'CC0',
      author: 'ambientCG / Lennart Demes',
      sourceUrl: 'https://ambientcg.com',
    };
  }

  // Merge GLB models using exact site-root paths; unknown keys are added cleanly with no code changes
  for (const [name, modelPath] of Object.entries(generated.models ?? {})) {
    const existing = merged[name];
    const categoryMatch = modelPath.match(/\/assets\/models\/([^/]+)\//);
    const category = (categoryMatch?.[1] ?? 'props') as
      | 'buildings'
      | 'nature'
      | 'props'
      | 'animals'
      | 'people';
    merged[name] = {
      ...(existing ?? modelEntry(name, category, `${name}.glb`, { footprintRadius: 0.35 })),
      id: name,
      kind: 'model',
      category: existing?.category ?? category,
      path: modelPath,
      license: 'CC0',
      author: existing?.author ?? 'Poly Haven contributors',
      sourceUrl: existing?.sourceUrl || 'https://polyhaven.com/models',
    };
  }

  return merged as Record<AssetId, AssetManifestEntry>;
}

export const ASSET_MANIFEST: Record<AssetId, AssetManifestEntry> = mergeWithGeneratedManifest(
  ASSET_MANIFEST_ENTRIES,
  GENERATED_MANIFEST
);

const BUILDING_TYPE_TO_ASSET: Partial<Record<string, AssetId>> = {
  house: 'house',
  cafe: 'cafe',
  school: 'school',
  college: 'school',
  university: 'school',
  station: 'station',
  monument: 'monument',
  shaheed_monument: 'shaheed-minar',
  lighthouse: 'lighthouse',
  observatory: 'observatory',
  garden: 'garden',
  lake: 'lake',
};

export function getAssetEntry(id: AssetId): AssetManifestEntry {
  return ASSET_MANIFEST[id];
}

export function getBuildingAssetId(buildingType: string): AssetId | null {
  return BUILDING_TYPE_TO_ASSET[buildingType] ?? null;
}

export function getModelFootprintRadius(id: AssetId, fallback: number): number {
  const entry = ASSET_MANIFEST[id];
  return entry?.kind === 'model' && entry.footprintRadius > 0 ? entry.footprintRadius : fallback;
}
