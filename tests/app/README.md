# App-level regression tests (synthetic only)

These drive the built app in Chrome against `tests/offline/mock.py`. Nothing here touches a real
workspace, account or deployment.

## Prerequisites

Same as `tests/offline/README.md`: python3 for the mock, Chrome at `/usr/bin/google-chrome`
(override with `CHROME`), and `puppeteer-core` (set `PUPPETEER_CORE`).

## Run

```
echo '{}' > /tmp/mock-rows.json && echo '{}' > /tmp/mock-bk.json
python3 tests/offline/mock.py &

MODE=drawer node tests/app/drawer-and-visits.mjs    # drawer: a sale adds, a return takes back, shift attribution
MODE=visit  node tests/app/drawer-and-visits.mjs    # a sale rung from a home visit stays linked, stock moves once
```

Each run prints a result object with a `pass` flag and per-check detail, writes it to
`OUT_DIR` (default `/tmp`), and exits non-zero when a check fails.

## No mock needed

These two build the page and read it, with the cloud switched off. Run them before every release.

```
node tests/app/shared-payload.mjs   # every key in the shared-row payload is in vetora_restore's allow-list
node tests/app/badge-stack.mjs      # the sync badge sits below the topmost visible bar, never over it
```

`shared-payload.mjs` reads the allow-list out of `sql/07-restore-atomic.sql` itself, so the SQL
file and the test can never drift apart. It fails on any key the database function would reject
with 22023 - one such key rolls back the whole restore, and the restore path is what every save
rides on while a restore is pending (`clinic` did exactly that on Dec 23).
