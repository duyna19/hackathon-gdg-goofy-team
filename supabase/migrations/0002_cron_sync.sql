-- UniFlow background sync schedule (Ticket #15, ADR-0001)
-- Calls POST https://<YOUR_VERCEL_DOMAIN>/api/cron/sync every 30 seconds using Supabase pg_cron + pg_net.
--
-- Setup instructions (run in Supabase SQL Editor after deploying to Vercel):
--   1. Replace <YOUR_VERCEL_DOMAIN> with your deployed Vercel domain (e.g. uniflow.vercel.app).
--   2. Replace <YOUR_CRON_SECRET> with the exact CRON_SECRET set in Vercel environment variables.
--      Never commit real secret values into this migration file.
--   3. Alternatively, store the URL & secret in Supabase Vault and read them via vault.decrypted_secrets.
--
-- Fallback per ADR-0001 (docs/adr/0001-dong-bo-nen-bang-supabase-cron.md):
--   If Supabase pg_cron / pg_net is unavailable or hits free-tier issues, configure cron-job.org (free)
--   to send an HTTP POST every 1 minute to:
--     URL:     https://<YOUR_VERCEL_DOMAIN>/api/cron/sync
--     Headers: Content-Type: application/json
--              Authorization: Bearer <YOUR_CRON_SECRET>
--     Body:    {}

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Update schema metadata marker
insert into app_meta (key, value)
values ('schema_version', '0002')
on conflict (key) do update
set value = excluded.value,
    updated_at = now();

-- Re-create the 30-second cron job idempotently
do $$
declare
  v_job_id bigint;
begin
  select jobid
  into v_job_id
  from cron.job
  where jobname = 'uniflow-sync-30s';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end;
$$;

select cron.schedule(
  'uniflow-sync-30s',
  '30 seconds',
  $$
  select net.http_post(
    url := 'https://<YOUR_VERCEL_DOMAIN>/api/cron/sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <YOUR_CRON_SECRET>'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  ) as request_id;
  $$
);
