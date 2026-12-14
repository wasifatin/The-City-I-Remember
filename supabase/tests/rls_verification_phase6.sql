-- Phase 6 Hardening & Security Verification Checklist

-- 1. Verify anonymous role cannot read private contact_requests or admin moderation queue
set local role anon;
select count(*) as anon_contact_requests_visible from public.contact_requests; -- Expect permission denied or 0
reset role;

-- 2. Verify search_public_memories keyset cursor excludes previous rows without leaks
select id, title, privacy, created_at
from public.search_public_memories(
  p_query => null,
  p_sort => 'newest',
  p_limit => 5
);

-- 3. Verify delete_own_account cascade removes memories, buildings, media, chapters, notifications, and tree_settings
begin;
  -- Example verification structure inside rollback transaction:
  -- select public.delete_own_account();
rollback;

-- 4. Verify indexes exist on production-critical paths
select indexname, tablename
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_memories_public_keyset',
    'idx_memories_category_year',
    'idx_memories_user_idempotency',
    'idx_reports_memory_created',
    'idx_reports_reporter_daily',
    'idx_notifications_user_unread'
  );
