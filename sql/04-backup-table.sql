-- Vetora: the daily backups get their own table (design: docs/backup-table-design.md)
--
-- Why: a backup is a full copy of the clinic's state, and today it sits inside the payload that is
-- stored in localStorage, pushed as part of the whole row, and merged like shop data. Measured at
-- 2000 invoices: ~778k characters per copy, five copies kept, on top of data that is already 30-60%
-- of the ~5.24M character localStorage limit. Capping the array was tried and reverted: the array
-- that is trimmed is the array that is pushed, so a trim travels to the cloud and a backup was lost.
--
-- This file creates the table and its policy. It changes nothing that already exists: no row of
-- vetora_state is touched here. Run 04-backup-migrate.sql after it, and only once the app writes
-- new backups into this table (otherwise the next daily copy lands back in the payload).
--
-- The policy is the same shape as vetora_state: a member of the clinic. There is no branch here:
-- every backup belongs to the clinic, and the employee branch rule does not apply to it.

create table if not exists public.vetora_backup (
  clinic_id text not null references public.clinics(id) on delete cascade,
  id        text not null,                 -- 'bk-2026-12-17'
  day       text not null,                 -- '2026-12-17'
  at        timestamptz not null,
  reason    text,
  bytes     bigint,
  payload   jsonb not null,
  primary key (clinic_id, id)
);

alter table public.vetora_backup enable row level security;

drop policy if exists vetora_backup_all on public.vetora_backup;
create policy vetora_backup_all on public.vetora_backup
  for all to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id and m.user_id = auth.uid()
  ));

alter policy vetora_backup_all on public.vetora_backup
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id and m.user_id = auth.uid()
  ));

-- deletes: the wipe removes the clinic's data, not its backups, so no delete policy is added.
-- A backup is removed only by the retention rule (keep the newest five), which is a delete by the
-- clinic's own account. If that is wanted, add:
--   create policy vetora_backup_delete on public.vetora_backup for delete to authenticated
--     using (exists (select 1 from public.clinic_members m
--                    where m.clinic_id = vetora_backup.clinic_id and m.user_id = auth.uid()));
-- It is left out on purpose: a backup that any member can delete is not a backup.

-- Check it landed:
--   select relrowsecurity from pg_class where relname='vetora_backup';
--   select policyname, cmd from pg_policies where tablename='vetora_backup';
