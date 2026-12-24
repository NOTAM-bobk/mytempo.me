-- Activity notes and athlete edits for one activity.
-- Run this once in the Supabase SQL editor after 20261227000000_activity_file_jobs.sql.
-- Safe to run again: existing rows are kept.
--
-- One row per account and activity. The note has a visibility:
--   'self'  only the athlete sees it.
--   'coach' accepted coaches of the athlete can read it.
-- title and description hold edits for Garmin-only activities, because Garmin
-- does not let the app rename them. intervals.icu activities are edited there.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create table if not exists public.mytempo_activity_notes (
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  activity_id text not null check (char_length(activity_id) between 1 and 80),
  note text not null default '' check (char_length(note) <= 4000),
  visibility text not null default 'self' check (visibility in ('self', 'coach')),
  activity_name text not null default '' check (char_length(activity_name) <= 160),
  activity_date text not null default '' check (char_length(activity_date) <= 40),
  title text check (title is null or char_length(title) between 1 and 160),
  description text check (description is null or char_length(description) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (account_id, activity_id)
);

create index if not exists mytempo_activity_notes_shared_idx
  on public.mytempo_activity_notes (account_id, visibility, updated_at desc);

alter table public.mytempo_activity_notes enable row level security;

revoke all on public.mytempo_activity_notes from anon, authenticated;
