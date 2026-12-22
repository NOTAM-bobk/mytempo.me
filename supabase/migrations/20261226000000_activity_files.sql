-- Activity file library: summaries in Postgres, originals and streams in
-- object storage.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261222000000_zone2_accounts.sql. Safe to run again: existing data is kept.
--
-- Three layers keep the library fast as it grows:
--   1. mytempo_activity_files holds one lightweight summary row per uploaded
--      FIT, GPX, or TCX file (title, sport, distance, averages, load). Lists
--      and dashboards read this table only.
--   2. mytempo_activity_daily holds daily fitness scores (fitness, fatigue,
--      form) rebuilt from the summaries after each upload or delete.
--   3. The original file bytes and one gzip-compressed stream blob per file
--      live in a private Supabase Storage bucket (mytempo-activity-files).
--      The server creates that bucket on first upload. Streams are only
--      fetched when a workout's charts open.
--
-- Row Level Security is enabled on both tables with no public policies. Only
-- the server's service role key can read or write them; the browser talks
-- only to same-origin /api/activity-files routes.

create table if not exists public.mytempo_activity_files (
  id uuid primary key,
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  sport text not null check (char_length(sport) between 1 and 40),
  file_format text not null check (file_format in ('fit', 'gpx', 'tcx')),
  file_name text not null check (char_length(file_name) between 1 and 160),
  file_size integer not null check (file_size between 1 and 67108864),
  gzip boolean not null default false,
  started_at timestamptz not null,
  started_at_local text not null check (started_at_local ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$'),
  duration_seconds integer not null check (duration_seconds between 1 and 604800),
  moving_time_seconds integer not null check (moving_time_seconds between 1 and 604800),
  distance_meters double precision check (distance_meters is null or distance_meters >= 0),
  average_heart_rate real check (average_heart_rate is null or average_heart_rate >= 0),
  max_heart_rate real check (max_heart_rate is null or max_heart_rate >= 0),
  average_power_watts real check (average_power_watts is null or average_power_watts >= 0),
  max_power_watts real check (max_power_watts is null or max_power_watts >= 0),
  average_speed_mps real check (average_speed_mps is null or average_speed_mps >= 0),
  elevation_gain_meters real check (elevation_gain_meters is null or elevation_gain_meters >= 0),
  calories real check (calories is null or calories >= 0),
  training_load real check (training_load is null or training_load >= 0),
  training_load_source text check (
    training_load_source is null
    or training_load_source in ('device', 'heart_rate', 'power')
  ),
  sample_count integer not null check (sample_count between 2 and 100000),
  stream_bytes integer not null check (stream_bytes >= 0),
  raw_object_path text not null check (char_length(raw_object_path) between 1 and 300),
  streams_object_path text not null check (char_length(streams_object_path) between 1 and 300),
  created_at timestamptz not null default now()
);

create index if not exists mytempo_activity_files_account_started_idx
  on public.mytempo_activity_files (account_id, started_at desc);

create table if not exists public.mytempo_activity_daily (
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  day date not null,
  training_load real not null default 0,
  fitness real not null default 0,
  fatigue real not null default 0,
  form real not null default 0,
  updated_at timestamptz not null default now(),
  primary key (account_id, day)
);

alter table public.mytempo_activity_files enable row level security;
alter table public.mytempo_activity_daily enable row level security;

revoke all on public.mytempo_activity_files from anon, authenticated;
revoke all on public.mytempo_activity_daily from anon, authenticated;
