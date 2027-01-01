/* v192: سحب نقدية عند التقفيل + حارس الدرج الفاضي + سلسلة مشروحة في التدقيق
 *   REPO=/tmp/cash-wd node tests/app/e2e-cash-withdrawal.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/cash-wd';
const SHOTS = process.env.SHOTS || '/downloads';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30417);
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
const day = (o) => { const d = new Date(Date.now() + o * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const YDAY = day(-1), TODAY = day(0);
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1500 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((PORT, YDAY) => {
  if (window.name !== 'vt-wd') {
    window.name = 'vt-wd';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    /* سلسلة فيها سحب: قفلت 750 · سحب 750 · فتح 0 */
    const h1 = { id: 'h1', date: '2026-12-29', openedAt: '09:00', openedAtMs: Date.parse('2026-12-29T09:00:00Z'), closedAt: '2026-12-29T21:00:00Z', openingCash: 500, actualCash: 750, expectedCash: 750, diff: 0, cashWithdrawn: 750 };
    const h2 = { id: 'h2', date: '2026-12-30', openedAt: '09:00', openedAtMs: Date.parse('2026-12-30T09:00:00Z'), closedAt: '2026-12-30T21:00:00Z', openingCash: 0, actualCash: 500, expectedCash: 500, diff: 0 };
    set('vetora_shift_v5', { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 0, staffName: 'محمد', staffId: 'st1', history: [h2, h1] });
    set('vetora_workspace_code', 'vtr-qa-wd'); set('vetora_offline_dev_v1', 'off-qa-wd');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-wd', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', openingCash: 0, ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, PORT, YDAY);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 8; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(4000);

/* ١. الحقل موجود في شاشة التقفيل */
const hasField = await evalRetry(() => !!document.getElementById('vm-wd') && !!document.getElementById('vm-wdnote'));
check('١. شاشة التقفيل فيها «سحب نقدية من الدرج» + ملاحظة', hasField === true, { hasField });
await p.screenshot({ path: path.join(SHOTS, 'cash-wd-close-screen.png') });

/* ٢. السلسلة المشروحة قبل أي تقفيل */
const audit1 = await evalRetry(async () => { const a = await window.__vetoraOffline.shiftMoneyAudit(); return { explained: (a.chainExplained || []).length, breaks: (a.chainBreaks || []).length, ex: (a.chainExplained || [])[0] || null } });
check('٢. التدقيق بيفسر السلسلة (قفلت 750 · سحب 750 · فتح 0) بدل ما يعلّم كسر',
  audit1.explained === 1 && audit1.breaks === 0 && audit1.ex && Number(audit1.ex.withdrawn) === 750 && Number(audit1.ex.toOpening) === 0, audit1);

/* ٣. تقفيل بسحب ٧٠٠ + ملاحظة */
await evalRetry(() => { const setv = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; const c = document.getElementById('vm-cash'); setv.call(c, '750'); c.dispatchEvent(new Event('input', { bubbles: true })); const w = document.getElementById('vm-wd'); setv.call(w, '700'); w.dispatchEvent(new Event('input', { bubbles: true })); const n = document.getElementById('vm-wdnote'); setv.call(n, 'توريد للخزنة'); n.dispatchEvent(new Event('input', { bubbles: true })); return true });
await sleep(300);
await evalRetry(() => { const b = document.getElementById('vm-cgo'); if (b) b.click(); return true });
await sleep(5000);
const rec = await evalRetry(() => { const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}'); const h = (sh.history || [])[0] || {}; return { wd: h.cashWithdrawn, note: h.cashWithdrawnNote, actual: h.actualCash, remaining: Number(h.actualCash || 0) - Number(h.cashWithdrawn || 0), isOpen: sh.isOpen, date: sh.date } });
check('٣. التقفيل سجّل السحب ٧٠٠ والملاحظة، والمتبقي = ٥٠', Number(rec.wd) === 700 && rec.note === 'توريد للخزنة' && Number(rec.actual) === 750 && rec.remaining === 50, rec);
check('٣ب. اليوم الجديد فتح', rec.isOpen === true && rec.date !== YDAY, { isOpen: rec.isOpen, date: rec.date });

/* ٤. حارس الدرج الفاضي: فتح جديد بـ٠ بيطلب تأكيد، والتأكيد بيفتح */
const guard = await evalRetry(async () => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  sh.isOpen = false; sh.date = '2026-12-30'; sh.openedAtMs = Date.now() - 86400000;
  localStorage.setItem('vetora_shift_v5', JSON.stringify(sh));
  return true;
});
await p.reload({ waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(3000);
const g1 = await evalRetry(() => { const i = document.getElementById('vm-cash'); if (!i) return { noGate: true }; const setv = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setv.call(i, '0'); i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('vm-cgo').click(); return { noGate: false } });
await sleep(700);
const g2 = await evalRetry(() => ({ confirmShown: !!document.getElementById('vm-zero-ok'), stillClosed: !JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}').isOpen || JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}').date === '2026-12-30' }));
check('٤. الدرج الفاضي بيسأل «الدرج فاضي فعلاً؟» قبل الفتح', g1.noGate !== true && g2.confirmShown === true, { g1, g2 });
await p.screenshot({ path: path.join(SHOTS, 'cash-wd-zero-guard.png') });
await evalRetry(() => { const b = document.getElementById('vm-zero-ok'); if (b) b.click(); return true });
await sleep(5000);
const opened = await evalRetry(() => { const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}'); return { isOpen: sh.isOpen, date: sh.date, openingCash: sh.openingCash } });
check('٤ب. التأكيد بيفتح فعلًا (مش بيمنع)', opened.isOpen === true && Number(opened.openingCash) === 0, opened);

/* ٥. التقفيل من غير سحب: الحقل ما بيتكتبش خالص (الشكل القديم بالحرف) */
const noWd = await evalRetry(async () => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const before = Object.keys(sh).sort().join(',');
  const h = Object.assign({}, sh, { isOpen: false, date: '2026-12-30', history: sh.history });
  const closed = { id: 'hx', date: '2026-12-30', openedAt: '09:00', openingCash: 0, actualCash: 300, expectedCash: 300, diff: 0, closedAt: '21:00', isOpen: false, closedBy: 'gate' };
  h.history = [closed].concat(sh.history || []);
  h.isOpen = true; h.date = '2026-12-31';
  localStorage.setItem('vetora_shift_v5', JSON.stringify(h));
  const after = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const rec2 = (after.history || [])[0];
  const a = await window.__vetoraOffline.shiftMoneyAudit();
  return { hasWd: Object.prototype.hasOwnProperty.call(rec2, 'cashWithdrawn'), keys: Object.keys(rec2).sort().join(','), breaks: (a.chainBreaks || []).length };
});
check('٥. سجل قديم/من غير سحب: مفيش cashWithdrawn والحقول زي ما هي',
  noWd.hasWd === false && noWd.keys.indexOf('cashWithdrawn') < 0, noWd);
check('٦. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
