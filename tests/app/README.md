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

## Run everything, with proof it ran on data

```
python3 tests/offline/mock.py &
node tests/app/run-all.mjs                 # every suite, sequentially, own PORT per suite
node tests/app/run-all.mjs --list          # the suite names
node tests/app/run-all.mjs --only a,b      # a subset (use it in chunks of ~5: a full run is slow)
```

`run-all.mjs` prints one table (suite, PASS/FAIL, checks, fixture counts) and writes
`/tmp/app-suite-report.json`. It exits non-zero if **any** suite fails **or** if any suite has no
fixture line. `PORT_BASE` moves the starting port and `REPORT` moves the report path, so several
lanes can run at once against separate mocks:

```
MOCK_ROWS=/tmp/l2-rows.json python3 tests/offline/mock.py 8792 &
PORT_BASE=9660 MOCK_URL=http://127.0.0.1:8792 MOCK_ROWS=/tmp/l2-rows.json REPORT=/tmp/rep2.json \
  node tests/app/run-all.mjs --only <suites>
```

`mock.py` keeps its rows in `MOCK_ROWS` (default `/tmp/mock-rows.json`) and its backup in
`MOCK_BK`, so lanes never share state.

## The fixture gate

Every suite calls `fixtureCheck(page, R, name)` from `lib/fixture.mjs` right after its first
`goto`. It reads the workspace out of `localStorage` and unshifts a check named
`fixture: <name> اتزرع فعلًا` carrying the counts it found (sales, inventory, clients, staff,
roster, signed, shift, profile, audit), and logs them to `/tmp/fixture-log.jsonl`.

- All-zero → the suite fails with `FIXTURE EMPTY`. A green run on an empty workspace is not a
  result, and this is how one got reported once.
- A suite that measures a pure helper or reads source text declares
  `{ pure: true, why: '…' }`; it shows as `fixture: pure` instead of counts.
- `clash-wording`, `restore-diff`, `clinic-lines` are pure. Everything else must show counts.

The owner's rule (Dec 25, 2:32 AM) is written up in `docs/backlog.md`: every suite before a
release, every suite proves its data, review twice, state uncertainty plainly.

## The seed trap

`deletion-intent.mjs` (in `tests/offline/`) prints a verdict without `tests/offline/seed.mjs`
first, and that verdict is about an empty workspace: it once reported a cloud row "lost" that was
never written. Seed, then run. The app suites seed themselves in `evaluateOnNewDocument`; the
offline ones do not.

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
