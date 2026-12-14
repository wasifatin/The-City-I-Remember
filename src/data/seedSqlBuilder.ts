import { DEFAULT_DISTRICTS } from '@/config/cityDistricts';
import { RAW_SEED_MEMORIES, SEED_DATASET } from '@/data/seedDataset';

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

/**
 * Generates idempotent SQL for `supabase/seed.sql` directly from the shared
 * district config and seeded deterministic layout algorithm.
 */
export function buildSeedSql(): string {
  const lines: string[] = [
    '-- supabase/seed.sql',
    '-- Idempotent Phase 2 seed: 6 districts, 40 fictional memories, 40 deterministic buildings',
    '-- Safe to run repeatedly (`ON CONFLICT ... DO UPDATE`).',
    '',
    'begin;',
    '',
    '-- 1. DISTRICTS',
  ];

  for (const d of DEFAULT_DISTRICTS) {
    const themeJson = sqlEscape(JSON.stringify(d.visualTheme));
    lines.push(
      `insert into public.districts (id, name, description, visual_theme, sort_order) values ('${d.id}', '${sqlEscape(d.name)}', '${sqlEscape(d.description)}', '${themeJson}'::jsonb, ${d.sortOrder}) on conflict (id) do update set name = excluded.name, description = excluded.description, visual_theme = excluded.visual_theme, sort_order = excluded.sort_order;`
    );
  }

  lines.push('', '-- 2. MEMORIES (40 fictional stories; status = approved)');

  for (const m of RAW_SEED_MEMORIES) {
    const tagsArray = `array[${m.emotionTags.map((t) => `'${sqlEscape(t)}'`).join(', ')}]::text[]`;
    lines.push(
      `insert into public.memories (id, user_id, title, story, category, event_year, emotion_tags, privacy, status, featured, created_at) values ('${m.id}', null, '${sqlEscape(m.title)}', '${sqlEscape(m.story)}', '${m.category}', ${m.eventYear}, ${tagsArray}, '${m.privacy}', 'approved', ${m.featured}, '${m.createdAt}'::timestamptz) on conflict (id) do update set title = excluded.title, story = excluded.story, category = excluded.category, event_year = excluded.event_year, emotion_tags = excluded.emotion_tags, privacy = excluded.privacy, status = excluded.status, featured = excluded.featured;`
    );
  }

  lines.push('', '-- 3. BUILDINGS (40 deterministic coordinates stored in DB)');

  for (const b of SEED_DATASET.buildings) {
    lines.push(
      `insert into public.buildings (id, memory_id, building_type, district_id, pos_x, pos_z, rotation_y, scale) values ('${b.id}', '${b.memoryId}', '${b.buildingType}', '${b.districtId}', ${b.posX}, ${b.posZ}, ${b.rotationY}, ${b.scale}) on conflict (memory_id) do update set building_type = excluded.building_type, district_id = excluded.district_id, pos_x = excluded.pos_x, pos_z = excluded.pos_z, rotation_y = excluded.rotation_y, scale = excluded.scale;`
    );
  }

  lines.push('', '-- 4. OPTIONAL KEEPSAKE MEDIA');
  for (const m of Object.values(SEED_DATASET.memoriesById)) {
    for (const med of m.media) {
      lines.push(
        `insert into public.media (id, memory_id, media_url, media_type, created_at) values ('${med.id}', '${med.memoryId}', '${sqlEscape(med.mediaUrl)}', '${med.mediaType}', '${med.createdAt}'::timestamptz) on conflict (id) do update set media_url = excluded.media_url, media_type = excluded.media_type;`
      );
    }
  }

  lines.push('', 'commit;', '');
  return lines.join('\n');
}
