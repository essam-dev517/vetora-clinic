# Vetora: handover for an outside reviewer

Written 30 December 2026 from the code at commit `3314b09` (v155), which is live on `main` as
`f80a181c` (a merge over `3314b09` with a byte-identical tree). `docs/code-map.md` is the deeper
internal map, but it was last read on 10 December and describes an older shape — trust this file and
the code first, and treat the code map as history. This file replaces the 29 December version.

**Read-only rules for a reviewer:** do not change app code, do not run anything against the live
Supabase project, do not run the wipe or a restore, do not print or copy keys, and do not edit the
owner's data. Anything you think should change goes back as a written finding.

---

## ملخص بالعربي

فيتورا تطبيق ويب واحد (صفحة واحدة) لإدارة عيادة بيطرية ومحل مستلزمات، واجهة عربي RTL، شغال لايف على
https://essam-dev517.github.io/vetora-clinic/ .

- `index.html` هو البيلد اللي بينزل (React 18.3.1 + منطق التطبيق مضمومين جواه). الشاشات اللي اتكتبت
  من مصدر بتتبني من `src/` لـ`ui/` بـesbuild (`npm run build`)، والباقي لسه جوه `index.html`.
- `offline.js` طبقة المزامنة، `sw.js` بيخلي التطبيق يفتح بدون نت (`CACHE = vetora-shell-v153`).
- البيانات على Supabase في جدول `public.vetora_state` (صف `main` للمالك وصف `shared` للموظف)، وكل جهاز
  بيحتفظ بنسخة في `localStorage` تحت مفاتيح `vetora_*_vN`.
- كل الاختبارات محلية: ٤٤ سويت على عيادات QA وهمية (`vtr-qa-*`) + سيرفر mock، مفيش أي اختبار بيلمس
  بيانات حقيقية.

---

## 1. What the app is

One web app for a small veterinary clinic in Egypt: the day and the cash drawer, point of sale, stock
and supplier debts, the clinic side (clients, pets, visits, vaccines, home visits, X-ray and lab
images on a visit), grooming, staff and attendance, expenses, reports, audit trail, backup and
restore, and a read-only page for each client reached by a private link.

Who uses it:

- The owner, a vet, on his phone and on the clinic laptop. Everything, including money screens,
  settings, backups, devices.
- An employee at the clinic device: a narrow slice of the screens, money cards hidden, edits behind
  the owner's password. Staff identify themselves with a 4-digit code, not an account.

Live: https://essam-dev517.github.io/vetora-clinic/ · Repository: `essam-dev517/vetora-clinic`,
served by GitHub Pages. The owner deploys; nobody else pushes to the live branch. The clinic has not
yet run a full real working day, so treat "in daily use" as "about to be".

## 2. Stack and layout

| Path | What it is |
| --- | --- |
| `index.html` | 1.45 MB, 39,708 lines. The shipped bundle: React plus all app logic, minified, Arabic strings as plain text. Also holds the money paths (cashier, shift close, drawer, returns) and the admin-password module. |
| `offline.js` | 199 KB, 3,806 lines. The sync layer, readable JS, loaded before the bundle. Wraps `fetch`, merges before pushing, owns the cloud rows, the device list, the watcher, the restore and wipe helpers. |
| `sw.js` | Service worker. Caches the shell under `vetora-shell-vNN` (currently `v153`) and never caches Supabase traffic. |
| `src/` → `ui/` | 27 directories under `src/` (one screen each, plus a shared helper in `src/lib/dom.js`), built by `scripts/build.mjs` (esbuild, plain IIFE) into 37 JS files in `ui/` (`ui/theme.css` is hand-written, not built). `npm run build` builds; `npm test` runs the build with `--check` and fails if a committed `ui/` file is stale. |
| `ui/*.js` loading | 34 of the 37 are loaded by `<script src>` tags at the end of `index.html` (line ~39,700); `ui/backup-status.js` is loaded by `offline.js` through its `BUILT` list; `ui/client-view.js` and `ui/client-page-config.js` are loaded by `client.html`. |
| `client.html`, `ui/client-view.js`, `ui/client-page-config.js` | The read-only client page served by a signed link. |
| `supabase/functions/client-page/index.ts` | The only server-side code: one Deno edge function that mints and serves the client link. |
| `sql/` | One-time SQL, applied by hand in the dashboard. `sql/03-branch-role-policy.sql` is the row-policy precedent. |
| `docs/` | `code-map.md` (stale, 10 Dec), `build.md`, `per-user-accounts.md`, `backup-*`, `rollback.md`, `backlog.md` (the live list of open items and the decision each waits on). |
| `tests/app/` | 44 suites + `seed.mjs` + `run-all.mjs` (a mock Supabase per suite, puppeteer driving the real page). `tests/offline/` holds the six sync-side tests and `mock.py`. |

There is no server of ours. The browser talks to Supabase directly with the publishable key embedded
in `index.html`; that key is public by design and no secret belongs in this repo or in this document.

Where the money code lives: the cashier screen and the shift open/close handlers are inside
`index.html` (search the Arabic headings), the shift-window and refunds arithmetic is
`ui/shift-window.js` (exposed as `window.__vetoraShiftWin`), month lock is `ui/period-lock.js`,
reports export is `ui/report-export.js`, restore and wipe are `ui/restore.js` plus the restore
helpers in `offline.js`.

## 3. What is built and working

- Day and drawer: opening cash, a float difference that needs a written reason, closing with counted
  cash, expected vs actual, one shift window shared by the drawer and the reports, day-by-day drawer,
  a blind count before the expected figure is shown.
- Cashier: services and shop items, custom line with a real price, split payment (cash + Visa +
  InstaPay in one invoice, each with its own amount), invoice number, receipt, barcode scanning by
  keyboard-wedge scanner (no camera).
- Returns: recorded on the invoice, stock comes back, drawer comes back, attributed to the shift that
  sold it.
- Stock: batches per supplier with buy/sell price and payment source, receiving onto an existing item,
  bag/unit/kilo units, low-stock list, per-department stock count, expiry panel, wastage (هالك).
- Supplier debts: payables with partial payments, payment source, per-supplier balance.
- Clinic: clients, pets, visits, an optional clinical examination with diagnostic tools, vaccination
  next date, visit owner name required before saving, home visits, the client-first case flow, visit
  images (compressed on the device, stored in Supabase Storage, uploaded when the network allows),
  and the signed client page.
- Money rules that are not negotiable: clinic money goes through the cashier and the drawer;
  home-visit money stays outside the drawer; recorded figures are never rewritten.
- Reports: period report, drawer report, InstaPay stock report, invoices and returns, labs/X-ray/
  ultrasound, day log, per-doctor report, CSV export, browser print to PDF, month lock (figures
  freeze, later changes show as «تعديل بعد القفل»).
- Governance: staff codes and four roles (owner, employee, doctor, assistant) with capability gating,
  owner mode behind an admin password, idle relock, device list and sign-out-others, audit log with a
  per-device hash chain, backup/restore with a difference warning and a safety copy, subscriptions
  and support card.
- Interface: one matte theme, one type scale, tabular figures, a fixed bottom stack that folds into a
  single mode button after two seconds idle, and a printed receipt that matches the on-screen preview.

## 4. What is deliberately absent, and why

- Payroll: attendance is recorded, salaries are not, by the owner's decision.
- Invoice cancellation: there is no cancel action anywhere; returns are the only mechanism. That is a
  product decision, not an oversight — raise it if it looks wrong.
- Month lock does not refuse new invoices. The guard was built on branch `f6-month-lock` (commit
  `946c236`) and never merged; a locked month keeps its figures and shows later changes as a
  correction instead.
- A conflict-resolution screen for two devices editing the same row: not built. The merge rules in
  `offline.js` are the current answer, and the conflict panel lists what each side changed.
- Attachments beyond visit images (supplier invoices, expense receipts): parked.
- No appointments, no boarding, no self-signup, no per-person accounts. Each was considered and
  dropped by the owner; `docs/backlog.md` and the decision record say why.
- Collecting a client's outstanding balance is per visit: the «تحصيل متبقي» buttons appear on a visit
  row when that visit has a remainder and create a `CLN-…` invoice. There is no separate button on
  the client file, and `client.balanceDue` is a running total, not a collectable.

## 5. Known gaps and open findings (as of 30 December 2026)

1. A locked month still accepts new invoices (see above).
2. A supplier payment typed as 0 or left empty records 1 EGP (`Math.max(1, typed)` in the payables
   handler) instead of refusing.
3. A kilo item in the cashier prices from `sellPrice`; with `pricePerKg` set and `sellPrice` 0 the
   cart shows 0 EGP. Needs a decision on which field is authoritative for kilo items.
4. Storage: deleting a visit image through the API is member-wide, while the admin password that
   gates the «حذف الصورة» button is enforced in the screen only (`ui/visit-images.js`). The bucket
   policies live in the Supabase dashboard and are not in this repo, so they cannot be read from the
   code alone.
5. A signed image URL keeps serving a deleted file for up to its hour.
6. The client page's real end-to-end (a minted link, a real upload, a signed URL) has not been run
   with the owner's session.
7. A return made while no shift is open records `returnShiftId = 0`, so the refunded cash may never
   be deducted from any drawer. Owner-only today (`canBase` lets the owner through). Recorded in
   `docs/backlog.md` with the product decision it waits on.
8. Owner mode on a freshly set-up device: the «افتح بكلمة المرور» banner button did not produce a
   password field in one automated walk. Not reproduced by hand; recorded in `docs/backlog.md`.
9. Two tabs selling in the same instant can still collide on an invoice number. The clinic now writes
   from one device, so the exposure is small.

**Fixed since the last review, do not re-report as a discovery:** the «خدمة مخصصة» line in the
cashier used to accept a zero or negative price with no audit entry; it now requires a price above
zero, writes one audit line per custom line (name, price, department, who, device), and the shortage
check walks the cart's lines so a line whose product vanished cannot slip through
(`tests/app/custom-line.mjs` pins all of it). It still does not deduct stock, because a custom line
has no product to deduct from — that is by design, not a leftover.

## 6. What is untested

The full table reported 44 suites / 662 checks with zero failures on `3314b09`, in one clean run on
30 December (`node tests/app/run-all.mjs`). Every suite has to prove it planted its fixture, or it
counts as a failure. Not covered by any automated test:

- InstaPay as a payment method, and a kilo sale's price.
- Saving an actual stock count (the count sheet exists; the save is not asserted).
- Wastage (هالك).
- Pressing «تحصيل متبقي» on a visit with a real remainder.
- The per-doctor report, the audit archive and the subscriptions screen.
- The printed PDF file (the button exists; the output is a browser print) and printing on the
  clinic's real printer — only the owner can check that.
- Anything that needs the owner's live session: the minted client link, a real image upload, the live
  bucket policies.
- The new clinical examination, and the folding bottom stack (verified by measuring and screenshots,
  not by a user).

## 7. Where the data lives

- Supabase project `hhklidqfgvkgbnvjojem`. One workspace per clinic; two rows in `public.vetora_state`
  per workspace: `branch_id='main'` (the owner's row — money, payables, expenses, audit, devices,
  backups, the admin-password record) and `branch_id='shared'` (stock, sales, shift, clients,
  grooming, the client-link version map). `payload` is JSONB and `version` is the write-if-unchanged
  column.
- `public.vetora_backup` holds the cloud backups, owner-only. `clinics` and `clinic_members` hold the
  workspace and its membership; a clinic is created by hand in the dashboard, there is no signup.
- Row policies: `sql/03-branch-role-policy.sql` — any member reaches `shared`, only `role='owner'`
  reaches `main`; no delete policy at all, so a delete is a tombstone in the payload.
- Storage bucket `vetora-visits`, private, objects at `clinicId/visitId/imageId.jpg`, served by
  signed URLs valid for one hour. Its policies are in the dashboard, not in this repo.
- On the device: `localStorage` under `vetora_*_vN`, plus IndexedDB for image blobs waiting to upload.
  `docs/code-map.md` lists the keys (as of 10 December).
- Backups: a manual backup downloads a file; restore validates the file, warns about the difference
  and keeps a safety copy before replacing, in one database transaction across both rows.

## 8. How a change ships

1. A screen lives in `src/`; run `npm run build` and commit the built `ui/` file with the source in
   the same commit.
2. `index.html` is edited by exact-string replacement only, and any new `ui/` file is added to the
   `SHELL` list in `sw.js`.
3. Bump `CACHE` in `sw.js`. A built file that ships without a cache bump is a file no phone loads.
4. Run the full table alone (`node tests/app/run-all.mjs`); never two runs at once.
5. Commit, then deploy: a short-lived token pushes to `main`, is used once and deleted. After the
   push, the live `index.html`, `offline.js`, `sw.js` and every changed `ui/` file are compared by
   md5 against the tested build, the live commit is checked against the intended one, and the site is
   opened. A mismatch stops the deploy.
6. The owner does one hard refresh on the clinic device so the new cache is picked up.

Tests never touch the live project, the owner's data or the wipe.

## 9. Access model

- **One login per clinic.** A single Supabase email/password account; every device signs in with it
  and binds to its clinic through `clinic_members`. There are no per-person accounts, by the owner's
  decision.
- **People are codes, not accounts.** Each staff member has a 4-digit code entered on the shared
  device; the code opens that person's role (owner, employee, doctor, assistant) and their name goes
  on every invoice, return and money movement. A 4-digit code guards against mistakes, not against
  intent — the owner was told that plainly and accepted it.
- **Owner mode is the real gate.** Money screens, settings, backups, returns and edits sit behind the
  admin password. It is stored as a PBKDF2-SHA256 record (120,000 iterations, per-device salt) in
  `vetora_admin_pin_v6`, and the record also rides the owner's row so a new device of the owner gets
  it; a forgotten password is recovered through a 24-hour request that another of the owner's devices
  confirms. The check is in the UI only: the database cannot tell an employee from the owner, because
  every device is signed in as the owner's account.
- **Between clinics** the database does the work: membership plus the branch rule, so one clinic's
  account reads nothing of another's. That was tested with two real accounts.
- **What this means in one line:** the app is protected against a cashier making a mistake and
  against another clinic, not against someone with console access on the clinic tablet.

## 10. How to read this codebase

Start with `docs/backlog.md` for what is open and what was decided against, then `docs/build.md` for
the `src` → `ui` rule, then `docs/per-user-accounts.md` for the two-row split. `docs/code-map.md` is
useful for the storage keys but describes the 10 December shape. In `offline.js` the parts that
matter are `merge`, `putRemote` (the version guard), `dead`/`seal`, `adoptWipe` and the restore
block around `pendingReplace`. In `index.html`, search for a screen's Arabic heading; the money paths
are the cashier (`إتمام الفاتورة`), the shift close, the payables screen and the expense screen.
