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
