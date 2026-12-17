# Design: the daily backups move out of the payload (option b)

Status: design only. Nothing here has been applied to any project. A schema change on the clinic's
database is the owner's decision.

## Why

Today every daily backup is a full copy of the clinic's state, stored as one entry in the
`backups` array, and that array lives in three places at once: the app's payload, the
`vetora_state` row, and `localStorage`. Measured on 17 Dec 2026 with 2000 invoices:

- the payload for that size is ~778k characters of JSON per copy;
- five copies (the app keeps five) is ~3.9M characters on top of the data;
- `localStorage` holds ~5.24M characters in total, and the data alone is already 30-60% of it.

Capping the array locally was tried and reverted the same night: the array that is trimmed is the
same array that is pushed, so the trim travels to the cloud. Measured: local went from 5 copies to
1 (good) and the cloud row lost `bk-2026-12-16` (not acceptable). The local copy and the copy that
travels cannot be the same array.

## What it looks like

A table of its own, one row per backup:

```sql
create table public.vetora_backup (
  clinic_id  text not null references public.clinics(id) on delete cascade,
  id         text not null,                 -- 'bk-2026-12-17'
  day        text not null,                 -- '2026-12-17'
  at         timestamptz not null,
  reason     text,
  bytes      bigint,                        -- for the list screen, so it need not read the body
  payload    jsonb not null,
  primary key (clinic_id, id)
);

alter table public.vetora_backup enable row level security;

-- same shape as vetora_state: a member of the clinic, and the same branch rule
create policy vetora_backup_all on public.vetora_backup
  for all to authenticated
  using (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id
      and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.clinic_members m
    where m.clinic_id = vetora_backup.clinic_id
      and m.user_id = auth.uid()
  ));
```

The `payload` column of `vetora_state` then carries only the index: `[{id, day, at, reason, bytes}]`.
No body, so no growth.

## What changes in the app

- **Writing a backup** (daily, pre-wipe, pre-restore): one `POST` per backup to `vetora_backup`,
  then the index entry into the payload. The write is idempotent on `(clinic_id, id)`, so a retry
  cannot duplicate it.
- **Reading the list** (the backup screen, the restore picker): the index comes from the payload,
  the body is fetched per backup only when it is restored or previewed.
- **Wipe**: today it takes a copy, writes it locally and in the row, then verifies it exists before
  it clears anything. With the new table the order is: `POST` the backup row, read it back to prove
  it is there, then clear. The verify is a `GET` on the new table instead of a scan of the payload.
  If the `POST` fails, the wipe stops exactly as it does today.
- **Restore**: pick a backup id from the index, `GET` its row, restore from the body. A restore
  from a file on disk is unchanged.
- **Offline**: the same queue as today. A backup taken with no connection is held in
  `IndexedDB` (where the snapshots already live) and pushed when the connection returns; until
  then the wipe refuses to clear, because it cannot verify the copy exists.

## Migration of the copies that exist today

1. Read the payload of every workspace that has a non-empty `backups` array (one query, admin side).
2. Insert one `vetora_backup` row per entry, body and all.
3. Read the rows back and compare counts and ids per clinic.
4. Only then rewrite the payload's `backups` to the index form, one workspace at a time.
5. Keep the old array in the audit log entry for the migration so nothing is lost if a step is
   questioned later.

For the clinic in use today that is four entries. The migration is a few seconds and does not touch
sales, stock or the shift.

## What it costs

- One SQL file (table + policy), applied by the owner in the SQL editor: the same shape as
  `sql/03-branch-role-policy.sql`.
- One sync path in `offline.js` for the new table (write, read index, fetch one body), plus the
  three call sites in `ui/restore.js` (daily, pre-wipe, pre-restore) and the restore picker.
- One migration script, run once, admin side, after the table exists.

## What must be proven before it is called done

- At 2000 invoices: `localStorage` under half the cap with no backup bodies in it at all.
- The daily copy still happens once a day; a second load on the same day adds nothing.
- The pre-wipe copy is written, read back, and only then the wipe proceeds; a forced failure on the
  backup row stops the wipe with no data removed.
- A restore from a cloud backup still produces the same state as the file it was taken from.
- A device with no connection still takes the copy and still refuses to wipe until it is verified.
