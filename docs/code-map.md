# Vetora code map

Kept so the shape does not have to be re-derived. Update it when the shape changes.

## What runs where

- `index.html` (1.3 MB) is the whole app: React bundle plus the app's own logic, inlined and minified, with the Arabic UI strings as plain text. Edit it by exact-string replacement and assert the string appears once.
- `ui/` holds the app's own script blocks, moved out of `index.html` one slice at a time with the text unchanged. `index.html` loads each with a plain `<script src>`, so order and globals are the same as when the block was inline. A new file must be added to `SHELL` in `sw.js`. Moved so far: `ui/audit-export.js` (the audit-log CSV export).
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

## Screens, entry points and gates (read from the code, 10 Dec)

- Shell: nav list `Fp` (~650k) renders `vb` dashboard, `bb` cashier, `wb` sales and reports, `Nb` inventory, `jb` payables, `_b` clinic, `kb` grooming, `Sb` staff, `Tb` expenses, `Rb` audit. Settings is `Eb`, opened from the sync badge in the sidebar, not from the nav.
- Every money gate goes through one function, `Xr` (~641k): sales screen, settings, shift open and close, inventory edits, expense and staff deletion. It verifies `vetora_admin_pin_v6` through `window.VetoraPin` (PBKDF2, device-local, no recovery path). An employee device skips the PIN for shift open and close only.
- Two device-level guards are injected scripts, not React: a read-only switch (`vetora_readonly_v5`) and the employee guard, both of which block clicks and submits whose button text matches a word list (تعديل, حذف, مرتجع, سداد...). The employee guard also hides the payables screen and shows a «جهاز موظف» chip.
- Restore lives in its own injected script (`window.__vetoraRestore`): validate file, summary, PIN, safety snapshot, explicit confirm, then `replaceAll`. Snapshots: 30 on the device (`vetora_snapshots_v1`), one per day on first shift open, plus 8 cloud copies inside the row (`vetora_backups_v1`). The wipe (`window.__vetoraWipe`) takes both copies, verifies them, then replaces everything with an empty set.
- Login gate: workspace code first (stored, unvalidated locally), then Supabase email and password. There are no per-person accounts; the only role is the device role, owner or employee.
- Invoice numbers come from `window.VetoraInvoice`: a per-device four-character code plus a counter (`VET-XXXX-0001`), checked against the sales already on the device.
- The receipt is a React modal (`vetora-printable-receipt`) with the clinic header, phones, items, paid and remaining, printed through `window.print()`. There is no PDF, no WhatsApp send and no thermal printer support.
- A visit carries the clinical record: type, diagnosis, treatment, notes, weight, temperature, doctor, x-rays, sonar, labs, vaccines with cost and stock deduction, paid and remaining, next vaccine date. A PIN-gated «تعديل الزيارة» dialog (in the restore script, `window.__vetoraEditVisit`) edits only the clinical fields, never prices or items, and writes the change to the audit log. There are no attachments in the UI and no prescriptions.
- Dose and vaccine reminders: `window.__vtDue` (own script block at the end of `index.html`) reads `vetora_clients_v5` and builds one item per pet per reminder. A vaccine is due at the latest `nextVaccineDate` among that pet's visits; a dose is due at `startDate + days - 1` from `pet.dosePlan`. It paints into `#vt-due-mount`, an empty div at the top of the animals card, with filters الكل/متأخر/النهارده/خلال أسبوع/خلال شهر; the animal card shows the next vaccine date. `pet.dosePlan` entries are written by the PIN-gated «تعديل الزيارة» dialog (دواء، كل كام ساعة، عدد الأيام) and logged to the audit trail as «تعديل زيارة وخطة جرعات».
- Storage is guarded: every local write is wrapped, and a write that fails (storage full or blocked) records a «فشل حفظ محلي» audit entry and fires an event instead of failing silently. The audit log is capped at 2,000 entries with an on-device archive for the overflow.
- The drawer and every dashboard figure use one period rule: if a shift is open, records from `openedAtMs` onwards; otherwise records whose `date` equals today. Nothing auto-closes a shift.

## Known weak points

- Nothing auto-closes a shift, and the drawer sums from the shift's opening, not from midnight, so cash and sales bleed across days.
- A closed shift can come back: `keepOpenShift` reopens a closed local copy when the open remote copy has no matching history record, and `foldShared` prefers an open shared shift over a closed local one.
- The sidebar chip shows today's date beside «الوردية مفتوحة» even when the open shift is from an earlier day.
- The open-shift routine has no guard for an existing open shift; it overwrites the date and opening cash and archives nothing.
- The admin PIN has no recovery, lives only on the device, and a fresh device with the login can set its own, so it is a convenience lock, not protection.
- No staff accounts or per-person permissions; one shared login and one shared PIN for the whole clinic.
- Employee and read-only guards match button text, so a relabelled control or the PIN gets through.
- No period lock: every report is recomputed from live rows, so a refund or edit rewrites a closed month.
- No per-doctor revenue report, and no print or export of any report.
- Restore needs the internet and the PIN, which is exactly what is missing in the moment it is needed.
- The audit log is display-only: no export, no tamper evidence, and a restore replaces it with the file's log.
- `foldShared` still has the documented quantity gap: an employee change to a field with no timestamp can be held back by the owner's older copy.
