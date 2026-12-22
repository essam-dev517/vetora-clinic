/* Synthetic regression test. See tests/offline/README.md. */
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const MOCK_ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
/* Restore-after-wipe with the deletion-marker fix, on synthetic data only.
 *
 *  1. an old deletion for a row the file does not carry must survive the restore
 *  2. wipe -> restore the copy from before it -> the counts come back and stay after a sync
 *  3. they survive a reload
 *  4. a second device on the same workspace sees them
 *  5. a normal deletion made after the restore still syncs to the other device
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* the app reloads itself while it restores, so a plain reload can land on a target that is
   already navigating and throw. Retry instead of reading that flake as a failure. */
const reloadSafe = async (pg) => {
  for (let i = 0; i < 6; i++) {
    try { await pg.reload({ waitUntil: 'domcontentloaded' }); return true; } catch (e) { await sleep(1500); }
  }
  return false;
};
const WS = 'vtr-qa-par';
const DAY = 86400000;
/* the app reloads itself in this flow (wipe, restore, first boot), and a reload can detach the frame
   under an evaluate. A detached frame is not a test result, so the read is retried on the new frame. */
async function ev(page, fn, ...args) {
  /* the app reloads itself on boot when it repairs a device, so a read can land while the page is
     between documents. Wait for a live document, then read; give up only after the page settles. */
  for (let i = 0; i < 6; i++) {
    try {
      await page.evaluate(() => 1);
      return await page.evaluate(fn, ...args);
    } catch (e) {
      const m = String(e && e.message);
      if (!/detached|Target closed|Execution context|Session closed|Cannot find context|navigat/i.test(m)) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  return await page.evaluate(fn, ...args);
}

/* a test that says it checked the cloud has to prove it talked to the mock: restore-after-wipe once
   ran with the literal text 'MOCK' as the cloud url, so every call went to file:///.../MOCK and the
   green result was local behaviour only. If the mock log does not grow, the test fails. */
const MOCK_LOG = process.env.MOCK_LOG || '/tmp/mock-log.jsonl';
const mockLogLines = () => { try { return fs.readFileSync(MOCK_LOG, 'utf8').split('\n').filter(Boolean).length; } catch (e) { return 0; } };
const mockLogStart = mockLogLines();
const R = {};
const rowsFile = () => { try { return JSON.parse(fs.readFileSync(MOCK_ROWS, 'utf8')) } catch (e) { return {} } };

const salesSeed = [1, 2, 3].map((n) => ({ id: 's' + n, date: '2026-12-18', total: 100 * n, items: [] }));
const clientsSeed = [{ id: 'c1', name: 'أ', phone: '0100' }, { id: 'c2', name: 'ب', phone: '0101' }];
const invSeed = [{ id: 'i1', name: 'شامبو', price: 100, buyPrice: 60, quantity: 10 }, { id: 'i2', name: 'سيروم', price: 200, buyPrice: 140, quantity: 5 }];

async function device(name, seedExtra) {
  const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/tomb-' + name + '-' + Date.now(), args: ['--no-sandbox', '--allow-file-access-from-files'], defaultViewport: { width: 1440, height: 1100 } });
  const p = await br.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  p.on('dialog', async (d) => { try { await d.accept(); } catch (e) {} });
  await p.evaluateOnNewDocument((ws, sales, clients, inv, extra, mockUrl) => {
    sessionStorage.setItem('parLoads', String(Number(sessionStorage.getItem('parLoads') || 0) + 1));
    if (sessionStorage.getItem('sd') === '1') return;
    sessionStorage.setItem('sd', '1');
    const t = new Date();
    const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    localStorage.setItem('vetora_workspace_code', JSON.stringify(ws));
    localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: mockUrl, key: 'qa', enabled: true }));
    localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
    localStorage.setItem('vetora_role_v1', 'owner');
    localStorage.setItem('vetora_pin_skip_v1', '1');
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: t.toISOString() }));
    localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
    localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ name: 'عيادة الاختبار' }));
    localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: Date.now(), openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
    localStorage.setItem('vetora_sales_v5', JSON.stringify(sales));
    localStorage.setItem('vetora_clients_v5', JSON.stringify(clients));
    localStorage.setItem('vetora_inventory_v5', JSON.stringify(inv));
    localStorage.setItem('vetora_expenses_v5', JSON.stringify([{ id: 'expOWNER', date: '2026-12-18', title: 'إيجار', amount: 500 }]));
    localStorage.setItem('vetora_payables_v5', JSON.stringify([{ id: 'payOWNER', supplier: 'شركة', amount: 900 }]));
    if (extra && extra.meta) localStorage.setItem('vetora_offline_sync_v1', JSON.stringify(extra.meta));
  }, WS, salesSeed, clientsSeed, invSeed, seedExtra || null, MOCK);
  await p.goto(process.env.APP || new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(18000);
  return { br, p, errs };
}
const counts = (p) => ev(p, () => ({
  sales: JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length,
  clients: JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').length,
  inventory: JSON.parse(localStorage.getItem('vetora_inventory_v5') || '[]').length,
  backups: JSON.parse(localStorage.getItem('vetora_backups_v1') || '[]').map((b) => (b.reason || b.id)),
  tomb: (() => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } })(),
})).catch(() => null);
const click = (p, label) => ev(p, (l) => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === l); if (b) { b.click(); return true } return false }, label).catch(() => false);

/* ---------- device A ---------- */
const A = await device('A', { meta: { tomb: { at: Date.now() - 2 * DAY, ids: { sales: ['sOLD'], clients: ['cOLD'] } } } });
R.A_loaded = await counts(A.p);
R.pin = await ev(A.p, async () => { try { const rec = await window.VetoraPin.make('1234'); window.VetoraPin.write(rec); return 'ok' } catch (e) { return String(e).slice(0, 60) } });
await ev(A.p, () => { try { window.__vetoraMode.unlock() } catch (e) {} });
R.wipe = await ev(A.p, async () => { try { const w = await window.__vetoraWipe.run(); return { ok: w.ok, error: w.error || null, step: w.step || null, sharedError: w.sharedError || null, rolledBack: !!w.rolledBack, rowsLeft: w.cloudRowsLeft, sharedLeft: w.cloudRowsLeftShared, table: w.cloudBackupTable, rowReadBack: w.cloudBackupRowRead } } catch (e) { return String(e).slice(0, 120) } });
await sleep(2500);
R.A_afterWipe = await counts(A.p);
R.A_tombAfterWipe = await ev(A.p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });

/* restore the copy from before the wipe */
await ev(A.p, () => { try { window.VetoraSnapshots.ui() } catch (e) {} });
await sleep(1500);
await ev(A.p, () => { const b = [...document.querySelectorAll('button')].filter((x) => (x.textContent || '').trim() === 'استعادة'); if (b.length) b[0].click() });
await sleep(1500);
R.continue = await click(A.p, 'متابعة');
await sleep(1500);
await ev(A.p, () => { const a = [...document.querySelectorAll('input')].filter((i) => !i.disabled); if (!a.length) return; const el = a[a.length - 1]; const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value'); d.set.call(el, '1234'); el.dispatchEvent(new Event('input', { bubbles: true })) });
await sleep(500);
R.confirm = await click(A.p, 'تأكيد');
await sleep(2000);
R.overwrite = await click(A.p, 'استبدل السحابة بالنسخة');
await sleep(9000);
R.A_afterRestore = await counts(A.p);
R.A_tombAfterRestore = await ev(A.p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });
R.mockAfterRestore = Object.entries(rowsFile()).filter(([k]) => k.indexOf(WS) === 0).map(([k, v]) => ({ row: k, sales: ((v.payload || {}).sales || []).length }));

/* a sync, then a reload: the counts must not move */
R.sync = await ev(A.p, async () => { try { await window.__vetoraOffline.syncNow('qa'); return 'ok' } catch (e) { return String(e).slice(0, 80) } });
await sleep(4000);
R.A_afterSync = await counts(A.p);
R.mockAfterSync = Object.entries(rowsFile()).filter(([k]) => k.indexOf(WS) === 0).map(([k, v]) => ({ row: k, sales: ((v.payload || {}).sales || []).length }));
R.allowlist = Object.entries(rowsFile()).filter(([k]) => k.indexOf(WS) === 0).map(([k, v]) => ({
  row: k,
  expenses: ((v.payload || {}).expenses || []).length,
  payables: ((v.payload || {}).payables || []).length,
  keys: Object.keys((v.payload || {})).sort().join(','),
}));
R.A_reloadOk = await reloadSafe(A.p);
await sleep(16000);
R.A_afterReload = await counts(A.p);
R.A_backupStillListed = await ev(A.p, () => { try { return JSON.parse(localStorage.getItem('vetora_backups_v1') || '[]').map((b) => ({ reason: b.reason, hasBody: !!b.payload })) } catch (e) { return 'err' } });

/* ---------- device B: same workspace ---------- */
const B = await device('B', null);
R.B_loaded = await counts(B.p);

/* ---------- a normal deletion after the restore ---------- */
/* a deletion in the app is a save: the screen writes the shorter list and upserts it. A raw
 * localStorage write followed by a background sync is not a user action, and since P-03 the
 * background path no longer turns a short list into a tombstone. */
R.deleteLocal = await ev(A.p, async (mockUrl) => {
  try {
    const LSM = { clients: 'vetora_clients_v5', inventory: 'vetora_inventory_v5', payables: 'vetora_payables_v5', sales: 'vetora_sales_v5', expenses: 'vetora_expenses_v5', grooming: 'vetora_grooming_v5', auditLogs: 'vetora_audit_log_v5', wasteLogs: 'vetora_waste_log_v5', staffList: 'vetora_staff_v5', instapayPurchases: 'vetora_instapay_purchases_v5', movements: 'vetora_movements_v1', backups: 'vetora_backups_v1', staffRoster: 'vetora_staff_roster_v1', attendance: 'vetora_attendance_v1', stockCounts: 'vetora_stock_counts_v1', petSpecies: 'vetora_pet_species_v1' };
    const ARRAYS = ['clients', 'inventory', 'payables', 'sales', 'expenses', 'grooming', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases', 'movements', 'backups', 'staffRoster', 'attendance', 'stockCounts', 'petSpecies'];
    const OBJS = ['shift', 'clinicProfile'];
    const a = JSON.parse(localStorage.getItem(LSM.sales) || '[]').filter((x) => x.id !== 's3');
    localStorage.setItem(LSM.sales, JSON.stringify(a));
    /* a real deletion carries the app's marker: since P-03 a save alone is not evidence */
    if (window.__vetoraOffline && window.__vetoraOffline.recordDelete) window.__vetoraOffline.recordDelete('sales', 's3');
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    const res = await fetch(mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }) });
    return { left: a.length, status: res.status };
  } catch (e) { return 'err' }
}, MOCK);
R.syncAfterDelete = await ev(A.p, async () => { try { await window.__vetoraOffline.syncNow('qa-del'); return 'ok' } catch (e) { return String(e).slice(0, 80) } });
await sleep(5000);
R.mockAfterDelete = Object.entries(rowsFile()).filter(([k]) => k.indexOf(WS) === 0).map(([k, v]) => ({ row: k, sales: ((v.payload || {}).sales || []).length }));
R.A_tombAfterDelete = await ev(A.p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });
R.B_sync = await ev(B.p, async () => { try { await window.__vetoraOffline.syncNow('qa-b'); return 'ok' } catch (e) { return String(e).slice(0, 80) } });
await sleep(4000);
R.B_afterDelete = await counts(B.p);
R.B_reloadOk = await reloadSafe(B.p);
await sleep(15000);
R.B_afterDeleteReload = await counts(B.p);

R.A_errs = A.errs.slice(0, 3);
R.B_errs = B.errs.slice(0, 3);
R.verdict = {
  wiped: R.A_afterWipe && R.A_afterWipe.sales === 0,
  restoredOnDevice: R.A_afterRestore && R.A_afterRestore.sales === 3 && R.A_afterRestore.clients === 2 && R.A_afterRestore.inventory === 2,
  keptAfterSync: R.A_afterSync && R.A_afterSync.sales === 3,
  keptAfterReload: R.A_afterReload && R.A_afterReload.sales === 3,
  cloudHasThem: (R.mockAfterSync || []).every((r) => r.sales === 3),
  oldDeletionKept: !!(R.A_tombAfterRestore && R.A_tombAfterRestore.sales && R.A_tombAfterRestore.sales.indexOf('sOLD') >= 0),
  secondDeviceSees: R.B_loaded && R.B_loaded.sales === 3,
  ownerOnlyStayedOwnerOnly: (R.allowlist || []).every((r) => r.row.indexOf('|shared') < 0 || (r.expenses === 0 && r.payables === 0)),
  laterDeletionSynced: (R.mockAfterDelete || []).every((r) => r.sales === 2) && R.B_afterDeleteReload && R.B_afterDeleteReload.sales === 2,
};
R.verdict = Object.assign({}, R.verdict, { touchedTheCloud: mockLogLines() > mockLogStart });
console.log(JSON.stringify(R, null, 1));
fs.writeFileSync(OUT_DIR + '/restore-tomb.json', JSON.stringify(R, null, 1));
await A.br.close();
await B.br.close();
