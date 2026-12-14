-- 0001_schema.sql
-- The City I Remember — Phase 2 Core Relational Schema

create extension if not exists "pgcrypto";

-- Enums
do $$ begin
  create type public.memory_category as enum (
    'childhood',
    'friendship',
    'family',
    'love',
    'education',
    'travel',
    'achievement',
    'loss',
    'growth',
    'other'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.memory_privacy as enum ('public', 'anonymous', 'private');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.memory_status as enum ('pending', 'approved', 'rejected');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.building_type as enum (
    'house',
    'garden',
    'lighthouse',
    'observatory',
    'cafe',
    'school',
    'station',
    'monument',
    'lake'
  );
exception
  when duplicate_object then null;
end $$;

-- 1. Districts
create table if not exists public.districts (
  id text primary key check (
    id in (
      'childhood-lane',
      'garden-of-bonds',
      'learning-quarter',
      'forgotten-station',
      'dream-district',
      'quiet-gardens'
    )
  ),
  name text not null,
  description text not null,
  visual_theme jsonb not null default '{}'::jsonb,
  sort_order integer not null
);

-- 2. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  avatar_url text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Memories (user_id nullable for curated seed data)
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 2 and 140),
  story text not null check (char_length(story) between 10 and 8000),
  category public.memory_category not null,
  event_year integer not null check (event_year between 1950 and 2026),
  emotion_tags text[] not null default '{}',
  privacy public.memory_privacy not null default 'public',
  status public.memory_status not null default 'pending',
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Buildings (one building per memory, deterministic positions stored in DB)
create table if not exists public.buildings (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null unique references public.memories (id) on delete cascade,
  building_type public.building_type not null,
  district_id text not null references public.districts (id) on update cascade,
  pos_x numeric(8, 2) not null,
  pos_z numeric(8, 2) not null,
  rotation_y numeric(8, 4) not null default 0,
  scale numeric(6, 2) not null default 1
);

-- 5. Media
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories (id) on delete cascade,
  media_url text not null,
  media_type text not null default 'image',
  created_at timestamptz not null default now()
);

-- 6. Memory Connections (schema reserved for Phase 3 Constellation feature)
create table if not exists public.memory_connections (
  memory_id uuid not null references public.memories (id) on delete cascade,
  related_memory_id uuid not null references public.memories (id) on delete cascade,
  primary key (memory_id, related_memory_id),
  constraint memory_connections_no_self_links check (memory_id <> related_memory_id)
);

-- 7. Saved Memories (schema reserved for authenticated diary saves)
create table if not exists public.saved_memories (
  user_id uuid not null references public.profiles (id) on delete cascade,
  memory_id uuid not null references public.memories (id) on delete cascade,
  primary key (user_id, memory_id)
);

-- 8. Reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- 9. Reactions (schema reserved for Phase 3+)
create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction_type text not null,
  unique (memory_id, user_id, reaction_type)
);

-- Required Performance Indexes
create index if not exists idx_memories_status_privacy on public.memories (status, privacy);
create index if not exists idx_memories_event_year on public.memories (event_year);
create index if not exists idx_buildings_district_id on public.buildings (district_id);
create index if not exists idx_buildings_memory_id on public.buildings (memory_id);
