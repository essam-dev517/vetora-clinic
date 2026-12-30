/* The build. One entry per screen that lives in src/, one output file per entry in ui/.
 *
 *   node scripts/build.mjs           build every entry
 *   node scripts/build.mjs --watch   rebuild on change
 *   node scripts/build.mjs --check   build, then fail if a committed output is out of date
 *
 * The output is a plain IIFE: the app loads it with a <script src>, exactly like the files that
 * were written by hand, so nothing about the shipped page changes. `--check` is what keeps the
 * committed output honest: a source edit without a rebuild fails the build, so the file in ui/
 * and the file in src/ can never drift apart.
 */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ENTRIES = [
  { in: 'src/bottom-stack/index.js', out: 'ui/bottom-stack.js' },
  { in: 'src/credit-footer/index.js', out: 'ui/credit-footer.js' },
  { in: 'src/backup-status/index.js', out: 'ui/backup-status.js' },
  { in: 'src/type-scale/index.js', out: 'ui/type-scale.js' },
  { in: 'src/role-chip/index.js', out: 'ui/role-chip.js' },
  { in: 'src/due-reminders/index.js', out: 'ui/due-reminders.js' },
  { in: 'src/report-export/index.js', out: 'ui/report-export.js' },
  { in: 'src/audit-export/index.js', out: 'ui/audit-export.js' },
  { in: 'src/period-lock/index.js', out: 'ui/period-lock.js' },
  { in: 'src/pet-species/index.js', out: 'ui/pet-species.js' },
  { in: 'src/readonly-mode/index.js', out: 'ui/readonly-mode.js' },
  { in: 'src/staff-gate/index.js', out: 'ui/staff-gate.js' },
  { in: 'src/wa-templates/index.js', out: 'ui/wa-templates.js' },
  { in: 'src/visit-owner/index.js', out: 'ui/visit-owner.js' },
  { in: 'src/barcode/index.js', out: 'ui/barcode.js' },
  { in: 'src/shift-window/index.js', out: 'ui/shift-window.js' },
  { in: 'src/client-link/index.js', out: 'ui/client-link.js' },
  { in: 'src/clients-core/index.js', out: 'ui/clients-core.js' },
  { in: 'src/visit-images/index.js', out: 'ui/visit-images.js' },
  { in: 'src/case-flow/index.js', out: 'ui/case-flow.js' },
  { in: 'src/clinic-device/index.js', out: 'ui/clinic-device.js' },
  { in: 'src/first-run/index.js', out: 'ui/first-run.js' },
  { in: 'src/expiry-panel/index.js', out: 'ui/expiry-panel.js' },
  { in: 'src/wa-link/index.js', out: 'ui/wa-link.js' },
  { in: 'src/accounts/index.js', out: 'ui/accounts.js' },
  { in: 'src/discs/index.js', out: 'ui/discs.js' },
  { in: 'src/roles/index.js', out: 'ui/roles.js' }
];

const watch = process.argv.includes('--watch');
const check = process.argv.includes('--check');

const options = (entry) => ({
  entryPoints: [entry.in],
  outfile: entry.out,
  bundle: true,
  format: 'iife',
  target: ['es2019'],
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'warning',
  banner: {
    js: '/* built from ' + entry.in + ' by scripts/build.mjs - edit the source, not this file */'
  }
});

async function main() {
  let stale = [];
  for (const entry of ENTRIES) {
    if (watch) {
      const ctx = await (await import('esbuild')).context(options(entry));
      await ctx.watch();
      console.log('watching ' + entry.in + ' -> ' + entry.out);
      continue;
    }
    const result = await build({ ...options(entry), write: false, metafile: false });
    const code = result.outputFiles[0].text;
    const before = existsSync(entry.out) ? readFileSync(entry.out, 'utf8') : '';
    const same = before === code;
    if (!same) writeFileSync(entry.out, code);
    console.log(
      (same ? 'unchanged ' : 'built     ') + entry.out + '  ' + code.length + ' bytes'
    );
    if (check && !same) stale.push(entry.out);
  }
  if (check && stale.length) {
    console.error('out of date: ' + stale.join(', ') + ' - run npm run build and commit the output');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e && e.message ? e.message : e);
  process.exit(1);
});
