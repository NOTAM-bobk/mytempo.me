-- Background automation storage.
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
--
-- One row per athlete keeps the automation rules, run state, and the
-- encrypted session token needed to run rules without the site open. The
-- token uses the same AES-256-GCM format as the session cookie and can only
-- be read by this app's server (SESSION_SECRET). No plaintext API keys or
-- activity data are stored here.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create extension if not exists pgcrypto;

create table if not exists public.mytempo_automation_accounts (
  id uuid primary key default gen_random_uuid(),
  strava_athlete_id text check (strava_athlete_id ~ '^[0-9]{1,20}$'),
  intervals_athlete_id text check (intervals_athlete_id ~ '^i[0-9]{1,12}$'),
  session_token text not null check (char_length(session_token) between 20 and 8000),
  rules jsonb not null default '[]'::jsonb,
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (strava_athlete_id is not null or intervals_athlete_id is not null)
);

create unique index if not exists mytempo_automation_accounts_strava_idx
  on public.mytempo_automation_accounts (strava_athlete_id)
  where strava_athlete_id is not null;

create unique index if not exists mytempo_automation_accounts_intervals_idx
  on public.mytempo_automation_accounts (intervals_athlete_id)
  where intervals_athlete_id is not null;

create index if not exists mytempo_automation_accounts_updated_idx
  on public.mytempo_automation_accounts (updated_at);

alter table public.mytempo_automation_accounts enable row level security;
