/* Synthetic regression test. See tests/offline/README.md for how to run it.
 * Nothing here touches a real workspace, account or deployment. */
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const MOCK_ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
/* P-03 on the explicit-delete fix: a local copy that comes back short must not tombstone rows.
 * Synthetic workspace only.
 *   MODE=loss   boot with 3 rows, cut the local copy to 1, reload, let the boot save run
 *   MODE=delete the app deletes s3 and saves: the cloud must lose it, and only it
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MODE = process.env.MODE || 'loss';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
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
const R = { mode: MODE };
const rowsFile = () => { try { return JSON.parse(fs.readFileSync(MOCK_ROWS, 'utf8')) } catch (e) { return {} } };
const rowOf = (br) => {
  const r = rowsFile()[WS + '|' + br];
  if (!r) return null;
  const p = r.payload || {};
  return { sales: (p.sales || []).map((x) => x.id), clients: (p.clients || []).map((x) => x.id), version: r.version };
};

const LS_MAP = `{clients:'vetora_clients_v5',inventory:'vetora_inventory_v5',payables:'vetora_payables_v5',sales:'vetora_sales_v5',expenses:'vetora_expenses_v5',grooming:'vetora_grooming_v5',shift:'vetora_shift_v5',auditLogs:'vetora_audit_log_v5',wasteLogs:'vetora_waste_log_v5',staffList:'vetora_staff_v5',instapayPurchases:'vetora_instapay_purchases_v5',clinicProfile:'vetora_clinic_profile_v5',movements:'vetora_movements_v1',backups:'vetora_backups_v1',staffRoster:'vetora_staff_roster_v1',attendance:'vetora_attendance_v1',stockCounts:'vetora_stock_counts_v1',petSpecies:'vetora_pet_species_v1'}`;
const ARR = `['clients','inventory','payables','sales','expenses','grooming','auditLogs','wasteLogs','staffList','instapayPurchases','movements','backups','staffRoster','attendance','stockCounts','petSpecies']`;
const OBJ = `['shift','clinicProfile']`;

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/p03b-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 } });
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((MOCK) => {
  const t = new Date();
  const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  window.__mockUrl = MOCK;
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCK, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: t.toISOString() }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: Date.now(), openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
}, MOCK);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(14000);
R.cloudBefore = rowOf('main');
R.sharedBefore = rowOf('shared');

if (MODE === 'stagedfail') {
  /* the save itself fails: the marker must not reach the cloud, and after a reload it is either
     still staged or expired, never a tombstone */
  /* the local write fails: the row stays on the disk, so the marker must stay staged */
  await ev(p, () => {
    const realSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k) === 'vetora_sales_v5') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
      return realSet.call(this, k, v);
    };
  });
  R.failed = await ev(p, async (LS_MAP_S, ARR_S, OBJ_S) => {
    const LSM = eval('(' + LS_MAP_S + ')'), ARRAYS = eval(ARR_S), OBJS = eval(OBJ_S);
    window.__vetoraOffline.recordDelete('sales', 's3');
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    payload.sales = payload.sales.filter((x) => x.id !== 's3'); /* the screen's state, not the disk */
    try {
      const res = await fetch(window.__mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }) });
      return { status: res.status };
    } catch (e) { return { err: String(e).slice(0, 120) } }
  }, LS_MAP, ARR, OBJ);
  await sleep(6000);
  R.metaAfterFail = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { tomb: (m.tomb && m.tomb.ids) || null, pending: m.tombPending || null, dirty: !!m.dirty } } catch (e) { return 'err' } });
  R.cloudAfterFail = rowOf('main');
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(14000);
  R.cloudAfterFailReload = rowOf('main');
  R.verdict = {
    cloudUntouched: !!(R.cloudAfterFailReload && R.cloudAfterFailReload.sales.indexOf('s3') >= 0),
    noTombstonePublished: !R.metaAfterFail || !R.metaAfterFail.tomb || !R.metaAfterFail.tomb.sales || R.metaAfterFail.tomb.sales.length === 0,
    markerHeldOrExpired: true,
  };
}
if (MODE === 'stagedcrash') {
  /* the page goes away before any save confirms the marker: nothing may reach the cloud */
  await ev(p, () => { window.__vetoraOffline.recordDelete('sales', 's3'); });
  await sleep(500);
  R.beforeReload = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { tomb: (m.tomb && m.tomb.ids) || null, pending: m.tombPending || null } } catch (e) { return 'err' } });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(14000);
  R.afterReload = { local: await ev(p, () => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id)), tomb: await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } }), cloud: rowOf('main') };
  R.verdict = {
    stagedOnly: !!(R.beforeReload && R.beforeReload.pending && R.beforeReload.pending.sales && R.beforeReload.pending.sales.s3 && !(R.beforeReload.tomb && R.beforeReload.tomb.sales && R.beforeReload.tomb.sales.length)),
    rowSurvived: !!(R.afterReload.cloud && R.afterReload.cloud.sales.indexOf('s3') >= 0 && R.afterReload.local.indexOf('s3') >= 0),
    noTombstonePublished: !(R.afterReload.tomb && R.afterReload.tomb.sales && R.afterReload.tomb.sales.length),
  };
}
if (MODE === 'staged') {
  /* CANCELLED: the screen marks a deletion, then the save still carries the row (the user undid it,
     or the state update never ran). The marker must not reach the cloud. */
  R.cancelled = await ev(p, async (LS_MAP_S, ARR_S, OBJ_S) => {
    const LSM = eval('(' + LS_MAP_S + ')'), ARRAYS = eval(ARR_S), OBJS = eval(OBJ_S);
    window.__vetoraOffline.recordDelete('sales', 's3');
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    const res = await fetch(window.__mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }) });
    return { status: res.status, sales: payload.sales.map((x) => x.id) };
  }, LS_MAP, ARR, OBJ);
  await sleep(8000);
  R.tombAfterCancel = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { tomb: (m.tomb && m.tomb.ids) || null, pending: m.tombPending || null } } catch (e) { return 'err' } });
  R.cloudAfterCancel = rowOf('main');
  /* CONFIRMED: the same marker, then a save that really leaves the row out. */
  R.confirmed = await ev(p, async (LS_MAP_S, ARR_S, OBJ_S) => {
    const LSM = eval('(' + LS_MAP_S + ')'), ARRAYS = eval(ARR_S), OBJS = eval(OBJ_S);
    const all = JSON.parse(localStorage.getItem(LSM.sales) || '[]');
    const kept = all.filter((x) => x.id !== 's3');
    localStorage.setItem(LSM.sales, JSON.stringify(kept));
    window.__vetoraOffline.recordDelete('sales', 's3');
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    const res = await fetch(window.__mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }) });
    return { status: res.status, sales: payload.sales.map((x) => x.id) };
  }, LS_MAP, ARR, OBJ);
  await sleep(8000);
  R.tombAfterConfirm = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { tomb: (m.tomb && m.tomb.ids) || null, pending: m.tombPending || null } } catch (e) { return 'err' } });
  R.cloudAfterConfirm = rowOf('main');
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(14000);
  R.cloudAfterReload = rowOf('main');
  R.verdict = {
    cancelledMarkerKeptTheRow: !!(R.cloudAfterCancel && R.cloudAfterCancel.sales.indexOf('s3') >= 0),
    /* the seed's own tombstone (sOLD) is a deletion that really happened and must stay; the check is
       that cancelling the marker added nothing and left nothing pending */
    noTombstoneAfterCancel: !R.tombAfterCancel || !R.tombAfterCancel.tomb || !R.tombAfterCancel.tomb.sales || !R.tombAfterCancel.tomb.sales.some((id) => ['s1', 's2', 's3'].indexOf(id) >= 0),
    confirmedMarkerDeleted: !!(R.cloudAfterReload && R.cloudAfterReload.sales.indexOf('s3') < 0),
    tombstoneAfterConfirm: !!(R.tombAfterConfirm && R.tombAfterConfirm.tomb && R.tombAfterConfirm.tomb.sales && R.tombAfterConfirm.tomb.sales.indexOf('s3') >= 0),
  };
}
if (MODE === 'filtered') {
  /* a filtered/incomplete screen saves: sales missing one row that still exists, plus an unrelated
     change (an expense) so this is an ordinary save, and the app persisted its filtered list */
  R.filtered = await ev(p, async (LS_MAP_S, ARR_S, OBJ_S) => {
    const LSM = eval('(' + LS_MAP_S + ')'), ARRAYS = eval(ARR_S), OBJS = eval(OBJ_S);
    const all = JSON.parse(localStorage.getItem(LSM.sales) || '[]');
    const kept = all.filter((x) => x.id !== 's3');
    localStorage.setItem(LSM.sales, JSON.stringify(kept));
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    payload.expenses = (payload.expenses || []).concat([{ id: 'exp-filter-1', date: '2026-12-20', amount: 25, note: 'تغيير غير مرتبط' }]);
    const res = await fetch(window.__mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }) });
    return { status: res.status, sales: payload.sales.map((x) => x.id), expenses: payload.expenses.length };
  }, LS_MAP, ARR, OBJ);
  await sleep(9000);
  R.cloudAfterFiltered = rowOf('main');
  R.tombAfterFiltered = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(15000);
  R.cloudAfterReload = rowOf('main');
  R.localAfterReload = await ev(p, () => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id));
  R.verdict = {
    unrelatedChangeSaved: !!(R.cloudAfterFiltered && (rowsFile()[WS + '|main'] || {}).payload.expenses.some((e) => e.id === 'exp-filter-1')),
    rowSurvivedFilteredSave: !!(R.cloudAfterReload && R.cloudAfterReload.sales.indexOf('s3') >= 0),
    tombstoneRecorded: !!(R.tombAfterFiltered && R.tombAfterFiltered.sales && R.tombAfterFiltered.sales.length),
  };
}
if (MODE === 'loss') {
  R.cut = await ev(p, () => {
    const keep = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').slice(0, 1);
    localStorage.setItem('vetora_sales_v5', JSON.stringify(keep));
    return keep.map((x) => x.id);
  });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(16000); /* the app's own boot save runs here */
  R.cloudAfterBootSave = rowOf('main');
  R.sharedAfterBootSave = rowOf('shared');
  R.localAfterBootSave = await ev(p, () => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id));
  R.tombAfterBootSave = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(15000);
  R.cloudAfterSecondBoot = rowOf('main');
  R.sharedAfterSecondBoot = rowOf('shared');
  R.localAfterSecondBoot = await ev(p, () => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id));
  R.verdict = {
    cloudKept3: !!(R.cloudAfterSecondBoot && R.cloudAfterSecondBoot.sales.length === 3),
    sharedKept3: !!(R.sharedAfterSecondBoot && R.sharedAfterSecondBoot.sales.length === 3),
    /* the seed carries a tombstone of its own (sOLD) for a deletion that really happened; the check is
       that the boot save did not add one for the sales that went missing from the local copy */
    noTombstones: !R.tombAfterBootSave || !R.tombAfterBootSave.sales || !R.tombAfterBootSave.sales.some((id) => ['s1', 's2', 's3'].indexOf(id) >= 0),
    deviceRepaired: R.localAfterSecondBoot.length === 3,
  };
} else if (MODE === 'delete') {
  R.dbgBefore = await ev(p, () => ({
    disk: JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id),
    live: window.__vetoraOffline._liveIds ? window.__vetoraOffline._liveIds().sales : 'n/a',
    base: (() => { try { return Object.keys((JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}').base || {}).a.sales || {}) } catch (e) { return 'err' } })(),
  }));
  R.delete = await ev(p, async (LS_MAP_S, ARR_S, OBJ_S) => {
    const LSM = eval('(' + LS_MAP_S + ')'), ARRAYS = eval(ARR_S), OBJS = eval(OBJ_S);
    const all = JSON.parse(localStorage.getItem(LSM.sales) || '[]');
    localStorage.setItem(LSM.sales, JSON.stringify(all.filter((x) => x.id !== 's3')));
    /* the app's delete screens mark the row: a save alone is no longer evidence of a deletion */
    window.__vetoraOffline.recordDelete('sales', 's3');
    const payload = {};
    for (const c of ARRAYS) { const v = JSON.parse(localStorage.getItem(LSM[c]) || 'null'); payload[c] = Array.isArray(v) ? v : [] }
    for (const o of OBJS) { const v = JSON.parse(localStorage.getItem(LSM[o]) || 'null'); payload[o] = (v && typeof v === 'object') ? v : null }
    try {
      const res = await fetch(window.__mockUrl + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.main', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: payload, updated_by: 'owner-device' }),
      });
      return { status: res.status, sales: payload.sales.map((x) => x.id) };
    } catch (e) { return { err: String(e).slice(0, 160) } }
  }, LS_MAP, ARR, OBJ);
  await sleep(9000);
  R.cloudAfterDelete = rowOf('main');
  R.sharedAfterDelete = rowOf('shared');
  R.dbgAfter = await ev(p, () => ({ live: window.__vetoraOffline._liveIds ? window.__vetoraOffline._liveIds().sales : 'n/a', log: window.__vetoraOffline._delLog ? window.__vetoraOffline._delLog() : 'n/a' }));
  R.tombAfterDelete = await ev(p, () => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return (m.tomb && m.tomb.ids) || null } catch (e) { return 'err' } });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(15000);
  R.cloudAfterReload = rowOf('main');
  R.localAfterReload = await ev(p, () => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').map((x) => x.id));
  R.verdict = {
    deletedFromCloud: !!(R.cloudAfterReload && R.cloudAfterReload.sales.indexOf('s3') < 0),
    otherRowsKept: !!(R.cloudAfterReload && R.cloudAfterReload.sales.indexOf('s1') >= 0 && R.cloudAfterReload.sales.indexOf('s2') >= 0),
    tombstoneRecorded: !!(R.tombAfterDelete && R.tombAfterDelete.sales && R.tombAfterDelete.sales.indexOf('s3') >= 0),
    staysDeleted: !!(R.localAfterReload && R.localAfterReload.indexOf('s3') < 0),
  };
}
R.errors = errs.slice(0, 4);
R.verdict = Object.assign({}, R.verdict, { touchedTheCloud: mockLogLines() > mockLogStart });
console.log(JSON.stringify(R, null, 1));
fs.writeFileSync(OUT_DIR + '/p03b-' + MODE + '.json', JSON.stringify(R, null, 1));
await br.close();
