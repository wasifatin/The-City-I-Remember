-- 0010_user_world_layouts.sql
-- Persist each signed-in user's custom waterfront plots and connecting bridges in Supabase
-- so their personal city layout stays saved across browsers and devices.

create table if not exists public.user_world_layouts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  custom_plots jsonb not null default '[]'::jsonb,
  custom_bridges jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_world_layouts enable row level security;

drop policy if exists "Owners manage own world layout" on public.user_world_layouts;
create policy "Owners manage own world layout"
  on public.user_world_layouts for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
