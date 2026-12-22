-- zone2.fyi coaching: coach-athlete links, planned activities, coach workout
-- libraries, and direct messages between a coach and an athlete.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261223000000_better_auth.sql. Safe to run again: existing rows are kept.
--
-- A coach adds an athlete by public ID or public name. The link starts as
-- 'pending' and the athlete accepts or declines it. Planned activities and
-- direct messages only work for accepted links.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write these tables.

create extension if not exists pgcrypto;

create table if not exists public.mytempo_coach_athletes (
  id uuid primary key default gen_random_uuid(),
  coach_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  athlete_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (coach_account_id <> athlete_account_id),
  unique (coach_account_id, athlete_account_id)
);

create index if not exists mytempo_coach_athletes_coach_idx
  on public.mytempo_coach_athletes (coach_account_id, created_at desc);

create index if not exists mytempo_coach_athletes_athlete_idx
  on public.mytempo_coach_athletes (athlete_account_id, status);

create table if not exists public.mytempo_coach_events (
  id uuid primary key default gen_random_uuid(),
  coach_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  athlete_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mytempo_coach_events_pair_idx
  on public.mytempo_coach_events (coach_account_id, athlete_account_id, created_at desc);

create index if not exists mytempo_coach_events_athlete_idx
  on public.mytempo_coach_events (athlete_account_id, created_at desc);

create table if not exists public.mytempo_coach_workouts (
  id uuid primary key default gen_random_uuid(),
  coach_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  form jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mytempo_coach_workouts_coach_idx
  on public.mytempo_coach_workouts (coach_account_id, updated_at desc);

create table if not exists public.mytempo_direct_messages (
  id uuid primary key default gen_random_uuid(),
  coach_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  athlete_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  sender_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  sender_public_id text not null check (char_length(sender_public_id) between 1 and 20),
  sender_name text not null check (char_length(sender_name) between 1 and 80),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists mytempo_direct_messages_pair_idx
  on public.mytempo_direct_messages (coach_account_id, athlete_account_id, created_at desc);

create index if not exists mytempo_direct_messages_coach_idx
  on public.mytempo_direct_messages (coach_account_id, created_at desc);

create index if not exists mytempo_direct_messages_athlete_idx
  on public.mytempo_direct_messages (athlete_account_id, created_at desc);

alter table public.mytempo_coach_athletes enable row level security;
alter table public.mytempo_coach_events enable row level security;
alter table public.mytempo_coach_workouts enable row level security;
alter table public.mytempo_direct_messages enable row level security;

revoke all on public.mytempo_coach_athletes from anon, authenticated;
revoke all on public.mytempo_coach_events from anon, authenticated;
revoke all on public.mytempo_coach_workouts from anon, authenticated;
revoke all on public.mytempo_direct_messages from anon, authenticated;
