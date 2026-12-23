export type WorldElementGroup =
  | 'houses'
  | 'places'
  | 'nature'
  | 'transport'
  | 'lights'
  | 'companions';

export type WorldElementKind =
  // Nature & Water
  | 'tree-spruce'
  | 'tree-oak'
  | 'tree-maple'
  | 'tree-blossom'
  | 'palm'
  | 'bush'
  | 'rock'
  | 'fountain'
  | 'boat'
  | 'wooden-bridge'
  // Lights & Furniture / Props
  | 'lantern'
  | 'lamp-moscow'
  | 'garden-chair-table'
  | 'bench'
  | 'hydrant'
  | 'fence'
  // Houses & Concrete Buildings
  | 'house-stylized'
  | 'house-family'
  | 'house-weathered'
  | 'dream-house-ancient'
  | 'dream-house-3d'
  | 'concrete-bldg-1'
  | 'concrete-bldg-4'
  | 'concrete-bldg-5'
  // Places, Civic & Landmarks
  | 'bazaar'
  | 'plaza-store'
  | 'station-sholashahar'
  | 'learning-neoclassical'
  | 'learning-police-station'
  | 'learning-realistic-pbr'
  | 'statue-dream'
  | 'mosque'
  | 'shaheed_monument'
  | 'college'
  | 'torii'
  | 'playground'
  | 'clock-tower'
  | 'observatory-spire'
  // Transport & Rail
  | 'car-01'
  | 'car-02'
  | 'car-03'
  | 'car-04'
  | 'train-steam-loco'
  | 'train-heritage-wagon'
  | 'train-pack-loco'
  | 'train-pack-wagon-1'
  | 'rail-track-segment'
  | 'bicycle'
  // People & Companions (Animals)
  | 'citizen-01'
  | 'citizen-02'
  | 'citizen-03'
  | 'player-bodyguard'
  | 'boy-rider'
  | 'child-boy-hoodie'
  | 'child-girl-dress'
  | 'cat'
  | 'cat-realistic'
  | 'dog'
  | 'pigeon'
  | 'cow'
  | 'goat';

export interface WorldElementCatalogItem {
  kind: WorldElementKind;
  label: string;
  group: WorldElementGroup;
  description: string;
  /** Real 3D asset path when backed by an uploaded GLB model. */
  modelUrl?: string;
  /** Physics collision radius at scale = 1 (null if walk-through/non-blocking). */
  colliderRadius?: number;
  /** Vertical collision extent in world units at scale = 1. */
  colliderHeight?: number;
}

export const WORLD_STORAGE_LOCAL_PREFIX = 'city_custom_layout_v3';
export const WORLD_STORAGE_CLOUD_TABLE = 'user_world_layouts';

export function getWorldStorageLocationInfo(userId?: string | null): {
  scope: string;
  localKey: string;
  cloudTable: string | null;
  summary: string;
} {
  const scope = userId ?? 'guest';
  const localKey = `${WORLD_STORAGE_LOCAL_PREFIX}:${scope}`;
  const cloudTable = userId ? WORLD_STORAGE_CLOUD_TABLE : null;
  return {
    scope,
    localKey,
    cloudTable,
    summary: cloudTable
      ? `Saved automatically to browser storage (${localKey}) + Supabase cloud (${cloudTable})`
      : `Saved automatically to browser storage (${localKey}) — sign in to also cloud-sync`,
  };
}

/**
 * Single authoritative registry of every 3D city element added across the project.
 * Adding an entry here automatically makes it searchable, draggable from the Elements
 * Menu Bar onto the 3D map, freely movable/rotatable/scalable, persisted, and collider-aware.
 */
export const WORLD_ELEMENT_CATALOG: WorldElementCatalogItem[] = [
  // Nature & Water
  {
    kind: 'tree-spruce',
    label: 'Emerald Spruce',
    group: 'nature',
    description: 'Low-poly evergreen conifer tree',
    modelUrl: '/assets/models/nature/tree-pine.glb',
    colliderRadius: 0.28,
    colliderHeight: 2.2,
  },
  {
    kind: 'tree-oak',
    label: 'Golden Oak',
    group: 'nature',
    description: 'Warm broadleaf city shade tree',
    modelUrl: '/assets/models/nature/tree-oak.glb',
    colliderRadius: 0.3,
    colliderHeight: 2.2,
  },
  {
    kind: 'tree-maple',
    label: 'Heritage Old Tree',
    group: 'nature',
    description: 'Large gnarled old-growth park tree',
    modelUrl: '/assets/models/nature/tree.glb',
    colliderRadius: 0.36,
    colliderHeight: 2.5,
  },
  {
    kind: 'tree-blossom',
    label: 'Cherry Blossom',
    group: 'nature',
    description: 'Soft pink flowering courtyard tree',
    colliderRadius: 0.28,
    colliderHeight: 2.0,
  },
  {
    kind: 'palm',
    label: 'Harbor Palm Tree',
    group: 'nature',
    description: 'Swaying coastal coconut palm',
    modelUrl: '/assets/models/nature/palm-tree.glb',
    colliderRadius: 0.28,
    colliderHeight: 2.4,
  },
  {
    kind: 'bush',
    label: 'Garden Shrub',
    group: 'nature',
    description: 'Low green ornamental garden foliage',
    modelUrl: '/assets/models/nature/bush.glb',
    colliderRadius: 0.26,
    colliderHeight: 0.6,
  },
  {
    kind: 'rock',
    label: 'Coastal Boulder',
    group: 'nature',
    description: 'Mossy shoreline & garden rock',
    modelUrl: '/assets/models/nature/rock.glb',
    colliderRadius: 0.34,
    colliderHeight: 0.65,
  },
  {
    kind: 'fountain',
    label: 'Waterfall Fountain',
    group: 'nature',
    description: 'Tiered stone fountain with flowing water',
    modelUrl: '/assets/models/props/fountain-water.glb',
    colliderRadius: 1.72,
    colliderHeight: 2.2,
  },
  {
    kind: 'boat',
    label: 'Wooden Boat',
    group: 'nature',
    description: 'Handcrafted timber harbor rowboat',
    modelUrl: '/assets/models/props/wooden-boat.glb',
    colliderRadius: 0.72,
    colliderHeight: 0.6,
  },
  {
    kind: 'wooden-bridge',
    label: 'Wooden Bridge',
    group: 'nature',
    description: 'Arched timber plank pedestrian bridge',
    modelUrl: '/assets/models/props/wooden-bridge.glb',
    colliderRadius: 1.2,
    colliderHeight: 0.9,
  },

  // Houses & Residential Architecture
  {
    kind: 'house-stylized',
    label: 'Stylized Home',
    group: 'houses',
    description: 'Low-poly family cottage house',
    modelUrl: '/assets/models/buildings/house-stylized.glb',
    colliderRadius: 1.05,
    colliderHeight: 2.4,
  },
  {
    kind: 'house-family',
    label: 'Family Residence',
    group: 'houses',
    description: 'Two-story residential family home',
    modelUrl: '/assets/models/buildings/house-family.glb',
    colliderRadius: 1.2,
    colliderHeight: 1.6,
  },
  {
    kind: 'house-weathered',
    label: 'Weathered House',
    group: 'houses',
    description: 'Lived-in timber & plaster neighborhood house',
    modelUrl: '/assets/models/buildings/house-weathered.glb',
    colliderRadius: 1.1,
    colliderHeight: 1.8,
  },
  {
    kind: 'dream-house-ancient',
    label: 'Dream Stone House',
    group: 'houses',
    description: 'Ancient arched courtyard house from Dream District',
    modelUrl: '/assets/models/buildings/dream-house-ancient.glb',
    colliderRadius: 1.25,
    colliderHeight: 1.5,
  },
  {
    kind: 'dream-house-3d',
    label: 'Dream Villa 3D',
    group: 'houses',
    description: 'Warm tiered cottage house',
    modelUrl: '/assets/models/buildings/dream-house-3d.glb',
    colliderRadius: 1.2,
    colliderHeight: 1.6,
  },
  {
    kind: 'concrete-bldg-1',
    label: 'Concrete Apartment A',
    group: 'houses',
    description: 'Mid-rise concrete residential block',
    modelUrl: '/assets/models/buildings/concrete-bldg-1.glb',
    colliderRadius: 1.15,
    colliderHeight: 1.85,
  },
  {
    kind: 'concrete-bldg-4',
    label: 'Concrete Apartment B',
    group: 'houses',
    description: 'Wide low-poly concrete block',
    modelUrl: '/assets/models/buildings/concrete-bldg-4.glb',
    colliderRadius: 1.25,
    colliderHeight: 1.85,
  },
  {
    kind: 'concrete-bldg-5',
    label: 'Concrete Tower C',
    group: 'houses',
    description: 'Compact concrete apartment structure',
    modelUrl: '/assets/models/buildings/concrete-bldg-5.glb',
    colliderRadius: 1.12,
    colliderHeight: 1.85,
  },

  // Places, Shops, Civic & Landmarks
  {
    kind: 'station-sholashahar',
    label: 'Sholashahar Station',
    group: 'places',
    description: 'Chittagong heritage rail station terminal',
    modelUrl: '/assets/models/buildings/station-sholashahar.glb',
    colliderRadius: 2.8,
    colliderHeight: 1.9,
  },
  {
    kind: 'bazaar',
    label: 'Neighborhood Shop A',
    group: 'places',
    description: 'Corner shopfront & market awning',
    modelUrl: '/assets/models/buildings/shop-01.glb',
    colliderRadius: 0.95,
    colliderHeight: 1.4,
  },
  {
    kind: 'plaza-store',
    label: 'Corner Store B',
    group: 'places',
    description: 'Detailed streetfront retail store',
    modelUrl: '/assets/models/buildings/shop-02.glb',
    colliderRadius: 1.0,
    colliderHeight: 1.5,
  },
  {
    kind: 'learning-neoclassical',
    label: 'Neoclassical Hall',
    group: 'places',
    description: 'Columned civic & university apartment facade',
    modelUrl: '/assets/models/buildings/learning-neoclassical.glb',
    colliderRadius: 1.38,
    colliderHeight: 1.6,
  },
  {
    kind: 'learning-police-station',
    label: 'Police Station',
    group: 'places',
    description: 'Civic corner police headquarters',
    modelUrl: '/assets/models/buildings/learning-police-station.glb',
    colliderRadius: 1.42,
    colliderHeight: 1.4,
  },
  {
    kind: 'learning-realistic-pbr',
    label: 'Brick PBR Building',
    group: 'places',
    description: 'Tall realistic brick apartment tower',
    modelUrl: '/assets/models/buildings/learning-realistic-pbr.glb',
    colliderRadius: 1.05,
    colliderHeight: 2.35,
  },
  {
    kind: 'statue-dream',
    label: 'Heritage Urn Statue',
    group: 'places',
    description: 'Classical stone plaza monument urn',
    modelUrl: '/assets/models/props/statue-dream.glb',
    colliderRadius: 0.72,
    colliderHeight: 2.4,
  },
  {
    kind: 'playground',
    label: 'Playground Playset',
    group: 'places',
    description: 'Children swing, slide & playset structure',
    modelUrl: '/assets/models/props/playset-structure.glb',
    colliderRadius: 1.65,
    colliderHeight: 2.0,
  },
  {
    kind: 'mosque',
    label: 'Neighborhood Mosque',
    group: 'places',
    description: 'White dome courtyard masjid with warm glow',
    colliderRadius: 1.25,
    colliderHeight: 1.9,
  },
  {
    kind: 'shaheed_monument',
    label: 'Central Shaheed Minar',
    group: 'places',
    description: 'Dhaka Central Shaheed Minar columns & red sun dais',
    modelUrl: '/assets/models/props/shaheed-minar.glb',
    colliderRadius: 1.48,
    colliderHeight: 2.1,
  },
  {
    kind: 'college',
    label: 'Heritage College',
    group: 'places',
    description: 'Brick arched veranda school campus',
    colliderRadius: 1.35,
    colliderHeight: 1.7,
  },
  {
    kind: 'torii',
    label: 'Sanctuary Gate',
    group: 'places',
    description: 'Vermilion ceremonial archway',
    colliderRadius: 0.9,
    colliderHeight: 1.5,
  },
  {
    kind: 'clock-tower',
    label: 'Clock Tower',
    group: 'places',
    description: 'Limestone spire with amber beacon',
    colliderRadius: 0.65,
    colliderHeight: 2.1,
  },
  {
    kind: 'observatory-spire',
    label: 'Sky Observatory',
    group: 'places',
    description: 'Telescope turret and dusk beacon',
    colliderRadius: 0.85,
    colliderHeight: 1.7,
  },

  // Transport, Vehicles & Rails
  {
    kind: 'car-01',
    label: 'Zhiguli Ruby Sedan',
    group: 'transport',
    description: 'Drivable Soviet classic ruby sedan',
    modelUrl: '/assets/models/props/car-01.glb',
    colliderRadius: 0.82,
    colliderHeight: 0.72,
  },
  {
    kind: 'car-02',
    label: 'Zhiguli Olive Sedan',
    group: 'transport',
    description: 'Drivable vintage olive coupe',
    modelUrl: '/assets/models/props/car-02.glb',
    colliderRadius: 0.82,
    colliderHeight: 0.72,
  },
  {
    kind: 'car-03',
    label: 'Zhiguli Ivory Sedan',
    group: 'transport',
    description: 'Drivable classic cream Zhiguli car',
    modelUrl: '/assets/models/props/car-03.glb',
    colliderRadius: 0.82,
    colliderHeight: 0.72,
  },
  {
    kind: 'car-04',
    label: 'Zhiguli Harbor Wagon',
    group: 'transport',
    description: 'Drivable teal classic station car',
    modelUrl: '/assets/models/props/car-04.glb',
    colliderRadius: 0.85,
    colliderHeight: 0.72,
  },
  {
    kind: 'train-steam-loco',
    label: 'Steam Locomotive',
    group: 'transport',
    description: 'Vintage Valley Railroad 97 steam engine',
    modelUrl: '/assets/models/props/train-steam-loco.glb',
    colliderRadius: 1.35,
    colliderHeight: 1.1,
  },
  {
    kind: 'train-heritage-wagon',
    label: 'Heritage Rail Wagon',
    group: 'transport',
    description: 'Timber cargo & luggage rail wagon',
    modelUrl: '/assets/models/props/train-heritage-wagon.glb',
    colliderRadius: 1.2,
    colliderHeight: 0.95,
  },
  {
    kind: 'train-pack-loco',
    label: 'Express Locomotive',
    group: 'transport',
    description: 'Modern low-poly rail engine',
    modelUrl: '/assets/models/props/train-pack-loco.glb',
    colliderRadius: 1.25,
    colliderHeight: 1.0,
  },
  {
    kind: 'train-pack-wagon-1',
    label: 'Passenger Coach',
    group: 'transport',
    description: 'Low-poly passenger railway car',
    modelUrl: '/assets/models/props/train-pack-wagon-1.glb',
    colliderRadius: 1.18,
    colliderHeight: 0.95,
  },
  {
    kind: 'rail-track-segment',
    label: 'Rail Track Segment',
    group: 'transport',
    description: 'Modular sleeper & steel rail segment',
    modelUrl: '/assets/models/props/rail-track-segment.glb',
    colliderRadius: 0.6,
    colliderHeight: 0.25,
  },
  {
    kind: 'bicycle',
    label: 'City Bicycle',
    group: 'transport',
    description: 'Parked retro harbor bicycle',
    modelUrl: '/assets/models/props/bicycle.glb',
    colliderRadius: 0.42,
    colliderHeight: 0.6,
  },

  // Streetlights & Garden Furniture
  {
    kind: 'lamp-moscow',
    label: 'Moscow Lamp Post',
    group: 'lights',
    description: 'Twin-globe iron streetlamp (tap to switch light)',
    modelUrl: '/assets/models/props/lamp-moscow.glb',
    colliderRadius: 0.26,
    colliderHeight: 1.75,
  },
  {
    kind: 'lantern',
    label: 'Harbor Street Lantern',
    group: 'lights',
    description: 'Warm globe lamplight post',
    modelUrl: '/assets/models/props/lamp.glb',
    colliderRadius: 0.24,
    colliderHeight: 1.5,
  },
  {
    kind: 'garden-chair-table',
    label: 'Golden Chair & Table',
    group: 'lights',
    description: 'Garden wooden picnic table with chairs',
    modelUrl: '/assets/models/props/garden-chair-table.glb',
    colliderRadius: 0.72,
    colliderHeight: 0.85,
  },
  {
    kind: 'bench',
    label: 'Park Bench',
    group: 'lights',
    description: 'Slatted timber & iron seating bench',
    modelUrl: '/assets/models/props/bench.glb',
    colliderRadius: 0.48,
    colliderHeight: 0.65,
  },
  {
    kind: 'hydrant',
    label: 'Fire Hydrant',
    group: 'lights',
    description: 'Classic iron sidewalk hydrant',
    modelUrl: '/assets/models/props/hydrant.glb',
    colliderRadius: 0.24,
    colliderHeight: 0.65,
  },
  {
    kind: 'fence',
    label: 'Chainlink Fence',
    group: 'lights',
    description: 'Modular yard & station barrier fence',
    modelUrl: '/assets/models/props/fence.glb',
    colliderRadius: 0.42,
    colliderHeight: 1.0,
  },

  // People & Animal Companions
  {
    kind: 'citizen-01',
    label: 'Citizen Suit',
    group: 'companions',
    description: 'Low-poly male citizen walking NPC',
    modelUrl: '/assets/models/people/citizen-01.glb',
    colliderRadius: 0.24,
    colliderHeight: 0.8,
  },
  {
    kind: 'citizen-02',
    label: 'Citizen Woman',
    group: 'companions',
    description: 'Low-poly female citizen walking NPC',
    modelUrl: '/assets/models/people/citizen-02.glb',
    colliderRadius: 0.24,
    colliderHeight: 0.8,
  },
  {
    kind: 'citizen-03',
    label: 'Harbor Stroller',
    group: 'companions',
    description: 'Casual neighborhood citizen',
    modelUrl: '/assets/models/people/citizen-03.glb',
    colliderRadius: 0.24,
    colliderHeight: 0.8,
  },
  {
    kind: 'player-bodyguard',
    label: 'Bodyguard Traveler',
    group: 'companions',
    description: 'Signature 3rd-person city traveler figure',
    modelUrl: '/assets/models/people/player-bodyguard.glb',
    colliderRadius: 0.26,
    colliderHeight: 0.85,
  },
  {
    kind: 'boy-rider',
    label: 'Boy Riding Bicycle',
    group: 'companions',
    description: 'Animated boy cycling on the road',
    modelUrl: '/assets/models/people/boy-rider.glb',
    colliderRadius: 0.48,
    colliderHeight: 0.85,
  },
  {
    kind: 'child-boy-hoodie',
    label: 'Child (Hoodie)',
    group: 'companions',
    description: 'Playground child in casual hoodie',
    modelUrl: '/assets/models/people/child-boy-hoodie.glb',
    colliderRadius: 0.22,
    colliderHeight: 0.65,
  },
  {
    kind: 'child-girl-dress',
    label: 'Child (Dress)',
    group: 'companions',
    description: 'Playground child in summer dress',
    modelUrl: '/assets/models/people/child-girl-dress.glb',
    colliderRadius: 0.22,
    colliderHeight: 0.65,
  },
  {
    kind: 'cat',
    label: 'Street Cat (Sumpi)',
    group: 'companions',
    description: 'Trotting neighborhood cat — tap to meow',
    modelUrl: '/assets/models/animals/cat-sumpi.glb',
    colliderRadius: 0.22,
    colliderHeight: 0.4,
  },
  {
    kind: 'cat-realistic',
    label: 'Tabby Cat',
    group: 'companions',
    description: 'Realistic trotting tabby cat',
    modelUrl: '/assets/models/animals/cat-realistic.glb',
    colliderRadius: 0.22,
    colliderHeight: 0.4,
  },
  {
    kind: 'dog',
    label: 'Husky Dog',
    group: 'companions',
    description: 'Friendly husky companion — tap to bark',
    modelUrl: '/assets/models/animals/dog-husky-standing.glb',
    colliderRadius: 0.3,
    colliderHeight: 0.55,
  },
  {
    kind: 'pigeon',
    label: 'Gascogne Pigeon',
    group: 'companions',
    description: 'Bobbing street pigeon — tap to coo',
    modelUrl: '/assets/models/animals/pigeon-gascogne.glb',
    colliderRadius: 0.16,
    colliderHeight: 0.3,
  },
  {
    kind: 'cow',
    label: 'Grazing Cow',
    group: 'companions',
    description: 'Realistic grazing cow — tap to moo',
    modelUrl: '/assets/models/animals/cow-realistic.glb',
    colliderRadius: 0.52,
    colliderHeight: 0.85,
  },
  {
    kind: 'goat',
    label: 'Meadow Goat',
    group: 'companions',
    description: 'Trotting meadow goat (slab-free) — tap to bleat',
    modelUrl: '/assets/models/animals/goat-paper.glb',
    colliderRadius: 0.28,
    colliderHeight: 0.55,
  },
];

const CATALOG_BY_KIND = new Map<WorldElementKind, WorldElementCatalogItem>(
  WORLD_ELEMENT_CATALOG.map((item) => [item.kind, item])
);

export function getWorldElementCatalogItem(
  kind: WorldElementKind | string
): WorldElementCatalogItem | undefined {
  return CATALOG_BY_KIND.get(kind as WorldElementKind);
}

export function getWorldElementCollider(
  kind: string,
  scale = 1
): { radius: number; height: number; lowProp: boolean } | null {
  const s = scale || 1;
  const item = CATALOG_BY_KIND.get(kind as WorldElementKind);
  if (item?.colliderRadius !== undefined) {
    const h = (item.colliderHeight ?? 1.2) * s;
    return { radius: item.colliderRadius * s, height: h, lowProp: h < 1.0 };
  }
  if (/tree|palm/i.test(kind)) return { radius: 0.28 * s, height: 2.1 * s, lowProp: false };
  if (/rock|stone/i.test(kind)) return { radius: 0.32 * s, height: 0.65 * s, lowProp: true };
  if (/fountain/i.test(kind)) return { radius: 1.72 * s, height: 2.1 * s, lowProp: false };
  return null;
}

export function filterWorldElementCatalog(
  group: 'all' | WorldElementGroup,
  query: string
): WorldElementCatalogItem[] {
  const q = query.trim().toLowerCase();
  return WORLD_ELEMENT_CATALOG.filter((item) => {
    if (group !== 'all' && item.group !== group) return false;
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.kind.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q)
    );
  });
}

export interface SceneItemTransform {
  x: number;
  z: number;
  rotation?: number;
  scale?: number;
}

export function resolveSceneItemTransform(
  transforms: Record<string, SceneItemTransform> | undefined,
  id: string,
  defaultX: number,
  defaultZ: number,
  defaultRotation = 0,
  defaultScale = 1
): { x: number; z: number; rotation: number; scale: number } {
  const ov = transforms?.[id];
  if (!ov) {
    return { x: defaultX, z: defaultZ, rotation: defaultRotation, scale: defaultScale };
  }
  return {
    x: ov.x,
    z: ov.z,
    rotation: ov.rotation ?? defaultRotation,
    scale: ov.scale ?? defaultScale,
  };
}

