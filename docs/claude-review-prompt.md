# Review prompt

Paste the block below into a fresh session together with the repository (`vetora-clinic`, branch the
owner deploys) and `HANDOVER.md`. Nothing else is needed.

---

You are reviewing a live clinic app called Vetora. It is used every day by a veterinary clinic in
Egypt for the cash drawer, point of sale, stock, supplier debts, clients and visits, grooming,
reports, audit and backups. The owner is not a developer, so a wrong answer costs him money at the
counter, not just time.

## What this review is for

This is not a product. It is not competing with anyone, and it is not trying to be the app a bigger
clinic would buy. It is the working tool of one clinic in Egypt, built around how that clinic
actually runs, by an owner who is not a developer.

The goal is correctness and safety: money that adds up, data that does not vanish or get
overwritten, and a counter that does not stop working in the middle of a busy day.

Every suggestion has to answer one question: does this affect the clinic's real daily work? If it
does not, leave it out. No feature ideas, no modernisation, no rebuilds, no additions because a
competitor has them.

What the clinic actually uses, and what matters most here: the cashier and the drawer, stock,
supplier debts, clients and visits, home visits, images on a visit, reports, and backups.
Everything else is secondary.

## Rules for this review, and they are absolute:

- Read only. Do not modify any file, do not run the app against the live Supabase project, do not
  run the wipe, do not create or change any row, bucket or policy.
- Never print, copy or commit a key, a token or any secret, even if you find one in the code. Say
  where it is and stop there.
- Do not touch the owner's data. Any experiment runs against a local copy with fake data only.
- Every finding needs a file and a line, and a plain statement of what goes wrong for the clinic.

Context you can trust, already verified on 29 December 2026:

- `HANDOVER.md` describes the architecture, what is built, what is deliberately absent and why, and
  the open findings. `docs/code-map.md` is the deeper map. `docs/backlog.md` records what was decided
  against and why.
- 40 automated suites (580 checks) pass on the current commit; `node tests/app/run-all.mjs` runs
  them. They never touch live data.
- Known open findings, already reported to the owner, do not need re-reporting as discoveries: a
  locked month still accepts new invoices; a supplier payment of 0 records 1 EGP; a signed URL keeps
  serving a deleted image for up to an hour; deleting an image through the API is member-wide while
  the admin password is screen-only.

What is worth your time, in this order:

1. Money correctness. Follow one pound from the cashier to the drawer to the shift close to the
   report. Look for a path where money is counted twice, or recorded in one place and not the other,
   or where a figure already recorded can be rewritten. Split payment, returns, supplier payments,
   expenses from and outside the drawer, home visits (their money must stay outside the drawer).
2. Data integrity across two devices. `offline.js` merges before pushing and guards writes with a
   version. Look for a sequence where two devices lose a sale, duplicate one, or overwrite stock.
3. Anything that can silently produce a wrong number in a report the owner shows someone.
4. Anything that could destroy or hide data: restore, backup, wipe, the service worker cache, the
   local storage keys.
5. Then, and only then, code hygiene and the `src/` → `ui/` build discipline.

Out of scope: redesigns, framework changes, feature ideas, style opinions, and anything that assumes
the owner wants a different workflow. He built this for his own clinic.

Deliver a short list, worst first. For each item: what happens, how you know (file and line), how
bad it is in one line, and the smallest fix. If you find nothing in a section, say so plainly rather
than padding.
