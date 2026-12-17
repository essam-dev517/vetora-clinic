-- Vetora: rollback of 04-backup-table.sql  (remove the table and its policy)
--
-- Run 04-backup-migrate-rollback.sql FIRST if the migration ran: after the migration the bodies
-- live only in this table, and dropping it destroys them. The order is:
--   1. 04-backup-migrate-rollback.sql   (bodies back into the payload)
--   2. this file                        (drop the table)
--
-- Dropping the table is not the same as reverting the data: once step 1 has run the payload is
-- exactly as it was before the migration, so nothing is lost, but the next backup the app takes
-- goes back to being a body inside the payload.

drop policy if exists vetora_backup_delete on public.vetora_backup;
drop policy if exists vetora_backup_all on public.vetora_backup;
drop table if exists public.vetora_backup;

-- Check: both must return nothing
--   select * from pg_policies where tablename='vetora_backup';
--   select * from pg_class where relname='vetora_backup';
