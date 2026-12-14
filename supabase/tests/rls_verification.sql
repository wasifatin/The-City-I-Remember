-- supabase/tests/rls_verification.sql
-- Verification script & checklist proving Row-Level Security boundaries.
-- Run inside a transaction in Supabase SQL Editor (rolls back at end so database stays clean).

begin;

-- Setup two test auth users & profiles (runs as postgres inside SQL Editor)
insert into auth.users (id, email)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'owner@example.com'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'visitor@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, username, is_admin)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'OwnerAuthor', false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'OtherVisitor', false)
on conflict (id) do nothing;

-- Insert one private, one pending, and one anonymous approved memory owned by OwnerAuthor
insert into public.memories (id, user_id, title, story, category, event_year, privacy, status)
values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Secret Diary Entry', 'Only the owner should ever read this private memory.', 'other', 2024, 'private', 'approved'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Awaiting Review', 'This submission is still pending approval by a moderator.', 'other', 2024, 'public', 'pending'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Anonymous Lantern', 'A public story whose author identity must remain strictly masked.', 'growth', 2024, 'anonymous', 'approved')
on conflict (id) do nothing;

insert into public.buildings (memory_id, building_type, district_id, pos_x, pos_z)
values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'house', 'childhood-lane', -15.5, -12.5),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'house', 'childhood-lane', -16.5, -13.5),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'observatory', 'dream-district', 15.5, 12.5)
on conflict (memory_id) do nothing;

-- ============================================================================
-- TEST 1: Logged-out (anon) role checks
-- ============================================================================
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
declare
  private_count int;
  pending_count int;
  anon_leaked_user int;
  private_building_count int;
begin
  -- Assert logged-out user sees 0 private memories
  select count(*) into private_count
  from public.memories
  where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  if private_count <> 0 then
    raise exception 'RLS FAILURE: anon saw private memory (%)', private_count;
  end if;

  -- Assert logged-out user sees 0 pending memories
  select count(*) into pending_count
  from public.memories
  where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  if pending_count <> 0 then
    raise exception 'RLS FAILURE: anon saw pending memory (%)', pending_count;
  end if;

  -- Assert public_memories view masks user_id & author_username on anonymous rows
  select count(*) into anon_leaked_user
  from public.public_memories
  where privacy = 'anonymous'
    and (user_id is not null or author_username is not null);
  if anon_leaked_user <> 0 then
    raise exception 'VIEW FAILURE: anonymous memory leaked user_id or username (%)', anon_leaked_user;
  end if;

  -- Assert logged-out user cannot see building belonging to private/pending memory
  select count(*) into private_building_count
  from public.buildings
  where memory_id in (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'
  );
  if private_building_count <> 0 then
    raise exception 'RLS FAILURE: anon saw building for private/pending memory (%)', private_building_count;
  end if;
end $$;

-- ============================================================================
-- TEST 2: Authenticated non-owner cannot see private/pending or read reports
-- ============================================================================
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2","role":"authenticated"}',
  true
);

do $$
declare
  other_private_count int;
  report_count int;
begin
  select count(*) into other_private_count
  from public.memories
  where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  if other_private_count <> 0 then
    raise exception 'RLS FAILURE: non-owner saw private memory (%)', other_private_count;
  end if;

  select count(*) into report_count from public.reports;
  if report_count <> 0 then
    raise exception 'RLS FAILURE: non-admin user read reports (%)', report_count;
  end if;
end $$;

-- ============================================================================
-- TEST 3: Authenticated owner CAN see their own private and pending memories
-- ============================================================================
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}',
  true
);

do $$
declare
  own_count int;
begin
  select count(*) into own_count
  from public.memories
  where id in (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'
  );
  if own_count <> 2 then
    raise exception 'RLS FAILURE: owner could not see own private/pending memories (%)', own_count;
  end if;
end $$;

rollback;
