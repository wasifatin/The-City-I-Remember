import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import type { DistrictId } from '@/lib/api/types';

export interface BuildingPlacement {
  posX: number;
  posZ: number;
  rotationY: number;
  scale: number;
}

/**
 * Deterministic 32-bit FNV-1a string hash.
 */
export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 seeded PRNG — guarantees identical coordinates across reloads and SQL seed runs.
 */
export function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Places a batch of seed buildings inside a district's footprint on a grid
 * with seeded jitter, avoiding central roads, central plaza, and overlaps.
 */
export function layoutDistrictBuildings(
  districtId: DistrictId,
  count: number
): BuildingPlacement[] {
  const footprint = DISTRICT_FOOTPRINTS[districtId];
  const rng = createSeededRng(hashString(`city-layout-v2:${districtId}`));

  const step = 3.0;
  const maxOffset = footprint.radius - 2.1;
  const candidates: { dx: number; dz: number }[] = [];

  for (let gx = -9; gx <= 9; gx += step) {
    for (let gz = -9; gz <= 9; gz += step) {
      const distFromCenter = Math.hypot(gx, gz);
      if (distFromCenter < footprint.plazaRadius + 0.65) continue;
      if (distFromCenter > maxOffset) continue;
      if (Math.abs(gx) < footprint.roadHalfWidth + 0.55) continue;
      if (Math.abs(gz) < footprint.roadHalfWidth + 0.55) continue;
      candidates.push({ dx: gx, dz: gz });
    }
  }

  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const placed: BuildingPlacement[] = [];
  const minClearance = 2.75;

  for (const cell of candidates) {
    if (placed.length >= count) break;

    const jitterX = (rng() - 0.5) * 0.72;
    const jitterZ = (rng() - 0.5) * 0.72;
    const dx = cell.dx + jitterX;
    const dz = cell.dz + jitterZ;

    if (Math.abs(dx) < footprint.roadHalfWidth + 0.45) continue;
    if (Math.abs(dz) < footprint.roadHalfWidth + 0.45) continue;
    if (Math.hypot(dx, dz) > footprint.radius - 1.55) continue;

    const posX = Number((footprint.centerX + dx).toFixed(2));
    const posZ = Number((footprint.centerZ + dz).toFixed(2));

    const overlaps = placed.some(
      (b) => Math.hypot(b.posX - posX, b.posZ - posZ) < minClearance
    );
    if (overlaps) continue;

    const baseAngle = Math.atan2(-dx, -dz);
    const snapQuarter = Math.round(baseAngle / (Math.PI / 2)) * (Math.PI / 2);
    const rotationY = Number((snapQuarter + (rng() - 0.5) * 0.22).toFixed(3));
    const scale = Number((0.94 + rng() * 0.14).toFixed(2));

    placed.push({ posX, posZ, rotationY, scale });
  }

  return placed;
}

const candidateGridCache = new Map<DistrictId, ReadonlyArray<{ dx: number; dz: number }>>();

function getBaseCandidates(districtId: DistrictId, maxOffset: number): ReadonlyArray<{ dx: number; dz: number }> {
  const key = districtId;
  const cached = candidateGridCache.get(key);
  if (cached) return cached;
  const footprint = DISTRICT_FOOTPRINTS[districtId];
  const step = 3.0;
  const out: { dx: number; dz: number }[] = [];
  for (let gx = -9; gx <= 9; gx += step) {
    for (let gz = -9; gz <= 9; gz += step) {
      const dist = Math.hypot(gx, gz);
      if (dist < footprint.plazaRadius + 0.65) continue;
      if (dist > maxOffset) continue;
      if (Math.abs(gx) < footprint.roadHalfWidth + 0.55) continue;
      if (Math.abs(gz) < footprint.roadHalfWidth + 0.55) continue;
      out.push({ dx: gx, dz: gz });
    }
  }
  candidateGridCache.set(key, out);
  return out;
}

function hasCollisionFast(
  list: ReadonlyArray<{ posX: number; posZ: number }>,
  x: number,
  z: number,
  minDist: number
): boolean {
  const minDistSq = minDist * minDist;
  for (let i = 0; i < list.length; i += 1) {
    const b = list[i];
    const dx = b.posX - x;
    if (dx > minDist || dx < -minDist) continue;
    const dz = b.posZ - z;
    if (dz > minDist || dz < -minDist) continue;
    if (dx * dx + dz * dz < minDistSq) return true;
  }
  return false;
}

/**
 * Finds the next free deterministic parcel inside a district (mirroring the
 * server-side `create_memory_with_building` PL/pgSQL placement + overflow rings)
 * when running in local/demo mode without Supabase.
 */
export function findNextFreeBuildingSlot(
  districtId: DistrictId,
  existingBuildings: { districtId: DistrictId; posX: number; posZ: number }[],
  seedKey: string
): BuildingPlacement {
  const footprint = DISTRICT_FOOTPRINTS[districtId];
  const seed = hashString(seedKey);
  const rng = createSeededRng(seed);
  const districtExisting = existingBuildings.filter((b) => b.districtId === districtId);

  const candidates = [...getBaseCandidates(districtId, footprint.radius - 2.0)];

  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const cell of candidates) {
    const dx = cell.dx + (rng() - 0.5) * 0.72;
    const dz = cell.dz + (rng() - 0.5) * 0.72;
    if (Math.abs(dx) < footprint.roadHalfWidth + 0.45) continue;
    if (Math.abs(dz) < footprint.roadHalfWidth + 0.45) continue;
    if (dx * dx + dz * dz > (footprint.radius - 1.55) ** 2) continue;

    const posX = Number((footprint.centerX + dx).toFixed(2));
    const posZ = Number((footprint.centerZ + dz).toFixed(2));
    if (!hasCollisionFast(districtExisting, posX, posZ, 2.75)) {
      return {
        posX,
        posZ,
        rotationY: Number(Math.atan2(-dx, -dz).toFixed(3)),
        scale: Number((0.95 + rng() * 0.14).toFixed(2)),
      };
    }
  }

  // Defined overflow rings outside the main district peninsula
  for (let i = 0; i < 72; i += 1) {
    const ring = footprint.radius + 1.2 + Math.floor(i / 24) * 2.8;
    const angle = (((seed % 360) + i * 15) * Math.PI) / 180;
    const posX = Number((footprint.centerX + Math.cos(angle) * ring).toFixed(2));
    const posZ = Number((footprint.centerZ + Math.sin(angle) * ring).toFixed(2));
    if (!hasCollisionFast(existingBuildings, posX, posZ, 2.85)) {
      return {
        posX,
        posZ,
        rotationY: Number(Math.atan2(-(posX - footprint.centerX), -(posZ - footprint.centerZ)).toFixed(3)),
        scale: Number((0.95 + rng() * 0.12).toFixed(2)),
      };
    }
  }

  return {
    posX: Number((footprint.centerX + footprint.radius + 2.4).toFixed(2)),
    posZ: Number((footprint.centerZ + 2.4).toFixed(2)),
    rotationY: 0,
    scale: 1,
  };
}

/**
 * Lightweight profanity & abuse screening hook matching server validation.
 */
export function screenContentSafety(title: string, story: string): { ok: boolean; reason?: string } {
  const combined = `${title} ${story}`.toLowerCase();
  const blocked = ['kill yourself', 'hate speech', 'suicide instruction'];
  for (const term of blocked) {
    if (combined.includes(term)) {
      return {
        ok: false,
        reason: 'This wording seems hurtful—please soften it before placing it in the city.',
      };
    }
  }
  return { ok: true };
}
