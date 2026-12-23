import { beforeEach, describe, expect, it } from 'vitest';
import { getTrafficRoutes, sampleRoadY, spawnTrafficCars } from '@/components/city/roadNetwork';
import { GROUND_Y, buildWalkArea, isWalkable } from '@/components/city/walkableMap';
import { carForward, carRegistry, driveMode, yawFromDirection } from '@/lib/driveMode';

describe('Drivable Zhiguli cars and road network', () => {
  beforeEach(() => {
    driveMode.reset();
    carRegistry.init(spawnTrafficCars());
  });

  it('spawns all 4 Zhiguli variants along continuous road-and-bridge loops', () => {
    const cars = spawnTrafficCars();
    expect(cars.length).toBeGreaterThanOrEqual(10);
    const variants = new Set(cars.map((c) => c.variant));
    expect([...variants].sort()).toEqual([0, 1, 2, 3]);

    const routes = getTrafficRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(5);

    const area = buildWalkArea({
      personal: false,
      customPlots: [],
      customBridges: [],
      buildings: [],
      worldElements: [],
      excludeParkedCars: true,
    });

    for (const route of routes) {
      expect(route.waypoints.length).toBeGreaterThan(4);
      for (const [x, z] of route.waypoints) {
        expect(isWalkable(area, x, z), `route ${route.id} waypoint (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(true);
        expect(sampleRoadY(x, z)).toBeGreaterThanOrEqual(GROUND_Y);
      }
    }
  });

  it('computes matching forward vector and yaw angle', () => {
    const [fx0, fz0] = carForward(0);
    expect(fx0).toBeCloseTo(1, 5);
    expect(fz0).toBeCloseTo(0, 5);

    const yawPosZ = yawFromDirection(0, 1);
    const [fxz, fzz] = carForward(yawPosZ);
    expect(fxz).toBeCloseTo(0, 5);
    expect(fzz).toBeCloseTo(1, 5);
  });

  it('supports entering, toggling 1st/3rd person view, headlights, and exiting any car', () => {
    const target = carRegistry.getAll()[0];
    const near = carRegistry.findNearest(target.x + 0.4, target.z, 2.0);
    expect(near?.id).toBe(target.id);

    driveMode.enterCar(target);
    expect(driveMode.get().drivingCarId).toBe(target.id);
    expect(driveMode.get().drivingLabel).toBe(target.label);

    driveMode.toggleViewMode();
    expect(driveMode.get().viewMode).toBe('first');

    driveMode.toggleHeadlights();
    expect(driveMode.get().headlightsOn).toBe(false);
    expect(target.headlightsOn).toBe(false);

    driveMode.setSpeedKmh(28.4);
    expect(driveMode.get().speedKmh).toBe(28);

    driveMode.exitCar();
    expect(driveMode.get().drivingCarId).toBeNull();
    expect(driveMode.get().speedKmh).toBe(0);
  });
});
