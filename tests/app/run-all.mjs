/* كل تستات التطبيق، مرة واحدة، بالترتيب — وبوابتين قبل أي نشرة:
 *   ١) أي suite بيفشل → فشل عام.
 *   ٢) أي suite مفيهوش سطر «fixture: … اتزرع فعلًا» → مش متحقَّق منه، وده فشل برضه.
 *
 *   node tests/app/run-all.mjs              كل التستات
 *   node tests/app/run-all.mjs --list       يعرض الأسماء وبس
 *   node tests/app/run-all.mjs --only a,b   بعضها
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const only = (() => { const i = args.indexOf('--only'); return i >= 0 ? String(args[i + 1] || '').split(',').filter(Boolean) : null })();
const all = fs.readdirSync(DIR).filter((f) => f.endsWith('.mjs') && f !== 'run-all.mjs' && f !== 'seed.mjs').map((f) => f.replace(/\.mjs$/, '')).sort();
const suites = only ? all.filter((s) => only.includes(s)) : all;
if (args.includes('--list')) { console.log(all.join('\n')); process.exit(0) }

/* كل suite بياخد mock خاص بيه، مزروع قبل ما يشتغل: mock.py بيقرا صفوفه مرة واحدة عند التشغيل،
   فترتيب «ازرع ثم شغّل الموك» هو الفرق بين نتيجة حقيقية ونتيجة على ورشة فاضية. */
const SEED = {
  'drawer-and-visits': 'drawer', 'shift-attribution': 'drawer',
  'first-run': 'empty', 'first-run-receipt': 'empty', 'owner-unlock': 'empty',
};
const MOCK_PY = path.join(DIR, '..', 'offline', 'mock.py');
/* السويت اللي بتفتح وتقفل ورديتين كاملتين من الشاشة بتحتاج وقت أطول من ١٥٠ ثانية.
   مهلة أطول مش بتخفف أي فحص — نفس الفحوص بتشتغل، بس ما تتقتلش في النص. */
const SUITE_TIMEOUT = { 'shift-attribution': 260000 };
/* الاسم لازم يحتوي «mock-rows» حرفيًا عشان seed.mjs يشتق منه ملف الباك أب بنفس القاعدة */
const mockPath = (s, kind) => '/tmp/mock-' + kind + '-run-' + s + '.json';

function startMock(s) {
  const rows = mockPath(s, 'rows');
  const mode = SEED[s] || 'empty';
  if (mode === 'drawer') {
    const r = spawnSync(process.execPath, [path.join(DIR, 'seed.mjs'), 'drawer', rows], { encoding: 'utf8' });
    if (r.status !== 0) return { error: 'seed failed: ' + String(r.stderr || '').slice(-120) };
  } else {
    fs.writeFileSync(rows, '{}');
    fs.writeFileSync(mockPath(s, 'bk'), '{}');
  }
  const mp = mockPort++;
  const child = spawn('python3', [MOCK_PY, String(mp)], {
    env: Object.assign({}, process.env, { MOCK_ROWS: rows, MOCK_BK: mockPath(s, 'bk'), MOCK_LOG: mockPath(s, 'log').replace(/\.json$/, '.jsonl') }),
    stdio: 'ignore',
  });
  spawnSync('bash', ['-c', 'for i in $(seq 1 40); do (exec 3<>/dev/tcp/127.0.0.1/' + mp + ') 2>/dev/null && exit 0; sleep 0.1; done; exit 1']);
  return { child, url: 'http://127.0.0.1:' + mp, rows };
}

const out = [];
let port = Number(process.env.PORT_BASE || 9600);
let mockPort = Number(process.env.MOCK_PORT_BASE || 8860);
for (const s of suites) {
  const t0 = Date.now();
  const mock = process.env.NO_MOCK ? null : startMock(s);
  const r = spawnSync(process.execPath, [path.join(DIR, s + '.mjs')], {
    env: Object.assign({}, process.env, mock && !mock.error ? {
      PORT: String(port++), OUT_DIR: '/tmp', MOCK_URL: mock.url, MOCK_ROWS: mock.rows,
    } : { PORT: String(port++), OUT_DIR: '/tmp' }),
    encoding: 'utf8', timeout: SUITE_TIMEOUT[s] || 150000,
  });
  if (mock && mock.child) { try { mock.child.kill('SIGKILL') } catch (e) {} }
  const text = String(r.stdout || '');
  let parsed = null;
  const m = text.match(/\{[\s\S]*\}\s*$/);
  if (m) { try { parsed = JSON.parse(m[0]) } catch (e) { parsed = null } }
  const checks = (parsed && parsed.checks) || [];
  const fixture = checks.find((c) => /^fixture: /.test(c.name));
  const pure = !!(fixture && /pure/.test(fixture.name));
  const failed = checks.filter((c) => !c.ok).map((c) => c.name);
  out.push({
    suite: s, pass: !!(parsed && parsed.pass), checks: checks.length, failed,
    fixture: fixture ? { ok: !!fixture.ok, pure, fresh: /أول تشغيل/.test(fixture.name), counts: fixture.detail } : null,
    ms: Date.now() - t0, err: (r.status !== 0 && !parsed) ? String(r.stderr || '').slice(-160) : '',
  });
  process.stdout.write('· ' + s + ' ' + (parsed && parsed.pass ? 'PASS' : 'FAIL') + ' ' + checks.length + '\n');
}

const bad = out.filter((o) => !o.pass);
const unproven = out.filter((o) => !o.fixture || !o.fixture.ok);
const lines = out.map((o) => [
  o.suite.padEnd(20),
  (o.pass ? 'PASS' : 'FAIL').padEnd(5),
  String(o.checks).padStart(3),
  (o.fixture ? (o.fixture.pure ? 'fixture: pure' : (o.fixture.fresh ? (o.fixture.ok ? 'fixture: fresh (فاضي)' : 'NOT FRESH') : (o.fixture.ok ? 'fixture ' + o.fixture.counts : 'FIXTURE EMPTY'))) : 'NO FIXTURE'),
  (o.failed.length ? '✗ ' + o.failed.slice(0, 3).join(' · ') : ''),
].join('  '));
console.log('\n' + lines.join('\n'));
console.log('\n' + out.length + ' suites · ' + (out.length - bad.length) + ' pass · ' + bad.length + ' fail · ' + unproven.length + ' بدون إثبات fixture');
try { fs.writeFileSync((process.env.REPORT || '/tmp/app-suite-report.json'), JSON.stringify(out, null, 1)) } catch (e) {}
process.exit(bad.length || unproven.length ? 1 : 0);
