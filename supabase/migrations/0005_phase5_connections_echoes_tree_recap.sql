-- 0005_phase5_connections_echoes_tree_recap.sql
-- Phase 5A & 5B: Constellations, Echoes, Unfinished Buildings & Chapters,
-- Grove District + Memory Tree settings, Annual Landmarks & Recap aggregates.

-- 1. Allow 7th district 'grove' for My Memory Tree
alter table public.districts drop constraint if exists districts_id_check;
alter table public.districts add constraint districts_id_check check (
  id in (
    'childhood-lane',
    'garden-of-bonds',
    'learning-quarter',
    'forgotten-station',
    'dream-district',
    'quiet-gardens',
    'grove'
  )
);

insert into public.districts (id, name, description, visual_theme, sort_order)
values (
  'grove',
  'The Grove',
  'A quiet shoreline sanctuary where personal memory trees grow across seasons and chapters.',
  '{"lightColor":"#B5D0C0","accentColor":"#9BBAA8","fogDensity":0.011,"ambientMood":"Quiet woodland lantern","subtitle":"Personal memory trees & milestone fruit"}'::jsonb,
  7
)
on conflict (id) do update
set name = excluded.name,
    description = excluded.description,
    visual_theme = excluded.visual_theme,
    sort_order = excluded.sort_order;

-- 2. Phase 5A: Extend memory_connections with score and reason
alter table public.memory_connections
  add column if not exists score numeric(4, 3) not null default 0,
  add column if not exists reason text not null default 'shared theme',
  add column if not exists created_at timestamptz not null default now();

-- 3. Phase 5B: Unfinished Building kind, milestone flag, and construction stage
alter table public.memories
  add column if not exists kind text not null default 'memory' check (kind in ('memory', 'unfinished')),
  add column if not exists is_milestone boolean not null default false;

alter table public.buildings
  add column if not exists construction_stage integer not null default 5 check (construction_stage between 0 and 5);

create table if not exists public.memory_chapters (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories (id) on delete cascade,
  chapter_number integer not null,
  title text not null,
  text text not null,
  created_at timestamptz not null default now()
);

alter table public.memory_chapters enable row level security;

drop policy if exists "Read chapters when memory is readable" on public.memory_chapters;
create policy "Read chapters when memory is readable"
  on public.memory_chapters for select
  using (
    exists (select 1 from public.memories m where m.id = memory_chapters.memory_id)
  );

drop policy if exists "Owners manage own chapters" on public.memory_chapters;
create policy "Owners manage own chapters"
  on public.memory_chapters for all
  to authenticated
  using (
    exists (
      select 1 from public.memories m
      where m.id = memory_chapters.memory_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.memories m
      where m.id = memory_chapters.memory_id and m.user_id = auth.uid()
    )
  );

-- 4. Phase 5B: My Memory Tree settings (visibility OFF by default)
create table if not exists public.tree_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  is_public boolean not null default false,
  branch_names jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.tree_settings enable row level security;

drop policy if exists "Read own or opted-in public tree settings" on public.tree_settings;
create policy "Read own or opted-in public tree settings"
  on public.tree_settings for select
  using (auth.uid() = user_id or is_public = true);

drop policy if exists "Owners manage own tree settings" on public.tree_settings;
create policy "Owners manage own tree settings"
  on public.tree_settings for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Phase 5B: Yearly City Landmarks (admin-created permanent monuments)
create table if not exists public.city_landmarks (
  id uuid primary key default gen_random_uuid(),
  year integer not null,
  title text not null,
  inscription text not null,
  district_id text not null references public.districts (id),
  building_type public.building_type not null default 'monument',
  pos_x numeric(8, 2) not null,
  pos_z numeric(8, 2) not null,
  created_at timestamptz not null default now()
);

alter table public.city_landmarks enable row level security;

drop policy if exists "Landmarks are publicly readable" on public.city_landmarks;
create policy "Landmarks are publicly readable"
  on public.city_landmarks for select using (true);

drop policy if exists "Only admins manage landmarks" on public.city_landmarks;
create policy "Only admins manage landmarks"
  on public.city_landmarks for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Server-side Similarity & Constellation Rebuilder (reads ONLY approved public/anonymous)
create or replace function public.refresh_memory_connections(p_memory_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src record;
begin
  select m.id, m.category, m.emotion_tags, m.event_year, b.district_id
  into v_src
  from public.memories m
  join public.buildings b on b.memory_id = m.id
  where m.id = p_memory_id
    and m.status = 'approved'
    and m.privacy in ('public', 'anonymous');

  delete from public.memory_connections where memory_id = p_memory_id;

  if not found then
    return;
  end if;

  insert into public.memory_connections (memory_id, related_memory_id, score, reason)
  select
    p_memory_id,
    cand.id,
    round(cand.sim::numeric, 3),
    cand.reason_label
  from (
    select
      m.id,
      (
        (case when m.category = v_src.category then 0.35 else 0 end) +
        (coalesce(array_length(array(
          select unnest(m.emotion_tags) intersect select unnest(v_src.emotion_tags)
        ), 1), 0) * 0.22) +
        (case when abs(m.event_year - v_src.event_year) <= 5 then 0.18 else 0 end) +
        (case when b.district_id = v_src.district_id then 0.12 else 0 end)
      ) as sim,
      case
        when coalesce(array_length(array(
          select unnest(m.emotion_tags) intersect select unnest(v_src.emotion_tags)
        ), 1), 0) > 0 then 'shared ' || (
          select x from (select unnest(m.emotion_tags) as x intersect select unnest(v_src.emotion_tags) as x) s limit 1
        )
        when m.category = v_src.category then 'shared ' || m.category::text
        when abs(m.event_year - v_src.event_year) <= 5 then 'same decade'
        else 'neighboring light'
      end as reason_label
    from public.memories m
    join public.buildings b on b.memory_id = m.id
    where m.id <> p_memory_id
      and m.status = 'approved'
      and m.privacy in ('public', 'anonymous')
  ) cand
  where cand.sim >= 0.25
  order by cand.sim desc
  limit 5;
end;
$$;

-- 7. Server-side Echoes of the Same Feeling RPC (excludes same author & seen IDs; zero identity leaks)
create or replace function public.find_echo_memory(
  p_source_id uuid,
  p_seen_ids uuid[] default '{}'
)
returns table (
  memory_id uuid,
  title text,
  event_year integer,
  district_id text,
  reason text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_src record;
begin
  select m.id, m.user_id, m.category, m.emotion_tags
  into v_src
  from public.memories m
  where m.id = p_source_id
    and m.status = 'approved'
    and m.privacy in ('public', 'anonymous');

  if not found then
    return;
  end if;

  return query
  select
    m.id,
    m.title,
    m.event_year,
    b.district_id,
    case
      when coalesce(array_length(array(
        select unnest(m.emotion_tags) intersect select unnest(v_src.emotion_tags)
      ), 1), 0) > 0 then 'shared ' || (
        select x from (select unnest(m.emotion_tags) as x intersect select unnest(v_src.emotion_tags) as x) s limit 1
      )
      else 'held the same feeling'
    end as reason
  from public.memories m
  join public.buildings b on b.memory_id = m.id
  where m.id <> p_source_id
    and m.status = 'approved'
    and m.privacy in ('public', 'anonymous')
    and not (m.id = any(coalesce(p_seen_ids, '{}')))
    and (v_src.user_id is null or m.user_id is distinct from v_src.user_id)
  order by
    (
      (coalesce(array_length(array(
        select unnest(m.emotion_tags) intersect select unnest(v_src.emotion_tags)
      ), 1), 0) * 0.45) +
      (case when m.category = v_src.category then 0.35 else 0 end) +
      (random() * 0.25)
    ) desc
  limit 1;
end;
$$;

grant execute on function public.find_echo_memory(uuid, uuid[]) to anon, authenticated;

-- 8. Server-side Annual City Recap Aggregates (aggregate-only; zero private/anonymous exposure)
create or replace function public.get_annual_recap(p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_total int;
  v_unfinished_done int;
  v_categories jsonb;
  v_emotions jsonb;
  v_districts jsonb;
  v_busiest_month text;
  v_personal jsonb := null;
  v_uid uuid := auth.uid();
begin
  select count(*) into v_total
  from public.memories
  where status = 'approved'
    and privacy in ('public', 'anonymous')
    and extract(year from created_at) = p_year;

  select count(*) into v_unfinished_done
  from public.memories m
  join public.buildings b on b.memory_id = m.id
  where m.status = 'approved'
    and m.privacy in ('public', 'anonymous')
    and m.kind = 'unfinished'
    and b.construction_stage = 5;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_categories
  from (
    select category, count(*) as count
    from public.memories
    where status = 'approved' and privacy in ('public', 'anonymous')
      and extract(year from created_at) = p_year
    group by category order by count(*) desc limit 4
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_emotions
  from (
    select tag as emotion, count(*) as count
    from public.memories, unnest(emotion_tags) as tag
    where status = 'approved' and privacy in ('public', 'anonymous')
      and extract(year from created_at) = p_year
    group by tag order by count(*) desc limit 4
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_districts
  from (
    select b.district_id, count(*) as count
    from public.memories m
    join public.buildings b on b.memory_id = m.id
    where m.status = 'approved' and m.privacy in ('public', 'anonymous')
      and extract(year from m.created_at) = p_year
    group by b.district_id order by count(*) desc
  ) t;

  select to_char(created_at, 'Month') into v_busiest_month
  from public.memories
  where status = 'approved' and privacy in ('public', 'anonymous')
    and extract(year from created_at) = p_year
  group by to_char(created_at, 'Month')
  order by count(*) desc
  limit 1;

  if v_uid is not null then
    select jsonb_build_object(
      'memoriesAdded', (select count(*) from public.memories where user_id = v_uid and extract(year from created_at) = p_year),
      'topDistrict', (
        select b.district_id
        from public.memories m join public.buildings b on b.memory_id = m.id
        where m.user_id = v_uid
        group by b.district_id order by count(*) desc limit 1
      ),
      'milestonesCount', (select count(*) from public.memories where user_id = v_uid and is_milestone = true)
    ) into v_personal;
  end if;

  return jsonb_build_object(
    'year', p_year,
    'totalMemories', v_total,
    'unfinishedCompleted', v_unfinished_done,
    'topCategories', v_categories,
    'topEmotions', v_emotions,
    'districts', v_districts,
    'busiestMonth', trim(coalesce(v_busiest_month, 'December')),
    'personal', v_personal
  );
end;
$$;

grant execute on function public.get_annual_recap(integer) to anon, authenticated;

-- 9. Phase 5B: Extend create_memory_with_building with p_kind ('memory' | 'unfinished') & p_is_milestone
create or replace function public.create_memory_with_building(
  p_title text,
  p_story text,
  p_category public.memory_category,
  p_event_year integer,
  p_emotion_tags text[],
  p_privacy public.memory_privacy,
  p_building_type public.building_type,
  p_district_id text,
  p_media_url text default null,
  p_storage_path text default null,
  p_kind text default 'memory',
  p_is_milestone boolean default false
)
returns table (
  memory_id uuid,
  building_id uuid,
  pos_x numeric,
  pos_z numeric,
  rotation_y numeric,
  scale numeric,
  status public.memory_status
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_recent_count integer;
  v_auto_approve boolean := true;
  v_final_status public.memory_status;
  v_cx double precision;
  v_cz double precision;
  v_radius double precision := 11.5;
  v_road_half double precision := 1.35;
  v_plaza double precision := 2.3;
  v_mem_id uuid := gen_random_uuid();
  v_bld_id uuid := gen_random_uuid();
  v_seed integer;
  v_gx double precision;
  v_gz double precision;
  v_dx double precision;
  v_dz double precision;
  v_cand_x double precision;
  v_cand_z double precision;
  v_found boolean := false;
  v_rot double precision := 0;
  v_scale double precision := 1;
  v_ring double precision;
  v_angle double precision;
  v_step integer;
  v_target_district text := case when p_kind = 'unfinished' then 'dream-district' else p_district_id end;
begin
  if v_uid is null then
    raise exception 'Please sign in before placing a memory in the city.';
  end if;

  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(trim(p_title)) > 80 then
    raise exception 'Title must be between 2 and 80 characters.';
  end if;

  if char_length(trim(coalesce(p_story, ''))) < 10 or char_length(trim(p_story)) > 4000 then
    raise exception 'Story must be between 10 and 4000 characters.';
  end if;

  if not public.passes_content_check(p_title, p_story) then
    raise exception 'This submission contains phrasing we cannot place in the city right now.';
  end if;

  select count(*) into v_recent_count
  from public.memories m
  where m.user_id = v_uid
    and m.created_at > now() - interval '24 hours';

  if v_recent_count >= 5 then
    raise exception 'You have placed five memories today. Rest a while and return tomorrow.';
  end if;

  case v_target_district
    when 'childhood-lane' then v_cx := -19; v_cz := -15;
    when 'garden-of-bonds' then v_cx := 1; v_cz := -17;
    when 'learning-quarter' then v_cx := 21; v_cz := -9;
    when 'forgotten-station' then v_cx := -20; v_cz := 12; v_plaza := 2.5;
    when 'dream-district' then v_cx := 19; v_cz := 15;
    when 'quiet-gardens' then v_cx := -1; v_cz := 14; v_plaza := 2.6;
    else raise exception 'Unknown district selected.';
  end case;

  select coalesce((value)::boolean, true) into v_auto_approve
  from public.app_config where key = 'auto_approve';

  if p_privacy = 'private' or v_auto_approve then
    v_final_status := 'approved';
  else
    v_final_status := 'pending';
  end if;

  v_seed := abs(hashtext(v_mem_id::text));

  if p_kind = 'unfinished' then
    -- Dedicated construction quarter along the outer south-east Dream District arc
    for v_step in 0..36 loop
      v_ring := v_radius + 1.1 + floor(v_step / 12.0) * 2.7;
      v_angle := ((20 + v_step * 14) * pi() / 180.0);
      v_cand_x := round((v_cx + cos(v_angle) * v_ring)::numeric, 2);
      v_cand_z := round((v_cz + sin(v_angle) * v_ring)::numeric, 2);
      if not exists (
        select 1 from public.buildings b where hypot(b.pos_x - v_cand_x, b.pos_z - v_cand_z) < 2.85
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  else
    for v_step in 0..48 loop
      v_gx := -9.0 + (((v_seed + v_step * 7) % 7) * 3.0);
      v_gz := -9.0 + ((((v_seed / 7) + v_step * 5) % 7) * 3.0);

      if hypot(v_gx, v_gz) < v_plaza + 0.65 then continue; end if;
      if hypot(v_gx, v_gz) > v_radius - 2.0 then continue; end if;
      if abs(v_gx) < v_road_half + 0.55 or abs(v_gz) < v_road_half + 0.55 then continue; end if;

      v_dx := v_gx + ((((v_seed + v_step * 13) % 100) / 100.0) - 0.5) * 0.72;
      v_dz := v_gz + ((((v_seed + v_step * 29) % 100) / 100.0) - 0.5) * 0.72;

      if abs(v_dx) < v_road_half + 0.45 or abs(v_dz) < v_road_half + 0.45 then continue; end if;
      if hypot(v_dx, v_dz) > v_radius - 1.55 then continue; end if;

      v_cand_x := round((v_cx + v_dx)::numeric, 2);
      v_cand_z := round((v_cz + v_dz)::numeric, 2);

      if not exists (
        select 1 from public.buildings b
        where b.district_id = v_target_district
          and hypot(b.pos_x - v_cand_x, b.pos_z - v_cand_z) < 2.75
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  end if;

  if not v_found then
    for v_step in 0..72 loop
      v_ring := v_radius + 1.2 + floor(v_step / 24.0) * 2.8;
      v_angle := ((v_seed % 360) + v_step * 15) * pi() / 180.0;
      v_cand_x := round((v_cx + cos(v_angle) * v_ring)::numeric, 2);
      v_cand_z := round((v_cz + sin(v_angle) * v_ring)::numeric, 2);
      if not exists (
        select 1 from public.buildings b where hypot(b.pos_x - v_cand_x, b.pos_z - v_cand_z) < 2.85
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  end if;

  v_rot := round((atan2(-(v_cand_x - v_cx), -(v_cand_z - v_cz)))::numeric, 3);
  v_scale := round((0.95 + ((v_seed % 14) / 100.0))::numeric, 2);

  insert into public.memories (
    id, user_id, title, story, category, event_year, emotion_tags, privacy, status, featured, kind, is_milestone
  ) values (
    v_mem_id, v_uid, trim(p_title), trim(p_story), p_category, p_event_year,
    coalesce(p_emotion_tags, '{}'), p_privacy, v_final_status, false,
    case when p_kind = 'unfinished' then 'unfinished' else 'memory' end,
    coalesce(p_is_milestone, false)
  );

  insert into public.buildings (
    id, memory_id, building_type, district_id, pos_x, pos_z, rotation_y, scale, construction_stage
  ) values (
    v_bld_id, v_mem_id, p_building_type, v_target_district, v_cand_x, v_cand_z, v_rot, v_scale,
    case when p_kind = 'unfinished' then 0 else 5 end
  );

  if p_media_url is not null and length(trim(p_media_url)) > 0 then
    insert into public.media (memory_id, media_url, storage_path, media_type)
    values (v_mem_id, p_media_url, p_storage_path, 'image');
  end if;

  return query
  select v_mem_id, v_bld_id, v_cand_x::numeric, v_cand_z::numeric, v_rot::numeric, v_scale::numeric, v_final_status;
end;
$$;

grant execute on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text, text, boolean
) to authenticated;
