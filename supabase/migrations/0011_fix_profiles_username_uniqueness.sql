-- 0011_fix_profiles_username_uniqueness.sql
-- Fix Google OAuth / Magic Link signup failing with:
-- "ERROR: duplicate key value violates unique constraint profiles_username_key (23505)"
-- Author display names are not unique login handles and multiple Google users can share a name.

alter table public.profiles
  drop constraint if exists profiles_username_key;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_name text;
begin
  default_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Resident ' || substr(new.id::text, 1, 6)
  );

  insert into public.profiles (id, username, avatar_url)
  values (
    new.id,
    left(default_name, 48),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set username = coalesce(public.profiles.username, excluded.username),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);

  return new;
exception
  when unique_violation then
    insert into public.profiles (id, username, avatar_url)
    values (
      new.id,
      'Resident ' || substr(new.id::text, 1, 8),
      new.raw_user_meta_data ->> 'avatar_url'
    )
    on conflict (id) do nothing;
    return new;
end;
$$;
