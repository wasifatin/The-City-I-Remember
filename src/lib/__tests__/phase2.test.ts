import { describe, expect, it } from 'vitest';
import seedSqlText from '../../../supabase/seed.sql?raw';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { RAW_SEED_MEMORIES, SEED_DATASET } from '@/data/seedDataset';
import { buildSeedSql } from '@/data/seedSqlBuilder';
import { getCityBuildings, getDistricts, getMemory } from '@/lib/api/cityApi';
import { layoutDistrictBuildings } from '@/lib/cityLayout';
import type { DistrictId } from '@/lib/api/types';

describe('Phase 2 Seed Dataset & Distribution', () => {
  it('contains exactly 40 memories and 40 buildings across the six districts', () => {
    expect(RAW_SEED_MEMORIES).toHaveLength(40);
    expect(SEED_DATASET.buildings).toHaveLength(40);

    const counts: Record<DistrictId, number> = {
      'childhood-lane': 0,
      'garden-of-bonds': 0,
      'learning-quarter': 0,
      'forgotten-station': 0,
      'dream-district': 0,
      'quiet-gardens': 0,
      grove: 0,
    };

    for (const b of SEED_DATASET.buildings) {
      counts[b.districtId] += 1;
    }

    expect(counts).toEqual({
      'childhood-lane': 8,
      'garden-of-bonds': 8,
      'learning-quarter': 7,
      'forgotten-station': 6,
      'dream-district': 6,
      'quiet-gardens': 5,
      grove: 0,
    });
  });

  it('enforces 40–120 words per memory, 1990–2026 years, 6 featured, and 75/25 privacy mix', () => {
    let featuredCount = 0;
    let publicCount = 0;
    let anonymousCount = 0;

    for (const m of RAW_SEED_MEMORIES) {
      const words = m.story.trim().split(/\s+/).length;
      expect(words, `Word count check failed for "${m.title}" (${words} words)`).toBeGreaterThanOrEqual(40);
      expect(words, `Word count check failed for "${m.title}" (${words} words)`).toBeLessThanOrEqual(120);
      expect(m.eventYear).toBeGreaterThanOrEqual(1990);
      expect(m.eventYear).toBeLessThanOrEqual(2026);

      if (m.featured) featuredCount += 1;
      if (m.privacy === 'public') publicCount += 1;
      if (m.privacy === 'anonymous') anonymousCount += 1;
    }

    expect(featuredCount).toBe(6);
    expect(publicCount).toBe(30);
    expect(anonymousCount).toBe(10);
  });
});

describe('Deterministic City Layout & Road Clearance', () => {
  it('places buildings deterministically inside footprints without overlaps or road collisions', () => {
    (Object.keys(DISTRICT_FOOTPRINTS) as DistrictId[])
      .filter((d) => d !== 'grove')
      .forEach((districtId) => {
      const fp = DISTRICT_FOOTPRINTS[districtId];
      const a = layoutDistrictBuildings(districtId, 8);
      const b = layoutDistrictBuildings(districtId, 8);
      expect(a).toEqual(b);

      for (let i = 0; i < a.length; i += 1) {
        const dx = a[i].posX - fp.centerX;
        const dz = a[i].posZ - fp.centerZ;
        expect(Math.hypot(dx, dz)).toBeLessThan(fp.radius - 1.4);
        expect(Math.abs(dx)).toBeGreaterThan(fp.roadHalfWidth);
        expect(Math.abs(dz)).toBeGreaterThan(fp.roadHalfWidth);

        for (let j = i + 1; j < a.length; j += 1) {
          const separation = Math.hypot(a[i].posX - a[j].posX, a[i].posZ - a[j].posZ);
          expect(separation).toBeGreaterThanOrEqual(2.75);
        }
      }
    });
  });
});

describe('SQL Seed Synchronization & Idempotency', () => {
  it('matches generated seed.sql cleanly and uses idempotent upserts', () => {
    const normalizedDisk = seedSqlText.replace(/\r\n/g, '\n');
    expect(normalizedDisk).toBe(buildSeedSql());
    expect(normalizedDisk.match(/insert into public\.memories/g)).toHaveLength(40);
    expect(normalizedDisk.match(/insert into public\.buildings/g)).toHaveLength(40);
    expect(normalizedDisk.match(/on conflict \(id\) do update/g)?.length).toBeGreaterThanOrEqual(47);
  });
});

describe('Typed Data API Layer', () => {
  it('loads 7 districts (including Grove) and 40 lightweight buildings without full story prose', async () => {
    const districts = await getDistricts();
    expect(districts).toHaveLength(7);

    const buildings = await getCityBuildings();
    expect(buildings).toHaveLength(40);
    expect('story' in buildings[0]).toBe(false);
  });

  it('fetches full memory detail on demand and masks anonymous authors', async () => {
    const anonBuilding = SEED_DATASET.buildings.find((b) => b.privacy === 'anonymous')!;
    const detail = await getMemory(anonBuilding.memoryId);

    expect(detail.story.length).toBeGreaterThan(100);
    expect(detail.userId).toBeNull();
    expect(detail.authorDisplayName).toBe('A visitor');
  });
});
