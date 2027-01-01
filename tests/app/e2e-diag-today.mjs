/* v191: لوحة التشخيص على وردية مفتوحة النهاردة (مفيش بوابة) — التدقيق لازم يوصل ويترسم
 *   REPO=/tmp/audit-fix node tests/app/e2e-diag-today.mjs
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
const PORT = Number(process.env.PORT || 30415);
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
const TODAY = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1400 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((PORT, TODAY) => {
  if (window.name !== 'vt-diagtoday') {
    window.name = 'vt-diagtoday';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const r = (id, day, cash) => ({ id: id, date: day, closedAt: day + 'T21:00:00Z', openedAt: '09:00', openedAtMs: Date.parse(day + 'T09:00:00Z'), openingCash: 500, actualCash: cash, expectedCash: cash, salesTotal: cash * 2, paid: cash, remaining: 0, debts: 0 });
    /* وردية مفتوحة النهاردة → مفيش بوابة */
    set('vetora_shift_v5', { isOpen: true, date: TODAY, openedAt: '09:00', openedAtMs: Date.now() - 3600000, openingCash: 500, staffName: 'محمد', staffId: 'st1', history: [r('h3', '2026-12-30', 1000), r('h1', '2026-12-28', 700)] });
    set('vetora_workspace_code', 'vtr-qa-dt'); set('vetora_offline_dev_v1', 'off-qa-dt');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-dt', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
    /* نسخة أمان (٢ سجل) ونسخة سابقة (٣ سجلات) — عشان سطر «النسخة السابقة» يبان */
    try {
      const rq = indexedDB.open('vetora-archive', 2);
      rq.onupgradeneeded = () => { try { const db = rq.result; if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups'); if (!db.objectStoreNames.contains('sales')) { const st = db.createObjectStore('sales', { keyPath: 'id' }); st.createIndex('date', 'date') } } catch (e) {} };
      rq.onsuccess = () => {
        try {
          const db = rq.result;
          const cur = JSON.parse(localStorage.getItem('vetora_shift_v5'));
          const prev = Object.assign({}, cur, { history: cur.history.concat([r('h0', '2026-12-27', 600)]) });
          const tx = db.transaction('backups', 'readwrite');
          tx.objectStore('backups').put(JSON.stringify(cur), 'shift-safety-v187');
          tx.objectStore('backups').put(JSON.stringify(prev), 'shift-safety-prev');
          tx.oncomplete = () => { try { db.close() } catch (e) {} };
        } catch (e) {}
      };
    } catch (e) {}
  }
}, PORT, TODAY);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 8; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };

await p.goto('http://127.0.0.1:' + PORT + '/index.html?diag=1', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(1500);
const noGate = await evalRetry(() => !document.getElementById('vm-cgo'));
check('٠. وردية النهاردة مفتوحة: مفيش بوابة', noGate === true, { gateAbsent: noGate });
const early = await evalRetry(() => { const m = document.getElementById('vm-money'); return m ? m.innerText : 'MISSING' });
check('١. اللوحة اتفتحت من ?diag=1 وبينت الحالة الأولية', early !== 'MISSING', { early: early.slice(0, 120) });
await sleep(6000);
const late = await evalRetry(() => { const m = document.getElementById('vm-money'); return m ? m.innerText : '' });
check('٢. من غير أي دوس: التدقيق وصل واتكمل في اللوحة (مش «لسه شغال»)',
  /تدقيق الفلوس:\s*2 سجل أصلي/.test(late) && !/لسه شغال/.test(late), { panel: late.slice(0, 300) });
check('٣. سطر النسخة السابقة ظاهر في نفس البلوك (٣ أصلي · ١ ناقص)',
  /النسخة السابقة: 3 سجل/.test(late) && /ناقص 1/.test(late), { panel: late.slice(0, 400) });
check('٤. الإجمالي قبل/بعد ظاهر', /الإجمالي: قبل/.test(late), { panel: late.slice(0, 200) });
await p.screenshot({ path: path.join(SHOTS, 'diag-today-audit.png') });
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
