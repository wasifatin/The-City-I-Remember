-- PRD v2.0 Alignment Migration:
-- 1. Adds 11th memory category (`peaceful_moments`) safely.
-- 2. Raises story character allowance to 5000 characters cleanly on server RPCs.

alter type public.memory_category add value if not exists 'peaceful_moments';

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

  if char_length(trim(coalesce(p_story, ''))) < 10 or char_length(trim(p_story)) > 5000 then
    raise exception 'Story must be between 10 and 5000 characters.';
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
