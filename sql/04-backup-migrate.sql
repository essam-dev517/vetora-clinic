-- Vetora: move the backup bodies out of the payload into vetora_backup
--
-- Run 04-backup-table.sql first, and only after the app writes new backups into the table: if this
-- runs while the app still appends to payload.backups, the next daily copy re-inflates the payload
-- and the two sides drift apart.
--
-- What it does, in order, for every workspace that still carries bodies in payload.backups:
--   1. one row per backup into vetora_backup (idempotent: on conflict do nothing)
--   2. rewrites payload.backups to the index only (id, day, at, reason, bytes)
--   3. and it only does step 2 for a workspace whose every body is already a row: if a single
--      insert was refused, that workspace keeps its bodies and is reported, never half-moved.
--
-- Run it once. Read the two notices at the end: they are the proof of what it did.
--
-- IT IS NOT FILTERED BY DEFAULT: it moves every workspace that still carries bodies, which is the
-- whole point on a single-clinic project and the wrong thing on a project that also holds test
-- clinics. Set the workspace on the same tab, before running it:
--     set vetora.migrate_ws = 'vtr-wtaygzclwlmguurxlnl1ho';
-- With that set, only that workspace is touched. Without it, every one is.

do $$
declare
  inserted int;
  shrunk   int;
  skipped  text;
begin
  insert into public.vetora_backup (clinic_id, id, day, at, reason, bytes, payload)
  select s.workspace_id,
         b->>'id',
         coalesce(b->>'day', left(b->>'at', 10), to_char(now(), 'YYYY-MM-DD')),
         coalesce(nullif(b->>'at','')::timestamptz, now()),
         b->>'reason',
         length((b->'payload')::text),
         coalesce(b->'payload', '{}'::jsonb)
  from public.vetora_state s,
       jsonb_array_elements(coalesce(s.payload->'backups', '[]'::jsonb)) b
  where s.branch_id = 'main'
    and b ? 'id'
    and b ? 'payload'
    and (current_setting('vetora.migrate_ws', true) is null
         or s.workspace_id = current_setting('vetora.migrate_ws', true))
  on conflict (clinic_id, id) do nothing;
  get diagnostics inserted = row_count;

  update public.vetora_state s
  set payload = jsonb_set(s.payload, '{backups}', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', b->>'id',
             'day', coalesce(b->>'day', left(b->>'at', 10)),
             'at', b->>'at',
             'reason', b->>'reason',
             'bytes', length((b->'payload')::text)
           ) order by coalesce(b->>'at','') desc), '[]'::jsonb)
    from jsonb_array_elements(coalesce(s.payload->'backups', '[]'::jsonb)) b
  ))
  where s.branch_id = 'main'
    and jsonb_array_length(coalesce(s.payload->'backups', '[]'::jsonb)) > 0
    /* every body of this workspace must already be a row, or the payload keeps its bodies */
    and (select count(*) from public.vetora_backup vb where vb.clinic_id = s.workspace_id)
        >= jsonb_array_length(s.payload->'backups');
    and (current_setting('vetora.migrate_ws', true) is null
         or s.workspace_id = current_setting('vetora.migrate_ws', true))
  get diagnostics shrunk = row_count;

  select string_agg(s.workspace_id, ', ') into skipped
  from public.vetora_state s
  where s.branch_id = 'main'
    and jsonb_array_length(coalesce(s.payload->'backups', '[]'::jsonb)) > 0
    and (current_setting('vetora.migrate_ws', true) is null
         or s.workspace_id = current_setting('vetora.migrate_ws', true))
    and exists (
      select 1 from jsonb_array_elements(s.payload->'backups') b
      where b ? 'payload' and not exists (
        select 1 from public.vetora_backup vb
        where vb.clinic_id = s.workspace_id and vb.id = b->>'id'
      )
    );

  raise notice 'backup rows inserted: %', inserted;
  raise notice 'payloads rewritten to the index: %', shrunk;
  if skipped is not null then
    raise notice 'STILL CARRYING BODIES (not moved, investigate): %', skipped;
  end if;
end $$;

-- Check it landed, for every workspace:
--   select s.workspace_id,
--          jsonb_array_length(coalesce(s.payload->'backups','[]'::jsonb)) as index_entries,
--          (select count(*) from public.vetora_backup vb where vb.clinic_id = s.workspace_id) as rows
--   from public.vetora_state s where s.branch_id='main' order by 1;
-- Expect index_entries = rows, and no entry carrying a 'payload' key:
--   select count(*) from public.vetora_state s, jsonb_array_elements(coalesce(s.payload->'backups','[]'::jsonb)) b
--   where s.branch_id='main' and b ? 'payload';   -- must be 0
