/* v189: تدقيق الفلوس — النسخة الأصلية (IndexedDB) مقابل اللي على الجهاز، قراءة فقط
 *   REPO=/tmp/fix-shift node tests/app/e2e-money-audit.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30411);
const srv = http.createServer((q, r) => {
  const raw = (q.url || '/').split('?')[0];
  if (raw.indexOf('/rest/v1/') === 0) { r.writeHead(503); return r.end('no') }
  let u = decodeURIComponent(raw); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((PORT) => {
  if (window.name !== 'vt-money') {
    window.name = 'vt-money';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const rec = (id, day, cash, kids) => { const o = { id: id, date: day, closedAt: day + 'T21:00:00Z', openingCash: 500, actualCash: cash, expectedCash: cash, diff: 0, salesTotal: cash * 2, paid: cash, remaining: 0, debts: 0, staffName: 'محمد' }; if (kids && kids.length) o.history = kids; return o };
    let l3 = []; for (let i = 0; i < 13; i++) l3.push(rec('L3-' + i, '2026-10-' + String(1 + i).padStart(2, '0'), 600 + i, null));
    let l2 = []; for (let i = 0; i < 13; i++) l2.push(rec('L2-' + i, '2026-11-' + String(1 + i).padStart(2, '0'), 700 + i, l3));
    let l1 = []; for (let i = 0; i < 13; i++) l1.push(rec('L1-' + i, '2026-12-' + String(1 + i).padStart(2, '0'), 800 + i, l2));
    set('vetora_shift_v5', { isOpen: true, date: '2026-12-31', openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, staffName: 'محمد', staffId: 'st1', history: l1 });
    set('vetora_workspace_code', 'vtr-qa-money'); set('vetora_offline_dev_v1', 'off-qa-money');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-money', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(1500);

/* التهيئة: نسخة أمان من الأصل المتداخل، وبعدين فرد — زي اللي حصل على جهازه بالظبط */
const setup = await evalRetry(async () => {
  const safe = await window.__vetoraOffline.shiftSafetyCopy();
  const rep = await window.__vetoraOffline.shiftRepair();
  return { safe: safe.state, repair: rep.state, before: rep.before, after: rep.after };
});
check('٠. التهيئة: نسخة أمان متحققة وفرد ٣٩ سجل', setup.safe === 'ok' && setup.repair === 'done' && setup.after === 39, setup);

/* ١. مطابق تمامًا: صفر ناقص وصفر فرق */
const same = await evalRetry(async () => {
  const before = localStorage.getItem('vetora_shift_v5');
  const a = await window.__vetoraOffline.shiftMoneyAudit();
  return { state: a.state, original: a.original, present: a.present, missing: a.missing.length, diffs: a.diffs.length, unchanged: localStorage.getItem('vetora_shift_v5') === before };
});
check('١. مطابق: ٣٩ أصلي · ٣٩ موجود · ٠ ناقص · ٠ فرق', same.state === 'ok' && same.original === 39 && same.present === 39 && same.missing === 0 && same.diffs === 0, same);

/* ٢. سجل واحد ناقص: بيتسمّى بأرقامه */
const gone = await evalRetry(async () => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const keep = sh.history.filter((e) => e.id !== 'L2-5');
  localStorage.setItem('vetora_shift_v5', JSON.stringify(Object.assign({}, sh, { history: keep })));
  const a = await window.__vetoraOffline.shiftMoneyAudit();
  return { original: a.original, present: a.present, missing: a.missing };
});
check('٢. سجل ناقص: اتسمّى بالـid والتاريخ وفتح/فعلي/متوقع',
  gone.missing.length === 1 && gone.missing[0].id === 'L2-5' && gone.missing[0].openingCash === 500 && gone.missing[0].actualCash === 705 && gone.missing[0].expectedCash === 705,
  gone);

/* ٣. حقل اتغيّر: بيتسمّى الحقل والرقمين */
const changed = await evalRetry(async () => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const h = sh.history.map((e) => (e.id === 'L1-3' ? Object.assign({}, e, { actualCash: 9999 }) : e));
  localStorage.setItem('vetora_shift_v5', JSON.stringify(Object.assign({}, sh, { history: h })));
  const a = await window.__vetoraOffline.shiftMoneyAudit();
  return { diffs: a.diffs };
});
check('٣. فرق في actualCash: الحقل والرقمين ظاهرين',
  changed.diffs.some((x) => x.id === 'L1-3' && x.field === 'actualCash' && Number(x.was) === 803 && Number(x.now) === 9999),
  { diffs: changed.diffs.slice(0, 4) });

/* ٤. النسخة الأصلية ما اتغيّرتش بعد كل النداءات، والتدقيق ما بيكتبش */
const noWrites = await evalRetry(async () => {
  const db = await new Promise((res, rej) => { const rq = indexedDB.open('vetora-archive', 2); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) });
  const getSafe = () => new Promise((res, rej) => { const tx = db.transaction('backups', 'readonly'); const rq = tx.objectStore('backups').get('shift-safety-v187'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) });
  const s1 = await getSafe();
  const cur1 = localStorage.getItem('vetora_shift_v5');
  await window.__vetoraOffline.shiftMoneyAudit();
  const s2 = await getSafe();
  const cur2 = localStorage.getItem('vetora_shift_v5');
  try { db.close() } catch (e) {}
  return { safeSame: s1 === s2, curSame: cur1 === cur2, safeKB: Math.round(String(s1 || '').length / 1024) };
});
check('٤. قراءة فقط: النسخة الأصلية والملف الحالي بايت ببايت زي ما هما', noWrites.safeSame === true && noWrites.curSame === true, noWrites);

/* ٥. نسخة أمان مش موجودة: بيقول كده مش أصفار */
const noSafe = await evalRetry(async () => {
  const db = await new Promise((res, rej) => { const rq = indexedDB.open('vetora-archive', 2); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error) });
  await new Promise((res, rej) => { const tx = db.transaction('backups', 'readwrite'); tx.objectStore('backups').delete('shift-safety-v187'); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error) });
  try { db.close() } catch (e) {}
  const a = await window.__vetoraOffline.shiftMoneyAudit();
  return { state: a.state, original: a.original };
});
check('٥. مفيش نسخة أمان: الحالة no-safety-copy مش أصفار', noSafe.state === 'no-safety-copy', noSafe);
check('٦. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
