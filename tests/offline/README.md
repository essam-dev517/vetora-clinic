# Offline sync regression tests (synthetic only)

These are the tests that caught the two deletion bugs (P-03): a local copy that came back short was
read as a deletion, and the shared row's push erased the tombstone the owner row had just recorded.

They never touch a real workspace. They run the built app from this repo against `mock.py`, a
throwaway PostgREST-shaped server that keeps rows in memory.

## Prerequisites

- `python3` for the mock server, and Google Chrome at `/usr/bin/google-chrome` (override with `CHROME`).
- `puppeteer-core` (this repo does not vendor it): set `PUPPETEER_CORE` to its module path.
- A mock rows file. Start the server with an empty one:

```
echo '{}' > /tmp/mock-rows.json && echo '{}' > /tmp/mock-bk.json
python3 tests/offline/mock.py            # listens on 127.0.0.1:8791
```

## Run

The seed step is not optional: without it every mode runs against an empty workspace and still
prints a verdict, which reads as a pass while nothing was tested.

```
node tests/offline/seed.mjs                               # 3 sales, 2 clients, 2 items on both rows
node tests/offline/deletion-intent.mjs                    # a short local copy is not a deletion
MODE=delete node tests/offline/deletion-intent.mjs        # an ordinary delete still propagates
MODE=filtered node tests/offline/deletion-intent.mjs      # a filtered view saved with an unrelated change
MODE=staged node tests/offline/deletion-intent.mjs        # an explicit marker, cancelled and confirmed
node tests/offline/restore-after-wipe.mjs                 # restore after a wipe, 9 checks
```

Each run prints its result object and writes it to `OUT_DIR` (default `/tmp`). Restart the mock and
reset the rows file between runs; the server keeps its rows in memory and only re-reads the file on
start.

Environment: `MOCK_URL` (default `http://127.0.0.1:8791`), `MOCK_ROWS`, `OUT_DIR`, `QA_WORKSPACE`
(default `vtr-qa-par`), `APP` (page URL, defaults to this repo's `index.html`), `CHROME`,
`PUPPETEER_CORE`.

## What each asserts

`deletion-intent.mjs` MODE=loss: with three sales in the cloud, the local copy is cut to one and the
page is reloaded. The cloud and the shared row must still hold all three, no tombstone may be
recorded, and the device must be repaired from the cloud. MODE=delete: deleting one sale through the
app's save must remove it from both rows and keep it gone after a reload.

`deletion-intent.mjs` MODE=filtered: the screen holds a filtered list (one sale missing) and saves it
together with an unrelated expense. The missing sale survives and no tombstone is written (measured
Dec 24 on the shipped build) — the guard holds for this case.

`deletion-intent.mjs` MODE=staged: `recordDelete` stages a marker; a save that still carries the
row must drop it with nothing reaching the cloud, and a save that really leaves the row out must turn
it into a tombstone that lands. Both hold.

`restore-after-wipe.mjs`: wipe, restore the copy from before the wipe, and check the counts come back
and survive a sync, a reload and a second device, that an older deletion is kept, that owner-only
rows stay owner-only, and that a deletion made after the restore still syncs.
