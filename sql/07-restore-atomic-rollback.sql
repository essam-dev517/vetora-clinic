-- Rollback for 07-restore-atomic.sql.
--
-- Dropping the function changes no data: the rows keep whatever they hold, the version column and
-- its trigger are untouched, and the branch policies are untouched. After the drop the app's
-- restore answers "the database needs the update" instead of writing anything, so the older build
-- (which does not call the function) is the one to deploy back.

drop function if exists public.vetora_restore(text, jsonb, bigint, jsonb, bigint);
