-- Completed activity summaries an athlete shares with their accepted coaches.
-- Run this once in the Supabase SQL editor after 20261228000000_activity_notes.sql.
-- Safe to run again: existing rows are kept.
--
-- One row per account and activity. Only the summary is stored (no streams,
-- notes, or provider keys), and only for athletes with an accepted coach link.
-- Coaches read rows for athletes with an accepted link to them; removing the
-- link removes their access, because every coach query joins the link table.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create table if not exists public.mytempo_coach_athlete_activities (
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  activity_id text not null check (char_length(activity_id) between 1 and 120),
  activity_name text not null default '' check (char_length(activity_name) <= 200),
  activity_type text not null default '' check (char_length(activity_type) <= 80),
  start_date_local text not null default '' check (char_length(start_date_local) <= 40),
  day date not null,
  distance_meters double precision check (distance_meters is null or distance_meters >= 0),
  moving_time_seconds double precision check (moving_time_seconds is null or moving_time_seconds >= 0),
  average_heart_rate double precision check (average_heart_rate is null or average_heart_rate >= 0),
  training_load double precision check (training_load is null or training_load >= 0),
  updated_at timestamptz not null default now(),
  primary key (account_id, activity_id)
);

create index if not exists mytempo_coach_athlete_activities_day_idx
  on public.mytempo_coach_athlete_activities (account_id, day);

alter table public.mytempo_coach_athlete_activities enable row level security;

revoke all on public.mytempo_coach_athlete_activities from anon, authenticated;
