import { useSyncExternalStore } from 'react';

export type CameraViewMode = 'third' | 'first';

export interface CarRuntime {
  id: string;
  variant: 0 | 1 | 2 | 3;
  label: string;
  x: number;
  y: number;
  z: number;
  /** Yaw in radians following Three.js Y rotation: 0 faces +X, forward = (cos(yaw), -sin(yaw)). */
  yaw: number;
  /** Forward slope pitch in radians (tilts smoothly along arched bridges). */
  pitch: number;
  speed: number;
  steerAngle: number;
  headlightsOn: boolean;
  kind: 'parked' | 'traffic';
  /** Traffic AI fields (only active when kind === 'traffic' and not driven). */
  routeIndex?: number;
  waypointIndex?: number;
  baseSpeed?: number;
}

export interface DriveState {
  viewMode: CameraViewMode;
  drivingCarId: string | null;
  drivingLabel: string | null;
  drivingVariant: 0 | 1 | 2 | 3 | null;
  headlightsOn: boolean;
  speedKmh: number;
}

let state: DriveState = {
  viewMode: 'third',
  drivingCarId: null,
  drivingLabel: null,
  drivingVariant: null,
  headlightsOn: true,
  speedKmh: 0,
};

const listeners = new Set<() => void>();

function commit(next: DriveState) {
  state = next;
  listeners.forEach((l) => l());
}

/** Mutable per-frame input shared by keyboard, HUD buttons, and WalkMode driving physics. */
export const driveInput = {
  brake: false,
  toggleHeadlights: false,
  exitCar: false,
  enterNearestVariant: null as 0 | 1 | 2 | 3 | 'any' | null,
};

export const driveMode = {
  get: (): DriveState => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setViewMode(viewMode: CameraViewMode) {
    if (state.viewMode !== viewMode) commit({ ...state, viewMode });
  },
  toggleViewMode() {
    commit({ ...state, viewMode: state.viewMode === 'first' ? 'third' : 'first' });
  },
  enterCar(car: CarRuntime) {
    driveInput.brake = false;
    driveInput.exitCar = false;
    driveInput.toggleHeadlights = false;
    commit({
      ...state,
      drivingCarId: car.id,
      drivingLabel: car.label,
      drivingVariant: car.variant,
      headlightsOn: car.headlightsOn,
      speedKmh: Math.round(Math.abs(car.speed) * 14),
    });
  },
  exitCar() {
    driveInput.brake = false;
    driveInput.exitCar = false;
    if (state.drivingCarId !== null || state.speedKmh !== 0) {
      commit({
        ...state,
        drivingCarId: null,
        drivingLabel: null,
        drivingVariant: null,
        speedKmh: 0,
      });
    }
  },
  setHeadlights(on: boolean) {
    if (state.drivingCarId) {
      const car = carRegistry.getById(state.drivingCarId);
      if (car) car.headlightsOn = on;
    }
    if (state.headlightsOn !== on) commit({ ...state, headlightsOn: on });
  },
  toggleHeadlights() {
    driveMode.setHeadlights(!state.headlightsOn);
  },
  setSpeedKmh(speedKmh: number) {
    const rounded = Math.max(0, Math.round(speedKmh));
    if (state.speedKmh !== rounded) commit({ ...state, speedKmh: rounded });
  },
  reset() {
    driveInput.brake = false;
    driveInput.exitCar = false;
    driveInput.toggleHeadlights = false;
    driveInput.enterNearestVariant = null;
    commit({
      viewMode: 'third',
      drivingCarId: null,
      drivingLabel: null,
      drivingVariant: null,
      headlightsOn: true,
      speedKmh: 0,
    });
  },
};

export function useDriveMode(): DriveState {
  return useSyncExternalStore(driveMode.subscribe, driveMode.get, driveMode.get);
}

/** Shared live registry of every parked and road-driving Zhiguli car in the city. */
class CarRegistry {
  private cars: CarRuntime[] = [];
  private byId = new Map<string, CarRuntime>();
  private version = 0;

  init(nextCars: CarRuntime[]) {
    this.cars = nextCars;
    this.byId = new Map(nextCars.map((c) => [c.id, c]));
    this.version += 1;
  }

  getAll(): CarRuntime[] {
    return this.cars;
  }

  getById(id: string | null): CarRuntime | undefined {
    if (!id) return undefined;
    return this.byId.get(id);
  }

  getVersion(): number {
    return this.version;
  }

  findNearest(
    x: number,
    z: number,
    maxDist: number,
    excludeId?: string | null,
    variant?: 0 | 1 | 2 | 3
  ): CarRuntime | null {
    let best: CarRuntime | null = null;
    let bestD2 = maxDist * maxDist;
    for (const c of this.cars) {
      if (excludeId && c.id === excludeId) continue;
      if (variant !== undefined && c.variant !== variant) continue;
      const dx = c.x - x;
      const dz = c.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = c;
      }
    }
    return best;
  }
}

export const carRegistry = new CarRegistry();

/** Forward unit vector for a car yaw (Three.js rotation.y where yaw=0 faces +X). */
export function carForward(yaw: number): [number, number] {
  return [Math.cos(yaw), -Math.sin(yaw)];
}

/** Convert world direction vector (dx, dz) into car yaw matching +X forward. */
export function yawFromDirection(dx: number, dz: number): number {
  return Math.atan2(-dz, dx);
}
