-- zone2.fyi accounts, synced app data, and added calendar events.
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
--
-- Passwords are stored only as scrypt hashes. Emails are lowercased and never
-- shown in Messages; people find each other by public ID, or by display name
-- only when name_is_public is true.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write these tables.

create extension if not exists pgcrypto;

create table if not exists public.mytempo_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique
    check (char_length(email) between 3 and 254 and email = lower(email)),
  password_hash text not null check (char_length(password_hash) between 20 and 400),
  public_id text not null unique check (public_id ~ '^Z2-[A-Z0-9]{8}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  name_is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mytempo_accounts_public_name_idx
  on public.mytempo_accounts (lower(display_name))
  where name_is_public = true;

create table if not exists public.mytempo_account_data (
  account_id uuid primary key references public.mytempo_accounts(id) on delete cascade,
  settings jsonb,
  progress jsonb,
  brain jsonb,
  automation jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.mytempo_account_events (
  account_id uuid not null references public.mytempo_accounts(id) on delete cascade,
  event_id text not null check (char_length(event_id) between 1 and 80),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (account_id, event_id)
);

create index if not exists mytempo_account_events_account_updated_idx
  on public.mytempo_account_events (account_id, updated_at desc);

alter table public.mytempo_accounts enable row level security;
alter table public.mytempo_account_data enable row level security;
alter table public.mytempo_account_events enable row level security;

revoke all on public.mytempo_accounts from anon, authenticated;
revoke all on public.mytempo_account_data from anon, authenticated;
revoke all on public.mytempo_account_events from anon, authenticated;
