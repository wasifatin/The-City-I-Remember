import { describe, expect, it } from 'vitest';
import { carForward } from '@/lib/driveMode';
import type { CityBuilding } from '@/lib/api/types';
import {
  buildWorldColliders,
  clampToDistrictOrLand,
  doorwayRegistry,
  isOnLandOrBridge,
  isPointClearOfWorld,
  resolveCarCapsuleAgainstWorld,
  resolvePointAgainstWorld,
  routeSegmentAroundWorld,
} from '@/components/city/worldColliders';

function makeBuilding(overrides: Partial<CityBuilding>): CityBuilding {
  return {
    id: 'b-test-1',
    memoryId: 'm-test-1',
    buildingType: 'house',
    districtId: 'childhood-lane',
    posX: -20,
    posZ: -12,
    rotationY: 0,
    scale: 1,
    title: 'Childhood House',
    eventYear: 2012,
    privacy: 'public',
    status: 'approved',
    kind: 'memory',
    ...overrides,
  } as CityBuilding;
}

describe('worldColliders & Building Doorways', () => {
  it('blocks pedestrians and full-length cars from passing through buildings, Learning Quarter halls, and Plaza stores', () => {
    const lqBuilding = makeBuilding({
      id: 'lq-school-1',
      memoryId: 'm-school-1',
      buildingType: 'school',
      districtId: 'learning-quarter',
      posX: 22,
      posZ: -12,
    });
    const world = buildWorldColliders({
      buildings: [lqBuilding],
      includeDoorways: true,
    });

    // Pedestrian pushed out of Learning Quarter addon building (24.2, -16.0)
    const ped = { x: 24.2, z: -16.0 };
    resolvePointAgainstWorld(world, ped, 0.2);
    expect(isPointClearOfWorld(world, ped.x, ped.z, 0.18)).toBe(true);
    expect(Math.hypot(ped.x - 24.2, ped.z - -16.0)).toBeGreaterThan(0.7);

    // Car bumper capsule (front bumper at +0.48m) cannot penetrate Plaza Corner Store (-3.2, -3.4)
    const carPos = { x: -3.2, z: -4.2 };
    const yaw = 0; // facing +Z directly into store wall
    resolveCarCapsuleAgainstWorld(world, carPos, yaw, 0.36, 'test-car');
    const [fx, fz] = carForward(yaw);
    expect(isPointClearOfWorld(world, carPos.x + fx * 0.48, carPos.z + fz * 0.48, 0.32)).toBe(true);
  });

  it('allows walking strictly through open building doorways while blocking side walls and vehicles', () => {
    const world = buildWorldColliders({
      buildings: [makeBuilding({})],
      includeDoorways: true,
    });

    const storeDoor = world.doorways.find((d) => d.colliderId === 'plaza-store-west');
    expect(storeDoor).toBeDefined();
    if (!storeDoor) return;

    // Requesting doorway open sets live state cleanly for swing animation
    doorwayRegistry.requestOpen(storeDoor.colliderId, 10.0, 0.9);
    expect(doorwayRegistry.isOpen(storeDoor.colliderId, 10.4)).toBe(true);
    expect(doorwayRegistry.isOpen(storeDoor.colliderId, 12.0)).toBe(false);

    // Walking right through the doorway center is allowed when bypassBoxId matches the store
    const throughDoor = {
      x: storeDoor.x - storeDoor.nx * 0.15,
      z: storeDoor.z - storeDoor.nz * 0.15,
    };
    const origX = throughDoor.x;
    const origZ = throughDoor.z;
    resolvePointAgainstWorld(world, throughDoor, 0.18, { bypassBoxId: storeDoor.colliderId });
    expect(Math.hypot(throughDoor.x - origX, throughDoor.z - origZ)).toBeLessThan(0.05);

    // Side wall of the SAME store still blocks even with bypassBoxId active
    const sideWall = { x: -3.9, z: -3.4 };
    resolvePointAgainstWorld(world, sideWall, 0.18, { bypassBoxId: storeDoor.colliderId });
    expect(Math.hypot(sideWall.x - -3.9, sideWall.z - -3.4)).toBeGreaterThan(0.15);

    // Cars never bypass doorways — test a car trying to drive across the store threshold
    const car = { x: -3.2, z: -3.4 };
    const carYaw = storeDoor.yaw + Math.PI;
    resolveCarCapsuleAgainstWorld(world, car, carYaw, 0.36, 'car-blocked');
    expect(Math.hypot(car.x - -3.2, car.z - -3.4)).toBeGreaterThan(0.95);
    expect(isPointClearOfWorld(world, car.x, car.z, 0.32)).toBe(true);
  });

  it('detours waypoints around Plaza Fountain and clamps wandering animals onto land', () => {
    const world = buildWorldColliders({ buildings: [], includeDoorways: false });

    // Segment cutting across the Plaza Fountain detours around it
    const pts = routeSegmentAroundWorld(world, 0, -4.0, 0, 1.2, 0.22);
    expect(pts.length).toBeGreaterThan(2);
    for (const [px, pz] of pts) {
      expect(isPointClearOfWorld(world, px, pz, 0.18)).toBe(true);
    }

    // Animal straying over water is clamped cleanly back onto walkable island ground
    const stray = { x: 45, z: 45 };
    clampToDistrictOrLand(world, stray, 0.3);
    expect(isOnLandOrBridge(world, stray.x, stray.z, 0.2)).toBe(true);
  });
});
