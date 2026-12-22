# Backlog — open items, not fixed yet

Items found during work that are deliberately left open. Each one names what is wrong, how it
shows up, and the decision it waits on. Nothing here is a promise to fix it silently.

## Refunds with no open shift

**Found:** Dec 22, while adding `returnShiftId` / `returnOfShiftId` to the return path.

A return made while no shift is open records `returnShiftId = 0`, because there is no open shift
to name. `__inWin` then falls back to the date comparison, so the refunded cash may never be
deducted from any drawer: the shift it belonged to is already closed (its closing record is frozen)
and the next shift is not open yet.

`canBase` already blocks a refund when there is no shift open today, but it lets the owner through
(`role() === O → true`), so the hole is owner-only today.

**Decision needed (product, not technical):** should a refund require an open shift for everyone,
with no owner exception? That is the simplest close: one rule, no branch.

**Do not fix without that decision.** The behaviour is documented here so it is not lost.

## deletion-intent harness loses its frame

**Found:** Dec 22, during the first-run regression run (v103).

`tests/offline/deletion-intent.mjs` reloads the page itself, and on the next `page.evaluate` the
frame is already detached: `Error: Attempted to use detached Frame ...` at the evaluate after the
reload. It failed that way in both `MODE=loss` and `MODE=delete`, so the deletion assertions never
ran. The shipped `offline.js` was not touched in that round (md5 unchanged), so this is a harness
flake, not a product result — but the deletion path is currently unwatched by any test that runs to
completion.

**Fix:** wait for the new frame after the reload (`page.waitForNavigation` or re-select the page)
before evaluating, then re-run all four modes. Nothing else in the suite needs to change.
