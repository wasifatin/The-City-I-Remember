-- 0009_fix_hypot_and_year_constraint.sql
-- 1. Replace non-existent Postgres `hypot(double precision, double precision)` calls
--    in `create_memory_with_building` with built-in `sqrt(power(...))` distance checks.
-- 2. Drop the superseded 10-argument overload so the 13-argument function (with defaults
--    for args 9..13) handles all callers without duplication or overload ambiguity.
-- 3. Relax `memories_event_year_check` upper bound beyond 2026 so memories remain valid
--    in 2027+ while keeping runtime validation inside the RPCs.
-- 4. Automatically refresh constellation links when a public/anonymous approved memory is created.

alter table public.memories
  drop constraint if exists memories_event_year_check;

alter table public.memories
  add constraint memories_event_year_check
  check (event_year between 1950 and 2100);

drop function if exists public.create_memory_with_building(
  text,
  text,
  public.memory_category,
  integer,
  text[],
  public.memory_privacy,
  public.building_type,
  text,
  text,
  text
);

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
  p_is_milestone boolean default false,
  p_idempotency_key text default null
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
  v_existing record;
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
  v_clean_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_uid is null then
    raise exception 'Please sign in before placing a memory in the city.';
  end if;

  if v_clean_key is not null then
    select m.id as memory_id, b.id as building_id, b.pos_x, b.pos_z, b.rotation_y, b.scale, m.status
    into v_existing
    from public.memories m
    join public.buildings b on b.memory_id = m.id
    where m.user_id = v_uid
      and m.idempotency_key = v_clean_key
    limit 1;

    if found then
      return query
      select v_existing.memory_id, v_existing.building_id, v_existing.pos_x, v_existing.pos_z, v_existing.rotation_y, v_existing.scale, v_existing.status;
      return;
    end if;
  end if;

  if char_length(trim(coalesce(p_title, ''))) < 2 or char_length(trim(p_title)) > 80 then
    raise exception 'Title must be between 2 and 80 characters.';
  end if;

  if char_length(trim(coalesce(p_story, ''))) < 10 or char_length(trim(p_story)) > 5000 then
    raise exception 'Story must be between 10 and 5000 characters.';
  end if;

  if p_event_year < 1950 or p_event_year > extract(year from now())::int + 1 then
    raise exception 'Please choose a year between 1950 and today.';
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
    for v_step in 0..36 loop
      v_ring := v_radius + 1.1 + floor(v_step / 12.0) * 2.7;
      v_angle := ((20 + v_step * 14) * pi() / 180.0);
      v_cand_x := round((v_cx + cos(v_angle) * v_ring)::numeric, 2);
      v_cand_z := round((v_cz + sin(v_angle) * v_ring)::numeric, 2);
      if not exists (
        select 1 from public.buildings b
        where sqrt(power((b.pos_x - v_cand_x)::double precision, 2) + power((b.pos_z - v_cand_z)::double precision, 2)) < 2.85
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  else
    for v_step in 0..48 loop
      v_gx := -9.0 + (((v_seed + v_step * 7) % 7) * 3.0);
      v_gz := -9.0 + ((((v_seed / 7) + v_step * 5) % 7) * 3.0);

      if sqrt(power(v_gx, 2) + power(v_gz, 2)) < v_plaza + 0.65 then continue; end if;
      if sqrt(power(v_gx, 2) + power(v_gz, 2)) > v_radius - 2.0 then continue; end if;
      if abs(v_gx) < v_road_half + 0.55 or abs(v_gz) < v_road_half + 0.55 then continue; end if;

      v_dx := v_gx + ((((v_seed + v_step * 13) % 100) / 100.0) - 0.5) * 0.72;
      v_dz := v_gz + ((((v_seed + v_step * 29) % 100) / 100.0) - 0.5) * 0.72;

      if abs(v_dx) < v_road_half + 0.45 or abs(v_dz) < v_road_half + 0.45 then continue; end if;
      if sqrt(power(v_dx, 2) + power(v_dz, 2)) > v_radius - 1.55 then continue; end if;

      v_cand_x := round((v_cx + v_dx)::numeric, 2);
      v_cand_z := round((v_cz + v_dz)::numeric, 2);

      if not exists (
        select 1 from public.buildings b
        where b.district_id = v_target_district
          and sqrt(power((b.pos_x - v_cand_x)::double precision, 2) + power((b.pos_z - v_cand_z)::double precision, 2)) < 2.75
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
        select 1 from public.buildings b
        where sqrt(power((b.pos_x - v_cand_x)::double precision, 2) + power((b.pos_z - v_cand_z)::double precision, 2)) < 2.85
      ) then
        v_found := true;
        exit;
      end if;
    end loop;
  end if;

  v_rot := round((atan2(-(v_cand_x - v_cx), -(v_cand_z - v_cz)))::numeric, 3);
  v_scale := round((0.95 + ((v_seed % 14) / 100.0))::numeric, 2);

  insert into public.memories (
    id, user_id, title, story, category, event_year, emotion_tags, privacy, status, featured, kind, is_milestone, idempotency_key
  ) values (
    v_mem_id, v_uid, trim(p_title), trim(p_story), p_category, p_event_year,
    coalesce(p_emotion_tags, '{}'), p_privacy, v_final_status, false,
    case when p_kind = 'unfinished' then 'unfinished' else 'memory' end,
    coalesce(p_is_milestone, false),
    v_clean_key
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

  if v_final_status = 'approved' and p_privacy in ('public', 'anonymous') then
    perform public.refresh_memory_connections(v_mem_id);
  end if;

  return query
  select v_mem_id, v_bld_id, v_cand_x::numeric, v_cand_z::numeric, v_rot::numeric, v_scale::numeric, v_final_status;
end;
$$;

revoke all on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text, text, boolean, text
) from public, anon;

grant execute on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text, text, boolean, text
) to authenticated;
