-- Staging & Local Environment Reset Script (NEVER execute against Production!)
-- Truncates user-contributed tables and resets staging `auto_approve` cleanly before re-running supabase/seed.sql.

begin;

truncate table
  public.contact_requests,
  public.moderation_actions,
  public.notifications,
  public.reports,
  public.saved_memories,
  public.memory_chapters,
  public.memory_connections,
  public.reactions,
  public.media,
  public.buildings,
  public.memories,
  public.collection_memories,
  public.tree_settings,
  public.city_landmarks
restart identity cascade;

-- Keep auto_approve enabled on staging for automated E2E QA unless testing pending moderation flow
insert into public.app_config (key, value)
values ('auto_approve', 'false')
on conflict (key) do update set value = excluded.value;

commit;

-- After running this script in staging SQL Editor, run `supabase/seed.sql` to restore the 40 canonical buildings + 4 collections.
