-- Record when "Update now" in Settings → Updates starts a new deployment.
-- The app reads the newest row to limit deployment starts to one per 5 hours.
-- Run this once in the Supabase SQL editor after 20261229000000_activity_coach_notes.sql.
-- Safe to run again: existing rows are kept.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create table if not exists public.mytempo_app_update_deploys (
  id uuid primary key default gen_random_uuid(),
  deployed_at timestamptz not null default now()
);

create index if not exists mytempo_app_update_deploys_deployed_at_idx
  on public.mytempo_app_update_deploys (deployed_at desc);

alter table public.mytempo_app_update_deploys enable row level security;

revoke all on public.mytempo_app_update_deploys from anon, authenticated;
