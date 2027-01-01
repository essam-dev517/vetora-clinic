/* v190: نسخة الأمان بتتاخد في أول الإقلاع قبل أي تغيير، والتدقيق بيقارن بالنسخة السابقة
 *   REPO=/tmp/audit-fix node tests/app/e2e-audit-snapshot.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/audit-fix';
const SHOTS = process.env.SHOTS || '/downloads';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30414);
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
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1500 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((PORT) => {
  if (window.name !== 'vt-snap') {
    window.name = 'vt-snap';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const rec = (id, day, cash, kids) => { const o = { id: id, date: day, closedAt: day + 'T21:00:00Z', openedAt: '09:00', openedAtMs: Date.parse(day + 'T09:00:00Z'), openingCash: 500, actualCash: cash, expectedCash: cash, salesTotal: cash * 2, paid: cash, remaining: 0, debts: 0, staffName: 'محمد' }; if (kids) o.history = kids; return o };
    let l3 = []; for (let i = 0; i < 13; i++) l3.push(rec('L3-' + i, '2026-10-' + String(1 + i).padStart(2, '0'), 600 + i));
    let l2 = []; for (let i = 0; i < 13; i++) l2.push(rec('L2-' + i, '2026-11-' + String(1 + i).padStart(2, '0'), 700 + i, l3));
    let l1 = []; for (let i = 0; i < 13; i++) l1.push(rec('L1-' + i, '2026-12-' + String(1 + i).padStart(2, '0'), 800 + i, l2));
    set('vetora_shift_v5', { isOpen: true, date: '2026-12-31', openedAt: '09:00', openedAtMs: Date.parse('2026-12-31T09:00:00Z'), openingCash: 500, staffName: 'محمد', staffId: 'st1', history: l1 });
    set('vetora_workspace_code', 'vtr-qa-snap'); set('vetora_offline_dev_v1', 'off-qa-snap');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-snap', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
  /* تسجيل كل كتابة على مفتاح الوردية بوقتها — لإثبات إن النسخة بتتاخد قبل أي كتابة */
  try {
    const origSet = Storage.prototype.setItem, origRem = Storage.prototype.removeItem;
    window.__shiftWrites = [];
    Storage.prototype.setItem = function (k, v) { if (String(k) === 'vetora_shift_v5') { try { window.__shiftWrites.push({ op: 'set', at: Date.now() }) } catch (e) {} } return origSet.call(this, k, v) };
    Storage.prototype.removeItem = function (k) { if (String(k) === 'vetora_shift_v5') { try { window.__shiftWrites.push({ op: 'remove', at: Date.now() }) } catch (e) {} } return origRem.call(this, k) };
  } catch (e) {}
}, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 8; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };

/* ---- الإقلاع الأول ---- */
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(3000);
const boot1 = await evalRetry(async () => {
  const st = window.__vetoraOffline.shiftSafetyState();
  const writes = (window.__shiftWrites || []).slice();
  return { state: st.state, bytes: st.bytes, at: st.at, readAt: st.readAt, writes: writes, firstWrite: writes.length ? writes[0].at : null };
});
check('١. الإقلاع الأول: النسخة اتاخدت والملف المتداخل زي ما هو', boot1.state === 'ok' && boot1.bytes > 20000, { state: boot1.state, kb: Math.round((boot1.bytes || 0) / 1024) });
/* النسخة بتقرا النص في أول لحظة من الإقلاع — أي كتابة بعد القراءة دي متأخرة عنها */
check('٢. النص اتقرا للنسخة قبل أي كتابة على مفتاح الوردية', boot1.firstWrite === null || boot1.firstWrite >= boot1.readAt,
  { readAt: boot1.readAt, firstWrite: boot1.firstWrite, writes: boot1.writes.slice(0, 3) });

/* ---- تغيير من مسار المنتج: فرد + فقدان سجل ---- */
const prod = await evalRetry(async () => {
  await window.__vetoraOffline.shiftRepair();
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const keep = (sh.history || []).filter((e) => e.id !== 'L2-5');
  localStorage.setItem('vetora_shift_v5', JSON.stringify(Object.assign({}, sh, { history: keep })));
  return { after: (JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}').history || []).length };
});
check('٣. مسار المنتج غيّر الملف (فرد + سجل ناقص)', prod.after === 38, prod);

/* ---- الإقلاع الثاني ---- */
await p.reload({ waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(6000);
const boot2 = await evalRetry(async () => {
  const a = window.__vetoraOffline.shiftMoneyAuditState ? await window.__vetoraOffline.shiftMoneyAudit() : null;
  const box = document.getElementById('vm-vitals');
  return { prev: a && a.prev ? { original: a.prev.original, present: a.prev.present, missing: a.prev.missing.length, diffs: a.prev.diffs.length, before: a.prev.totalBefore, after: a.prev.totalAfter } : null,
    current: a ? { original: a.original, missing: a.missing.length } : null, gate: box ? box.innerText : '' };
});
check('٤. الإقلاع الثاني: النسخة السابقة موجودة والتدقيق بيوري فرق حقيقي مش صفر',
  boot2.prev && boot2.prev.original === 39 && boot2.prev.missing === 1 && boot2.prev.before !== boot2.prev.after,
  boot2.prev);
check('٥. السطور ظاهرة في البوابة (النسخة السابقة + الناقص + الإجمالي)', /النسخة السابقة/.test(boot2.gate) && /سابق ناقص/.test(boot2.gate), { gate: boot2.gate.slice(-400) });
await evalRetry(() => { const b = document.getElementById('vm-vitals'); if (b) b.scrollIntoView({ block: 'end' }); return true });
await sleep(800);
await p.screenshot({ path: path.join(SHOTS, 'audit-snapshot-boot2-gate.png') });
await evalRetry(() => { const b = document.getElementById('vm-cdiag'); if (b) b.click(); return true });
await sleep(1500);
const panel = await evalRetry(() => { const b = document.getElementById('vm-money'); return b ? b.innerText : '' });
check('٦. نفس السطور في لوحة «تشخيص»', /النسخة السابقة/.test(panel), { panel: panel.slice(0, 300) });
await p.screenshot({ path: path.join(SHOTS, 'audit-snapshot-boot2-panel.png') });

/* ---- نسخة بترمي: الإقلاع ما بيتأثرش ---- */
const p2 = await br.newPage(); const errs2 = []; p2.on('pageerror', (e) => errs2.push(String(e).slice(0, 140)));
await p2.evaluateOnNewDocument(() => { try { Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('blocked') } }, configurable: true }) } catch (e) {} });
await p2.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
const ok2 = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if (await p2.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root') && (document.body.innerText || '').length > 40)) return true } catch (e) {} await sleep(500) } return false })();
const safe2 = await p2.evaluate(() => { try { return window.__vetoraOffline.shiftSafetyState().state } catch (e) { return 'none' } });
check('٧. النسخة لما ترمي: الحالة error والإقلاع واللوحة شغالين', ok2 === true && safe2 === 'error', { bootOk: ok2, state: safe2 });
check('٨. مفيش أخطاء JS', errs.length === 0 && errs2.length === 0, errs.slice(0, 2));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
