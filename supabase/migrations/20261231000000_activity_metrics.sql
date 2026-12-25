-- Server-run custom metrics for activities and uploaded activity files.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261230000000_app_update_deploys.sql. Safe to run again: existing data is
-- kept.
--
-- Two changes:
--   1. mytempo_account_data gains a custom_metrics column so a signed-in
--      account keeps its metric formulas. The server reads the formulas from
--      here when it applies them to a newly processed activity file.
--   2. mytempo_activity_metrics stores the outcome of each formula run per
--      account, source, and metric. A newer formula (different
--      metric_updated_at) replaces the stored outcome on the next run.
--
-- Row Level Security is enabled on mytempo_activity_metrics with no public
-- policies. Only the server's service role key (SUPABASE_SERVICE_ROLE_KEY)
-- can read or write these rows; the browser talks only to same-origin
-- /api/activities/metrics routes.

alter table public.mytempo_account_data
  add column if not exists custom_metrics jsonb;

create table if not exists public.mytempo_activity_metrics (
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  source_kind text not null check (source_kind in ('activity', 'file')),
  source_id text not null check (char_length(source_id) between 1 and 80),
  metric_id text not null check (char_length(metric_id) between 1 and 80),
  metric_updated_at text not null check (char_length(metric_updated_at) between 1 and 40),
  result jsonb not null,
  computed_at timestamptz not null default now(),
  primary key (account_id, source_kind, source_id, metric_id)
);

create index if not exists mytempo_activity_metrics_source_idx
  on public.mytempo_activity_metrics (account_id, source_kind, source_id);

alter table public.mytempo_activity_metrics enable row level security;

revoke all on public.mytempo_activity_metrics from anon, authenticated;
