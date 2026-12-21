-- Mytempo Group chat storage.
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
-- Training data never goes here: only group names, member athlete IDs and
-- display names, and the messages typed in Mytempo Group chats.
--
-- Row Level Security is enabled with no public policies. Only the server's
-- service role key (SUPABASE_SERVICE_ROLE_KEY) can read or write these tables.

create extension if not exists pgcrypto;

create table if not exists public.mytempo_chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  created_by text not null check (char_length(created_by) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.mytempo_chat_members (
  group_id uuid not null references public.mytempo_chat_groups(id) on delete cascade,
  athlete_id text not null check (char_length(athlete_id) between 1 and 40),
  athlete_name text not null check (char_length(athlete_name) between 1 and 80),
  joined_at timestamptz not null default now(),
  primary key (group_id, athlete_id)
);

create table if not exists public.mytempo_chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.mytempo_chat_groups(id) on delete cascade,
  sender_id text not null check (char_length(sender_id) between 1 and 40),
  sender_name text not null check (char_length(sender_name) between 1 and 80),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists mytempo_chat_members_athlete_idx
  on public.mytempo_chat_members (athlete_id);

create index if not exists mytempo_chat_messages_group_created_idx
  on public.mytempo_chat_messages (group_id, created_at desc);

alter table public.mytempo_chat_groups enable row level security;
alter table public.mytempo_chat_members enable row level security;
alter table public.mytempo_chat_messages enable row level security;
