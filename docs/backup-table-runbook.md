# Runbook: the backups move to their own table

Status: the code and the SQL are written and tested on the local mock. Nothing is applied to any
project. This is the order for the morning, with the rollback named at each step that has one.

## What is already in place

- `sql/04-backup-table.sql` — the table `vetora_backup` and a first policy (member of the clinic).
  Superseded by 05: a membership policy let an employee read every backup of the clinic, measured.
- `sql/05-backup-owner-policy.sql` — the policy that holds: role = owner on that clinic, nothing for
  anyone else. Applied and measured.
- `sql/06-backup-payload-guard.sql` — a trigger on `vetora_state` that moves any body still inside
  `payload.backups` into the table and leaves the index, so an old client left open cannot put a
  legacy body back. Applied and measured.
- `sql/04-backup-migrate.sql` — one row per existing backup, then the payload keeps the index only.
- `sql/04-backup-migrate-rollback.sql` — the bodies back into the payload. Runs FIRST if reverting.
- `sql/04-backup-table-rollback.sql` — drops the policy and the table. Runs SECOND.
- `offline.js` + `ui/restore.js` — the app writes bodies to the table, reads them back for a
  restore, and keeps `{id, day, at, reason, bytes}` in the payload. No table yet = old behaviour.
- `sw.js` — cache v91.

## One thing to know before starting

The trial workspaces (`vtr-qa-rls-a`, `vtr-qa-rls-b`) live in the **same Supabase project** as his
clinic. So `04-backup-table.sql` is one DDL that creates the table for the whole project. What stays
trial-only is the **data**: the rows the trial clinics write, and every proof below. His clinic gets
an empty table, and his `vetora_state` row is not touched by the DDL at all. Nothing reads or writes
his clinic's backups until `04-backup-migrate.sql` runs for his workspace, which waits for tomorrow
and for him.

## The order

1. **The table** — run `sql/04-backup-table.sql` in the SQL editor. Read back:
   `select relrowsecurity from pg_class where relname='vetora_backup'` → true, and one policy
   `vetora_backup_all` on all commands.
2. **The app on the trial workspaces** — deploy the branch (or point a trial device at it) and run
   the six proofs below against `vtr-qa-rls-a` / `vtr-qa-rls-b`. Any failure here stops the line;
   `04-backup-table-rollback.sql` reverts step 1 and nothing of his has been touched.
3. **Deploy to the clinic's app** — `main` gets the branch, cache v91, smoke check. This must come
   BEFORE the migration: an old device still writes bodies into the payload, and a device on the old
   build would re-inflate the row the migration just cleaned.
4. **The migration, one workspace, never unscoped.** In this order, on one tab:
   1. `set vetora.migrate_ws = 'vtr-wtaygzclwlmguurxlnl1ho';` — without it the script moves every
      workspace that carries bodies, which is what happened at 06:37 on 18 Dec and had to be undone.
   2. Preview the one row and write the numbers down: `workspace_id`, `branch_id`, entry count,
      entries carrying a body, `updated_at`, and the md5 of every body. Measured before the first
      attempt: 5 entries, 5 with body, updated_at 2026-12-17 22:00:50.147+00, bodies 8480 / 17082 /
      34288 / 68773 / 348866 characters.
   3. Fingerprint every OTHER row so "nothing else changed" is provable, not claimed:
      count of rows excluding his, plus
      `md5(string_agg(workspace_id|branch_id|entries|with_body|updated_at, ';' order by ...))`.
      Measured: 27 rows, `e8c4fe97a45d29818cd47b6c372faeac`. It must read the same after the run.
   4. Run `sql/04-backup-migrate.sql` and read the two notices: rows inserted, payloads rewritten.
      A workspace listed as still carrying bodies means a body could not be written as a row and
      nothing was removed: stop there.
   5. Compare every body's md5 to the preview, and the fingerprint of the other rows to the one
      above. Both must match.
   Rollback: `04-backup-migrate-rollback.sql`, then `04-backup-table-rollback.sql`, in that order.
   The trigger stays OFF until the new build is deployed and verified; with the payload carrying
   bodies again an old client is exactly where it was before any of this.
5. **The four proofs on his account** — read, a sale that reaches the cloud, one snapshot taken, and
   a restore of the newest backup. If any fails: run the two rollback files in order and say so.

## The six proofs, and what to capture

| # | What | The number to capture |
|---|------|------------------------|
| 1 | A new daily snapshot happens once per day | one row for today in `vetora_backup`; a second load adds none |
| 2 | A pre-wipe copy is taken | the row with `reason = 'نسخة قبل مسح البيانات التجريبية'`, read back before the wipe clears |
| 3 | A pre-restore copy is taken | a device snapshot with `reason = 'قبل استعادة نسخة'` after the restore |
| 4 | Restore from a local backup | invoice count after = count before |
| 5 | Restore from a cloud backup | clear the device copies, keep the index, restore: body fetched from the table, invoice count back to the pre-wipe number |
| 6 | Local storage far below the cap at 2000 invoices | `localStorage` chars / 5.24M as a percentage, and the size of the backups array in it |

Mock numbers already measured, for comparison: 40% of the cap with 2087 invoices (vs 91% on the live
build), backups array 118 characters, one body of 1,560,175 characters in the table.

## What is not proven yet

- The table on a real Supabase project: every number above comes from the local mock.
- A multi-megabyte `POST` to the real endpoint. On the mock it failed once with `Failed to fetch`
  and passed on the retry; the retry is in the code and the fallback (body back in the payload)
  stays, so a failed upload cannot lose a snapshot, but the index-only property is not proven at
  size on real infrastructure.
- A device on the old build writing to the payload after the migration. The migration is ordered
  after the deploy for that reason; it is not enforced anywhere.
