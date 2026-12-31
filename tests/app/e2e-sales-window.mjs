/* v186 (خطة فقط): نافذة الفواتير الحديثة + مخزن الأرشيف — من غير أي تغيير في الملف
 *   REPO=/tmp/fix-shift node tests/app/e2e-sales-window.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30405);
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
  if (window.name !== 'vt-win') {
    window.name = 'vt-win';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const sales = [];
    for (let i = 0; i < 600; i++) {
      const d = new Date(Date.now() - i * 8 * 3600 * 1000);   /* ~٢٠٠ يوم */
      const items = [{ id: 'item-' + i, productId: 'p1', sellMode: 'unit', name: 'منتج', department: 'البيت شوب', subCategory: 'دراي فود', qty: 2, unitLabel: 'علبة', deductKgOrUnits: 2, unitCost: 60, price: 100 }];
      sales.push({ id: 'sale-' + i, invoiceNum: 'VET-' + (1000 + i), shiftId: '1', visitId: '', date: d.toISOString().slice(0, 10), time: '10:00',
        clientId: null, clientName: 'عميل', cashierName: 'محمد', cashierId: 'st1', items, total: 200, paid: 200, remaining: 0, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], status: 'مكتمل' });
    }
    set('vetora_sales_v5', sales);
    set('vetora_workspace_code', 'vtr-qa-win'); set('vetora_offline_dev_v1', 'off-qa-win');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-win', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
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
await settle(20000); await sleep(1500);

const w = await evalRetry(() => {
  const raw0 = localStorage.getItem('vetora_sales_v5') || '';
  const plan = window.__vetoraOffline.salesWindow(90);
  const raw1 = localStorage.getItem('vetora_sales_v5') || '';
  return { plan, unchanged: raw0 === raw1 };
});
check('١. الخطة بتحسب الصح: تفضل + تتنقل = الإجمالي، والكيلو متقارب', w.plan.keep + w.plan.move === 600 && w.plan.move > 0 && Math.abs((w.plan.keepKB + w.plan.moveKB) - w.plan.totalKB) <= 2,
  { keep: w.plan.keep, move: w.plan.move, keepKB: w.plan.keepKB, moveKB: w.plan.moveKB, totalKB: w.plan.totalKB, cut: w.plan.cut });
check('٢. الخطة قراءة بس: الملف ما اتغيّرش ولا بايت', w.unchanged === true, { unchanged: w.unchanged });
check('٣. مجاميع النافذة + مجاميع القديم = مجاميع الكل بالقرش',
  w.plan.keepSums.total + w.plan.moveSums.total === 600 * 200 * 100 &&
  w.plan.keepSums.count + w.plan.moveSums.count === 600,
  { keepTotal: w.plan.keepSums.total, moveTotal: w.plan.moveSums.total, keepCount: w.plan.keepSums.count, moveCount: w.plan.moveSums.count });

const idb = await evalRetry(async () => {
  const plan = window.__vetoraOffline.salesWindow(90);
  const all = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  const older = all.filter((s) => !(s.date >= plan.cut));
  const put = await window.__vetoraOffline.archivePut(older);
  const cnt = await window.__vetoraOffline.archiveCount();
  const again = await window.__vetoraOffline.archivePut(older);   /* idempotent: نفس المفاتيح */
  const cnt2 = await window.__vetoraOffline.archiveCount();
  return { put, cnt, older: older.length, cnt2 };
});
check('٤. مخزن الأرشيف بياخد الفواتير القديمة بمفتاح id وبيعيد الكتابة من غير تكرار', idb.cnt === idb.older && idb.cnt2 === idb.older,
  idb);
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
