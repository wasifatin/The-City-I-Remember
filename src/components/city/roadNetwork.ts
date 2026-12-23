import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { BASE_CITY_BRIDGES, computeBridgeDeckY } from '@/config/expansionPlots';
import { CAR_VARIANT_LABELS } from '@/components/city/streetProps';
import { yawFromDirection, type CarRuntime } from '@/lib/driveMode';
import type { DistrictId } from '@/lib/api/types';

export type Waypoint = [number, number];

export interface TrafficRoute {
  id: string;
  waypoints: Waypoint[];
  /** Default cruise speed in world units per second. */
  speed: number;
}

function getBridge(id: string) {
  const b = BASE_CITY_BRIDGES.find((item) => item.id === id);
  if (!b) throw new Error(`Missing bridge in roadNetwork: ${id}`);
  return b;
}

function arcAround(cx: number, cz: number, r: number, startRad: number, endRad: number, steps = 5): Waypoint[] {
  const pts: Waypoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = startRad + (endRad - startRad) * (i / steps);
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

function roadCrossings(id: DistrictId, rFactor = 0.78) {
  const fp = DISTRICT_FOOTPRINTS[id];
  const r = fp.radius * rFactor;
  const ring = fp.plazaRadius + 0.65;
  return {
    fp,
    ring,
    w: [fp.centerX - r, fp.centerZ] as Waypoint,
    e: [fp.centerX + r, fp.centerZ] as Waypoint,
    n: [fp.centerX, fp.centerZ - r] as Waypoint,
    s: [fp.centerX, fp.centerZ + r] as Waypoint,
    c: [fp.centerX, fp.centerZ] as Waypoint,
  };
}

let cachedRoutes: TrafficRoute[] | null = null;

/**
 * Curated continuous road-and-bridge loops allowing Zhiguli traffic cars to drive
 * across every main district from one side to the other, round central plazas
 * cleanly, and cross arched bridges between islands.
 */
export function getTrafficRoutes(): TrafficRoute[] {
  if (cachedRoutes) return cachedRoutes;

  const childhood = roadCrossings('childhood-lane');
  const bonds = roadCrossings('garden-of-bonds');
  const learning = roadCrossings('learning-quarter');
  const station = roadCrossings('forgotten-station');
  const quiet = roadCrossings('quiet-gardens');
  const dream = roadCrossings('dream-district');

  const bChildBonds = getBridge('base-childhood-bonds');
  const bBondsLearning = getBridge('base-bonds-learning');
  const bLearningDream = getBridge('base-learning-dream');
  const bDreamQuiet = getBridge('base-quiet-dream');
  const bQuietStation = getBridge('base-station-quiet');
  const bStationChild = getBridge('base-childhood-station');

  const bBondsPlaza = getBridge('base-bonds-plaza');
  const bPlazaQuiet = getBridge('base-plaza-quiet');
  const bChildPlaza = getBridge('base-childhood-plaza');
  const bPlazaDream = getBridge('base-dream-plaza');
  const bStationPlaza = getBridge('base-station-plaza');
  const bPlazaLearning = getBridge('base-learning-plaza');

  // Grand outer ring: Childhood -> Bonds -> Learning -> Dream -> Quiet -> Station -> Childhood
  const outerRing: TrafficRoute = {
    id: 'outer-ring-cw',
    speed: 2.15,
    waypoints: [
      ...arcAround(childhood.fp.centerX, childhood.fp.centerZ, childhood.ring, Math.PI * 0.55, 0, 5),
      bChildBonds.from,
      bChildBonds.to,
      ...arcAround(bonds.fp.centerX, bonds.fp.centerZ, bonds.ring, Math.PI, Math.PI * 0.12, 5),
      bBondsLearning.from,
      bBondsLearning.to,
      ...arcAround(learning.fp.centerX, learning.fp.centerZ, learning.ring, -Math.PI * 0.85, Math.PI * 0.5, 6),
      bLearningDream.from,
      bLearningDream.to,
      ...arcAround(dream.fp.centerX, dream.fp.centerZ, dream.ring, -Math.PI * 0.48, Math.PI, 6),
      bDreamQuiet.to,
      bDreamQuiet.from,
      ...arcAround(quiet.fp.centerX, quiet.fp.centerZ, quiet.ring, 0, Math.PI, 6),
      bQuietStation.to,
      bQuietStation.from,
      ...arcAround(station.fp.centerX, station.fp.centerZ, station.ring, 0, -Math.PI * 0.52, 5),
      bStationChild.to,
      bStationChild.from,
    ],
  };

  // Reverse inner ring: crosses bridges in opposite direction for authentic two-way traffic
  const innerRingCcw: TrafficRoute = {
    id: 'outer-ring-ccw',
    speed: 1.95,
    waypoints: [...outerRing.waypoints].reverse(),
  };

  // North-South spine crossing Garden of Bonds <-> Memory Plaza <-> Quiet Gardens
  const northSouthSpine: TrafficRoute = {
    id: 'north-south-spine',
    speed: 1.85,
    waypoints: [
      bonds.n,
      ...arcAround(bonds.fp.centerX, bonds.fp.centerZ, bonds.ring, -Math.PI / 2, Math.PI / 2, 5),
      bBondsPlaza.from,
      bBondsPlaza.to,
      ...arcAround(0, -1.4, 2.95, -Math.PI / 2, Math.PI / 2, 5),
      bPlazaQuiet.from,
      bPlazaQuiet.to,
      ...arcAround(quiet.fp.centerX, quiet.fp.centerZ, quiet.ring, -Math.PI / 2, Math.PI / 2, 5),
      quiet.s,
      ...arcAround(quiet.fp.centerX, quiet.fp.centerZ, quiet.ring, Math.PI / 2, -Math.PI / 2, 5),
      bPlazaQuiet.to,
      bPlazaQuiet.from,
      ...arcAround(0, -1.4, 2.95, Math.PI / 2, -Math.PI / 2, 5),
      bBondsPlaza.to,
      bBondsPlaza.from,
      ...arcAround(bonds.fp.centerX, bonds.fp.centerZ, bonds.ring, Math.PI / 2, -Math.PI / 2, 5),
    ],
  };

  // Diagonal crossing 1: Childhood Lane <-> Memory Plaza <-> Dream District
  const diagNWSE: TrafficRoute = {
    id: 'diag-childhood-dream',
    speed: 2.05,
    waypoints: [
      childhood.w,
      ...arcAround(childhood.fp.centerX, childhood.fp.centerZ, childhood.ring, Math.PI, Math.PI * 0.22, 5),
      bChildPlaza.from,
      bChildPlaza.to,
      ...arcAround(0, -1.4, 3.0, -Math.PI * 0.72, Math.PI * 0.22, 5),
      bPlazaDream.to,
      bPlazaDream.from,
      ...arcAround(dream.fp.centerX, dream.fp.centerZ, dream.ring, -Math.PI * 0.78, 0, 5),
      dream.e,
      ...arcAround(dream.fp.centerX, dream.fp.centerZ, dream.ring, 0, -Math.PI * 0.78, 5),
      bPlazaDream.from,
      bPlazaDream.to,
      ...arcAround(0, -1.4, 3.0, Math.PI * 0.22, -Math.PI * 0.72, 5),
      bChildPlaza.to,
      bChildPlaza.from,
      ...arcAround(childhood.fp.centerX, childhood.fp.centerZ, childhood.ring, Math.PI * 0.22, Math.PI, 5),
    ],
  };

  // Diagonal crossing 2: Forgotten Station <-> Memory Plaza <-> Learning Quarter
  const diagSWNE: TrafficRoute = {
    id: 'diag-station-learning',
    speed: 1.9,
    waypoints: [
      station.w,
      ...arcAround(station.fp.centerX, station.fp.centerZ, station.ring, Math.PI, -Math.PI * 0.22, 5),
      bStationPlaza.from,
      bStationPlaza.to,
      ...arcAround(0, -1.4, 3.0, Math.PI * 0.78, -Math.PI * 0.02, 5),
      bPlazaLearning.to,
      bPlazaLearning.from,
      ...arcAround(learning.fp.centerX, learning.fp.centerZ, learning.ring, Math.PI * 0.75, 0, 5),
      learning.e,
      ...arcAround(learning.fp.centerX, learning.fp.centerZ, learning.ring, 0, Math.PI * 0.75, 5),
      bPlazaLearning.from,
      bPlazaLearning.to,
      ...arcAround(0, -1.4, 3.0, -Math.PI * 0.02, Math.PI * 0.78, 5),
      bStationPlaza.to,
      bStationPlaza.from,
      ...arcAround(station.fp.centerX, station.fp.centerZ, station.ring, -Math.PI * 0.22, Math.PI, 5),
    ],
  };

  // District cross-avenue shuttles (cross each district from one side to another)
  const childhoodCross: TrafficRoute = {
    id: 'childhood-cross',
    speed: 1.65,
    waypoints: [
      childhood.w,
      ...arcAround(childhood.fp.centerX, childhood.fp.centerZ, childhood.ring, Math.PI, 0, 5),
      childhood.e,
      ...arcAround(childhood.fp.centerX, childhood.fp.centerZ, childhood.ring, 0, Math.PI, 5),
    ],
  };
  const quietCross: TrafficRoute = {
    id: 'quiet-cross',
    speed: 1.55,
    waypoints: [
      quiet.w,
      ...arcAround(quiet.fp.centerX, quiet.fp.centerZ, quiet.ring, Math.PI, 0, 5),
      quiet.e,
      ...arcAround(quiet.fp.centerX, quiet.fp.centerZ, quiet.ring, 0, Math.PI, 5),
    ],
  };

  cachedRoutes = [
    outerRing,
    innerRingCcw,
    northSouthSpine,
    diagNWSE,
    diagSWNE,
    childhoodCross,
    quietCross,
  ];
  return cachedRoutes;
}

/** Sample road deck elevation at (x, z) including arched bridge heights. */
export function sampleRoadY(x: number, z: number): number {
  for (const b of BASE_CITY_BRIDGES) {
    const dx = b.to[0] - b.from[0];
    const dz = b.to[1] - b.from[1];
    const len2 = dx * dx + dz * dz || 1;
    const f = Math.max(0, Math.min(1, ((x - b.from[0]) * dx + (z - b.from[1]) * dz) / len2));
    const cx = b.from[0] + dx * f;
    const cz = b.from[1] + dz * f;
    if (Math.hypot(x - cx, z - cz) <= 0.85) {
      return computeBridgeDeckY(b.from, b.to, f) + 0.01;
    }
  }
  return 0.305;
}

/** Deterministically spawns living Zhiguli traffic cars spread cleanly across all routes. */
export function spawnTrafficCars(): CarRuntime[] {
  const routes = getTrafficRoutes();
  const spawns: Array<{ routeIndex: number; frac: number; variant: 0 | 1 | 2 | 3 }> = [
    { routeIndex: 0, frac: 0.02, variant: 3 },
    { routeIndex: 0, frac: 0.28, variant: 1 },
    { routeIndex: 0, frac: 0.56, variant: 2 },
    { routeIndex: 0, frac: 0.82, variant: 0 },
    { routeIndex: 1, frac: 0.14, variant: 2 },
    { routeIndex: 1, frac: 0.44, variant: 0 },
    { routeIndex: 1, frac: 0.72, variant: 3 },
    { routeIndex: 2, frac: 0.12, variant: 1 },
    { routeIndex: 2, frac: 0.62, variant: 3 },
    { routeIndex: 3, frac: 0.18, variant: 0 },
    { routeIndex: 3, frac: 0.68, variant: 2 },
    { routeIndex: 4, frac: 0.22, variant: 1 },
    { routeIndex: 5, frac: 0.25, variant: 3 },
    { routeIndex: 6, frac: 0.45, variant: 1 },
  ];

  return spawns.map((sp, i) => {
    const route = routes[sp.routeIndex];
    const wpIdx = Math.floor(sp.frac * route.waypoints.length) % route.waypoints.length;
    const nextIdx = (wpIdx + 1) % route.waypoints.length;
    const [x, z] = route.waypoints[wpIdx];
    const [nx, nz] = route.waypoints[nextIdx];
    return {
      id: `traffic-${i}`,
      variant: sp.variant,
      label: CAR_VARIANT_LABELS[sp.variant],
      x,
      y: sampleRoadY(x, z),
      z,
      yaw: yawFromDirection(nx - x, nz - z),
      pitch: 0,
      speed: route.speed,
      steerAngle: 0,
      headlightsOn: true,
      kind: 'traffic',
      routeIndex: sp.routeIndex,
      waypointIndex: nextIdx,
      baseSpeed: route.speed,
    };
  });
}
