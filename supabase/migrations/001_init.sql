-- Stringer initial schema
-- Run this in the Supabase SQL Editor (or via supabase db push) to set up v0.1.
-- Mirrors Pocket Mon's anon-public RLS pattern. Auth comes in v1 (family distribution).

-- ============================================================
-- Tables
-- ============================================================

create table if not exists anglers (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  avatar_url text,
  region text,
  created_at timestamptz default now()
);

-- Separate from the table def so re-runs against a partially-created schema
-- can still add the constraint. ON CONFLICT (name) treats a unique index as a
-- valid arbiter — no need for an explicit table constraint.
create unique index if not exists anglers_name_key on anglers (name);

create table if not exists species (
  id uuid default gen_random_uuid() primary key,
  common_name text not null,
  scientific_name text not null unique,
  -- Broad bucket so non-fish can live in the Dex too
  type text not null check (type in ('fish', 'turtle', 'frog', 'snake', 'crustacean', 'other')),
  rarity text not null default 'common' check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  -- Educational content (generated once, cached forever)
  blurb text,
  habitat text,
  diet text,
  fun_fact text,
  -- Illustration (generated once on first catch)
  illustration_url text,
  illustration_prompt text,
  illustration_status text default 'pending' check (illustration_status in ('pending', 'generating', 'ready', 'failed')),
  created_at timestamptz default now()
);

create index if not exists species_scientific_name_idx on species (scientific_name);
create index if not exists species_type_idx on species (type);

create table if not exists trips (
  id uuid default gen_random_uuid() primary key,
  name text,
  location_name text,
  lat double precision,
  lng double precision,
  started_at timestamptz default now(),
  ended_at timestamptz,
  created_by uuid references anglers(id) on delete set null
);

create table if not exists trip_participants (
  trip_id uuid references trips(id) on delete cascade,
  angler_id uuid references anglers(id) on delete cascade,
  primary key (trip_id, angler_id)
);

create table if not exists catches (
  id uuid default gen_random_uuid() primary key,
  trip_id uuid references trips(id) on delete set null,
  angler_id uuid references anglers(id) on delete cascade not null,
  species_id uuid references species(id) on delete set null,
  -- Snapshotted at catch time so deletes/edits to species don't break old catches
  species_name_snapshot text,
  photo_url text not null,
  length_inches numeric,
  weight_oz numeric,
  notes text,
  caught_at timestamptz default now(),
  -- Pipeline outputs
  agent_confidence numeric, -- 0..1
  agent_size_hint text, -- "small" | "medium" | "lunker" if model gave a bucket
  agent_raw jsonb, -- full JSON from the vision step, for debugging
  -- True if this was the first time this angler caught this species (Dex unlock!)
  dex_unlock_for_angler boolean default false,
  created_at timestamptz default now()
);

create index if not exists catches_angler_idx on catches (angler_id, caught_at desc);
create index if not exists catches_species_idx on catches (species_id);
create index if not exists catches_trip_idx on catches (trip_id);

-- ============================================================
-- Views
-- ============================================================

-- One row per (angler, species) with their personal best
-- security_invoker=true → view respects caller's RLS, not the creator's
create or replace view angler_dex with (security_invoker = true) as
select
  c.angler_id,
  c.species_id,
  s.common_name,
  s.scientific_name,
  s.type,
  s.rarity,
  s.illustration_url,
  max(c.length_inches) as personal_best_length,
  count(c.id) as catch_count,
  min(c.caught_at) as first_caught_at,
  max(c.caught_at) as last_caught_at
from catches c
join species s on s.id = c.species_id
where c.species_id is not null
group by c.angler_id, c.species_id, s.common_name, s.scientific_name, s.type, s.rarity, s.illustration_url;

-- Lifetime species record (who holds it across the family)
create or replace view species_record_holders with (security_invoker = true) as
select distinct on (c.species_id)
  c.species_id,
  s.common_name,
  c.angler_id,
  a.name as angler_name,
  c.length_inches as record_length,
  c.caught_at as record_set_at,
  c.photo_url
from catches c
join species s on s.id = c.species_id
join anglers a on a.id = c.angler_id
where c.length_inches is not null
order by c.species_id, c.length_inches desc;

-- ============================================================
-- Storage buckets
-- ============================================================

insert into storage.buckets (id, name, public)
values ('catch-photos', 'catch-photos', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('species-cards', 'species-cards', true)
on conflict (id) do nothing;

-- ============================================================
-- RLS policies (v0: anon-public, mirrors Pocket Mon)
-- Tighten in v1 when auth + households land.
-- ============================================================

alter table anglers enable row level security;
alter table species enable row level security;
alter table trips enable row level security;
alter table trip_participants enable row level security;
alter table catches enable row level security;

-- NOTE: Postgres doesn't support CREATE POLICY IF NOT EXISTS — drop + recreate
-- pattern keeps this migration idempotent.

-- Anglers
drop policy if exists "anyone read anglers" on anglers;
create policy "anyone read anglers" on anglers for select using (true);
drop policy if exists "anyone insert anglers" on anglers;
create policy "anyone insert anglers" on anglers for insert with check (true);
drop policy if exists "anyone update anglers" on anglers;
create policy "anyone update anglers" on anglers for update using (true) with check (true);

-- Species
drop policy if exists "anyone read species" on species;
create policy "anyone read species" on species for select using (true);
drop policy if exists "anyone insert species" on species;
create policy "anyone insert species" on species for insert with check (true);
drop policy if exists "anyone update species" on species;
create policy "anyone update species" on species for update using (true) with check (true);

-- Trips
drop policy if exists "anyone read trips" on trips;
create policy "anyone read trips" on trips for select using (true);
drop policy if exists "anyone insert trips" on trips;
create policy "anyone insert trips" on trips for insert with check (true);
drop policy if exists "anyone update trips" on trips;
create policy "anyone update trips" on trips for update using (true) with check (true);

drop policy if exists "anyone read trip_participants" on trip_participants;
create policy "anyone read trip_participants" on trip_participants for select using (true);
drop policy if exists "anyone insert trip_participants" on trip_participants;
create policy "anyone insert trip_participants" on trip_participants for insert with check (true);

-- Catches
drop policy if exists "anyone read catches" on catches;
create policy "anyone read catches" on catches for select using (true);
drop policy if exists "anyone insert catches" on catches;
create policy "anyone insert catches" on catches for insert with check (true);
drop policy if exists "anyone update catches" on catches;
create policy "anyone update catches" on catches for update using (true) with check (true);

-- Storage. Reminder (from supabase skill): upsert requires INSERT + SELECT + UPDATE;
-- we expose UPDATE only on species-cards because illustration regeneration retries
-- upsert into that bucket. catch-photos is insert-only by design.
drop policy if exists "public read catch photos" on storage.objects;
create policy "public read catch photos" on storage.objects
  for select using (bucket_id = 'catch-photos');
drop policy if exists "anon insert catch photos" on storage.objects;
create policy "anon insert catch photos" on storage.objects
  for insert with check (bucket_id = 'catch-photos');

drop policy if exists "public read species cards" on storage.objects;
create policy "public read species cards" on storage.objects
  for select using (bucket_id = 'species-cards');
drop policy if exists "anon insert species cards" on storage.objects;
create policy "anon insert species cards" on storage.objects
  for insert with check (bucket_id = 'species-cards');
drop policy if exists "anon update species cards" on storage.objects;
create policy "anon update species cards" on storage.objects
  for update using (bucket_id = 'species-cards') with check (bucket_id = 'species-cards');

-- ============================================================
-- Seed anglers (you can change names here before first run)
-- ============================================================

insert into anglers (name, region) values ('Luke', 'Ohio') on conflict (name) do nothing;
insert into anglers (name, region) values ('Jack', 'Ohio') on conflict (name) do nothing;
