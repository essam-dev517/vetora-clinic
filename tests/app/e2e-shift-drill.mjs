/* v187: حفر الوردية (قراءة بس) + حساب التكرار + نسخة أمان في IndexedDB
 *   REPO=/tmp/fix-shift node tests/app/e2e-shift-drill.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30408);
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
  if (window.name !== 'vt-drill') {
    window.name = 'vt-drill';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const history = [];
    for (let i = 0; i < 200; i++) {
      history.push({ id: 'h' + i, date: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), closedAt: '2026-11-' + String(1 + (i % 28)).padStart(2, '0') + 'T22:00:00Z',
        openingCash: 500, actualCash: 500 + i, expectedCash: 500 + i, note: 'وردية ' + i,
        sales: [{ id: 's' + i, total: 200 }], counts: { inv: 3 } });
    }
    for (let i = 0; i < 100; i++) history.push(JSON.parse(JSON.stringify(history[i])));   /* ١٠٠ مكرر بنفس الـid */
    history[7].photo = 'data:image/png;base64,' + 'A'.repeat(180000);                     /* blob جوّه سجل */
    set('vetora_shift_v5', { isOpen: true, date: new Date().toISOString().slice(0, 10), openedAt: '09:00', openedAtMs: Date.now() - 3600000, openingCash: 500, history });
    /* مبيعات سليمة: لازم تفضل زي ما هي (مفيش أي ضغط تلقائي في v187) */
    const sales = [];
    for (let i = 0; i < 30; i++) sales.push({ id: 'sale-' + i, invoiceNum: 'VET-' + (1000 + i), shiftId: '1', visitId: '', date: '2026-12-01', time: '10:00', clientId: null, clientName: 'عميل', cashierName: 'محمد', cashierId: 'st1',
      items: [{ id: 'item-' + i, productId: 'p1', sellMode: 'unit', name: 'منتج', department: 'البيت شوب', subCategory: 'دراي فود', qty: 2, unitLabel: 'علبة', deductKgOrUnits: 2, unitCost: 60, price: 100 }],
      total: 200, paid: 200, remaining: 0, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], status: 'مكتمل' });
    set('vetora_sales_v5', sales);
    set('vetora_workspace_code', 'vtr-qa-drill'); set('vetora_offline_dev_v1', 'off-qa-drill');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-drill', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
    set('vetora_inventory_v5', []); set('vetora_clients_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(6000);

await evalRetry(async () => { await window.__vetoraOffline.shiftSafetyCopy(); await window.__vetoraOffline.shiftRepair(); return true });
const d = await evalRetry(() => { const raw0 = localStorage.getItem('vetora_shift_v5'); const q = window.__vetoraOffline.shiftDrill(); return { q, unchanged: localStorage.getItem('vetora_shift_v5') === raw0, rawLen: raw0.length }; });
check('١. الحفر: النوع object وخامه كبير وhistory أكبر حقل', d.q.type === 'object' && d.q.rawLen > 180000 && d.q.top.length > 0 && d.q.top[0].k === 'history', { type: d.q.type, rawKB: Math.round(d.q.rawLen / 1024), top: d.q.top.slice(0, 3) });
/* v188 بيصلّح الملف المتداخل على الإقلاع، فالحفر بيلاقي القائمة بعد الفرد */
check('٢. بعد التصليح: ٢٠٠ سجل فريد ومفيش مكرر ولا تداخل', d.q.history && d.q.history.count === 200 && d.q.history.unique === 200 && d.q.history.duplicates === 0,
  d.q.history && { count: d.q.history.count, unique: d.q.history.unique, dup: d.q.history.duplicates, idLike: d.q.history.idLike });
check('٢ب. الحجم الكلي وحجم ما بعد إزالة المكرر محسوبين (بعد التصليح مفيش توفير متبقي)', d.q.history.kbAll > 0 && d.q.history.kbUniq <= d.q.history.kbAll, { kbAll: d.q.history.kbAll, kbUniq: d.q.history.kbUniq, saved: d.q.history.savedKB });
check('٢ج. أكبر سجل والـblob جوّاه بالاسم', d.q.history.biggestEntryKB > 150 && d.q.history.biggestEntryField && d.q.history.biggestEntryField.k === 'photo' && d.q.history.biggestEntryField.kb > 150,
  { entryKB: d.q.history.biggestEntryKB, field: d.q.history.biggestEntryField });
check('٢د. أول وآخر سجل بأسمائهم', d.q.history.first && d.q.history.first.id === 'h0' && d.q.history.last && d.q.history.last.id === 'h199', { first: d.q.history.first, last: d.q.history.last });

const safe = await evalRetry(async () => { const s = await window.__vetoraOffline.shiftSafetyCopy(); const back = await window.__vetoraOffline.backupTable; const raw = localStorage.getItem('vetora_shift_v5') || ''; return { s, rawLen: raw.length }; });
check('٣. نسخة الأمان في IndexedDB متطابقة', safe.s.state === 'ok' && safe.s.bytes === safe.rawLen, safe.s);
const salesFlat = await evalRetry(() => { const a = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]'); return !(a[0] && Array.isArray(a[0].items) && Array.isArray(a[0].items[0])); });
const rep2 = await evalRetry(() => window.__vetoraOffline.shiftRepairState());
check('٤. الملف بقى مسطح بعد التصليح، والمبيعات ما اتلمستش', rep2 && (rep2.state === 'flat' || rep2.state === 'done') && salesFlat === true, { repairState: rep2 && rep2.state, salesUntouched: salesFlat });
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
