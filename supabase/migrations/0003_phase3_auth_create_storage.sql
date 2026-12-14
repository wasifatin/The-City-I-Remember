-- 0003_phase3_auth_create_storage.sql
-- Phase 3: Auth profile trigger, app_config AUTO_APPROVE, atomic placement RPC,
-- profanity check, daily rate limit, and private-by-default Storage policies.

-- 1. Server-side config table (allows toggling AUTO_APPROVE without trusting client)
create table if not exists public.app_config (
  key text primary key,
  value jsonb not null
);

alter table public.app_config enable row level security;

drop policy if exists "Admins manage app_config" on public.app_config;
create policy "Admins manage app_config"
  on public.app_config for all
  using (public.is_admin())
  with check (public.is_admin());

insert into public.app_config (key, value)
values ('auto_approve', 'true'::jsonb)
on conflict (key) do nothing;

-- 2. Auto-create profile row on first Supabase Auth sign-in
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_name text;
begin
  default_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    'Resident ' || substr(new.id::text, 1, 6)
  );

  insert into public.profiles (id, username, avatar_url)
  values (
    new.id,
    left(default_name, 48),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Basic server-side profanity/abuse screening stub
create or replace function public.passes_content_check(p_title text, p_story text)
returns boolean
language plpgsql
immutable
as $$
declare
  combined text := lower(coalesce(p_title, '') || ' ' || coalesce(p_story, ''));
begin
  if combined ~ '(kill yourself|hate speech|suicide instruction)' then
    return false;
  end if;
  return true;
end;
$$;

-- 4. Track storage object path internally without exposing user_id on anonymous media
alter table public.media
  add column if not exists storage_path text;

create or replace view public.public_media
with (security_invoker = true, security_barrier = true) as
select
  med.id,
  med.memory_id,
  case
    when m.privacy = 'anonymous' and m.user_id is distinct from auth.uid() and med.storage_path is not null then null
    else med.media_url
  end as media_url,
  med.media_type,
  med.created_at
from public.media med
join public.memories m on m.id = med.memory_id
where
  (m.status = 'approved' and m.privacy in ('public', 'anonymous'))
  or m.user_id = auth.uid();

grant select on public.public_media to anon, authenticated;

-- 5. Atomic Server-Side Memory + Deterministic Placement + Optional Media RPC
-- Picks a free grid+jitter slot inside the chosen district footprint (or overflow rings),
-- checks rate limits (5/day), validates input, and inserts memory + building atomically.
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
  p_storage_path text default null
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

  if p_event_year < 1950 or p_event_year > extract(year from now())::int + 1 then
    raise exception 'Please choose a year between 1950 and today.';
  end if;

  if not public.passes_content_check(p_title, p_story) then
    raise exception 'This submission contains phrasing we cannot place in the city right now.';
  end if;

  -- Rate limit: max 5 memories per user per 24 hours
  select count(*) into v_recent_count
  from public.memories m
  where m.user_id = v_uid
    and m.created_at > now() - interval '24 hours';

  if v_recent_count >= 5 then
    raise exception 'You have placed five memories today. Rest a while and return tomorrow.';
  end if;

  -- Resolve district footprint matching src/config/cityDistricts.ts
  case p_district_id
    when 'childhood-lane' then v_cx := -19; v_cz := -15;
    when 'garden-of-bonds' then v_cx := 1; v_cz := -17;
    when 'learning-quarter' then v_cx := 21; v_cz := -9;
    when 'forgotten-station' then v_cx := -20; v_cz := 12; v_plaza := 2.5;
    when 'dream-district' then v_cx := 19; v_cz := 15;
    when 'quiet-gardens' then v_cx := -1; v_cz := 14; v_plaza := 2.6;
    else raise exception 'Unknown district selected.';
  end case;

  -- Determine status from server-side app_config.auto_approve
  select coalesce((value)::boolean, true) into v_auto_approve
  from public.app_config where key = 'auto_approve';

  if p_privacy = 'private' or v_auto_approve then
    v_final_status := 'approved';
  else
    v_final_status := 'pending';
  end if;

  v_seed := abs(hashtext(v_mem_id::text));

  -- 1) Search inside primary district footprint grid with deterministic jitter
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
      where b.district_id = p_district_id
        and hypot(b.pos_x - v_cand_x, b.pos_z - v_cand_z) < 2.75
    ) then
      v_found := true;
      exit;
    end if;
  end loop;

  -- 2) Overflow zone around the district perimeter if inner grid is full
  if not v_found then
    for v_step in 0..72 loop
      v_ring := v_radius + 1.2 + floor(v_step / 24.0) * 2.8;
      v_angle := ((v_seed % 360) + v_step * 15) * pi() / 180.0;
      v_cand_x := round((v_cx + cos(v_angle) * v_ring)::numeric, 2);
      v_cand_z := round((v_cz + sin(v_angle) * v_ring)::numeric, 2);

      if not exists (
        select 1 from public.buildings b
        where hypot(b.pos_x - v_cand_x, b.pos_z - v_cand_z) < 2.85
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  end if;

  v_rot := round((atan2(-(v_cand_x - v_cx), -(v_cand_z - v_cz)))::numeric, 3);
  v_scale := round((0.95 + ((v_seed % 14) / 100.0))::numeric, 2);

  -- Atomic insert: memory -> building -> optional media
  insert into public.memories (
    id, user_id, title, story, category, event_year, emotion_tags, privacy, status, featured
  ) values (
    v_mem_id, v_uid, trim(p_title), trim(p_story), p_category, p_event_year,
    coalesce(p_emotion_tags, '{}'), p_privacy, v_final_status, false
  );

  insert into public.buildings (
    id, memory_id, building_type, district_id, pos_x, pos_z, rotation_y, scale
  ) values (
    v_bld_id, v_mem_id, p_building_type, p_district_id, v_cand_x, v_cand_z, v_rot, v_scale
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
  public.building_type, text, text, text
) to authenticated;

-- 5b. Owner edit RPC (updates memory + building_type atomically; resets to pending if AUTO_APPROVE is false)
create or replace function public.update_own_memory(
  p_memory_id uuid,
  p_title text,
  p_story text,
  p_event_year integer,
  p_privacy public.memory_privacy,
  p_building_type public.building_type
)
returns table (
  status public.memory_status
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_auto_approve boolean := true;
  v_next_status public.memory_status;
begin
  if v_uid is null then
    raise exception 'Please sign in to edit your memory.';
  end if;

  if not exists (select 1 from public.memories m where m.id = p_memory_id and m.user_id = v_uid) then
    raise exception 'Only the person who placed this memory can edit it.';
  end if;

  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(trim(p_title)) > 80 then
    raise exception 'Title must be between 2 and 80 characters.';
  end if;

  if char_length(trim(coalesce(p_story, ''))) < 10 or char_length(trim(p_story)) > 4000 then
    raise exception 'Story must be between 10 and 4000 characters.';
  end if;

  if p_event_year < 1950 or p_event_year > extract(year from now())::int + 1 then
    raise exception 'Please choose a valid year.';
  end if;

  if not public.passes_content_check(p_title, p_story) then
    raise exception 'This phrasing needs a gentler revision before saving.';
  end if;

  select coalesce((value)::boolean, true) into v_auto_approve
  from public.app_config where key = 'auto_approve';

  if p_privacy = 'private' or v_auto_approve then
    v_next_status := 'approved';
  else
    v_next_status := 'pending';
  end if;

  update public.memories
  set
    title = trim(p_title),
    story = trim(p_story),
    event_year = p_event_year,
    privacy = p_privacy,
    status = v_next_status
  where id = p_memory_id and user_id = v_uid;

  update public.buildings
  set building_type = p_building_type
  where memory_id = p_memory_id;

  return query select v_next_status;
end;
$$;

grant execute on function public.update_own_memory(
  uuid, text, text, integer, public.memory_privacy, public.building_type
) to authenticated;

-- 6. Storage: Private-by-default bucket with user-folder upload & approved-memory read policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'memory-media',
  'memory-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Users upload media only to own folder" on storage.objects;
create policy "Users upload media only to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'memory-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners delete own media files" on storage.objects;
create policy "Owners delete own media files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'memory-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Read own media or approved public memory media" on storage.objects;
create policy "Read own media or approved public memory media"
  on storage.objects for select
  using (
    bucket_id = 'memory-media'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.media med
        join public.memories m on m.id = med.memory_id
        where med.storage_path = storage.objects.name
          and m.status = 'approved'
          and m.privacy in ('public', 'anonymous')
      )
    )
  );
