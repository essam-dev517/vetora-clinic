-- Vetora: rollback of 04-backup-migrate.sql  (bodies back into the payload)
--
-- Run this BEFORE 04-backup-table-rollback.sql. Order matters: the bodies live only in
-- vetora_backup after the migration, so dropping the table first would lose them.
--
-- It rebuilds payload.backups exactly as the app expects it: the full entry with its body, newest
-- first. After it runs, the payload carries the bodies again and the app's old code path works as
-- it did before the migration.

do $$
declare rebuilt int;
begin
  update public.vetora_state s
  set payload = jsonb_set(s.payload, '{backups}', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', vb.id,
             'at', to_char(vb.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
             'day', vb.day,
             'reason', vb.reason,
             'payload', vb.payload
           ) order by vb.at desc), '[]'::jsonb)
    from public.vetora_backup vb
    where vb.clinic_id = s.workspace_id
  ))
  where s.branch_id = 'main';
  get diagnostics rebuilt = row_count;
  raise notice 'payloads rebuilt with their bodies: %', rebuilt;
end $$;

-- Check: every backup row must appear in its payload again
--   select count(*) from public.vetora_backup vb
--   where not exists (
--     select 1 from public.vetora_state s, jsonb_array_elements(coalesce(s.payload->'backups','[]'::jsonb)) b
--     where s.workspace_id = vb.clinic_id and s.branch_id='main' and b->>'id' = vb.id
--   );   -- must be 0
