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

const hdriEntry = (id: 'day' | 'dusk' | 'night'): AssetManifestEntry => ({
  id: `hdri-${id}`,
  kind: 'hdri',
  category: 'hdri',
  path: `/assets/hdri/${id}-2k.hdr`,
  lod: { mobile: `/assets/hdri/${id}-1k.hdr` },
  scale: 1,
  rotationOffset: [0, 0, 0],
  groundOffset: 0,
  footprintRadius: 0,
  maxSizeBytes: ASSET_BUDGETS.maxHdriBytes,
  license: 'pending',
  author: 'Unassigned (drop Poly Haven CC0 HDRI into public/assets/hdri)',
  sourceUrl: 'https://polyhaven.com/hdris',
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
    targetHeight: 2.35,
    footprintRadius: 0.3,
  }),
  modelEntry('tree-oak', 'nature', 'tree-oak.glb', {
    lod: { low: '/assets/models/nature/tree-oak-lod1.glb' },
    targetHeight: 2.2,
    footprintRadius: 0.32,
  }),
  modelEntry('tree-pine', 'nature', 'tree-pine.glb', {
    lod: { low: '/assets/models/nature/tree-pine-lod1.glb' },
    targetHeight: 2.5,
    footprintRadius: 0.28,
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
    targetHeight: 0.62,
    footprintRadius: 0.65,
  }),
  modelEntry('car-02', 'props', 'car-02.glb', {
    targetHeight: 0.64,
    footprintRadius: 0.65,
  }),
  modelEntry('car-03', 'props', 'car-03.glb', {
    targetHeight: 0.72,
    footprintRadius: 0.72,
  }),
  modelEntry('car-04', 'props', 'car-04.glb', {
    targetHeight: 0.6,
    footprintRadius: 0.65,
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
  modelEntry('dog', 'animals', 'dog.glb', {
    targetHeight: 0.34,
    footprintRadius: 0.26,
  }),
  modelEntry('pigeon', 'animals', 'pigeon.glb', {
    targetHeight: 0.16,
    footprintRadius: 0.14,
  }),
  modelEntry('cow', 'animals', 'cow.glb', {
    targetHeight: 0.68,
    footprintRadius: 0.46,
  }),
  modelEntry('goat', 'animals', 'goat.glb', {
    targetHeight: 0.44,
    footprintRadius: 0.3,
  }),

  // People (rigged; Mixamo / Quaternius)
  modelEntry('citizen-01', 'people', 'citizen-01.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('citizen-02', 'people', 'citizen-02.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('citizen-03', 'people', 'citizen-03.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('citizen-04', 'people', 'citizen-04.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('citizen-05', 'people', 'citizen-05.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('citizen-06', 'people', 'citizen-06.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.18,
  }),
  modelEntry('player', 'people', 'player.glb', {
    targetHeight: 0.65,
    footprintRadius: 0.14,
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

  // HDRI Skies
  hdriEntry('day'),
  hdriEntry('dusk'),
  hdriEntry('night'),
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
  shaheed_monument: 'monument',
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
