-- Vetora: the backups are the owner's data, not the clinic's
--
-- Measured on the trial clinic before this file: an employee device read every backup row of the
-- clinic (200 with 5 rows), inserted its own (201), changed one (200, the change stuck) and deleted
-- one (204, gone). A backup is a full copy of the clinic, including the owner-only sections
-- (expenses, payables, the ledger, the audit log) that the branch rule on vetora_state now denies to
-- an employee. A membership-wide policy here hands all of that back through the backups.
--
-- So: an owner of that clinic, and nobody else. No separate delete policy is added; delete comes
-- with `for all` for the owner, and the retention rule (keep the newest five) is the only thing that
-- needs it. An employee device never takes a backup: the app keeps the backups in OWNER_KEYS.

drop policy if exists vetora_backup_all on public.vetora_backup;
drop policy if exists vetora_backup_owner on public.vetora_backup;

create policy vetora_backup_owner on public.vetora_backup
  for all to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  ))
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  ));

-- Check it landed: exactly one policy, for ALL, with both using and check set
--   select policyname, cmd, qual is not null as has_using, with_check is not null as has_check
--   from pg_policies where tablename='vetora_backup';
