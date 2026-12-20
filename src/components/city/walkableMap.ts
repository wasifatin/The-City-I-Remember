import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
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
import type { CityBuilding } from '@/lib/api/types';

export const GROUND_Y = 0.29;
export type { Circle };

export interface Interactable extends Circle {
  memoryId: string;
  title: string;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WalkArea {
  discs: Circle[];
  rects: Rect[];
  bridges: PlotBridgeSpec[];
  colliders: Circle[];
  interactables: Interactable[];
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
  const discs: Circle[] = [];
  const rects: Rect[] = [];
  let bridges: PlotBridgeSpec[];
  const colliders: Circle[] = [];
  if (o.personal) {
    [o.starterPlot, ...o.customPlots].forEach((p) => {
      if (p) discs.push({ x: p.centerX, z: p.centerZ, r: p.radius - 0.3 });
    });
    bridges = [...o.customBridges];
    o.worldElements.forEach((el) => {
      const r = personalElementRadius(el.kind, el.scale, !!o.useManifestFootprints);
      if (r !== null) colliders.push({ x: el.x, z: el.z, r });
    });
  } else {
    Object.values(DISTRICT_FOOTPRINTS).forEach((fp) =>
      discs.push({ x: fp.centerX, z: fp.centerZ, r: fp.radius - 0.3 })
    );
    // Central Memory Plaza cobblestone deck at [0, 0, -1] (10.2 x 9.0 box)
    rects.push({ minX: -4.9, maxX: 4.9, minZ: -5.3, maxZ: 3.3 });
    colliders.push({ x: 0, z: -1.4, r: 2.05 });
    o.customPlots.forEach((p) => discs.push({ x: p.centerX, z: p.centerZ, r: p.radius - 0.3 }));
    bridges = [...BASE_CITY_BRIDGES, ...o.customBridges];
    colliders.push(...getStreetColliders());
  }
  const interactables: Interactable[] = [];
  o.buildings.forEach((b) => {
    const procR = footprintRadius(b.buildingType);
    const assetId = o.useManifestFootprints ? getBuildingAssetId(b.buildingType) : null;
    const baseR = assetId ? getModelFootprintRadius(assetId, procR) : procR;
    const r = baseR * (b.scale || 1) * 0.95 + 0.08;
    colliders.push({ x: b.posX, z: b.posZ, r });
    interactables.push({ x: b.posX, z: b.posZ, r: r + 1.3, memoryId: b.memoryId, title: b.title });
  });
  return { discs, rects, bridges, colliders, interactables };
}

export function isWalkable(area: WalkArea, x: number, z: number): boolean {
  for (const r of area.rects) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
  }
  for (const d of area.discs) {
    if ((x - d.x) ** 2 + (z - d.z) ** 2 <= d.r * d.r) return true;
  }
  for (const b of area.bridges) {
    if (segmentInfo(x, z, b.from, b.to).dist <= 0.4) return true;
  }
  return false;
}

export function groundHeightAt(area: WalkArea, x: number, z: number): number {
  for (const b of area.bridges) {
    const info = segmentInfo(x, z, b.from, b.to);
    if (info.dist <= 0.46) return computeBridgeDeckY(b.from, b.to, info.f);
  }
  return GROUND_Y;
}

/** Pushes the point out of every collider it overlaps. */
export function resolveColliders(area: WalkArea, pos: { x: number; z: number }, radius: number) {
  for (const c of area.colliders) {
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

export function isClearOfColliders(area: WalkArea, x: number, z: number, radius: number): boolean {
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
