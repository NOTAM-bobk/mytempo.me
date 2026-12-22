-- Better Auth tables for zone2.fyi email/password and Google (Gmail) sign-in.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261222000000_zone2_accounts.sql. Safe to run again: existing rows are kept.
--
-- Better Auth keeps users, sessions, linked sign-in methods (password hash or
-- Google account), and short-lived verification records here. App data still
-- lives in mytempo_accounts, mytempo_account_data, and mytempo_account_events.
-- Existing email/password accounts are copied over with their scrypt hashes,
-- so the same email and password keep working after the switch.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write these tables.

create extension if not exists pgcrypto;

create table if not exists public.mytempo_auth_users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  email text not null unique
    check (char_length(email) between 3 and 254 and email = lower(email)),
  "emailVerified" boolean not null default false,
  image text,
  "publicId" text unique check ("publicId" ~ '^Z2-[A-Z2-9]{8}$'),
  "displayName" text not null default '' check (char_length("displayName") <= 60),
  "namePublic" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists mytempo_auth_users_public_name_idx
  on public.mytempo_auth_users (lower("displayName"))
  where "namePublic" = true;

create table if not exists public.mytempo_auth_sessions (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references public.mytempo_auth_users(id) on delete cascade
);

create index if not exists mytempo_auth_sessions_user_idx
  on public.mytempo_auth_sessions ("userId");

create table if not exists public.mytempo_auth_accounts (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references public.mytempo_auth_users(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists mytempo_auth_accounts_user_idx
  on public.mytempo_auth_accounts ("userId");

create unique index if not exists mytempo_auth_accounts_provider_idx
  on public.mytempo_auth_accounts ("providerId", "accountId");

create table if not exists public.mytempo_auth_verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists mytempo_auth_verifications_identifier_idx
  on public.mytempo_auth_verifications (identifier);

-- Copy existing zone2 accounts into Better Auth. The IDs stay the same so
-- synced data, added events, and group chats stay attached.
insert into public.mytempo_auth_users (
  id,
  name,
  email,
  "emailVerified",
  image,
  "publicId",
  "displayName",
  "namePublic",
  "createdAt",
  "updatedAt"
)
select
  a.id,
  coalesce(nullif(btrim(a.display_name), ''), 'Zone2 athlete'),
  lower(a.email),
  false,
  null,
  a.public_id,
  a.display_name,
  a.name_is_public,
  coalesce(a.created_at, now()),
  coalesce(a.updated_at, now())
from public.mytempo_accounts a
where a.public_id ~ '^Z2-[A-Z2-9]{8}$'
  and not exists (
    select 1
    from public.mytempo_auth_users u
    where u.id = a.id or u.email = lower(a.email)
  )
on conflict do nothing;

insert into public.mytempo_auth_accounts (
  id,
  "accountId",
  "providerId",
  "userId",
  password,
  "createdAt",
  "updatedAt"
)
select
  gen_random_uuid(),
  u.id::text,
  'credential',
  u.id,
  a.password_hash,
  coalesce(a.created_at, now()),
  coalesce(a.updated_at, now())
from public.mytempo_accounts a
join public.mytempo_auth_users u on u.id = a.id
where a.password_hash like 'scrypt$%'
  and not exists (
    select 1
    from public.mytempo_auth_accounts x
    where x."userId" = u.id and x."providerId" = 'credential'
  )
on conflict do nothing;

alter table public.mytempo_auth_users enable row level security;
alter table public.mytempo_auth_sessions enable row level security;
alter table public.mytempo_auth_accounts enable row level security;
alter table public.mytempo_auth_verifications enable row level security;

revoke all on public.mytempo_auth_users from anon, authenticated;
revoke all on public.mytempo_auth_sessions from anon, authenticated;
revoke all on public.mytempo_auth_accounts from anon, authenticated;
revoke all on public.mytempo_auth_verifications from anon, authenticated;
