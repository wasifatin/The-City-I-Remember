import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { BASE_CITY_BRIDGES } from '@/config/expansionPlots';

function distToSegment(px: number, pz: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / lenSq));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

export interface CarSpec {
  x: number;
  z: number;
  yaw: number;
  color: string;
  variant: 0 | 1 | 2 | 3;
}
export interface BenchSpec {
  x: number;
  z: number;
  yaw: number;
}
export interface StreetItemSpec {
  x: number;
  z: number;
  yaw: number;
  scale?: number;
}
export interface Circle {
  x: number;
  z: number;
  r: number;
}

export const CAR_VARIANT_LABELS = [
  'Gray Zhiguli',
  'Blue Zhiguli',
  'Green Zhiguli',
  'Red Zhiguli',
] as const;

const CAR_COLORS = ['#1F2A36', '#6B7075', '#C9CCCF', '#7A1F24', '#2F4A3A', '#B9B2A0', '#1B1B1D', '#3D5A80'];

function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

let cache: {
  cars: CarSpec[];
  benches: BenchSpec[];
  bins: StreetItemSpec[];
  hydrants: StreetItemSpec[];
  fences: StreetItemSpec[];
  bushes: StreetItemSpec[];
  flowers: StreetItemSpec[];
  rocks: StreetItemSpec[];
} | null = null;

/** Deterministic parked cars, benches, street props, and vegetation shared by renderers and walk-mode colliders. */
export function generateStreetProps() {
  if (cache) return cache;
  const cars: CarSpec[] = [];
  const benches: BenchSpec[] = [];
  const bins: StreetItemSpec[] = [];
  const hydrants: StreetItemSpec[] = [];
  const fences: StreetItemSpec[] = [];
  const bushes: StreetItemSpec[] = [];
  const flowers: StreetItemSpec[] = [];
  const rocks: StreetItemSpec[] = [];
  let n = 0;
  Object.values(DISTRICT_FOOTPRINTS).forEach((fp) => {
    // Park along the outer curb so moving traffic cars pass cleanly down the central lane
    const lane = fp.roadHalfWidth - 0.36;
    const maxD = fp.radius * 0.8;
    ([0, 1] as const).forEach((axis) => {
      ([-1, 1] as const).forEach((side) => {
        ([-1, 1] as const).forEach((dir) => {
          for (let d = fp.plazaRadius + 3.0; d < maxD; d += 2.8) {
            n += 1;
            if (rand(n) > 0.2) continue;
            const along = dir * (d + rand(n + 50) * 0.5);
            const variant = (Math.floor(rand(n + 17) * 4) % 4) as 0 | 1 | 2 | 3;
            if (axis === 0) {
              cars.push({
                x: fp.centerX + along,
                z: fp.centerZ + side * lane,
                yaw: side > 0 ? 0 : Math.PI,
                color: CAR_COLORS[Math.floor(rand(n + 9) * CAR_COLORS.length)],
                variant,
              });
            } else {
              cars.push({
                x: fp.centerX + side * lane,
                z: fp.centerZ + along,
                yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
                color: CAR_COLORS[Math.floor(rand(n + 9) * CAR_COLORS.length)],
                variant,
              });
            }
          }
        });
      });
    });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      const r = fp.plazaRadius + 0.9;
      benches.push({
        x: fp.centerX + Math.cos(a) * r,
        z: fp.centerZ + Math.sin(a) * r,
        yaw: -a + Math.PI / 2,
      });
      bins.push({
        x: fp.centerX + Math.cos(a + 0.28) * (r + 0.25),
        z: fp.centerZ + Math.sin(a + 0.28) * (r + 0.25),
        yaw: -a,
      });
    }
    if (fp.id !== 'grove') {
      hydrants.push(
        { x: fp.centerX + fp.plazaRadius + 1.8, z: fp.centerZ + fp.roadHalfWidth + 0.35, yaw: 0 },
        { x: fp.centerX - fp.plazaRadius - 1.8, z: fp.centerZ - fp.roadHalfWidth - 0.35, yaw: Math.PI }
      );
      for (let f = 0; f < 6; f += 1) {
        const ang = (f / 6) * Math.PI * 2 + 0.4;
        const fr = fp.radius - 0.85;
        fences.push({
          x: fp.centerX + Math.cos(ang) * fr,
          z: fp.centerZ + Math.sin(ang) * fr,
          yaw: -ang + Math.PI / 2,
        });
      }
    }
    for (let v = 0; v < 6; v += 1) {
      const ang = (v / 6) * Math.PI * 2 + 0.2;
      const vr = fp.radius * 0.68 + (v % 2) * 0.9;
      bushes.push({
        x: fp.centerX + Math.cos(ang) * vr,
        z: fp.centerZ + Math.sin(ang) * vr,
        yaw: ang,
        scale: 0.85 + rand(v * 13 + fp.centerX) * 0.35,
      });
      flowers.push({
        x: fp.centerX + Math.cos(ang + 0.25) * (vr - 0.65),
        z: fp.centerZ + Math.sin(ang + 0.25) * (vr - 0.65),
        yaw: ang * 1.3,
        scale: 0.8 + rand(v * 19 + fp.centerZ) * 0.4,
      });
    }
    for (let rk = 0; rk < 3; rk += 1) {
      const ang = rk * 2.1 + 0.6;
      const rr = fp.radius - 1.25;
      const rx = fp.centerX + Math.cos(ang) * rr;
      const rz = fp.centerZ + Math.sin(ang) * rr;
      // Keep bridge pathways, bridgeheads, and central road lanes completely free of boulders
      const blocksBridge = BASE_CITY_BRIDGES.some((br) => distToSegment(rx, rz, br.from, br.to) < 2.8);
      const blocksRoad =
        Math.abs(rx - fp.centerX) < fp.roadHalfWidth + 1.25 ||
        Math.abs(rz - fp.centerZ) < fp.roadHalfWidth + 1.25;
      if (blocksBridge || blocksRoad) continue;
      rocks.push({
        x: rx,
        z: rz,
        yaw: ang * 2,
        scale: 0.75 + rand(rk * 31 + fp.centerX) * 0.55,
      });
    }
  });
  cache = { cars, benches, bins, hydrants, fences, bushes, flowers, rocks };
  return cache;
}

export function getStreetColliders(includeCars = true): Circle[] {
  const { cars, benches } = generateStreetProps();
  const out: Circle[] = [];
  if (includeCars) {
    cars.forEach((c) => {
      const cx = Math.cos(c.yaw);
      const cz = -Math.sin(c.yaw);
      [-0.45, 0.45].forEach((o) => out.push({ x: c.x + cx * o, z: c.z + cz * o, r: 0.42 }));
    });
  }
  benches.forEach((b) => out.push({ x: b.x, z: b.z, r: 0.3 }));
  return out;
}
