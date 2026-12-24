-- Coach notes on athlete activities.
-- Run this once in the Supabase SQL editor after 20261228000000_activity_notes.sql.
-- Safe to run again: existing rows are kept.
--
-- One row per athlete activity and coach. Coaches can add a note on any
-- activity the athlete shared with them. The athlete sees the note on the
-- activity page; opening the Notes panel marks it read (read_at is set).
-- A note edit clears read_at so the athlete sees it as new again.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create table if not exists public.mytempo_activity_coach_notes (
  athlete_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  activity_id text not null check (char_length(activity_id) between 1 and 80),
  coach_account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 4000),
  activity_name text not null default '' check (char_length(activity_name) <= 160),
  activity_date text not null default '' check (char_length(activity_date) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (athlete_account_id, activity_id, coach_account_id)
);

create index if not exists mytempo_activity_coach_notes_unread_idx
  on public.mytempo_activity_coach_notes (athlete_account_id, activity_id)
  where read_at is null;

alter table public.mytempo_activity_coach_notes enable row level security;

revoke all on public.mytempo_activity_coach_notes from anon, authenticated;
