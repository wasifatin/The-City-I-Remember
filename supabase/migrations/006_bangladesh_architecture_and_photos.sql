-- Migration 006: Extend building_type enum for Bangladeshi cultural architecture
-- and allow signed-in contributors to attach selective photos to places.

do $$
begin
  if exists (select 1 from pg_type where typname = 'building_type') then
    alter type public.building_type add value if not exists 'college';
    alter type public.building_type add value if not exists 'university';
    alter type public.building_type add value if not exists 'mosque';
    alter type public.building_type add value if not exists 'playground';
    alter type public.building_type add value if not exists 'bazaar';
    alter type public.building_type add value if not exists 'shaheed_monument';
    alter type public.building_type add value if not exists 'lantern';
    alter type public.building_type add value if not exists 'fountain';
  end if;
end
$$;

-- Allow signed-in contributors to attach additional keepsake photographs to approved public places
drop policy if exists "Authenticated users can attach place photos" on public.media;
create policy "Authenticated users can attach place photos"
  on public.media
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.memories m
      where m.id = memory_id
        and (
          m.user_id = auth.uid()
          or (m.status = 'approved' and m.privacy in ('public', 'anonymous'))
        )
    )
  );
