-- 0012_fix_profiles_rls_and_custom_elements.sql
-- 1. Fix 42P17 infinite recursion on public.profiles UPDATE RLS policy when users edit their nickname.
-- 2. Extend public.user_world_layouts so signed-in users persist their single customizable starter plot,
--    extra mindmap plots, connecting bridges, draggable 3D world elements, and dragged building coordinates.

create or replace function public.own_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

revoke all on function public.own_is_admin() from public, anon;
grant execute on function public.own_is_admin() to authenticated;

drop policy if exists "Update own profile without self-admin" on public.profiles;
create policy "Update own profile without self-admin"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and is_admin = public.own_is_admin());

alter table public.user_world_layouts
  add column if not exists starter_plot jsonb,
  add column if not exists world_elements jsonb not null default '[]'::jsonb,
  add column if not exists building_positions jsonb not null default '{}'::jsonb;
