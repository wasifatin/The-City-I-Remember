-- 0008_security_advisors_and_connections.sql
-- 1. Fix refresh_memory_connections early-return bug (FOUND was overwritten by DELETE).
-- 2. Pin search_path on public functions flagged by Supabase security linter.
-- 3. Restrict SECURITY DEFINER function execution from PUBLIC/anon where not publicly needed.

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

  if not found then
    delete from public.memory_connections where memory_id = p_memory_id;
    return;
  end if;

  delete from public.memory_connections where memory_id = p_memory_id;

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

alter function public.passes_content_check(text, text) set search_path = public;
alter function public.search_public_memories(
  text, public.memory_category, text, integer, integer, text, public.building_type, text, integer, integer, timestamptz, uuid
) set search_path = public;

revoke all on function public.admin_moderate_memory(uuid, text, text, text, text) from public, anon;
revoke all on function public.admin_moderation_queue(public.memory_status) from public, anon;
revoke all on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text
) from public, anon;
revoke all on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text, text, boolean, text
) from public, anon;
revoke all on function public.update_own_memory(
  uuid, text, text, integer, public.memory_privacy, public.building_type
) from public, anon;
revoke all on function public.delete_own_account() from public, anon;
revoke all on function public.refresh_memory_connections(uuid) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.enforce_report_rate_limit() from public, anon, authenticated;

grant execute on function public.admin_moderate_memory(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_moderation_queue(public.memory_status) to authenticated;
grant execute on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text
) to authenticated;
grant execute on function public.create_memory_with_building(
  text, text, public.memory_category, integer, text[], public.memory_privacy,
  public.building_type, text, text, text, text, boolean, text
) to authenticated;
grant execute on function public.update_own_memory(
  uuid, text, text, integer, public.memory_privacy, public.building_type
) to authenticated;
grant execute on function public.delete_own_account() to authenticated;
grant execute on function public.refresh_memory_connections(uuid) to authenticated;
