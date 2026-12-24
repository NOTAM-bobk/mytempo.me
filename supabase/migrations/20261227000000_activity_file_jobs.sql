-- Background processing status for uploaded activity files.
-- Run this once in the Supabase SQL editor (or with `supabase db push`) after
-- 20261226000000_activity_files.sql. Safe to run again: existing data is kept.
--
-- Uploads now save the original file and a "pending" row first. A background
-- job parses the file, writes the compressed stream blob, and switches the
-- row to "ready" or "failed" with a short reason. Parsed columns stay null
-- until the job finishes, so they are nullable here. Existing rows default to
-- "ready" because they were parsed during upload.

alter table public.mytempo_activity_files
  add column if not exists status text not null default 'ready',
  add column if not exists error_message text,
  add column if not exists processing_started_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.mytempo_activity_files
  drop constraint if exists mytempo_activity_files_status_check;
alter table public.mytempo_activity_files
  add constraint mytempo_activity_files_status_check
  check (status in ('pending', 'processing', 'ready', 'failed'));

alter table public.mytempo_activity_files
  drop constraint if exists mytempo_activity_files_error_message_check;
alter table public.mytempo_activity_files
  add constraint mytempo_activity_files_error_message_check
  check (error_message is null or char_length(error_message) <= 300);

-- Parsed workout fields are filled in by the background job. Nullable checks
-- from the first migration still pass for null values.
alter table public.mytempo_activity_files
  alter column title drop not null,
  alter column sport drop not null,
  alter column file_format drop not null,
  alter column started_at drop not null,
  alter column started_at_local drop not null,
  alter column duration_seconds drop not null,
  alter column moving_time_seconds drop not null,
  alter column sample_count drop not null,
  alter column stream_bytes drop not null;

create index if not exists mytempo_activity_files_jobs_idx
  on public.mytempo_activity_files (status, processing_started_at, created_at)
  where status in ('pending', 'processing');

comment on column public.mytempo_activity_files.status is
  'pending: waiting for a worker; processing: claimed by a worker; ready: stats and charts are available; failed: see error_message.';
