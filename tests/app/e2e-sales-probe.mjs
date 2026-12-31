/* v186: الشكل الحقيقي للمفتاح + رفض الضغط على شكل مش مفهوم + الإصلاح الذاتي للقشرة القديمة
 *   REPO=/tmp/fix-shift node tests/app/e2e-sales-probe.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30406);
const srv = http.createServer((q, r) => {
  const raw = (q.url || '/').split('?')[0];
  if (raw.indexOf('/rest/v1/') === 0) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('[]') }
  let u = decodeURIComponent(raw); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 1000 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((PORT) => {
  if (window.name !== 'vt-probe') {
    window.name = 'vt-probe';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const sales = [];
    for (let i = 0; i < 60; i++) {
      const items = [{ id: 'item-' + i, productId: 'p1', sellMode: 'unit', name: 'منتج', department: 'البيت شوب', subCategory: 'دراي فود', qty: 2, unitLabel: 'علبة', deductKgOrUnits: 2, unitCost: 60, price: 100 }];
      sales.push({ id: 'sale-' + i, invoiceNum: 'VET-' + (1000 + i), shiftId: '1', visitId: '', date: new Date(Date.now() - i * 3600000).toISOString().slice(0, 10), time: '10:00',
        clientId: null, clientName: 'عميل', cashierName: 'محمد', cashierId: 'st1', items, total: 200, paid: 200, remaining: 0, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], status: 'مكتمل' });
    }
    set('vetora_sales_v5', sales);
    set('vetora_workspace_code', 'vtr-qa-probe'); set('vetora_offline_dev_v1', 'off-qa-probe');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-probe', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_shift_v5', { isOpen: true, date: new Date().toISOString().slice(0, 10), openedAt: '09:00', openedAtMs: Date.now() - 3600000, openingCash: 500, history: [] });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(1200);

/* ١. مفتاح سليم: الشكل مفهوم والضغط بيمشي */
const ok1 = await evalRetry(() => { const q = window.__vetoraOffline.salesProbe(); return { type: q.type, len: q.arrLen, ok: q.ok, rawLen: q.rawLen, payloadLen: q.payload && q.payload.len, push: q.pushBytes, keys: q.firstKeys && q.firstKeys.length, allKeys: q.allKeys }; });
check('١. المفتاح السليم: مصفوفة، عددها مطابق للـpayload، والشكل مفهوم', ok1.type === 'array' && ok1.len === 60 && ok1.ok === true && ok1.payloadLen === 60 && ok1.push > 0 && ok1.allKeys.length >= 1, ok1);

/* ٢. قيمة مشفّرة مرتين (نص جواه JSON): الشكل مش مفهوم والضغط مرفوض، والمفتاح ما اتغيّرش */
const enc = await evalRetry(async () => {
  const raw = localStorage.getItem('vetora_sales_v5');
  localStorage.setItem('vetora_sales_v5', JSON.stringify(raw));           /* تشفير مزدوج */
  const q = window.__vetoraOffline.salesProbe();
  const m = await window.__vetoraOffline.salesMigrate();
  const still = localStorage.getItem('vetora_sales_v5');
  const audit = window.__vetoraOffline.salesAudit();
  return { probeType: q.type, doubleEncoded: q.doubleEncoded, ok: q.ok, migState: m.state, unchanged: still === JSON.stringify(raw), auditInvoices: audit.invoices };
});
check('٢. قيمة مشفّرة مرتين: الشكل مش مفهوم، الضغط مرفوض (shape-unknown)، والمفتاح زي ما هو',
  enc.probeType === 'string' && enc.doubleEncoded === true && enc.ok === false && enc.migState === 'shape-unknown' && enc.unchanged === true,
  enc);
check('٢ب. والقياس بيوري صفر فواتير على الشكل المشفّر (مش بيضغط على الظن)', enc.auditInvoices === 0, { auditInvoices: enc.auditInvoices });

/* ٣. رجّع الشكل السليم → الضغط بيمشي تاني */
const ok2 = await evalRetry(async () => {
  const enc2 = JSON.parse(localStorage.getItem('vetora_sales_v5'));
  localStorage.setItem('vetora_sales_v5', enc2);
  const q = window.__vetoraOffline.salesProbe();
  const m = await window.__vetoraOffline.salesMigrate();
  const after = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  return { ok: q.ok, state: m.state, compact: !!(after[0] && Array.isArray(after[0].items) && Array.isArray(after[0].items[0])) };
});
check('٣. بعد رجوع الشكل السليم: الضغط اشتغل والملف بقى مضغوط', ok2.ok === true && ok2.state === 'done' && ok2.compact === true, ok2);

/* ٣ب. سجل فيه blob كبير: الحفر لازم يسمّي أكبر حقل بالاسم */
const deep = await evalRetry(() => {
  const arr = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  const full = window.__vetoraOffline.expandSales(arr);
  full[0] = Object.assign({}, full[0], { photo: 'data:image/png;base64,' + 'A'.repeat(180000) });
  localStorage.setItem('vetora_sales_v5', JSON.stringify(full));
  const d = window.__vetoraOffline.salesDeep();
  return { type: d.type, rawKB: Math.round(d.rawLen / 1024), biggest: d.records[0] && d.records[0].biggest, recKB: Math.round((d.recordRaw || 0) / 1024), sumKB: Math.round((d.recordFieldSum || 0) / 1024), topFields: (d.records[0] || {}).fields.slice(0, 3) };
});
check('٣ب. سجل فيه blob ١٨٠ كيلو: الحفر سمّى الحقل الكبير وحجمه',
  deep.biggest && deep.biggest.path === 'photo' && deep.biggest.bytes > 170000 && deep.rawKB > 150 && Math.abs(deep.recKB - deep.sumKB) <= 2,
  deep);

/* ٣ج. القيمة الخام أكبر بكتير من المفهوم (حشو/تشويه): الضغط بيترفض shape-mismatch */
const pad = await evalRetry(async () => {
  const arr = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  const small = arr.map((x) => { const y = Object.assign({}, x); delete y.photo; return y; });
  localStorage.setItem('vetora_sales_v5', JSON.stringify(small) + ' '.repeat(400000));
  const q = window.__vetoraOffline.salesProbe();
  const m = await window.__vetoraOffline.salesMigrate();
  return { probeOk: q.ok, state: m.state, rawLen: m.rawLen, measuredLen: m.measuredLen };
});
check('٣ج. القيمة الخام ٤٠٠ كيلو زيادة على المفهوم: الضغط مرفوض (shape-mismatch)',
  pad.probeOk === true && pad.state === 'shape-mismatch' && pad.rawLen - pad.measuredLen > 390000, pad);

/* ٣د. مفتاح تاني فيه فواتير حقيقية: الحفر بيلاقيه */
const other = await evalRetry(() => {
  const arr = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  localStorage.setItem('vetora_sales_old_v5', JSON.stringify(window.__vetoraOffline.expandSales(arr)));
  const d = window.__vetoraOffline.salesDeep();
  return { found: d.otherKeys };
});
check('٣د. مفتاح تاني فيه فواتير: الحفر بيسمّيه وبيعدّ فواتيره',
  Array.isArray(other.found) && other.found.some((x) => x.k === 'vetora_sales_old_v5' && x.count > 0), other);

/* ٤. الإصلاح الذاتي: كاش باسم نسخة تانية → التطبيق بيعيد التحميل لوحده بـ?v= */
await evalRetry(async () => {
  /* الـSW القديم بيعيد إنشاء كاشه عند أول طلب، فلازم يتشال هو كمان */
  try { const rs = await navigator.serviceWorker.getRegistrations(); for (const r of rs) { try { await r.unregister() } catch (e) {} } } catch (e) {}
  const ks = await caches.keys();
  for (const k of ks) await caches.delete(k);
  await caches.open('vetora-shell-v199');
  return true;
});
/* من غير تسجيل SW تاني، عشان ما يتعملش كاش جديد قبل ما الإصلاح الذاتي يقرا القائمة */
await p.evaluateOnNewDocument(() => {
  try { Object.defineProperty(navigator, 'serviceWorker', { value: { register: () => Promise.resolve({ update() {} }), getRegistrations: () => Promise.resolve([]) }, configurable: true }) } catch (e) {}
});
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await sleep(5000);
let healed = false, urlNow = '';
for (let i = 0; i < 12 && !healed; i++) {
  await sleep(1200);
  try { urlNow = await p.evaluate(() => location.search); healed = /\?v=\d+/.test(urlNow) } catch (e) {}
}
check('٤. قشرة قديمة (كاش مش باسم النسخة الحالية): التطبيق صلّح نفسه وأعاد التحميل بـ?v=', healed, { url: urlNow });
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
