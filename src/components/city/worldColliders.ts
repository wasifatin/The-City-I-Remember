import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  BASE_CITY_BRIDGES,
  type CustomPlot,
  type PlacedWorldElement,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { hashString } from '@/lib/cityLayout';
import { carForward, carRegistry } from '@/lib/driveMode';
import { generateStreetProps } from '@/components/city/streetProps';
import type { CityBuilding } from '@/lib/api/types';

export const WORLD_GROUND_Y = 0.29;

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  r: number;
  height: number;
  lowProp?: boolean;
}

export interface DoorwaySpec {
  id: string;
  colliderId: string;
  x: number;
  z: number;
  /** Unit outward normal (points away from the building front). */
  nx: number;
  nz: number;
  yaw: number;
  halfWidth: number;
  height: number;
  kind: 'house' | 'store' | 'campus' | 'mosque';
}

export interface BoxCollider {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotY: number;
  cos: number;
  sin: number;
  broadR: number;
  height: number;
  doorway?: DoorwaySpec;
}

export interface WalkRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldColliders {
  discs: Array<{ x: number; z: number; r: number }>;
  rects: WalkRect[];
  bridges: PlotBridgeSpec[];
  boxes: BoxCollider[];
  circles: CircleCollider[];
  doorways: DoorwaySpec[];
}

export const TREE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-7.2, -6.2],
  [7.2, -5.8],
  [-7.4, 5.8],
  [6.6, 6.8],
  [-4.2, -8.8],
  [4.5, 8.6],
  [-9.2, 0.8],
  [8.8, -1.2],
  [-6.2, -1.8],
  [5.8, 1.8],
];

export const LAMP_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1.9, -1.9],
  [1.9, 1.9],
  [-5.4, 1.1],
  [5.4, -1.1],
  [1.1, -5.6],
  [-1.1, 5.6],
  [-8.6, 1.2],
  [8.6, -1.2],
];

export interface LearningAddonSpec {
  batch: 1 | 2;
  id: string;
  posX: number;
  posZ: number;
  rotationY: number;
  scale: number;
}

export const LEARNING_ADDON_BUILDINGS: readonly LearningAddonSpec[] = [
  { batch: 2, id: 'lq-addon-pbr-ne', posX: 24.2, posZ: -16.0, rotationY: -0.1, scale: 1.0 },
  { batch: 1, id: 'lq-addon-neo-nw', posX: 18.5, posZ: -15.5, rotationY: 0.0, scale: 0.9 },
  { batch: 2, id: 'lq-addon-pbr-sw', posX: 15.2, posZ: -5.8, rotationY: 1.57, scale: 0.96 },
];

export const PLAZA_STORE_SLOTS: ReadonlyArray<{
  id: string;
  x: number;
  z: number;
  rotY: number;
  variant: 'shop-01' | 'shop-02';
}> = [
  { id: 'plaza-store-west', x: -3.2, z: -2.4, rotY: 0.35, variant: 'shop-01' },
  { id: 'plaza-store-east', x: 3.2, z: -2.4, rotY: -0.35, variant: 'shop-02' },
];

export const CULTURAL_SHOWCASE_SLOTS: ReadonlyArray<{
  key: 'mosque' | 'shaheed_monument' | 'college';
  memoryId: string;
  pos: readonly [number, number, number];
  rotY: number;
  scale: number;
}> = [
  { key: 'mosque', memoryId: 'elem-mosque-quiet', pos: [4.7, 0.29, 8.7], rotY: -0.65, scale: 0.78 },
  { key: 'shaheed_monument', memoryId: 'elem-shaheed-learning', pos: [23.5, 0.29, -7.5], rotY: -0.78, scale: 0.86 },
  { key: 'college', memoryId: 'elem-college-learning', pos: [26.2, 0.29, -3.5], rotY: -0.95, scale: 0.75 },
];

const HARBOR_STATION_BOXES: ReadonlyArray<{
  id: string;
  x: number;
  z: number;
  rotY: number;
}> = [
  { id: 'harbor-station-west', x: -35.2, z: 12.2, rotY: Math.PI / 2 },
  { id: 'harbor-station-north', x: 1.0, z: -32.4, rotY: 0 },
  { id: 'harbor-station-east', x: 36.0, z: -9.0, rotY: -Math.PI / 2 },
  { id: 'harbor-station-south-east', x: 34.4, z: 15.0, rotY: -Math.PI / 2 },
];

function makeBoxCollider(
  id: string,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  rotY: number,
  height: number,
  doorConfig?: { kind: DoorwaySpec['kind']; halfWidth?: number; height?: number; doorZ?: number }
): BoxCollider {
  const cos = Math.cos(-rotY);
  const sin = Math.sin(-rotY);
  const broadR = Math.hypot(halfW, halfD);
  let doorway: DoorwaySpec | undefined;
  if (doorConfig) {
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    const dz = doorConfig.doorZ ?? halfD;
    doorway = {
      id: `door-${id}`,
      colliderId: id,
      x: x + nx * dz,
      z: z + nz * dz,
      nx,
      nz,
      yaw: rotY,
      halfWidth: doorConfig.halfWidth ?? 0.2,
      height: doorConfig.height ?? 0.64,
      kind: doorConfig.kind,
    };
  }
  return { id, x, z, halfW, halfD, rotY, cos, sin, broadR, height, doorway };
}

function getBuildingBoxExtents(
  b: CityBuilding,
  schoolIdx: number,
  dreamIdx: number,
  stationIdx: number
): { halfW: number; halfD: number; height: number; doorZ: number; doorKind: DoorwaySpec['kind'] } {
  const s = b.scale || 1;
  if (b.buildingType === 'house' || b.buildingType === 'cafe' || b.buildingType === 'garden') {
    const h = hashString(b.id);
    const mIdx =
      b.buildingType === 'house'
        ? h % 3
        : b.buildingType === 'cafe'
          ? h % 2 === 0
            ? 0
            : 1
          : h % 2 === 0
            ? 2
            : 1;
    const scaleMult = b.buildingType === 'house' ? 1.0 : b.buildingType === 'cafe' ? 0.94 : 0.9;
    const hs = s * scaleMult;
    if (mIdx === 0) return { halfW: 0.9 * hs, halfD: 0.65 * hs, height: 2.5 * hs, doorZ: 0.66 * hs, doorKind: b.buildingType === 'cafe' ? 'store' : 'house' };
    if (mIdx === 1) return { halfW: 1.1 * hs, halfD: 1.18 * hs, height: 1.3 * hs, doorZ: 1.12 * hs, doorKind: b.buildingType === 'cafe' ? 'store' : 'house' };
    return { halfW: 0.64 * hs, halfD: 1.04 * hs, height: 1.7 * hs, doorZ: 1.02 * hs, doorKind: b.buildingType === 'cafe' ? 'store' : 'house' };
  }
  if (b.buildingType === 'station') {
    const mIdx = stationIdx % 3;
    const cs = s * 0.95;
    if (mIdx === 0) return { halfW: 1.05 * cs, halfD: 1.05 * cs, height: 1.7 * cs, doorZ: 1.05 * cs, doorKind: 'campus' };
    if (mIdx === 1) return { halfW: 1.15 * cs, halfD: 1.15 * cs, height: 1.7 * cs, doorZ: 1.15 * cs, doorKind: 'campus' };
    return { halfW: 1.02 * cs, halfD: 1.02 * cs, height: 1.7 * cs, doorZ: 1.02 * cs, doorKind: 'campus' };
  }
  if (b.buildingType === 'observatory') {
    const mIdx = dreamIdx % 2;
    const ds = s * (mIdx === 0 ? 0.68 : 0.66);
    if (mIdx === 0) return { halfW: 1.16 * ds, halfD: 1.06 * ds, height: 1.4 * ds, doorZ: 1.06 * ds, doorKind: 'house' };
    return { halfW: 1.08 * ds, halfD: 0.98 * ds, height: 1.55 * ds, doorZ: 0.98 * ds, doorKind: 'house' };
  }
  if (b.buildingType === 'school') {
    const mIdx = schoolIdx % 2;
    if (mIdx === 0) {
      const ls = s * 0.86;
      return { halfW: 1.42 * ls, halfD: 0.78 * ls, height: 1.1 * ls, doorZ: 0.78 * ls, doorKind: 'campus' };
    }
    const ls = s * 0.82;
    return { halfW: 1.26 * ls, halfD: 1.0 * ls, height: 1.42 * ls, doorZ: 1.0 * ls, doorKind: 'campus' };
  }
  return { halfW: 0.85 * s, halfD: 0.75 * s, height: 1.7 * s, doorZ: 0.75 * s, doorKind: 'house' };
}

import { getWorldElementCollider } from '@/config/worldElementsRegistry';

function personalElementColliderSpec(
  kind: string,
  scale: number
): { radius: number; height: number; lowProp: boolean } | null {
  return getWorldElementCollider(kind, scale);
}

export interface BuildWorldColliderOptions {
  personal?: boolean;
  starterPlot?: CustomPlot | null;
  customPlots?: CustomPlot[];
  customBridges?: PlotBridgeSpec[];
  buildings: CityBuilding[];
  worldElements?: PlacedWorldElement[];
  includeDoorways?: boolean;
  includeLearningAddons?: boolean;
}

/**
 * Single source of truth for static geometry colliders, walkable discs/bridges, and building doorways
 * shared across AI traffic, player driving, walking citizens, cyclists, animals, and walk mode.
 */
export function buildWorldColliders(o: BuildWorldColliderOptions): WorldColliders {
  const customPlots = o.customPlots ?? [];
  const customBridges = o.customBridges ?? [];
  const worldElements = o.worldElements ?? [];
  const discs: Array<{ x: number; z: number; r: number }> = [];
  const rects: WalkRect[] = [];
  const boxes: BoxCollider[] = [];
  const circles: CircleCollider[] = [];
  const doorways: DoorwaySpec[] = [];
  let bridges: PlotBridgeSpec[];

  if (o.personal) {
    [o.starterPlot, ...customPlots].forEach((p) => {
      if (p) discs.push({ x: p.centerX, z: p.centerZ, r: p.radius - 0.3 });
    });
    bridges = [...customBridges];
  } else {
    Object.values(DISTRICT_FOOTPRINTS).forEach((fp) => {
      discs.push({ x: fp.centerX, z: fp.centerZ, r: fp.radius - 0.3 });
      // District trees (trunk colliders so animals/humans steer around trunks cleanly)
      if (fp.id !== 'grove') {
        TREE_OFFSETS.forEach(([ox, oz], ti) => {
          circles.push({
            id: `tree-${fp.id}-${ti}`,
            x: fp.centerX + ox,
            z: fp.centerZ + oz,
            r: 0.28,
            height: 2.3,
          });
        });
        LAMP_OFFSETS.forEach(([lx, lz], li) => {
          circles.push({
            id: `lamp-${fp.id}-${li}`,
            x: fp.centerX + lx,
            z: fp.centerZ + lz,
            r: 0.16,
            height: 1.75,
          });
        });
      }
    });

    // Central Memory Plaza cobblestone deck at [0, 0, -1] (10.2 x 9.0 box)
    rects.push({ minX: -4.9, maxX: 4.9, minZ: -5.3, maxZ: 3.3 });
    customPlots.forEach((p) => discs.push({ x: p.centerX, z: p.centerZ, r: p.radius - 0.3 }));
    bridges = [...BASE_CITY_BRIDGES, ...customBridges];

    // Central Memory Plaza Waterfall Fountain + Twin Crimson Torii Gate Pillars + Corner Stores
    circles.push({ id: 'plaza-fountain', x: 0, z: -1.4, r: 2.05, height: 2.5 });
    circles.push({ id: 'plaza-torii-l', x: -1.05, z: 2.8, r: 0.2, height: 1.6 });
    circles.push({ id: 'plaza-torii-r', x: 1.05, z: 2.8, r: 0.2, height: 1.6 });

    for (const slot of PLAZA_STORE_SLOTS) {
      const worldX = slot.x;
      const worldZ = slot.z - 1; // Inside Plaza <group position={[0, 0, -1]}>
      const isShop01 = slot.variant === 'shop-01';
      const box = makeBoxCollider(
        slot.id,
        worldX,
        worldZ,
        isShop01 ? 0.86 : 0.82,
        isShop01 ? 0.74 : 0.78,
        slot.rotY,
        1.5,
        { kind: 'store', halfWidth: 0.22, height: 0.64, doorZ: isShop01 ? 0.72 : 0.68 }
      );
      boxes.push(box);
      if (box.doorway) doorways.push(box.doorway);
    }

    // Cultural landmarks (White Marble Mosque, Shaheed Minar, Red-Brick Heritage College)
    for (const slot of CULTURAL_SHOWCASE_SLOTS) {
      const sc = slot.scale;
      const isMosque = slot.key === 'mosque';
      const isCollege = slot.key === 'college';
      const box = makeBoxCollider(
        `culture-${slot.key}`,
        slot.pos[0],
        slot.pos[2],
        (isCollege ? 1.32 : 1.15) * sc,
        (isCollege ? 1.02 : 1.05) * sc,
        slot.rotY,
        2.0,
        isMosque || isCollege
          ? {
              kind: isMosque ? 'mosque' : 'campus',
              halfWidth: 0.24,
              height: 0.72,
              doorZ: (isCollege ? 0.82 : 0.78) * sc,
            }
          : undefined
      );
      boxes.push(box);
      if (box.doorway) doorways.push(box.doorway);
    }

    // Fixed District Centerpieces (Playset, Bonds Arbor, Learning Obelisk, Dream Statue, Quiet Fountain)
    const childFp = DISTRICT_FOOTPRINTS['childhood-lane'];
    const bondsFp = DISTRICT_FOOTPRINTS['garden-of-bonds'];
    const learnFp = DISTRICT_FOOTPRINTS['learning-quarter'];
    const dreamFp = DISTRICT_FOOTPRINTS['dream-district'];
    const quietFp = DISTRICT_FOOTPRINTS['quiet-gardens'];

    circles.push({ id: 'childhood-playset', x: childFp.centerX, z: childFp.centerZ, r: 1.5, height: 2.0 });
    circles.push({ id: 'bonds-arbor', x: bondsFp.centerX, z: bondsFp.centerZ, r: 1.4, height: 1.5 });
    circles.push({ id: 'learning-obelisk', x: learnFp.centerX, z: learnFp.centerZ, r: 0.56, height: 2.2 });
    circles.push({ id: 'dream-urn-statue', x: dreamFp.centerX, z: dreamFp.centerZ, r: 2.28, height: 2.4 });
    circles.push({ id: 'quiet-fountain', x: quietFp.centerX, z: quietFp.centerZ, r: 2.05, height: 2.6 });

    // Harbor Sholashahar Rail Stations along the outer piers
    for (const hs of HARBOR_STATION_BOXES) {
      const fx = Math.sin(hs.rotY);
      const fz = Math.cos(hs.rotY);
      // Sholashahar model is centered slightly behind pier origin along local -Z
      boxes.push(
        makeBoxCollider(hs.id, hs.x - fx * 1.45, hs.z - fz * 1.45, 3.8, 1.3, hs.rotY, 2.2)
      );
    }

    // Plaza lamps
    [
      [-4.2, -4.6],
      [4.2, -4.6],
      [-4.4, 2.5],
      [4.4, 2.5],
      [-2.1, 2.7],
      [2.1, 2.7],
    ].forEach(([lx, lz], idx) => {
      circles.push({ id: `plaza-lamp-${idx}`, x: lx, z: lz, r: 0.16, height: 1.75 });
    });

    // Street Props: Garden Chair-Table sets & Rocks
    const { benches, rocks } = generateStreetProps();
    benches.forEach((b, idx) => {
      circles.push({ id: `bench-${idx}`, x: b.x, z: b.z, r: 0.34, height: 0.52, lowProp: true });
    });
    rocks.forEach((rk, idx) => {
      circles.push({
        id: `rock-${idx}`,
        x: rk.x,
        z: rk.z,
        r: 0.34 * (rk.scale ?? 1),
        height: 0.45,
        lowProp: true,
      });
    });

    // Learning Quarter added buildings (Brick PBR Halls & Extra Neoclassical Apartment)
    const hasLQ = o.buildings.some((b) => b.districtId === 'learning-quarter');
    if (o.includeLearningAddons !== false && hasLQ) {
      for (const a of LEARNING_ADDON_BUILDINGS) {
        const isNeo = a.batch === 1;
        const hw = isNeo ? 1.26 * 0.82 * a.scale : 0.74 * a.scale;
        const hd = isNeo ? 1.0 * 0.82 * a.scale : 0.74 * a.scale;
        const box = makeBoxCollider(
          a.id,
          a.posX,
          a.posZ,
          hw,
          hd,
          a.rotationY,
          isNeo ? 1.3 : 1.75,
          { kind: 'campus', halfWidth: 0.2, height: 0.64, doorZ: hd }
        );
        boxes.push(box);
        if (box.doorway) doorways.push(box.doorway);
      }
    }
  }

  // City Memory Buildings (houses, cafes, gardens, stations, observatories, schools, custom memories)
  let schoolIdx = 0;
  let dreamIdx = 0;
  let stationIdx = 0;
  const citizenDoorTargets = new Set<string>();
  if (!o.personal) {
    const firstChild = o.buildings.find((b) => b.districtId === 'childhood-lane' && b.status !== 'pending');
    const bondsList = o.buildings.filter((b) => b.districtId === 'garden-of-bonds' && b.status !== 'pending');
    const firstDream = o.buildings.find((b) => b.districtId === 'dream-district' && b.status !== 'pending');
    const firstLearn = o.buildings.find((b) => b.districtId === 'learning-quarter' && b.status !== 'pending');
    if (firstChild) citizenDoorTargets.add(firstChild.id);
    if (bondsList[1]) citizenDoorTargets.add(bondsList[1].id);
    if (firstDream) citizenDoorTargets.add(firstDream.id);
    if (firstLearn) citizenDoorTargets.add(firstLearn.id);
  }

  for (const b of o.buildings) {
    const ext = getBuildingBoxExtents(b, schoolIdx, dreamIdx, stationIdx);
    if (b.buildingType === 'school') schoolIdx += 1;
    else if (b.buildingType === 'observatory') dreamIdx += 1;
    else if (b.buildingType === 'station') stationIdx += 1;

    const addDoor =
      Boolean(o.includeDoorways) &&
      (citizenDoorTargets.has(b.id) || b.buildingType === 'house' || b.buildingType === 'cafe');
    const box = makeBoxCollider(
      b.id,
      b.posX,
      b.posZ,
      ext.halfW,
      ext.halfD,
      b.rotationY,
      ext.height,
      addDoor
        ? {
            kind: ext.doorKind,
            halfWidth: 0.2,
            height: 0.64,
            doorZ: ext.doorZ,
          }
        : undefined
    );
    boxes.push(box);
    if (box.doorway && citizenDoorTargets.has(b.id)) {
      doorways.push(box.doorway);
    }
  }

  worldElements.forEach((el, idx) => {
    const spec = personalElementColliderSpec(el.kind, el.scale);
    if (spec) {
      circles.push({
        id: `pers-el-${el.id || idx}`,
        x: el.x,
        z: el.z,
        r: spec.radius,
        height: spec.height,
        lowProp: spec.lowProp,
      });
    }
  });

  return { discs, rects, bridges, boxes, circles, doorways };
}

function segmentDistanceSq(px: number, pz: number, a: readonly [number, number], b: readonly [number, number]) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz || 1;
  const f = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2));
  const cx = a[0] + dx * f;
  const cz = a[1] + dz * f;
  return { f, dist2: (px - cx) * (px - cx) + (pz - cz) * (pz - cz) };
}

export function isOnLandOrBridge(world: WorldColliders, x: number, z: number, margin = 0): boolean {
  for (const r of world.rects) {
    if (x >= r.minX + margin && x <= r.maxX - margin && z >= r.minZ + margin && z <= r.maxZ - margin) {
      return true;
    }
  }
  for (const d of world.discs) {
    const rad = Math.max(0.2, d.r - margin);
    if ((x - d.x) * (x - d.x) + (z - d.z) * (z - d.z) <= rad * rad) return true;
  }
  const bridgeHalf = Math.max(0.22, 0.42 - margin * 0.5);
  for (const b of world.bridges) {
    if (segmentDistanceSq(x, z, b.from, b.to).dist2 <= bridgeHalf * bridgeHalf) return true;
  }
  return false;
}

export function clampToDistrictOrLand(
  world: WorldColliders,
  pos: { x: number; z: number },
  margin = 0.25
) {
  if (isOnLandOrBridge(world, pos.x, pos.z, margin)) return;
  let bestX = pos.x;
  let bestZ = pos.z;
  let bestD2 = Infinity;

  for (const d of world.discs) {
    const dx = pos.x - d.x;
    const dz = pos.z - d.z;
    const dist = Math.hypot(dx, dz) || 1;
    const maxR = Math.max(0.5, d.r - margin);
    const cx = dist <= maxR ? pos.x : d.x + (dx / dist) * maxR;
    const cz = dist <= maxR ? pos.z : d.z + (dz / dist) * maxR;
    const d2 = (cx - pos.x) * (cx - pos.x) + (cz - pos.z) * (cz - pos.z);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = cx;
      bestZ = cz;
    }
  }
  for (const r of world.rects) {
    const cx = Math.max(r.minX + margin, Math.min(r.maxX - margin, pos.x));
    const cz = Math.max(r.minZ + margin, Math.min(r.maxZ - margin, pos.z));
    const d2 = (cx - pos.x) * (cx - pos.x) + (cz - pos.z) * (cz - pos.z);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = cx;
      bestZ = cz;
    }
  }
  pos.x = bestX;
  pos.z = bestZ;
}

function isInDoorCorridor(box: BoxCollider, x: number, z: number): boolean {
  const dw = box.doorway;
  if (!dw) return false;
  const vx = x - dw.x;
  const vz = z - dw.z;
  const forwardDist = vx * dw.nx + vz * dw.nz; // >0 outside, <0 inside
  const latDist = Math.abs(vx * -dw.nz + vz * dw.nx);
  return latDist <= dw.halfWidth + 0.14 && forwardDist >= -1.15 && forwardDist <= 0.85;
}

/** Push point cleanly out of a single oriented bounding box in zero heap allocations. */
function pushOutBox(box: BoxCollider, pos: { x: number; z: number }, radius: number) {
  const dx = pos.x - box.x;
  const dz = pos.z - box.z;
  const maxD = box.broadR + radius;
  if (dx * dx + dz * dz > maxD * maxD) return;

  // World -> local (inverse rotation by rotY, so R(-rotY))
  // Local vector: lx = dx * cos(rotY) - dz * sin(rotY), lz = dx * sin(rotY) + dz * cos(rotY)
  // Note: Three.js rotation.y = rotY rotates local +Z to (sin(rotY), cos(rotY)) and +X to (cos(rotY), -sin(rotY)).
  const c = Math.cos(box.rotY);
  const s = Math.sin(box.rotY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;

  const cx = Math.max(-box.halfW, Math.min(box.halfW, lx));
  const cz = Math.max(-box.halfD, Math.min(box.halfD, lz));
  const rx = lx - cx;
  const rz = lz - cz;
  const d2 = rx * rx + rz * rz;

  if (d2 >= radius * radius) return;

  let outLx = lx;
  let outLz = lz;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    outLx = cx + (rx / d) * radius;
    outLz = cz + (rz / d) * radius;
  } else {
    // Center of entity is inside the box: push to nearest face
    const penX = box.halfW - Math.abs(lx);
    const penZ = box.halfD - Math.abs(lz);
    if (penX < penZ) {
      outLx = (lx >= 0 ? 1 : -1) * (box.halfW + radius);
    } else {
      outLz = (lz >= 0 ? 1 : -1) * (box.halfD + radius);
    }
  }

  // Local -> World
  pos.x = box.x + outLx * c + outLz * s;
  pos.z = box.z - outLx * s + outLz * c;
}

export interface ResolvePointOptions {
  bypassBoxId?: string | null;
  skipLowProps?: boolean;
  skipHeightBelow?: number;
  includeDynamicCars?: boolean;
  excludeCarId?: string | null;
}

export function resolvePointAgainstWorld(
  world: WorldColliders,
  pos: { x: number; z: number },
  radius: number,
  opts: ResolvePointOptions = {}
) {
  for (let pass = 0; pass < 2; pass += 1) {
    for (const box of world.boxes) {
      if (opts.skipHeightBelow !== undefined && box.height < opts.skipHeightBelow) continue;
      if (opts.bypassBoxId && box.id === opts.bypassBoxId && isInDoorCorridor(box, pos.x, pos.z)) {
        continue;
      }
      pushOutBox(box, pos, radius);
    }
    for (const cir of world.circles) {
      if (opts.skipLowProps && cir.lowProp) continue;
      if (opts.skipHeightBelow !== undefined && cir.height < opts.skipHeightBelow) continue;
      const dx = pos.x - cir.x;
      const dz = pos.z - cir.z;
      const min = cir.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 0.0001;
        pos.x = cir.x + (dx / d) * min;
        pos.z = cir.z + (dz / d) * min;
      }
    }
    if (opts.includeDynamicCars) {
      for (const car of carRegistry.getAll()) {
        if (opts.excludeCarId && car.id === opts.excludeCarId) continue;
        const [fx, fz] = carForward(car.yaw);
        for (const off of [-0.46, 0.46]) {
          const cx = car.x + fx * off;
          const cz = car.z + fz * off;
          const dx = pos.x - cx;
          const dz = pos.z - cz;
          const min = 0.36 + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < min * min) {
            const d = Math.sqrt(d2) || 0.0001;
            pos.x = cx + (dx / d) * min;
            pos.z = cz + (dz / d) * min;
          }
        }
      }
    }
  }
}

export function isPointClearOfWorld(
  world: WorldColliders,
  x: number,
  z: number,
  radius: number,
  opts: ResolvePointOptions = {}
): boolean {
  for (const box of world.boxes) {
    if (opts.skipHeightBelow !== undefined && box.height < opts.skipHeightBelow) continue;
    if (opts.bypassBoxId && box.id === opts.bypassBoxId && isInDoorCorridor(box, x, z)) continue;
    const dx = x - box.x;
    const dz = z - box.z;
    const maxD = box.broadR + radius;
    if (dx * dx + dz * dz > maxD * maxD) continue;
    const c = Math.cos(box.rotY);
    const s = Math.sin(box.rotY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const cx = Math.max(-box.halfW, Math.min(box.halfW, lx));
    const cz = Math.max(-box.halfD, Math.min(box.halfD, lz));
    const rx = lx - cx;
    const rz = lz - cz;
    if (rx * rx + rz * rz < radius * radius) return false;
  }
  for (const cir of world.circles) {
    if (opts.skipLowProps && cir.lowProp) continue;
    if (opts.skipHeightBelow !== undefined && cir.height < opts.skipHeightBelow) continue;
    const dx = x - cir.x;
    const dz = z - cir.z;
    const min = cir.r + radius;
    if (dx * dx + dz * dz < min * min) return false;
  }
  if (opts.includeDynamicCars) {
    for (const car of carRegistry.getAll()) {
      if (opts.excludeCarId && car.id === opts.excludeCarId) continue;
      const [fx, fz] = carForward(car.yaw);
      for (const off of [-0.46, 0.46]) {
        const dx = x - (car.x + fx * off);
        const dz = z - (car.z + fz * off);
        const min = 0.36 + radius;
        if (dx * dx + dz * dz < min * min) return false;
      }
    }
  }
  return true;
}

const CAPSULE_PROBE = { x: 0, z: 0 };

/**
 * Resolves a car's full 3-point bumper capsule (rear / center / front) against all OBB buildings,
 * props, trees, lamps, and other vehicles so neither nose nor tail ever passes through walls.
 */
export function resolveCarCapsuleAgainstWorld(
  world: WorldColliders,
  carPos: { x: number; z: number },
  yaw: number,
  radius = 0.36,
  excludeCarId?: string | null
) {
  const [fx, fz] = carForward(yaw);
  for (let pass = 0; pass < 2; pass += 1) {
    for (const off of [0.5, -0.5, 0]) {
      CAPSULE_PROBE.x = carPos.x + fx * off;
      CAPSULE_PROBE.z = carPos.z + fz * off;
      const beforeX = CAPSULE_PROBE.x;
      const beforeZ = CAPSULE_PROBE.z;
      resolvePointAgainstWorld(world, CAPSULE_PROBE, radius, {
        includeDynamicCars: true,
        excludeCarId,
      });
      carPos.x += CAPSULE_PROBE.x - beforeX;
      carPos.z += CAPSULE_PROBE.z - beforeZ;
    }
  }
}

function segmentClearCount(
  world: WorldColliders,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius: number,
  bypassBoxId?: string | null
): number {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(2, Math.ceil(dist / 0.42));
  let hits = 0;
  for (let i = 1; i < steps; i += 1) {
    const f = i / steps;
    if (!isPointClearOfWorld(world, x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, radius, { bypassBoxId })) {
      hits += 1;
    }
  }
  return hits;
}

/**
 * Subdivides a straight walking/cycling segment around any blocking obstacle so paths detour
 * cleanly along building/prop perimeters instead of passing straight through structures.
 */
export function routeSegmentAroundWorld(
  world: WorldColliders,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius: number,
  bypassBoxId?: string | null,
  depth = 0
): Array<[number, number]> {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  if (dist < 0.35 || depth >= 5) return [[x0, z0], [x1, z1]];

  const steps = Math.max(4, Math.ceil(dist / 0.32));
  let hitFrac = -1;
  let hitX = 0;
  let hitZ = 0;

  for (let i = 1; i < steps; i += 1) {
    const f = i / steps;
    const px = x0 + (x1 - x0) * f;
    const pz = z0 + (z1 - z0) * f;
    if (!isPointClearOfWorld(world, px, pz, radius, { bypassBoxId })) {
      hitFrac = f;
      hitX = px;
      hitZ = pz;
      break;
    }
  }

  if (hitFrac < 0) return [[x0, z0], [x1, z1]];

  // Probe left & right perpendicular offsets around hit point, preferring clear, direct detours
  const dirX = (x1 - x0) / dist;
  const dirZ = (z1 - z0) / dist;
  const perpX = -dirZ;
  const perpZ = dirX;

  let bestMid: [number, number] | null = null;
  let bestScore = Infinity;

  for (const side of [-1, 1]) {
    for (const mag of [0.85, 1.55, 2.35, 3.25]) {
      const probe = { x: hitX + perpX * side * mag, z: hitZ + perpZ * side * mag };
      resolvePointAgainstWorld(world, probe, radius + 0.14, { bypassBoxId });
      if (isPointClearOfWorld(world, probe.x, probe.z, radius, { bypassBoxId })) {
        const subHits =
          segmentClearCount(world, x0, z0, probe.x, probe.z, radius, bypassBoxId) +
          segmentClearCount(world, probe.x, probe.z, x1, z1, radius, bypassBoxId);
        const d = Math.hypot(probe.x - hitX, probe.z - hitZ) + subHits * 3.5;
        if (d < bestScore) {
          bestScore = d;
          bestMid = [probe.x, probe.z];
        }
        if (subHits === 0) break;
      }
    }
  }

  if (!bestMid) return [[x0, z0], [x1, z1]];

  const left = routeSegmentAroundWorld(world, x0, z0, bestMid[0], bestMid[1], radius, bypassBoxId, depth + 1);
  const right = routeSegmentAroundWorld(world, bestMid[0], bestMid[1], x1, z1, radius, bypassBoxId, depth + 1);
  return [...left.slice(0, -1), ...right];
}

// ============================================================================
// Mutable Zero-Allocation Live Actor & Doorway Registries
// ============================================================================
export interface LiveActorEntry {
  id: string;
  kind: 'citizen' | 'cyclist' | 'animal' | 'player';
  x: number;
  z: number;
  radius: number;
  active: boolean;
}

class LiveActorRegistry {
  private map = new Map<string, LiveActorEntry>();

  upsert(id: string, kind: LiveActorEntry['kind'], x: number, z: number, radius: number, active = true) {
    let e = this.map.get(id);
    if (!e) {
      e = { id, kind, x, z, radius, active };
      this.map.set(id, e);
    } else {
      e.kind = kind;
      e.x = x;
      e.z = z;
      e.radius = radius;
      e.active = active;
    }
  }

  remove(id: string) {
    this.map.delete(id);
  }

  values(): IterableIterator<LiveActorEntry> {
    return this.map.values();
  }
}

export const liveActorRegistry = new LiveActorRegistry();

export interface DoorRuntimeState {
  angle: number;
  openUntil: number;
}

class DoorwayRuntimeRegistry {
  private doors = new Map<string, DoorRuntimeState>();

  requestOpen(colliderOrDoorId: string, nowTime: number, holdSeconds = 0.55) {
    let d = this.doors.get(colliderOrDoorId);
    if (!d) {
      d = { angle: 0, openUntil: nowTime + holdSeconds };
      this.doors.set(colliderOrDoorId, d);
    } else if (nowTime + holdSeconds > d.openUntil) {
      d.openUntil = nowTime + holdSeconds;
    }
  }

  isOpen(colliderOrDoorId: string, nowTime: number): boolean {
    const d = this.doors.get(colliderOrDoorId);
    return Boolean(d && (d.angle > 0.45 || nowTime < d.openUntil));
  }

  getState(colliderOrDoorId: string): DoorRuntimeState {
    let d = this.doors.get(colliderOrDoorId);
    if (!d) {
      d = { angle: 0, openUntil: -1 };
      this.doors.set(colliderOrDoorId, d);
    }
    return d;
  }
}

export const doorwayRegistry = new DoorwayRuntimeRegistry();
