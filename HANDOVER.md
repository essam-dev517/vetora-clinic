# Vetora: handover for an outside reviewer

Written 10 December 2026, from the code that is live at commit `29d73ba`.
`docs/code-map.md` is the deeper internal map; read it after this file.

---

## ملخص بالعربي

فيتورا تطبيق ويب واحد (صفحة واحدة) لإدارة عيادة بيطرية ومحل مستلزمات. الواجهة عربي RTL ومصممة للموبايل. شغال لايف على https://essam-dev517.github.io/vetora-clinic/ والكود على `essam-dev517/vetora-clinic` فرع `main`.

- مفيش build step: `index.html` هو التطبيق كله (React 18.3.1 والمنطق مضمومين جواه)، و`offline.js` هي طبقة المزامنة، و`sw.js` بيحفظ الواجهة تشتغل بدون نت.
- البيانات كلها على Supabase في جدول واحد `vetora_state`، صفّين: `main` لجهاز المالك و`shared` لجهاز الموظف.
- اللي شغال: الوردية والدرج، الكاشير والفواتير والإيصال، المبيعات والتقارير (منها تقرير لكل طبيب وتصدير CSV وطباعة PDF)، المخزن والجرد، الفلوس اللي علينا، العيادة والعملاء والزيارات والتطعيمات والتذكيرات، الجرومينج، الموظفين والحضور، المصاريف والأرباح، سجل الرقابة مع تصدير CSV، النسخ الاحتياطي والاستعادة، وقائمة الأجهزة.
- **مش مبني بقرار من صاحب المشروع، ومش عيب:** حساب المرتبات (الحضور بيتسجل، المرتب لأ)، والمرفقات (أشعة وفواتير موردين) واقفة لحد ما يتقرر موضوع حسابات الموظفين كل واحد لوحده.
- **ناقص ولسه شغل:** شاشة التعارض لما جهازين يعدّلوا نفس الحاجة في نفس الوقت. وكود المرفقات موجود في فرع محلي اسمه `attachments-hold` ومش على GitHub ومش في اللايف.
- **خد بالك:** البيانات الحقيقية على Supabase، وفيه bucket خاص اسمه `vetora-attachments`. متمسحش بيانات، ومتغيّرش سياسات الـ bucket، ومتشغّلش `sql/02` من غير مراجعة (وهو مش في الريبو، موجود في فرع `attachments-hold` بس)، ومتضغطش زر المسح (wipe). مفيش أي مفاتيح أو أسرار في الملف ده.

---

## 1. What the app is

Vetora is one web app for a small veterinary clinic in Egypt. It runs the front desk and the shop together: the day and the cash drawer, point of sale, stock, supplier debts, the clinic itself (clients, pets, visits, vaccines), grooming, staff and their attendance, expenses, reports, and an audit trail.

Who uses it:

- The owner, a vet, on his phone. He sees everything, including money screens, settings, backups, devices and the audit log.
- A second device in the clinic for an employee: a narrow slice of the app, with the money screens hidden and edits blocked.

Live URL: https://essam-dev517.github.io/vetora-clinic/
Repository: `essam-dev517/vetora-clinic`, branch `main`, served by GitHub Pages.
Language: the whole interface is Egyptian Arabic, right to left. There is no English UI and no language switch.

## 2. Stack and how the code is laid out

No build step, no package.json, no framework CLI. What is in the repo is what the browser gets.

| File | Size | What it is |
| --- | --- | --- |
| `index.html` | 1.48 MB, ~40,000 lines | The entire app. React 18.3.1 plus all app logic, inlined and minified, with the Arabic strings as plain text. Also holds the inline SVG icons and the injected scripts described below. |
| `offline.js` | 92 KB | The sync layer, plain readable JavaScript, loaded before the bundle. Wraps `fetch`, merges before pushing, owns the cloud row, the device list, the 20 second watcher, and the restore and wipe helpers. |
| `sw.js` | 2.7 KB | Service worker. Caches the shell under `vetora-shell-vNN`. It deliberately never caches Supabase traffic. |
| `docs/code-map.md` | | The internal map: screens, function names, storage keys, known weak points. |
| `docs/rollback.md` | | How to undo the two row device split without losing stock numbers. |
| `sql/01-state-version.sql` | | One-time SQL: adds a `version` column to `vetora_state` plus a trigger, so a device can only write a row it read (write-if-unchanged). |
| `favicon*`, `apple-touch-icon.png` | | Icons. |

The byte sizes above are from the live commit. `docs/code-map.md` still quotes the sizes of an earlier build; where the two differ, the numbers here are current.

Backend: Supabase only. Project ref `hhklidqfgvkgbnvjojem`. The browser talks to it directly with the publishable key that is embedded in `index.html`. There is no server of ours anywhere.

Data shape in Supabase: one table, `public.vetora_state`. One row per workspace branch, `payload` as JSONB plus `version`.

- `branch_id='main'`: the owner's row. Money, settings, devices, audit. Stock quantities are deliberately absent from this row.
- `branch_id='shared'`: the employee slice (`clients`, `inventory`, `grooming`, `sales`, `shift`, `clinicProfile`) plus a `roles` map. This row is the authority for stock quantities.

On the device everything also lives in localStorage under `vetora_*_vN` keys; `docs/code-map.md` lists every key.

## 3. What is built and working

Grouped by area, all of it in the live build:

**Day and shift.** A day panel with the cash drawer. Open a shift with opening cash, close it, see the banner above the panel. One period rule everywhere: if a shift is open, figures count records from the moment it opened; otherwise they count records dated today. Nothing auto-closes a shift.

**Point of sale (الكاشير).** Item search, sale by unit or by weight (`bag_kg` items sell by kg), paid and remaining, stock deduction, invoice numbers `VET-XXXX-0001` where the `XXXX` is a per-device code plus a counter checked against the sales already on the device, and a printable receipt modal with the clinic header and phones. A refund is recorded on the original sale as its status (`مرتجع`) with a return date, and reports count returns as their own figure rather than as negative sales. Supplier payments (سداد) are their own action on a payable.

**Sales and reports.** A period selector (current shift, this week, last week, this month, last month), figures for sales, purchases, expenses, waste, profit and the drawer, and a per-doctor table for the selected period: doctor, visits, cost, paid, remaining, and who recorded it. An export bar produces a print / PDF document in a new window and an Excel-friendly CSV.

**Inventory (المخزن والجرد).** Categories, items with either unit packaging or `bag_kg` packaging with a bag weight, buy and sell prices, minimum stock and a reorder list, stock counts (جرد), and stock movements.

**Payables (الفلوس اللي علينا), expenses and profits.** Supplier debts with settlement, expenses by type, and the profit view.

**Clinic and clients (العيادة والعملاء).** Clients with phone numbers, pets under each client, and visits. A visit carries the clinical record: type, diagnosis, treatment, notes, weight, temperature, doctor, x-ray and sonar and lab notes, vaccines with cost and stock deduction, paid and remaining, and the next vaccine date. A PIN-gated «تعديل الزيارة» dialog edits only the clinical fields, never prices or items, and writes the change to the audit log. Dose plans (drug, every how many hours, how many days) are entered in that same dialog.

**Dose and vaccine reminders.** A due panel at the top of the animals card builds one row per pet per reminder: a vaccine is due at the latest next vaccine date among that pet's visits, a dose is due at `startDate + days - 1`. Filters: all, overdue, today, within a week, within a month. The animal card shows the next vaccine date.

**Grooming and reception (الجرومينج والاستقبال).** Grooming bookings and the reception list.

**Staff and groomers (الأطباء والجرومرز).** A staff list with roles and a staff code per person. Check-in and check-out record attendance with hours, and a per-period attendance table lists the days. Attendance only: see section 4.

**Audit and security (سجل الرقابة والأمان).** An audit log of edits, deletions, refunds, shift actions and restores, filterable (all / edits and deletions), exportable to CSV with a BOM so Excel reads Arabic correctly, and ordered newest first. On-device snapshots (30), one snapshot per day on first shift open, plus cloud backup copies inside the row, a restore that validates the file, shows a summary, asks for the PIN, takes a safety snapshot and then confirms, and a wipe that keeps and verifies both copies before replacing everything. A device list, and a read-only switch.

**Sync and offline.** The app opens and works with no internet. Reads merge the cloud row into local state; writes are queued and merged before pushing using a stored base, so a device that was offline does not overwrite newer data. A watcher polls the row stamp every 20 seconds, paused while the tab is hidden, one request in flight, and either reloads an idle page or shows a tap-to-refresh bar. Local writes are wrapped: a failed write records an audit entry instead of failing silently.

**Access gates.** See section 8.

## 4. Deliberately not built (not bugs)

Two things are missing on purpose. Please do not report them as defects.

**Payroll and salary calculation.** Attendance is recorded (check-in, check-out, hours, a per-period table), but there is no salary, no payslip, no hourly or daily rate, no deduction and no advance. This was the owner's explicit decision: attendance only.

**Attachments: x-rays, sonar images, lab PDFs and supplier invoices.** The feature is parked, not forgotten. The storage side exists in a local branch only (see section 5); the upload screens are not in the live build. The blocker is identity, not effort: every clinic device shares one Supabase login, so row-level security cannot tell an owner device from an employee device. The owner has an open decision about giving each staff member their own account, and the attachment work waits on it. The staged SQL in that branch (`sql/02-attachments-deny-by-default.sql`) documents the same reasoning.

## 5. Known gaps and what is next

- **Two-device conflict screen: not built.** When two devices write the same thing, the code resolves it silently: the merge plus the `version` check makes one device re-read and retry, and the watcher reloads an idle page or shows the tap-to-refresh bar. What does not exist is a screen that tells the user "this other device changed these rows, pick one". That is the next piece of work.
- **Attachments code is not on GitHub.** It sits in a local branch named `attachments-hold` on the developer's machine: a private storage client (`window.__vtAttach`), a code map entry, and the staged deny-by-default SQL. Nothing from it is in `main` or in the live build.
- **Known weak points, from the code itself.** The same list lives in `docs/code-map.md`; two of its entries no longer apply, because the per-doctor report and the report and audit exports shipped in this build.
  - Nothing auto-closes a shift, and the drawer sums from the shift's opening, not from midnight.
  - A closed shift can come back: a closed local copy is reopened when the open remote copy has no matching history record.
  - The sidebar chip shows today's date beside «الوردية مفتوحة» even when the open shift is from an earlier day.
  - Opening a shift while one is already open overwrites the date and opening cash and archives nothing.
  - The admin PIN has no recovery, lives only on the device, and a fresh device with the login can set its own. It is a convenience lock, not protection.
  - No staff accounts and no per-person permissions: one shared login and one shared PIN for the clinic.
  - The employee and read-only guards match button text, so a relabelled control, or the PIN, gets through.
  - No period lock: every report is recomputed from live rows, so a later edit or refund rewrites a closed month.
  - Restore needs the internet and the PIN, which are exactly what may be missing when it is needed.
  - The audit log has no tamper evidence, and a restore replaces it with the log inside the restored file.
  - The owner row and the shared row can disagree on a stock field that carries no timestamp.

## 6. Where the data lives, and what not to touch

- **Supabase project** ref `hhklidqfgvkgbnvjojem`. Table `public.vetora_state`, one row per branch as described in section 2.
- **Storage bucket** `vetora-attachments`, created private. At handover it holds 0 objects and has four policies (`vetora_att_read`, `vetora_att_insert`, `vetora_att_update`, `vetora_att_delete`) for the `authenticated` role, scoped to that bucket. Those policies exist so the parked feature can be finished; they are not used by the live build, which has no upload screens.

Rules for anyone reviewing or continuing this work:

1. Do not delete rows, tables or the bucket. The clinic's real sales, visits and stock are in there. There is no separate copy outside the table and the on-device backups.
2. Do not change bucket policies without the owner's decision on per-staff accounts. The current policies are wider than the design wants; the narrowing change is staged in the local branch `attachments-hold` as `sql/02-attachments-deny-by-default.sql`, and it is not applied.
3. Do not press the wipe (`window.__vetoraWipe`). It replaces everything with an empty set. It is the owner's button, not a developer's.
4. Do not run `sql/01-state-version.sql` or `sql/02` on a guess. `01` is already applied and is safe to run twice; `02` (in the `attachments-hold` branch) would leave zero policies, which is deny-by-default, and uploads would fail until the follow-up is applied.
5. Never put a service role key in the frontend. The app decodes any key it is given and refuses a `service_role` key outright.

**Secrets.** This document contains no keys, tokens or passwords. The Supabase URL and publishable key are embedded in `index.html` as the client config; that key is meant to be public and is what the browser uses. The service role key is not in the repository and must not be added. GitHub tokens used for deploys are created for one push and deleted straight after.

## 7. Deploying, the cache, and running it locally

**Deploy.** Commit to `main` and push. GitHub Pages serves the branch root; there is no CI and no build. Two things must be true in every deploy:

1. `CACHE` in `sw.js` is bumped (`vetora-shell-v64` to `v65` and so on). If it is not bumped, phones keep serving the old files from the service worker cache and the change looks like it never shipped.
2. After the push, `index.html`, `offline.js` and `sw.js` fetched from the live URL have the same sha256 as the committed files, and the live `sw.js` shows the new cache name. The live site can lag the push by under a minute.

**Running it locally.** Serve the repo root over HTTP, for example `python3 -m http.server 8000`, then open `http://localhost:8000/`. Do not open `index.html` from `file://`: the service worker will not register there. The app stops at a login gate until it has a workspace code and a Supabase account (section 8), so a local run either needs credentials or a local mock of the two rows. The mock and the browser test harnesses used during development are not in the repository.

## 8. How access is gated (deliberate design)

This shape is the owner's choice for a clinic with one shared login. Please treat it as design, not as an unfinished auth system.

- **Login gate.** A workspace code first (stored on the device, not validated locally), then the Supabase email and password.
- **Device role.** Each device is either owner or employee, stored as `vetora_role_v1`. There are no per-person accounts.
- **Owner mode.** Money screens and settings are hidden until the device enters owner mode with the admin PIN. Every money gate goes through one function: the sales screen, settings, shift open and close, inventory edits, expense and staff deletion.
- **The admin PIN.** Hashed with PBKDF2 on the device (`vetora_admin_pin_v6`), never sent anywhere, with no recovery path. If it is lost, a device that can still log in can set a new one. It is a lock on the tablet, not a security boundary.
- **Employee device.** Skips the PIN for shift open and close only. A guard hides the payables screen, blocks clicks on buttons whose text matches an edit, delete, refund or settle word list, and shows a «جهاز موظف» chip. A read-only switch works the same way for a device left on a counter.
- **Staff codes.** Each staff member has a short code, held in `staffRoster` on the shared row. A code is how a person checks in and out, and how a sale, refund or money movement gets attributed to a name. Staff codes are not logins and do not carry permissions.

## 9. How it was tested

The app is checked by driving the real `index.html` in headless Chrome against a local mock of the two Supabase rows, with labelled test rows, and by reading screenshots of the result. The most recent checks, on the commit that is live now: the due panel and its filters (all 5, overdue 2, today 1, within a week 2, within a month 3), the next vaccine date on the animal card, a dose plan written through the PIN dialog and surviving a real page reload and reaching the cloud row, the per-doctor table, and the audit CSV export (header plus rows, Arabic severity, newest first, BOM present). Those harnesses live outside the repository; if you change the code, the cheapest honest check is to run the app against a mock row and look at the screens.

## 10. Ground rules if you change code

- `index.html` has no source form. Edit it by exact string replacement, assert the string occurs once, and then parse every inline `<script>` block to catch a broken merge. There are 20 blocks today.
- Bump the cache name in `sw.js` for every change that touches `index.html`, `offline.js` or `sw.js`.
- Anything that touches sync should be tested with two browser profiles, because the interesting bugs are in the merge, not on one screen.
- Keep the owner row and the shared row in mind: a change that writes stock quantities into the owner row will be stripped on the next save by design, and `docs/rollback.md` explains what that means if the split is ever reverted.
- `docs/code-map.md` is the map the developer worked from. Update it when the shape changes.
