-- Google Calendar sync history for background sync and conflict handling.
-- Run this once after 20261224000000_account_connections.sql.
--
-- One row per zone2 account keeps the last sync result and short change
-- markers (hashed plan keys, Google event ids, content fingerprints, and
-- days). No Google event titles, notes, or training details are stored here.
-- Only the server service role key can reach this table.

create table if not exists public.mytempo_google_sync (
  account_id uuid primary key references public.mytempo_accounts(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.mytempo_google_sync enable row level security;
revoke all on public.mytempo_google_sync from anon, authenticated;
