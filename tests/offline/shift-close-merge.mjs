/* A-3: the merge itself. Synthetic workspace only.
 *
 * Calls the shipped merge() and foldShared() with a stale open copy of a shift this device has
 * already closed, and with the base the app itself recorded after its last save.
 *
 *   before the fix: the merge opens the shift again -> this test fails
 *   after the fix:  the shift stays closed        -> this test passes
 *
 *   MODE=all   (default) every case
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false };

const A = Date.now() - 3 * 3600 * 1000;
const NEWER = A + 3600 * 1000;
const YMD = (() => { const t = new Date(A); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); })();

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  userDataDir: '/tmp/a3m-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 },
});
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((MOCKURL, openedAtMs, ymd) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({
    isOpen: false, date: ymd, openedAt: new Date(openedAtMs).toISOString(), openedAtMs,
    closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString(), openingCash: 500,
    debtCollectionsCash: 0, refundsCash: 0,
    history: [{ id: 'shf-close-1', date: ymd, openedAtMs, actualCash: null, closedBy: 'clash', closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString() }],
  }));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 'sale-a3-1', date: ymd, total: 200, payMethod: 'cash', shiftId: String(openedAtMs), items: [] }]));
}, MOCK, A, YMD);

/* the shipped offline.js carries no test hook: the test builds a throwaway copy of the app and
 * injects one line into that copy only. Nothing here changes the file that ships. */
const REPO = new URL('../../', import.meta.url);
const APP_DIR = '/tmp/a3-app-' + Date.now();
fs.cpSync(REPO.pathname, APP_DIR, {
  recursive: true,
  filter: (src) => !src.includes('/.git') && !src.includes('/node_modules') && !src.endsWith('.png'),
});
const HOOK_ANCHOR = '  try {\n    window.__vetoraDevice = {';
const HOOK = '  try {\n    if (typeof location !== \'undefined\' && /[?&]selftest=1/.test(location.search)) {\n      window.__vetoraSelftest = { merge: merge, foldShared: foldShared, localPayload: localPayload, closedRecordOf: closedRecordOf, meta: function () { return meta } };\n    }\n  } catch (e) {}\n';
const appOffline = fs.readFileSync(APP_DIR + '/offline.js', 'utf8');
if (appOffline.split(HOOK_ANCHOR).length !== 2) throw new Error('hook anchor not unique in offline.js');
fs.writeFileSync(APP_DIR + '/offline.js', appOffline.replace(HOOK_ANCHOR, HOOK + HOOK_ANCHOR));

const url = new URL('file://' + APP_DIR + '/index.html');
url.searchParams.set('selftest', '1');
await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(13000);
await p.evaluate(() => window.__vetoraOffline.syncNow('a3-base'));
await sleep(4000);

R.result = await p.evaluate((openedAtMs, newerAt, ymd) => {
  const T = window.__vetoraSelftest;
  if (!T) return { missing: true };
  /* the app may have replaced the day's storage while it booted; the merge is what is under test,
   * so the local copy is rebuilt here from the same values the device booted with */
  const local = {
    isOpen: false, date: ymd, openedAt: new Date(openedAtMs).toISOString(), openedAtMs,
    closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString(), openingCash: 500,
    debtCollectionsCash: 0, refundsCash: 0,
    history: [{ id: 'shf-close-1', date: ymd, openedAtMs, actualCash: null, closedBy: 'clash', closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString() }],
  };
  const sales = [{ id: 'sale-a3-1', date: ymd, total: 200, payMethod: 'cash', shiftId: String(openedAtMs), items: [] }];
  localStorage.setItem('vetora_shift_v5', JSON.stringify(local));
  const base = JSON.parse(JSON.stringify(T.meta().base || {}));
  const openCopy = (at) => ({ isOpen: true, date: ymd, openedAt: new Date(at).toISOString(), openedAtMs: at, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] });
  const localPayload = { shift: local, sales: sales };
  const run = (remoteShift) => {
    const res = T.merge({ shift: remoteShift, sales: sales }, localPayload, base);
    const out = (res && res.payload) || res || {};
    return { isOpen: out.shift && out.shift.isOpen, openedAtMs: out.shift && out.shift.openedAtMs, sales: (out.sales || []).map((x) => x.id) };
  };
  const fold = T.foldShared({ shift: local, sales: sales }, { payload: { shift: openCopy(openedAtMs), sales: sales } });
  return {
    missing: false,
    baseHasShift: !!(base.o && base.o['#shift']),
    sameOpening: run(openCopy(openedAtMs)),
    newerOpening: run(openCopy(newerAt)),
    folded: { isOpen: fold.shift && fold.shift.isOpen },
  };
}, A, NEWER, YMD);

if (R.result.missing) {
  check('the self-test hook is present', false, R.result);
} else {
  check('the merge keeps a closed shift closed when the same opening comes back open', R.result.sameOpening.isOpen === false, R.result.sameOpening);
  check('the merge still takes a genuinely newer opening', R.result.newerOpening.isOpen === true && Number(R.result.newerOpening.openedAtMs) === NEWER, R.result.newerOpening);
  check('the owner row does not let a shared open copy beat its close', R.result.folded.isOpen === false, R.result.folded);
  check('the day\'s sale survives the merge', (R.result.sameOpening.sales || []).indexOf('sale-a3-1') >= 0, R.result.sameOpening.sales);
}
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.baseHasShift = R.result && R.result.baseHasShift;
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/a3-merge.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
