-- =============================================================================
-- PersonaLive RPG Studio — Local Supabase PostgreSQL Schema
-- Apply via Supabase Studio SQL Editor (http://127.0.0.1:54323) or:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/schema.sql
-- =============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Profiles (owner-scoped)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Player' check (char_length(display_name) between 1 and 100),
  preferred_voice text not null default 'Aoede' check (preferred_voice in ('Aoede', 'Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- 2. Custom & Imported Character Cards
-- -----------------------------------------------------------------------------
create table if not exists public.characters (
  id text not null check (char_length(id) between 1 and 128),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  tagline text not null default '' check (char_length(tagline) <= 200),
  description text not null default '' check (char_length(description) <= 4000),
  personality text not null default '' check (char_length(personality) <= 2000),
  first_message text not null default '' check (char_length(first_message) <= 2000),
  scenario text not null default '' check (char_length(scenario) <= 2500),
  avatar_url text not null default '' check (char_length(avatar_url) <= 300000),
  voice_name text not null default 'Aoede' check (char_length(voice_name) <= 40),
  relationship integer not null default 50 check (relationship between 0 and 100),
  tags text[] not null default '{}',
  system_prompt text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (owner_id, id)
);

create index if not exists idx_characters_owner_updated
  on public.characters (owner_id, updated_at desc);

drop trigger if exists trg_characters_updated_at on public.characters;
create trigger trg_characters_updated_at
  before update on public.characters
  for each row execute function public.set_updated_at();

alter table public.characters enable row level security;

drop policy if exists "characters_select_own" on public.characters;
create policy "characters_select_own"
  on public.characters for select
  using (auth.uid() = owner_id);

drop policy if exists "characters_insert_own" on public.characters;
create policy "characters_insert_own"
  on public.characters for insert
  with check (auth.uid() = owner_id);

drop policy if exists "characters_update_own" on public.characters;
create policy "characters_update_own"
  on public.characters for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "characters_delete_own" on public.characters;
create policy "characters_delete_own"
  on public.characters for delete
  using (auth.uid() = owner_id);

-- -----------------------------------------------------------------------------
-- 3. Role-Play Sessions & Journal Entries
-- -----------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id text not null check (char_length(id) between 1 and 128),
  owner_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null check (char_length(character_id) between 1 and 128),
  character_name text not null default '' check (char_length(character_name) <= 120),
  scene_title text not null default '' check (char_length(scene_title) <= 160),
  title text not null check (char_length(title) between 1 and 200),
  summary text not null check (char_length(summary) between 1 and 6000),
  transcript jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (owner_id, id)
);

create index if not exists idx_journal_entries_owner_created
  on public.journal_entries (owner_id, created_at desc);

alter table public.journal_entries enable row level security;

drop policy if exists "journal_select_own" on public.journal_entries;
create policy "journal_select_own"
  on public.journal_entries for select
  using (auth.uid() = owner_id);

drop policy if exists "journal_insert_own" on public.journal_entries;
create policy "journal_insert_own"
  on public.journal_entries for insert
  with check (auth.uid() = owner_id);

drop policy if exists "journal_delete_own" on public.journal_entries;
create policy "journal_delete_own"
  on public.journal_entries for delete
  using (auth.uid() = owner_id);
