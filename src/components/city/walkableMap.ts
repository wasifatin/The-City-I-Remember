import {
  BASE_CITY_BRIDGES,
  computeBridgeDeckY,
  type CustomPlot,
  type PlacedWorldElement,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { createBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { getStreetColliders, type Circle } from '@/components/city/streetProps';
import { getBuildingAssetId, getModelFootprintRadius, type AssetId } from '@/config/assetManifest';
import {
  buildWorldColliders,
  isOnLandOrBridge,
  isPointClearOfWorld,
  resolveCarCapsuleAgainstWorld,
  resolvePointAgainstWorld,
  type WalkRect,
  type WorldColliders,
} from '@/components/city/worldColliders';
import type { CityBuilding } from '@/lib/api/types';

export const GROUND_Y = 0.29;
export type { Circle, WalkRect as Rect };

export interface Interactable extends Circle {
  memoryId: string;
  title: string;
}

export interface CircleColliderRef extends Circle {
  id?: string;
}

export interface WalkArea {
  discs: Circle[];
  rects: WalkRect[];
  bridges: PlotBridgeSpec[];
  colliders: CircleColliderRef[];
  interactables: Interactable[];
  world: WorldColliders;
}

let footprints: Record<string, number> | null = null;
function footprintRadius(type: string): number {
  if (!footprints) {
    footprints = {};
    try {
      const blueprints = createBuildingBlueprints();
      Object.entries(blueprints).forEach(([key, bp]) => {
        bp.walls.computeBoundingBox();
        const box = bp.walls.boundingBox;
        if (box) footprints![key] = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
        bp.walls.dispose();
        bp.roof.dispose();
        bp.windows.dispose();
        bp.accent?.dispose();
      });
    } catch {
      /* fall back to the default radius */
    }
  }
  return footprints[type] ?? 0.9;
}

function segmentInfo(px: number, pz: number, from: [number, number], to: [number, number]) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len2 = dx * dx + dz * dz || 1;
  const f = Math.max(0, Math.min(1, ((px - from[0]) * dx + (pz - from[1]) * dz) / len2));
  const cx = from[0] + dx * f;
  const cz = from[1] + dz * f;
  return { f, dist: Math.hypot(px - cx, pz - cz) };
}

interface BuildOptions {
  personal: boolean;
  starterPlot?: CustomPlot | null;
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  buildings: CityBuilding[];
  worldElements: PlacedWorldElement[];
  /** When true (realistic tier), pull building and prop collision radii from assetManifest.ts. */
  useManifestFootprints?: boolean;
  /** When true, skip static parked-car colliders so dynamic carRegistry collisions take over. */
  excludeParkedCars?: boolean;
}

function personalElementRadius(kind: string, scale: number, useManifest: boolean): number | null {
  const s = scale || 1;
  if (/tree-pine|tree-spruce/i.test(kind)) {
    return (useManifest ? getModelFootprintRadius('tree-pine', 0.3) : 0.3) * s;
  }
  if (/tree|palm/i.test(kind)) {
    return (useManifest ? getModelFootprintRadius('tree-oak', 0.3) : 0.3) * s;
  }
  if (/rock|stone/i.test(kind)) {
    return (useManifest ? getModelFootprintRadius('rock', 0.3) : 0.3) * s;
  }
  if (/fountain/i.test(kind)) {
    return 1.74 * s;
  }
  if (useManifest && /^(bush|bench|lamp|bin|hydrant|fence)$/i.test(kind)) {
    return getModelFootprintRadius(kind.toLowerCase() as AssetId, 0.25) * s;
  }
  return null;
}

/** Everything a visitor can stand on (islands and bridges) and everything that blocks them. */
export function buildWalkArea(o: BuildOptions): WalkArea {
  const world = buildWorldColliders({
    personal: o.personal,
    starterPlot: o.starterPlot,
    customPlots: o.customPlots,
    customBridges: o.customBridges,
    buildings: o.buildings,
    worldElements: o.worldElements,
    includeDoorways: true,
    includeLearningAddons: !o.personal,
  });

  const discs: Circle[] = world.discs.map((d) => ({ ...d }));
  const rects: WalkRect[] = world.rects.map((r) => ({ ...r }));
  const bridges: PlotBridgeSpec[] = o.personal
    ? [...o.customBridges]
    : [...BASE_CITY_BRIDGES, ...o.customBridges];
  const colliders: CircleColliderRef[] = [];

  if (o.personal) {
    o.worldElements.forEach((el) => {
      const r = personalElementRadius(el.kind, el.scale, !!o.useManifestFootprints);
      if (r !== null) colliders.push({ x: el.x, z: el.z, r });
    });
  } else {
    colliders.push({ x: 0, z: -1.4, r: 2.05 });
    colliders.push(...getStreetColliders(!o.excludeParkedCars));
  }

  const interactables: Interactable[] = [];
  o.buildings.forEach((b) => {
    const procR = footprintRadius(b.buildingType);
    const assetId = o.useManifestFootprints ? getBuildingAssetId(b.buildingType) : null;
    const baseR = assetId ? getModelFootprintRadius(assetId, procR) : procR;
    const r = baseR * (b.scale || 1) * 0.95 + 0.08;
    colliders.push({ x: b.posX, z: b.posZ, r, id: b.id });
    interactables.push({ x: b.posX, z: b.posZ, r: r + 1.3, memoryId: b.memoryId, title: b.title });
  });

  return { discs, rects, bridges, colliders, interactables, world };
}

export function isWalkable(area: WalkArea, x: number, z: number): boolean {
  return isOnLandOrBridge(area.world, x, z, 0);
}

export function groundHeightAt(area: WalkArea, x: number, z: number): number {
  for (const b of area.bridges) {
    const info = segmentInfo(x, z, b.from, b.to);
    if (info.dist <= 0.46) return computeBridgeDeckY(b.from, b.to, info.f);
  }
  return GROUND_Y;
}

/** Pushes the point out of every OBB & circle collider it overlaps (with optional doorway bypass). */
export function resolveColliders(
  area: WalkArea,
  pos: { x: number; z: number },
  radius: number,
  opts?: { bypassBoxId?: string | null }
) {
  resolvePointAgainstWorld(area.world, pos, radius, opts);
  for (const c of area.colliders) {
    if (c.id && opts?.bypassBoxId === c.id) continue;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const min = c.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min) {
      const d = Math.sqrt(d2) || 0.0001;
      pos.x = c.x + (dx / d) * min;
      pos.z = c.z + (dz / d) * min;
    }
  }
}

export function resolveCarColliders(
  area: WalkArea,
  pos: { x: number; z: number },
  yaw: number,
  radius = 0.36,
  excludeCarId?: string | null
) {
  resolveCarCapsuleAgainstWorld(area.world, pos, yaw, radius, excludeCarId);
}

export function isClearOfColliders(area: WalkArea, x: number, z: number, radius: number): boolean {
  if (!isPointClearOfWorld(area.world, x, z, radius)) return false;
  for (const c of area.colliders) {
    if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + radius) ** 2) return false;
  }
  return true;
}

/** Nearest walkable, unobstructed point to (nearX, nearZ). */
export function findSpawn(area: WalkArea, nearX: number, nearZ: number): { x: number; z: number } {
  for (let ring = 0; ring < 30; ring++) {
    const r = ring * 0.6;
    const steps = Math.max(1, ring * 8);
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const x = nearX + Math.cos(a) * r;
      const z = nearZ + Math.sin(a) * r;
      if (isWalkable(area, x, z) && isClearOfColliders(area, x, z, 0.3)) return { x, z };
    }
  }
  const d = area.discs[0];
  return d ? { x: d.x, z: d.z } : { x: 0, z: 0 };
}
