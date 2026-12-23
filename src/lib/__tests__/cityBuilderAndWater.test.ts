// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ASSET_MANIFEST, getBuildingAssetId } from '@/config/assetManifest';
import { resolveEnvironmentPresetId } from '@/config/environmentPresets';
import { collectDraggableSceneItems } from '@/config/draggableSceneCatalog';
import { DEFAULT_DISTRICTS } from '@/config/cityDistricts';
import {
  filterWorldElementCatalog,
  getWorldElementCatalogItem,
  getWorldElementCollider,
  getWorldStorageLocationInfo,
  WORLD_ELEMENT_CATALOG,
} from '@/config/worldElementsRegistry';
import { buildWorldColliders } from '@/components/city/worldColliders';

describe('Harbor Overview lock, water normal manifest & city builder elements registry', () => {
  it('locks environment preset permanently to Harbor Overview (city-default)', () => {
    expect(resolveEnvironmentPresetId('auto', null, 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('symmetrical-garden', 'quiet-gardens', 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('cobblestone-street-night', 'forgotten-station', 'dark')).toBe(
      'city-default'
    );
  });

  it('registers the compressed water-normal texture map directly in ASSET_MANIFEST', () => {
    const waterTex = ASSET_MANIFEST['tex-water-normal'];
    expect(waterTex).toBeDefined();
    expect(waterTex.maps?.normal).toBe('/assets/textures/water-normal/normal.webp');
  });

  it('registers all uploaded project elements in a unique, searchable, collider-ready catalog', () => {
    expect(WORLD_ELEMENT_CATALOG.length).toBeGreaterThanOrEqual(50);

    const seenKinds = new Set<string>();
    for (const item of WORLD_ELEMENT_CATALOG) {
      expect(seenKinds.has(item.kind)).toBe(false);
      seenKinds.add(item.kind);
      expect(item.label.length).toBeGreaterThan(1);
      if (item.modelUrl) {
        const assetHit = Object.values(ASSET_MANIFEST).find((e) => e.path === item.modelUrl);
        expect(assetHit).toBeDefined();
      }
    }

    expect(getWorldElementCatalogItem('car-01')?.modelUrl).toBe('/assets/models/props/car-01.glb');
    expect(getWorldElementCatalogItem('station-sholashahar')?.group).toBe('places');
    expect(getWorldElementCatalogItem('house-stylized')?.group).toBe('houses');
    expect(getWorldElementCatalogItem('lamp-moscow')?.group).toBe('lights');
    expect(getWorldElementCatalogItem('boy-rider')?.group).toBe('companions');

    const cars = filterWorldElementCatalog('transport', 'zhiguli');
    expect(cars.length).toBe(4);
    expect(filterWorldElementCatalog('all', 'sholashahar')).toHaveLength(1);
  });

  it('reports clear local and Supabase storage destinations for saved city layouts', () => {
    const guestStorage = getWorldStorageLocationInfo(null);
    expect(guestStorage.localKey).toBe('city_custom_layout_v3:guest');
    expect(guestStorage.cloudTable).toBeNull();

    const userStorage = getWorldStorageLocationInfo('user-123');
    expect(userStorage.localKey).toBe('city_custom_layout_v3:user-123');
    expect(userStorage.cloudTable).toBe('user_world_layouts');
  });

  it('creates physics colliders for user-placed houses, stations, and vehicles in both showcase and personal worlds', () => {
    const placedHouse = {
      id: 'el-h1',
      kind: 'house-stylized' as const,
      x: 3.5,
      z: -2.0,
      rotation: 0,
      scale: 1,
    };
    const placedCar = {
      id: 'el-c1',
      kind: 'car-02' as const,
      x: -2.0,
      z: 1.5,
      rotation: 0,
      scale: 1,
    };

    const col = getWorldElementCollider('house-stylized', 1);
    expect(col?.radius).toBeGreaterThan(0.8);

    const showcaseWorld = buildWorldColliders({
      personal: false,
      buildings: [],
      worldElements: [placedHouse, placedCar],
    });
    expect(showcaseWorld.circles.some((c) => c.id === 'pers-el-el-h1')).toBe(true);
    expect(showcaseWorld.circles.some((c) => c.id === 'pers-el-el-c1')).toBe(true);

    const personalWorld = buildWorldColliders({
      personal: true,
      buildings: [],
      worldElements: [placedHouse, placedCar],
    });
    expect(personalWorld.circles.some((c) => c.id === 'pers-el-el-h1')).toBe(true);
  });

  it('registers the new Shaheed Minar GLB asset and exposes every showcase element in collectDraggableSceneItems', () => {
    expect(ASSET_MANIFEST['shaheed-minar']?.path).toBe('/assets/models/props/shaheed-minar.glb');
    expect(getBuildingAssetId('shaheed_monument')).toBe('shaheed-minar');
    expect(getWorldElementCatalogItem('shaheed_monument')?.modelUrl).toBe(
      '/assets/models/props/shaheed-minar.glb'
    );

    const items = collectDraggableSceneItems({
      districts: DEFAULT_DISTRICTS,
      customPlots: [],
      customBridges: [],
      buildings: [],
      landmarks: [],
      sceneTransforms: {
        'culture-shaheed_monument': { x: 16.5, z: -13.2, rotation: 0.4, scale: 1.1 },
        'grove-tree': { x: -2.5, z: 32.1 },
      },
    });

    const shaheed = items.find((i) => i.id === 'culture-shaheed_monument');
    expect(shaheed).toBeDefined();
    expect(shaheed?.x).toBe(16.5);
    expect(shaheed?.z).toBe(-13.2);
    expect(shaheed?.scale).toBe(1.1);

    const groveTree = items.find((i) => i.id === 'grove-tree');
    expect(groveTree?.x).toBe(-2.5);
    expect(groveTree?.z).toBe(32.1);

    expect(items.some((i) => i.id.startsWith('tree-'))).toBe(true);
    expect(items.some((i) => i.id.startsWith('lantern-'))).toBe(true);
    expect(items.some((i) => i.id.startsWith('garden-table-'))).toBe(true);
    expect(items.some((i) => i.id.startsWith('car-parked-'))).toBe(true);
    expect(items.some((i) => i.id === 'plaza-fountain')).toBe(true);
  });
});
