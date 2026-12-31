/* الإنقاذ: قيمة مبيعات مش JSON سليم — بنلقط السجلات الكاملة ونطبع أول/آخر واحد، قراءة بس.
 *   REPO=/tmp/fix-shift node tests/app/e2e-sales-salvage.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30407);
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
  if (window.name !== 'vt-salv') {
    window.name = 'vt-salv';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const sales = [];
    for (let i = 0; i < 40; i++) {
      const items = [{ id: 'item-' + i, productId: 'p1', sellMode: 'unit', name: 'منتج', department: 'البيت شوب', subCategory: 'دراي فود', qty: 2, unitLabel: 'علبة', deductKgOrUnits: 2, unitCost: 60, price: 100 }];
      sales.push({ id: 'sale-' + i, invoiceNum: 'VET-' + (1000 + i), shiftId: '1', visitId: '', date: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'), time: '10:00',
        clientId: null, clientName: 'عميل', cashierName: 'محمد', cashierId: 'st1', items, total: 200, paid: 200, remaining: 0, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], status: 'مكتمل' });
    }
    set('vetora_sales_v5', sales);
    set('vetora_workspace_code', 'vtr-qa-salv'); set('vetora_offline_dev_v1', 'off-qa-salv');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-salv', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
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

/* ١. قيمة سليمة: مفيش مسح، والنوع مصفوفة */
const clean = await evalRetry(() => { const s = window.__vetoraOffline.salesSalvage(); return { parseOk: s.parseOk, type: s.type, len: s.arrLen, recovered: s.recovered } });
check('١. قيمة سليمة: بتتفك عادي والنوع مصفوفة ٤٠، ومفيش مسح', clean.parseOk === true && clean.type === 'array' && clean.len === 40, clean);

/* ٢. قيمة مقطوعة في النص + كلام زيادة بعد آخر سجل: بيلقط السجلات الكاملة */
const trunc = await evalRetry(() => {
  const raw = localStorage.getItem('vetora_sales_v5');
  /* اقطع بعد القوس اللي بيقفل السجل رقم ٢٥ */
  let depth = 0, inStr = false, esc = false, cut = -1, seen = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charAt(i);
    if (inStr) { if (esc) { esc = false } else if (ch === '\\') { esc = true } else if (ch === '"') { inStr = false } continue }
    if (ch === '"') { inStr = true; continue }
    if (ch === '{') { depth++; continue }
    if (ch === '}') { depth--; if (depth === 0) { seen++; if (seen === 25) { cut = i; break } } }
  }
  const broken = raw.slice(0, cut + 1) + ',{"id":"sale-half","invoiceNum":"VET-9';
  localStorage.setItem('vetora_sales_v5', broken);
  const s = window.__vetoraOffline.salesSalvage();
  const after = localStorage.getItem('vetora_sales_v5');
  return { parseOk: s.parseOk, recovered: s.recovered, firstId: s.firstId, firstDate: s.firstDate, lastId: s.lastId, lastDate: s.lastDate,
    tailBytes: s.tailBytes, rawLen: s.rawLen, unchanged: after === broken, scanMs: s.scanMs };
});
check('٢. قيمة مقطوعة: مش بتتفك، ولقطنا ٢٥ سجل كامل، وأول/آخر واحد بأسمائهم',
  trunc.parseOk === false && trunc.recovered === 25 && trunc.firstId === 'sale-0' && trunc.lastId === 'sale-24' && !!trunc.firstDate && !!trunc.lastDate,
  trunc);
check('٢ب. البايتات بعد آخر سجل كامل محسوبة، والقيمة ما اتغيّرتش ولا بايت', trunc.tailBytes > 0 && trunc.unchanged === true, { tailBytes: trunc.tailBytes, rawLen: trunc.rawLen, unchanged: trunc.unchanged });
check('٢ج. المسح سريع (مش بيعلّق الشاشة)', trunc.scanMs < 2000, { scanMs: trunc.scanMs });

/* ٣. والضغط بيترفض على القيمة المكسورة: مفيش أي كتابة */
const refused = await evalRetry(async () => {
  const before = localStorage.getItem('vetora_sales_v5');
  const m = await window.__vetoraOffline.salesMigrate();
  const after = localStorage.getItem('vetora_sales_v5');
  return { state: m.state, unchanged: before === after };
});
check('٣. الضغط مرفوض على القيمة المكسورة والقيمة زي ما هي', refused.state === 'shape-unknown' && refused.unchanged === true, refused);

/* ٤. نص مشفّر مرتين: الإنقاذ بيقول إن جوه النص مصفوفة */
const dbl = await evalRetry(() => {
  const arr = [{ id: 'sale-x', date: '2026-12-01', items: [], total: 0 }];
  localStorage.setItem('vetora_sales_v5', JSON.stringify(JSON.stringify(arr)));   /* مشفّر مرتين */
  const s = window.__vetoraOffline.salesSalvage();
  return { parseOk: s.parseOk, type: s.type, innerType: s.innerType, innerLen: s.innerLen };
});
check('٤. نص مشفّر مرتين: بيتفك كنص وجواه مصفوفة بعددها', dbl.parseOk === true && dbl.type === 'string' && dbl.innerType === 'array' && dbl.innerLen === 1, dbl);
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
