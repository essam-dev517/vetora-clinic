# The build, and the rule for moving a screen into it

## What exists now

`index.html` is still the shipped bundle and it is untouched. Alongside it there is now a real
source tree and a real build:

```
package.json            the build script and its one dev dependency (esbuild)
scripts/build.mjs       the build: one entry in src/ -> one file in ui/
src/lib/dom.js          a shared helper (proves the bundler resolves imports)
src/backup-status/      the first screen built from source
ui/backup-status.js     the built output, committed, loaded by the app
```

The app loads built screens through `offline.js`, not through `index.html`:

```js
var BUILT = ['ui/backup-status.js'];
```

That list is the only place a new built screen has to be registered. `index.html` is not edited,
so a build mistake can never break the page itself, and `git diff --stat -- index.html` stays
empty.

## The commands

```
npm install          # once, installs esbuild
npm run build        # builds every entry into ui/
npm run build:watch  # rebuilds on change while working
npm test             # builds, then fails if a committed output is out of date
```

`npm test` is the guard that keeps the committed output honest: edit `src/`, forget to rebuild,
and it exits non-zero naming the stale file. Run it before every commit that touches `src/`.

A new screen is one entry in `ENTRIES` in `scripts/build.mjs` and one line in `BUILT` in
`offline.js`.

## The deploy

The built file is committed, so the deploy is the same as any other: bump `CACHE` in `sw.js`, add
the new file to `SHELL` in `sw.js`, push, and check the live file is byte-identical. The service
worker only swaps its cache when `sw.js` itself changes, so a built file that ships without a cache
bump is a file no phone will ever load.

## The rule for moving a screen

1. New screens, and any large change to an existing screen, are written in `src/` and built.
2. An existing screen moves one at a time. Each move is its own commit with:
   - a before and an after screenshot of the same screen, same data;
   - the old path removed in the same commit (dead code left behind is how a rewrite rots);
   - `npm test` green, and the built output committed.
3. No big-bang rewrite, and nothing that puts the working app at risk: if a screen cannot be
   proven identical in the screenshots, it does not move that day.

## What the move actually costs

The honest shape of it: `index.html` is one built artifact with no source, so moving a screen means
re-reading its markup and logic out of the bundle and re-writing it in `src/`. The work is not in
the build; it is in that re-read, and in proving the new one behaves the same.

**Cheap (already separate files, mechanical to move).** The `ui/*.js` widgets are already
standalone: `restore.js` (the biggest, already extracted), `clinic-device.js`, `staff-gate.js`,
`readonly-mode.js`, `period-lock.js`, `due-reminders.js`, `report-export.js`, `audit-export.js`,
`pet-species.js`, `type-scale.js`, `role-chip.js`. They are DOM code with no framework, so moving
them is: add an entry, change the path, screenshot before/after. Hours each, not days.

**Medium (list and form screens).** Expenses, payables, clients, staff, audit log, waste log. Each
is a table plus a form, mostly localStorage reads and writes. The risk is not the UI, it is
forgetting a rule the old screen enforced (a month lock, a shift check, a permission). A day or two
each with the before/after proof.

**Expensive (state-heavy).** POS, the sales list with returns, inventory with stock counts and
movements, the dashboard aggregates, and the restore/wipe path. These carry the money rules and the
offline merge semantics; a wrong re-write here is the kind of bug that loses an invoice. Weeks, and
only with the old screen still in place behind a flag until the new one is proven.

**The honest order.** New work goes to `src/` from now on. Then the extracted widgets, because
they are already separate. Then the small list screens. Then, one at a time and only when a screen
is being changed anyway, the state-heavy ones. POS is last, and it is legitimate to never move it:
the goal is that new code has a build and a reviewable source, not that every line is converted.

A full conversion is not promised, and it should not be: the value is in the direction of travel
(new work lands in `src/`, screens move when they are touched) not in a rewrite deadline.
