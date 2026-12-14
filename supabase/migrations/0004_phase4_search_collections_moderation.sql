-- 0004_phase4_search_collections_moderation.sql
-- Phase 4: Full-text search (tsvector + GIN), hidden status, review notes,
-- collections, moderation audit log, notifications, and admin RPCs.

-- 1. Extend memory_status enum with 'hidden'
alter type public.memory_status add value if not exists 'hidden';

-- 2. Extend profiles with block flag for moderation
alter table public.profiles
  add column if not exists is_blocked boolean not null default false;

-- 3. Extend memories with review_note, care_flagged, and stored tsvector search column
alter table public.memories
  add column if not exists review_note text,
  add column if not exists care_flagged boolean not null default false,
  add column if not exists search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(story, '')), 'B')
  ) stored;

create index if not exists idx_memories_search_vector
  on public.memories using gin (search_vector);

-- 4. Recreate public_memories view to include ONLY status = 'approved' (excludes pending/rejected/hidden)
create or replace view public.public_memories
with (security_invoker = true, security_barrier = true) as
select
  m.id,
  case when m.privacy = 'anonymous' then null else m.user_id end as user_id,
  case when m.privacy = 'anonymous' then null else p.username end as author_username,
  m.title,
  m.story,
  m.category,
  m.event_year,
  m.emotion_tags,
  m.privacy,
  m.status,
  m.featured,
  m.created_at,
  m.search_vector
from public.memories m
left join public.profiles p on p.id = m.user_id
where m.status = 'approved'
  and m.privacy in ('public', 'anonymous');

grant select on public.public_memories to anon, authenticated;

-- 5. Curated Collections
create table if not exists public.collections (
  id text primary key,
  title text not null,
  description text not null,
  sort_order integer not null default 0
);

create table if not exists public.collection_memories (
  collection_id text not null references public.collections (id) on delete cascade,
  memory_id uuid not null references public.memories (id) on delete cascade,
  primary key (collection_id, memory_id)
);

alter table public.collections enable row level security;
alter table public.collection_memories enable row level security;

drop policy if exists "Collections are readable by everyone" on public.collections;
create policy "Collections are readable by everyone"
  on public.collections for select using (true);

drop policy if exists "Collection items readable for public approved memories" on public.collection_memories;
create policy "Collection items readable for public approved memories"
  on public.collection_memories for select
  using (
    exists (
      select 1 from public.memories m
      where m.id = collection_memories.memory_id
        and m.status = 'approved'
        and m.privacy in ('public', 'anonymous')
    )
  );

-- Seed 4 starter curated collections
insert into public.collections (id, title, description, sort_order) values
  ('first-days', 'First days', 'Thresholds crossed for the first time—schools, homes, new cities.', 1),
  ('goodbyes', 'Goodbyes', 'Platforms, parting seasons, and what stayed luminous afterward.', 2),
  ('small-joys', 'Small joys', 'Chalk driveways, warm mugs, fireflies, and unhurried Sundays.', 3),
  ('things-unsaid', 'Things I wish I''d said', 'Quiet letters, belated apologies, and unspoken gratitude.', 4)
on conflict (id) do update
set title = excluded.title,
    description = excluded.description,
    sort_order = excluded.sort_order;

-- 6. Moderation Audit Log (admin-only)
create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles (id) on delete set null,
  memory_id uuid references public.memories (id) on delete set null,
  action text not null,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.moderation_actions enable row level security;

drop policy if exists "Only admins read moderation_actions" on public.moderation_actions;
create policy "Only admins read moderation_actions"
  on public.moderation_actions for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins insert moderation_actions" on public.moderation_actions;
create policy "Only admins insert moderation_actions"
  on public.moderation_actions for insert
  to authenticated
  with check (public.is_admin());

-- 7. In-app Owner Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  memory_id uuid references public.memories (id) on delete set null,
  kind text not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

drop policy if exists "Users read and acknowledge own notifications" on public.notifications;
create policy "Users read and acknowledge own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Full-Text Search RPC (strictly public_memories only, paginated)
create or replace function public.search_public_memories(
  p_query text default null,
  p_category public.memory_category default null,
  p_district_id text default null,
  p_year_min integer default null,
  p_year_max integer default null,
  p_emotion_tag text default null,
  p_building_type public.building_type default null,
  p_sort text default 'newest',
  p_limit integer default 18,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  excerpt text,
  category public.memory_category,
  event_year integer,
  emotion_tags text[],
  privacy public.memory_privacy,
  featured boolean,
  created_at timestamptz,
  district_id text,
  building_type public.building_type,
  total_count bigint
)
language sql
stable
security invoker
as $$
  with filtered as (
    select
      pm.id,
      pm.title,
      left(pm.story, 220) as excerpt,
      pm.category,
      pm.event_year,
      pm.emotion_tags,
      pm.privacy,
      pm.featured,
      pm.created_at,
      b.district_id,
      b.building_type
    from public.public_memories pm
    join public.buildings b on b.memory_id = pm.id
    where
      (nullif(trim(coalesce(p_query, '')), '') is null
        or pm.search_vector @@ websearch_to_tsquery('english', trim(p_query)))
      and (p_category is null or pm.category = p_category)
      and (p_district_id is null or b.district_id = p_district_id)
      and (p_year_min is null or pm.event_year >= p_year_min)
      and (p_year_max is null or pm.event_year <= p_year_max)
      and (p_emotion_tag is null or p_emotion_tag = any(pm.emotion_tags))
      and (p_building_type is null or b.building_type = p_building_type)
  )
  select
    f.*,
    count(*) over() as total_count
  from filtered f
  order by
    case when p_sort = 'oldest_event' then f.event_year end asc,
    case when p_sort = 'newest' then extract(epoch from f.created_at) end desc,
    case when p_sort = 'random' then hashtext(f.id::text) end asc
  limit least(60, greatest(1, p_limit))
  offset greatest(0, p_offset);
$$;

grant execute on function public.search_public_memories(
  text, public.memory_category, text, integer, integer, text, public.building_type, text, integer, integer
) to anon, authenticated;

-- 9. Admin-only Queue RPC (exposes author identity to admins ONLY, never public clients)
create or replace function public.admin_moderation_queue(
  p_status public.memory_status default 'pending'
)
returns table (
  id uuid,
  title text,
  story text,
  category public.memory_category,
  event_year integer,
  emotion_tags text[],
  privacy public.memory_privacy,
  status public.memory_status,
  featured boolean,
  review_note text,
  care_flagged boolean,
  created_at timestamptz,
  district_id text,
  building_type public.building_type,
  author_id uuid,
  author_username text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Access denied: admin privileges required.';
  end if;

  return query
  select
    m.id, m.title, m.story, m.category, m.event_year, m.emotion_tags,
    m.privacy, m.status, m.featured, m.review_note, m.care_flagged, m.created_at,
    b.district_id, b.building_type, m.user_id, p.username
  from public.memories m
  join public.buildings b on b.memory_id = m.id
  left join public.profiles p on p.id = m.user_id
  where m.privacy <> 'private'
    and (p_status is null or m.status = p_status)
  order by m.created_at asc;
end;
$$;

grant execute on function public.admin_moderation_queue(public.memory_status) to authenticated;

-- 10. Admin review action + audit log + owner notification
create or replace function public.admin_moderate_memory(
  p_memory_id uuid,
  p_action text,
  p_reason text default null,
  p_review_note text default null,
  p_redacted_story text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_target_user uuid;
  v_title text;
begin
  if not public.is_admin() then
    raise exception 'Access denied: admin privileges required.';
  end if;

  select user_id, title into v_target_user, v_title
  from public.memories where id = p_memory_id and privacy <> 'private';

  if not found then
    raise exception 'Memory not found or private.';
  end if;

  if p_action = 'approve' then
    update public.memories set status = 'approved', review_note = null where id = p_memory_id;
  elsif p_action = 'reject' then
    update public.memories set status = 'rejected', review_note = p_review_note where id = p_memory_id;
  elsif p_action = 'hide' then
    update public.memories set status = 'hidden', review_note = p_review_note where id = p_memory_id;
  elsif p_action = 'feature' then
    update public.memories set featured = true where id = p_memory_id;
  elsif p_action = 'unfeature' then
    update public.memories set featured = false where id = p_memory_id;
  elsif p_action = 'care_flag' then
    update public.memories set care_flagged = true where id = p_memory_id;
  elsif p_action = 'redact' and p_redacted_story is not null then
    update public.memories set story = p_redacted_story where id = p_memory_id;
  else
    raise exception 'Unsupported moderation action: %', p_action;
  end if;

  insert into public.moderation_actions (admin_id, memory_id, action, reason)
  values (v_admin, p_memory_id, p_action, coalesce(p_reason, p_review_note));

  if v_target_user is not null and p_action in ('approve', 'reject', 'hide', 'care_flag') then
    insert into public.notifications (user_id, memory_id, kind, title, body)
    values (
      v_target_user,
      p_memory_id,
      p_action,
      case p_action
        when 'approve' then 'Your memory is lit in the city'
        when 'reject' then 'Needs changes: ' || v_title
        when 'hide' then 'Visibility paused: ' || v_title
        else 'Care note for: ' || v_title
      end,
      coalesce(p_review_note, p_reason, 'Reviewed by a city caretaker.')
    );
  end if;
end;
$$;

grant execute on function public.admin_moderate_memory(uuid, text, text, text, text) to authenticated;

-- 11. Account deletion cascading user's data and returning storage paths
create or replace function public.delete_own_account()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_paths text[];
begin
  if v_uid is null then
    raise exception 'Sign in required.';
  end if;

  select coalesce(array_agg(med.storage_path), '{}') into v_paths
  from public.media med
  join public.memories m on m.id = med.memory_id
  where m.user_id = v_uid and med.storage_path is not null;

  delete from public.saved_memories where user_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  delete from public.memories where user_id = v_uid;
  delete from public.profiles where id = v_uid;

  return v_paths;
end;
$$;

grant execute on function public.delete_own_account() to authenticated;
