-- 0002_rls_and_views.sql
-- Row Level Security policies and anonymized public browsing view

-- Admin check helper (checks profiles.is_admin or JWT app_metadata.role = 'admin')
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    );
$$;

-- Enable RLS on EVERY table
alter table public.districts enable row level security;
alter table public.profiles enable row level security;
alter table public.memories enable row level security;
alter table public.buildings enable row level security;
alter table public.media enable row level security;
alter table public.memory_connections enable row level security;
alter table public.saved_memories enable row level security;
alter table public.reports enable row level security;
alter table public.reactions enable row level security;

-- DISTRICTS: publicly readable
drop policy if exists "Districts are readable by everyone" on public.districts;
create policy "Districts are readable by everyone"
  on public.districts for select
  using (true);

-- PROFILES: owners read/write self; public can only inspect profiles tied to approved public memories
drop policy if exists "Read own profile or public memory authors" on public.profiles;
create policy "Read own profile or public memory authors"
  on public.profiles for select
  using (
    auth.uid() = id
    or public.is_admin()
    or exists (
      select 1
      from public.memories m
      where m.user_id = profiles.id
        and m.status = 'approved'
        and m.privacy = 'public'
    )
  );

drop policy if exists "Insert own profile" on public.profiles;
create policy "Insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id and is_admin = false);

drop policy if exists "Update own profile without self-admin" on public.profiles;
create policy "Update own profile without self-admin"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and is_admin = (select p.is_admin from public.profiles p where p.id = auth.uid())
  );

-- MEMORIES:
-- 1) Public & anonymous approved memories readable by anyone (including anon).
-- 2) Private memories readable strictly by owner (auth.uid() = user_id).
-- 3) Pending/rejected readable only by owner or admin (admins still never read private memories).
drop policy if exists "Read memories by status, privacy, and ownership" on public.memories;
create policy "Read memories by status, privacy, and ownership"
  on public.memories for select
  using (
    (status = 'approved' and privacy in ('public', 'anonymous'))
    or (auth.uid() = user_id)
    or (public.is_admin() and privacy <> 'private')
  );

drop policy if exists "Owners insert memories as pending" on public.memories;
create policy "Owners insert memories as pending"
  on public.memories for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (public.is_admin() or status = 'pending')
  );

drop policy if exists "Owners update own memories without self-approving" on public.memories;
create policy "Owners update own memories without self-approving"
  on public.memories for update
  to authenticated
  using (
    auth.uid() = user_id
    or (public.is_admin() and privacy <> 'private')
  )
  with check (
    public.is_admin()
    or (
      auth.uid() = user_id
      and status = (select m.status from public.memories m where m.id = id)
    )
  );

drop policy if exists "Owners delete own memories" on public.memories;
create policy "Owners delete own memories"
  on public.memories for delete
  to authenticated
  using (
    auth.uid() = user_id
    or (public.is_admin() and privacy <> 'private')
  );

-- WHY public_memories VIEW EXISTS:
-- PostgreSQL Row-Level Security restricts WHICH rows a client can read, NOT individual columns.
-- If the front end queried `public.memories` directly for `privacy = 'anonymous'` rows,
-- a curious client inspecting the network payload could still read `user_id` (and join `profiles`).
-- Reading exclusively from `public.public_memories` ensures `user_id` and `author_username`
-- are scrubbed to NULL inside PostgreSQL before any row leaves the database.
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
  m.created_at
from public.memories m
left join public.profiles p on p.id = m.user_id
where m.status = 'approved'
  and m.privacy in ('public', 'anonymous');

grant select on public.public_memories to anon, authenticated;

-- BUILDINGS: readable only if the referenced memory is readable under memories RLS
drop policy if exists "Read buildings when parent memory is readable" on public.buildings;
create policy "Read buildings when parent memory is readable"
  on public.buildings for select
  using (
    exists (
      select 1
      from public.memories m
      where m.id = buildings.memory_id
    )
  );

drop policy if exists "Owners manage buildings for own memories" on public.buildings;
create policy "Owners manage buildings for own memories"
  on public.buildings for all
  to authenticated
  using (
    exists (
      select 1 from public.memories m
      where m.id = buildings.memory_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.memories m
      where m.id = buildings.memory_id and m.user_id = auth.uid()
    )
  );

-- MEDIA: readable only if parent memory is readable; owners manage own
drop policy if exists "Read media when parent memory is readable" on public.media;
create policy "Read media when parent memory is readable"
  on public.media for select
  using (
    exists (
      select 1 from public.memories m where m.id = media.memory_id
    )
  );

drop policy if exists "Owners manage media for own memories" on public.media;
create policy "Owners manage media for own memories"
  on public.media for all
  to authenticated
  using (
    exists (
      select 1 from public.memories m
      where m.id = media.memory_id and m.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.memories m
      where m.id = media.memory_id and m.user_id = auth.uid()
    )
  );

-- SAVED MEMORIES: strictly owner-only
drop policy if exists "Owners manage own saved memories" on public.saved_memories;
create policy "Owners manage own saved memories"
  on public.saved_memories for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- REPORTS: authenticated users can insert; ONLY admins can read
drop policy if exists "Authenticated users can submit reports" on public.reports;
create policy "Authenticated users can submit reports"
  on public.reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "Only admins can read reports" on public.reports;
create policy "Only admins can read reports"
  on public.reports for select
  to authenticated
  using (public.is_admin());

-- MEMORY CONNECTIONS (reserved for Phase 3): readable only when both memories are public/approved
drop policy if exists "Read connections for public approved memories" on public.memory_connections;
create policy "Read connections for public approved memories"
  on public.memory_connections for select
  using (
    exists (
      select 1 from public.memories a
      where a.id = memory_connections.memory_id
        and a.status = 'approved' and a.privacy in ('public', 'anonymous')
    )
    and exists (
      select 1 from public.memories b
      where b.id = memory_connections.related_memory_id
        and b.status = 'approved' and b.privacy in ('public', 'anonymous')
    )
  );

-- REACTIONS (reserved for Phase 3): owner-only
drop policy if exists "Owners manage own reactions" on public.reactions;
create policy "Owners manage own reactions"
  on public.reactions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
