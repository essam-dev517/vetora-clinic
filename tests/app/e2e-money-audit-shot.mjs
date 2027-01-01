/* v189: التدقيق لازم يبان على الشاشة (مش يتخزن في الذاكرة بس) — في البوابة وفي لوحة التشخيص
 *   REPO=/tmp/fix-shift node tests/app/e2e-money-audit-shot.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const SHOTS = process.env.SHOTS || '/downloads';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30412);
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
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((PORT) => {
  if (window.name !== 'vt-shot') {
    window.name = 'vt-shot';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    /* الأصل: ٣ ورديات مقفولة. الحالي: ٢ بس (واحدة ضاعت) — فالتدقيق لازم يقول ١ ناقص */
    const r1 = { id: 'h1', date: '2026-12-28', closedAt: '2026-12-28T21:00:00Z', openedAt: '09:00', openedAtMs: 1, openingCash: 500, actualCash: 700, expectedCash: 700, salesTotal: 1400, paid: 700, remaining: 0, debts: 0 };
    const r2 = { id: 'h2', date: '2026-12-29', closedAt: '2026-12-29T21:00:00Z', openedAt: '09:00', openedAtMs: 2, openingCash: 700, actualCash: 900, expectedCash: 900, salesTotal: 1800, paid: 900, remaining: 0, debts: 0 };
    const r3 = { id: 'h3', date: '2026-12-30', closedAt: '2026-12-30T21:00:00Z', openedAt: '09:00', openedAtMs: 3, openingCash: 900, actualCash: 1000, expectedCash: 1000, salesTotal: 2000, paid: 1000, remaining: 0, debts: 0 };
    const original = { isOpen: true, date: '2026-12-31', openedAt: '09:00', openedAtMs: 4, openingCash: 500, staffName: 'محمد', staffId: 'st1', history: [r3, r2, r1] };
    const current = Object.assign({}, original, { history: [r3, r1] });
    set('vetora_shift_v5', current);
    set('vetora_workspace_code', 'vtr-qa-shot'); set('vetora_offline_dev_v1', 'off-qa-shot');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-shot', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
    /* نسخة الأمان بتتحط قبل تحميل الصفحة: الأصل ٣ سجلات */
    try {
      const rq = indexedDB.open('vetora-archive', 2);
      rq.onupgradeneeded = () => { try { const db = rq.result; if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups'); if (!db.objectStoreNames.contains('sales')) { const st = db.createObjectStore('sales', { keyPath: 'id' }); st.createIndex('date', 'date') } } catch (e) {} };
      rq.onsuccess = () => { try { const db = rq.result; const tx = db.transaction('backups', 'readwrite'); tx.objectStore('backups').put(JSON.stringify(original), 'shift-safety-v187'); tx.oncomplete = () => { try { db.close() } catch (e) {} } } catch (e) {} };
    } catch (e) {}
  }
}, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000);
await sleep(6000);   /* التدقيق بيخلص عند ٣.٥ ثانية — بنستنى ٦ */

const gate = await evalRetry(() => { const b = document.getElementById('vm-vitals'); return b ? b.innerText : '' });
check('١. سطور التدقيق ظاهرة في البوابة من غير أي دوس',
  /تدقيق الفلوس:\s*3 سجل أصلي/.test(gate) && /الإجمالي: قبل/.test(gate) && /ناقص/.test(gate), { gate: gate.slice(0, 400) });
/* ننزل لسطور التدقيق في آخر البلوك عشان تبان في الصورة */
await p.setViewport({ width: 1280, height: 1500 });
await evalRetry(() => { const b = document.getElementById('vm-vitals'); if (b) b.scrollIntoView({ block: 'end' }); return true });
await sleep(900);
await p.screenshot({ path: path.join(SHOTS, 'money-audit-gate-1280.png') });

await evalRetry(() => { const b = document.getElementById('vm-cdiag'); if (b) b.click(); return true });
await sleep(1500);
const panel = await evalRetry(() => { const b = document.getElementById('vm-money'); return b ? b.innerText : '' });
check('٢. نفس السطور في لوحة «تشخيص»', /تدقيق الفلوس:\s*3 سجل أصلي/.test(panel) && /الإجمالي: قبل/.test(panel), { panel: panel.slice(0, 400) });
await p.screenshot({ path: path.join(SHOTS, 'money-audit-panel-1280.png') });
check('٣. السجل الناقص مسمّى برقمه', /h2/.test(panel) || /h2/.test(gate), { panel: panel.slice(0, 200) });
check('٤. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
