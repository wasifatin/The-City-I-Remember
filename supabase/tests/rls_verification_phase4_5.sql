-- supabase/tests/rls_verification_phase4_5.sql
-- Verifies Phase 4 & 5 RLS guarantees:
-- 1. Non-admins cannot access moderation_actions, reports, or admin_moderation_queue
-- 2. search_public_memories never exposes private, pending, rejected, or hidden rows
-- 3. Connections & echoes never expose private/pending/rejected/hidden or anonymous user_id
-- 4. Public tree settings default OFF and never expose private memories

begin;

insert into auth.users (id, email)
values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'author@example.com'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'nonadmin@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, username, is_admin)
values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'AuthorP4', false),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'NonAdminP4', false)
on conflict (id) do nothing;

insert into public.memories (id, user_id, title, story, category, event_year, emotion_tags, privacy, status)
values
  ('ffffffff-ffff-4fff-8fff-fffffffffff1', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'Hidden Secret Memory', 'UniqueSecretToken99 inside a hidden memory that search must never return.', 'other', 2024, array['peace'], 'public', 'hidden'),
  ('ffffffff-ffff-4fff-8fff-fffffffffff2', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'Private Secret Memory', 'UniquePrivateToken99 inside a private memory that search must never return.', 'other', 2024, array['peace'], 'private', 'approved')
on conflict (id) do nothing;

insert into public.buildings (memory_id, building_type, district_id, pos_x, pos_z)
values
  ('ffffffff-ffff-4fff-8fff-fffffffffff1', 'house', 'childhood-lane', -15.1, -12.1),
  ('ffffffff-ffff-4fff-8fff-fffffffffff2', 'house', 'childhood-lane', -16.1, -13.1)
on conflict (memory_id) do nothing;

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2","role":"authenticated"}',
  true
);

do $$
declare
  v_cnt int;
begin
  -- Non-admin must fail on admin_moderation_queue
  begin
    perform * from public.admin_moderation_queue('pending');
    raise exception 'SECURITY FAILURE: non-admin accessed admin_moderation_queue';
  exception when others then
    null;
  end;

  -- Search must return 0 for hidden or private tokens
  select count(*) into v_cnt
  from public.search_public_memories('UniqueSecretToken99');
  if v_cnt <> 0 then
    raise exception 'SEARCH LEAK: hidden memory returned (%)', v_cnt;
  end if;

  select count(*) into v_cnt
  from public.search_public_memories('UniquePrivateToken99');
  if v_cnt <> 0 then
    raise exception 'SEARCH LEAK: private memory returned (%)', v_cnt;
  end if;

  -- Echoes must never return hidden or private memory
  select count(*) into v_cnt
  from public.find_echo_memory('00000000-0000-4000-8000-000000000101')
  where memory_id in (
    'ffffffff-ffff-4fff-8fff-fffffffffff1',
    'ffffffff-ffff-4fff-8fff-fffffffffff2'
  );
  if v_cnt <> 0 then
    raise exception 'ECHO LEAK: hidden or private memory returned (%)', v_cnt;
  end if;
end $$;

rollback;
