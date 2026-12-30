-- Security audit 2026-11-06, finding 4 (low):
-- The daily alerts job kept its x-cron-secret in plain text inside cron.job. The job now
-- reads it from Vault at run time (secret name: cmdb_alerts_cron_secret), as the
-- outlook-sync job already does with its keys.
--
-- Before applying this file, rotate the secret (never commit it):
--   1. Generate a new random value.
--   2. Store it in Vault:  select vault.create_secret('<value>', 'cmdb_alerts_cron_secret', 'x-cron-secret for send-expiration-alerts');
--   3. Set the same value on the function:  supabase secrets set CRON_SECRET=<value>
-- This file refuses to run until step 2 is done, so the job is never left without a secret.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cmdb_alerts_cron_secret') THEN
    RAISE EXCEPTION 'Create the Vault secret cmdb_alerts_cron_secret first (see the header of this file).';
  END IF;
END;
$$;

SELECT cron.schedule(
  'cmdb-expiration-alerts',
  '0 9 * * *',
  $job$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/send-expiration-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cmdb_alerts_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 1000
  );
  $job$
);
