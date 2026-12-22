/* A-3 regression: a shift this device closed must not be reopened by a merge.
 * Synthetic workspace only; the mock server keeps the rows in memory.
 *
 * The second device's copy is delivered by wrapping fetch, because in this build only the clinic
 * device may write (offline.js: a device that is not the clinic device reads and never pushes), so
 * a real second browser cannot push a stale open copy. The wrap returns the same row shape the
 * server would, so the merge under test is the real one.
 *
 *   before the fix: the merge opens the shift again (test fails)
 *   after the fix:  the shift stays closed (test passes)
 *
 * MODE=open    a stale open copy of the same shift comes down  -> must stay closed
 * MODE=newer   a genuinely newer opening comes down            -> must be taken (a real new shift)
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MODE = process.env.MODE || 'open';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false };

const A = Date.now() - 3 * 3600 * 1000;            /* the shift opened three hours ago */
const NEWER = A + 3600 * 1000;                      /* an opening an hour after that */
const CLOUD_OPEN_AT = MODE === 'newer' ? NEWER : A;
const YMD = (() => { const t = new Date(A); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); })();

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  userDataDir: '/tmp/a3b-' + MODE + '-' + Date.now(),
  args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 },
});
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((MOCKURL, openedAtMs, cloudOpenAt, ymd) => {
  /* the stale copy the other device still holds open */
  const openShift = { isOpen: true, date: ymd, openedAt: new Date(cloudOpenAt).toISOString(), openedAtMs: cloudOpenAt, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] };
  const native = window.fetch;
  window.fetch = async function (u, o) {
    const res = await native.apply(this, arguments);
    try {
      const url = String(u);
      const method = String((o && o.method) || 'GET').toUpperCase();
      if (window.__a3InjectOpen && method === 'GET' && url.indexOf('/rest/v1/vetora_state') >= 0) {
        const j = await res.clone().json();
        if (Array.isArray(j) && j[0] && j[0].payload) {
          j[0].payload = Object.assign({}, j[0].payload, { shift: openShift });
          return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      }
    } catch (e) {}
    return res;
  };

  const t = new Date(openedAtMs);
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: t.toISOString() }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  /* this device closed the shift: no counted cash in the record, which is the case the old merge
   * did not protect */
  localStorage.setItem('vetora_shift_v5', JSON.stringify({
    isOpen: false, date: ymd, openedAt: new Date(openedAtMs).toISOString(), openedAtMs,
    closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString(), openingCash: 500,
    debtCollectionsCash: 0, refundsCash: 0,
    history: [{ id: 'shf-close-1', date: ymd, openedAtMs, actualCash: null, closedBy: 'clash', closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString() }],
  }));
  /* the day's sale: it belongs to this shift and must survive the merge */
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 'sale-a3-1', date: ymd, total: 200, payMethod: 'cash', shiftId: String(openedAtMs), items: [] }]));
}, MOCK, A, CLOUD_OPEN_AT, YMD);

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(13000);

/* first sync: the closed copy reaches the cloud and the merge base is set */
await p.evaluate(() => window.__vetoraOffline.syncNow('a3-base'));
await sleep(4000);
R.before = await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
  const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}');
  return { isOpen: s && s.isOpen, openedAtMs: s && s.openedAtMs, base: Object.keys((m.base || {})) };
});
check('the device starts with the shift closed', R.before.isOpen === false, R.before);

/* the stale open copy comes down on the next pull */
await p.evaluate(() => { window.__a3InjectOpen = true; });
await p.evaluate(() => window.__vetoraOffline.syncNow('a3-merge'));
await sleep(5000);

R.after = await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
  const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  return {
    isOpen: s && s.isOpen, openedAtMs: s && s.openedAtMs,
    histIds: (s && s.history || []).map((h) => h.id),
    sales: (sales || []).map((x) => ({ id: x.id, shiftId: x.shiftId, total: x.total })),
  };
});

if (MODE === 'newer') {
  check('a genuinely newer opening is taken', R.after.isOpen === true && Number(R.after.openedAtMs) === NEWER, R.after);
} else {
  check('the closed shift stays closed after the merge', R.after.isOpen === false, R.after);
}
check('the close record is still on the shift', (R.after.histIds || []).indexOf('shf-close-1') >= 0, R.after.histIds);
const sale = (R.after.sales || []).find((x) => x.id === 'sale-a3-1');
check('the day\'s sale is still there, still on its shift', !!sale && String(sale.shiftId) === String(A), sale);
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/a3-shift-close-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
