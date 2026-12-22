-- Profile icon saved to a zone2 account.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261222000000_zone2_accounts.sql. Safe to run again: existing data is kept.
--
-- Stores one resized profile icon per account as an image data URL (PNG,
-- JPEG, or WebP, at most 700,000 characters). Signed-in devices load it from
-- the account, so the icon follows the athlete across browsers. Removing the
-- icon in Settings clears the column, and deleting the account row removes it.
--
-- Row Level Security is already enabled on mytempo_account_data with no public
-- policies. Only the server's service role key can read or write the column.

alter table public.mytempo_account_data
  add column if not exists avatar text
  check (
    avatar is null
    or (
      char_length(avatar) <= 700000
      and avatar like 'data:image/%'
    )
  );
