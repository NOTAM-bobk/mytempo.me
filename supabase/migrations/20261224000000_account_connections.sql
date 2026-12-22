-- Connection keys saved to a zone2 account.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261223000000_better_auth.sql. Safe to run again: existing rows are kept.
--
-- Only wearable and service keys are stored here (intervals.icu, Garmin,
-- Strava, Garmin MCP, and AI settings). Activities, wellness, streams, and
-- other fitness data are never stored. The keys are encrypted by the app
-- before they reach this table, so the column holds ciphertext only. Deleting
-- the Better Auth user removes the row through the foreign key.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write this table.

create table if not exists public.mytempo_account_connections (
  account_id uuid primary key references public.mytempo_auth_users(id) on delete cascade,
  ciphertext text not null check (char_length(ciphertext) between 32 and 24000),
  updated_at timestamptz not null default now()
);

alter table public.mytempo_account_connections enable row level security;

revoke all on public.mytempo_account_connections from anon, authenticated;
