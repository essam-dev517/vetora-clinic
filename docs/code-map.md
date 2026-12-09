# Vetora code map

Kept so the shape does not have to be re-derived. Update it when the shape changes.

## What runs where

- `index.html` (1.3 MB) is the whole app: React bundle plus the app's own logic, inlined and minified, with the Arabic UI strings as plain text. Edit it by exact-string replacement and assert the string appears once.
- `offline.js` (69 KB) is the sync layer, plain readable JavaScript, loaded before the bundle. It wraps `fetch`, merges before pushing, and owns the cloud row, the device list, the watcher and the restore helpers.
- `sw.js` caches the shell. Its `CACHE` name (`vetora-shell-vNN`) must be bumped on every deploy or phones keep the old files.
- Hosting is GitHub Pages on `essam-dev517/vetora-clinic`, branch `main`. There is no server of ours; the only backend is Supabase (`hhklidqfgvkgbnvjojem`), reached with the publishable key from the browser.

## Data

One Supabase table, `vetora_state`, one row per workspace branch, `payload` as JSONB plus a `version` for the write-if-unchanged check.

- `branch_id='main'`: the owner's row. Money fields, settings, devices, audit; stock quantity deliberately absent.
- `branch_id='shared'`: the employee's slice (`clients`, `inventory`, `grooming`, `sales`, `shift`, `clinicProfile`) plus a `roles` map.

On the device everything lives in localStorage, keyed `vetora_*_vN`:

- Money and day: `vetora_sales_v5`, `vetora_shift_v5`, `vetora_movements_v1`, `vetora_expenses_v5`, `vetora_payables_v5`, `vetora_instapay_purchases_v5`, `vetora_waste_log_v5`, `vetora_invoice_ident_v1`.
- Stock and clinic: `vetora_inventory_v5`, `vetora_clients_v5`, `vetora_grooming_v5`, `vetora_clinic_profile_v5`, `vetora_staff_v5`.
- Security and records: `vetora_admin_pin_v6`, `vetora_role_v1`, `vetora_pin_skip_v1`, `vetora_readonly_v5`, `vetora_audit_log_v5`, `vetora_audit_archive_v1`, `vetora_devices_v1`, `vetora_device_added_v1`, `vetora_snapshots_v1`, `vetora_backups_v1`, `vetora_restore_snapshot_v1`, `vetora_last_manual_backup_v1`, `vetora_signout_v1`, `vetora_signout_ack_v1`, `vetora_signed_out_notice_v1`.
- Sync: `vetora_offline_sync_v1` (base, stamps, dirty, cache), `vetora_offline_dev_v1`, `vetora_cloud_cfg_v5`, `vetora_auth_session_v1`, `vetora_workspace_code`.

## Sync layer (offline.js)

- Reads and writes are wrapped: a read merges the cloud row into local state and hands the app the merged copy; a write is queued and merged before pushing, using a stored base so a device that was offline does not overwrite newer data.
- Owner device folds the shared row into its own on push (`foldShared`) and strips stock quantities before writing its row; the employee device only ever touches the shared row.
- `reconcileOrphanSales` folds a sale an old client wrote into the owner row into the shared row.
- `restoreQuantities`, exposed as `?vetoraRestoreQty=1`, writes the shared quantities back into the owner row for a rollback. It does not stick while the split build is live, because the next owner save strips them again.
- `watchRemote` polls the row stamp every 20 seconds, paused while the tab is hidden, one request in flight; a change reloads an idle page or shows a tap-to-refresh bar.
- Device list and sign-out ride in the row so an app save cannot drop them.

## Screens (nav order)

الرئيسية والوردية (day panel, cash drawer, shift open/close, the banner above it) · الكاشير (POS) · المبيعات والتقارير · المخزن والجرد (categories, items, reorder list) · الفلوس اللي علينا (payables) · العيادة والعملاء · الجرومينج والاستقبال · الأطباء والجرومرز · المصاريف والأرباح · سجل الرقابة والأمان.

## Changing and shipping

1. Edit `index.html` by exact string, assert one occurrence, then parse every inline script to catch a broken merge.
2. Bump `CACHE` in `sw.js`.
3. Commit, push to `main` with a token (repo scope, deleted straight after), then compare sha256 of `index.html`, `offline.js`, `sw.js` live against the repo and read the live site as the owner.
4. QA: mock Supabase (`mock.py`, port 8791) plus puppeteer harnesses in `/downloads`; old clients from `/downloads/v47`. Two devices for anything that touches sync.

## Known weak points

See the audit notes; the big ones are the shift never auto-closing, the admin PIN having no recovery, a closed shift being resurrected by a stale device, no staff accounts, and no receipts or period locking.
