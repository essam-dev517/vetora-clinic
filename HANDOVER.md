# Vetora: handover for an outside reviewer

Written 29 December 2026 from the code at commit `fb2c576` (working branch `badge-stack`), which is
the build the owner is deploying. `docs/code-map.md` is the deeper internal map; read it after this
file. This file replaces the 10 December version.

**Read-only rules for a reviewer:** do not change app code, do not run anything against the live
Supabase project, do not run the wipe, do not print or copy keys, and do not edit `/memory` or the
owner's data. Anything you think should change goes back as a written finding.

---

## ملخص بالعربي

فيتورا تطبيق ويب واحد (صفحة واحدة) لإدارة عيادة بيطرية ومحل مستلزمات، واجهة عربي RTL، شغال لايف على
https://essam-dev517.github.io/vetora-clinic/ .

- `index.html` هو البيلد اللي بينزل (React 18.3.1 + منطق التطبيق مضمومين جواه). الشاشات اللي اتكتبت
  من مصدر بتتبني من `src/` لـ`ui/` بـesbuild (`npm run build`)، والباقي لسه جوه `index.html`.
- `offline.js` طبقة المزامنة، `sw.js` بيخلي التطبيق يفتح بدون نت (`CACHE = vetora-shell-v139`).
- البيانات على Supabase في جدول `public.vetora_state` (صف `main` للمالك وصف `shared` للموظف)، وكل جهاز
  بيحتفظ بنسخة في `localStorage` تحت مفاتيح `vetora_*_vN`.
- كل الاختبارات محلية: ٤٠ سويت على عيادات QA وهمية (`vtr-qa-*`) + سيرفر mock، مفيش أي اختبار بيلمس
  بيانات حقيقية.

---

## 1. What the app is

One web app for a small veterinary clinic in Egypt: the day and the cash drawer, point of sale, stock
and supplier debts, the clinic side (clients, pets, visits, vaccines, home visits), grooming, staff
and attendance, expenses, reports, audit trail, backup and restore.

Who uses it:

- The owner, a vet, on his phone. Everything, including money screens, settings, backups, devices.
- A second device in the clinic for an employee: a narrow slice, money screens hidden, edits blocked.

Live: https://essam-dev517.github.io/vetora-clinic/ · Repository: `essam-dev517/vetora-clinic`,
served by GitHub Pages. The owner deploys; nobody else pushes to the live branch.

## 2. Stack and layout

| Path | What it is |
| --- | --- |
| `index.html` | The shipped bundle: React plus all app logic, minified, Arabic strings as plain text. |
| `offline.js` | Sync layer, readable JS, loaded before the bundle. Wraps `fetch`, merges before pushing, owns the cloud row, device list, watcher, restore and wipe helpers. |
| `sw.js` | Service worker. Caches the shell under `vetora-shell-vNN`; never caches Supabase traffic. |
| `src/<screen>/index.js` → `ui/<screen>.js` | Screens that were moved out of the bundle. Built by `scripts/build.mjs` (esbuild, plain IIFE). `npm run build` builds; `npm test` runs the build with `--check` and fails if a committed `ui/` file is stale. |
| `client.html`, `ui/client-view.js`, `ui/client-page-config.js` | The read-only client page served by a signed link. |
| `supabase/` | The `client-page` edge function and its config. |
| `sql/` | One-time SQL, applied by hand. `sql/03` sets the storage policies precedent. |
| `docs/` | `code-map.md`, `build.md`, `per-user-accounts.md`, `backup-*`, `rollback.md`, `backlog.md`. |
| `tests/app/` | 40 app suites + `seed.mjs` + `run-all.mjs`. `tests/offline/` holds the sync-side tests and `mock.py`. |

Backend is Supabase only, no server of ours. The browser talks to it directly with the publishable
key embedded in `index.html` (that key is public by design; no secret belongs in this repo or in this
document). Data lives in one table, `public.vetora_state`, one row per workspace branch with `payload`
JSONB plus `version`; `main` is the owner's row (money, settings, devices, audit), `shared` is the
employee slice and is the authority for stock quantities. On the device everything also lives in
localStorage under `vetora_*_vN` keys.

## 3. What is built and working

- Day and drawer: opening cash, a float difference that needs a written reason, closing with counted
  cash, expected vs actual, one shift window shared by the drawer and the reports, day-by-day drawer.
- Cashier: services and shop items, custom line with a real price, split payment (cash + Visa +
  InstaPay in one invoice, each with its own amount), invoice number, receipt, barcode scanning by
  keyboard-wedge scanner (no camera).
- Returns: recorded on the invoice, stock comes back, drawer comes back, attributed to the shift.
- Stock: batches per supplier with buy/sell price and payment source, receiving onto an existing item,
  bag/unit/kilo units, low-stock list, per-department stock count, expiry panel, wastage (هالك).
- Supplier debts: payables with partial payments, payment source, per-supplier balance.
- Clinic: clients, pets, visits, vaccination next date, visit owner name required before saving,
  home visits, the client-first case flow (type chosen at the client), visit images (compressed,
  stored locally, uploaded when the network allows), the signed client page.
- Money rules that are not negotiable: clinic money goes through the cashier and the drawer;
  home-visit money stays outside the drawer; recorded figures are never rewritten.
- Reports: period report, drawer report, InstaPay stock report, invoices and returns, labs/X-ray/
  ultrasound, day log, per-doctor report (visits, cost, paid, remaining, who collected), CSV export,
  browser print to PDF, month lock (figures freeze, later changes show as «تعديل بعد القفل»).
- Governance: staff codes and four roles (owner, employee, doctor, assistant) with capability
  gating, owner mode behind an admin password (six digits, legacy four upgrades), idle relock,
  device list and sign-out-others, audit log with a per-device hash chain, backup/restore with a
  difference warning and a safety copy, subscriptions and support card.

## 4. What is deliberately absent, and why

- Payroll: attendance is recorded, salaries are not, by the owner's decision.
- Attachments for supplier invoices and X-rays beyond visit images: parked on a local branch until
  the per-staff accounts question is settled.
- A conflict-resolution screen for two devices editing the same row: not built yet; the merge rules
  in `offline.js` are the current answer.
- Invoice cancellation: there is no cancel action anywhere; returns are the only mechanism. Treat
  that as a product decision, not an oversight, and raise it if it looks wrong.
- Month lock does not refuse new invoices. The guard was built on branch `f6-month-lock` (commit
  `946c236`) and never merged; on the shipped branch a locked month keeps its figures and shows
  later changes as a correction instead.
- Collecting a client's outstanding balance is per visit: the buttons «تحصيل متبقي كاش/إنستاباي/
  فيزا» appear on a visit row in «العيادة والعملاء» when that visit has `remainingAmount > 0`, and
  create a `CLN-…` invoice for the remainder. There is no separate button on the client file, and
  `client.balanceDue` is a running total, not a collectable.

## 5. Known gaps and open findings (as of 29 December 2026)

1. A locked month still accepts new invoices (see above).
2. A supplier payment typed as 0 or left empty records 1 EGP (`Math.max(1, typed)` in the payables
   handler) instead of refusing.
3. A kilo item in the cashier prices from `sellPrice`; with `pricePerKg` set and `sellPrice` 0 the
   cart showed 0 EGP. Needs a decision on which field is authoritative for kilo items.
4. Storage: deleting an image through the API is member-wide while the admin password is screen-only
   (`sql/03` is the precedent for policy work). A signed URL keeps serving a deleted file for up to
   its hour.
5. The client page's real end-to-end (a minted link, a real upload, a signed URL) has not been run
   with the owner's session.
6. The same signed URL, and the visit images, have never been exercised against the live bucket from
   an automated test.

## 6. What is untested

Automated coverage is 40 suites / 580 checks (`node tests/app/run-all.mjs`), all green on `fb2c576`.
Not covered:

- InstaPay as a payment method, and a kilo sale's price.
- Saving an actual stock count (the count sheet exists; the save is not asserted).
- Wastage (هالك).
- Pressing «تحصيل متبقي» on a visit with a real remainder.
- The month lock card, the per-doctor report, the audit archive and the subscriptions screen.
- The printed PDF file (the button exists; the output is a browser print).
- Anything that needs the owner's live session: the minted client link, a real image upload, the
  live bucket policies.

## 7. Where the data lives

- Supabase project, one table `public.vetora_state` (`main`, `shared`), `version` column for
  write-if-unchanged. Period locks live inside the payload (`vetora_period_locks_v1` on the device).
- Storage bucket `vetora-visits`, private, 5 MB, `image/jpeg`, three policies on `storage.objects`
  keyed on `clinic_members` membership (`clinic_id` is text).
- On the device: localStorage `vetora_*_vN`; `docs/code-map.md` lists every key.
- Backups: manual backup downloads a file; restore validates the file, warns about the difference and
  keeps a safety copy before replacing.

## 8. How a change ships

1. A screen lives in `src/<screen>/index.js`; run `npm run build` and commit the built `ui/` file
   with the source in the same commit.
2. `index.html` is edited by exact-string replacement only, one script tag and one mount element per
   new screen, no logic added there.
3. Bump `CACHE` in `sw.js` and add any new file to `SHELL`. A built file that ships without a cache
   bump is a file no phone will load.
4. Run the full table alone (`node tests/app/run-all.mjs`); never two at once.
5. The owner deploys and does one hard refresh. Tests never touch the live project, the owner's data
   or the wipe.

## 9. How to read this codebase

Start with `docs/code-map.md` for screens and storage keys, `docs/build.md` for the src→ui rule,
`docs/per-user-accounts.md` for the two-row split, `docs/backlog.md` for what is queued and what was
decided against. In `offline.js` the interesting parts are the merge before push, the version guard,
and the restore/wipe helpers. In `index.html` search for a screen's Arabic heading to find its
component; the money paths are the cashier (`إتمام الفاتورة`), the shift close, the payables screen
and the expense screen.
