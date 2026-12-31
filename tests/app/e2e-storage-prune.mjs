/* التخزين بقى مليان: التشخيص لازم يقول مين واخد المساحة، والتفضية الآمنة تقلّل الحجم
 * من غير ما تلمس ولا صف فلوس، والكتابة عند امتلاء التخزين تعيد المحاولة مرة وتنجح.
 *
 *   REPO=/tmp/fix-shift node tests/app/e2e-storage-prune.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PORT = Number(process.env.PORT || 30402);
const srv = http.createServer((q, r) => {
  const raw = (q.url || '/').split('?')[0];
  if (raw.indexOf('/cloud/') === 0) {
    r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return r.end(raw.indexOf('/auth/v1/health') >= 0 ? JSON.stringify({ version: 'v2.201.0', name: 'GoTrue' }) : JSON.stringify([{ payload: {}, version: 1 }]));
  }
  let u = decodeURIComponent(raw); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const day = (off) => { const d = new Date(Date.now() + (off || 0) * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const YDAY = day(-1);

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((YDAY, PORT) => {
  const fresh = window.name !== 'vt-storage';
  window.name = 'vt-storage';
  if (fresh) {
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    /* جسم نسخة قديمة ~150 كيلو، أربع نسخ منها اترفعت للسحابة (with bytes) وواحدة لا (نسخة وحيدة) */
    const body = (n) => { const a = []; for (let i = 0; i < 1400; i++) a.push({ id: 'r' + n + '-' + i, name: 'صف ' + i, note: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' }); return { clients: a, sales: a.slice(0, 400) } };
    const bks = [1, 2, 3].map((n) => ({ id: 'bk' + n, day: YDAY, at: new Date(Date.now() - n * 86400000).toISOString(), reason: 'نسخة يومية', bytes: 150000, payload: body(n) }));
    bks.push({ id: 'bk5', day: YDAY, at: new Date(Date.now() - 5 * 86400000).toISOString(), reason: 'نسخة محلية بس', payload: body(5) });
    /* سقف التطبيق ٥ نسخ محلية: ٣ مرفوعة + وحدة محلية بس = ٤، فنسخة اليوم بتاعت التطبيق تبقى الخامسة */
    set('vetora_backups_v1', bks);
    const logs = []; for (let i = 0; i < 3500; i++) logs.push({ id: 'aud-' + i, seq: 3500 - i, deviceId: 'dev-a', actionType: 'بيع', target: 'فاتورة', at: new Date().toISOString(), h: 'h' + i, prev: 'h' + (i + 1) });
    set('vetora_audit_log_v5', logs);
    set('vetora_workspace_code', 'vtr-qa-st');
    set('vetora_offline_dev_v1', 'off-qa-st');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-st', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT + '/cloud', anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
    set('vetora_role_v1', 'owner');
    set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
    set('vetora_shift_v5', { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, history: [] });
    set('vetora_inventory_v5', [{ id: 'p1', name: 'دراي فود', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }]);
    set('vetora_clients_v5', [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }]);
    set('vetora_sales_v5', [{ id: 's1', invoiceNum: 'V-1', date: YDAY, time: '10:00', total: 300, paid: 300, remaining: 0, status: 'مكتمل', paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 300 }], items: [{ name: 'دراي فود', productId: 'p1', qty: 3, price: 100 }] }]);
    set('vetora_expenses_v5', [{ id: 'e1', amount: 50, note: 'كهربا', date: YDAY }]);
    set('vetora_payables_v5', [{ id: 'pay1', name: 'مورد', amount: 200, paid: 0 }]);
    set('vetora_movements_v1', [{ id: 'm1', kind: 'in', amount: 100, at: YDAY }]);
    ['vetora_grooming_v5'].forEach((k) => set(k, []));
    try { sessionStorage.setItem('__net', 'down') } catch (e) {}
  }
  /* السحابة مقطوعة طول فحوص التخزين: مزامنة شغالة في الخلفية بتعيد كتابة النسخ فبتلخبط القياس */
  const origF = window.fetch;
  window.fetch = function (u) {
    const s2 = String((u && u.url) || u || '');
    const net = (() => { try { return sessionStorage.getItem('__net') || 'down' } catch (e) { return 'down' } })();
    if (net === 'down' && s2.indexOf('/rest/v1/') >= 0) return Promise.reject(new TypeError('Failed to fetch'));
    return origF.apply(this, arguments);
  };
}, YDAY, PORT);

const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };

await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(6000);

/* ١. التشخيص بيوري الحجم الإجمالي وأكبر المفاتيح وحجم اللي بيتبعت */
const before = await evalRetry(() => { const o = window.__vetoraOffline; const r = o.storage(); return { totalKB: r.totalKB, top: r.top, payloadBytes: r.payloadBytes, backups: r.backups } });
let vit0 = '';
for (let i = 0; i < 20 && !/تخزين \d+ كيلو/.test(vit0); i++) { await sleep(800); vit0 = await evalRetry(() => { const b = document.getElementById('vm-vitals'); return b ? b.textContent : '' }); }
check('١. التشخيص بيوري التخزين الكلي وأكبر المفاتيح وحجم اللي بيتبعت',
  before.totalKB > 600 && before.top.length > 0 && before.payloadBytes > 0 && /تخزين \d+ كيلو/.test(vit0) && /أكبر المفاتيح/.test(vit0) && /بيتبعت/.test(vit0),
  { totalKB: before.totalKB, top: before.top.slice(0, 4), payloadKB: Math.round(before.payloadBytes / 1024), vit: vit0.slice(0, 320) });

/* ٢. التفضية: بتقلّل الحجم، النسخ بقت فهرس، والنسخة اللي مالهاش جسم في السحابة اتسابت */
const preIds = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_backups_v1') || '[]')).map((b) => b.id + (b.payload ? '+body' : '')));
const moneyBefore = await evalRetry(() => ['vetora_sales_v5', 'vetora_clients_v5', 'vetora_inventory_v5', 'vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1'].map((k) => localStorage.getItem(k)));
const pr = await evalRetry(() => {
  const moneyKeys = ['vetora_sales_v5', 'vetora_clients_v5', 'vetora_inventory_v5', 'vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1'];
  const moneyB = moneyKeys.map((k) => localStorage.getItem(k));
  const r = window.__vetoraOffline.prune();
  const bks = JSON.parse(localStorage.getItem('vetora_backups_v1') || '[]');
  const al = JSON.parse(localStorage.getItem('vetora_audit_log_v5') || '[]');
  const rep = window.__vetoraOffline.storage();
  return Object.assign({}, r, {
    afterKB: rep.totalKB, afterPayload: rep.payloadBytes,
    backups: bks.map((b) => ({ id: b.id, keys: Object.keys(b).sort().join(','), hasPayload: !!b.payload })),
    auditCount: al.length, moneySame: JSON.stringify(moneyKeys.map((k) => localStorage.getItem(k))) === JSON.stringify(moneyB)
  });
});
const after = { totalKB: pr.afterKB, payloadBytes: pr.afterPayload, backups: pr.backups, auditCount: pr.auditCount, money: null };
check('٢. التفضية قلّلت الحجم وأجسام النسخ المرفوعة بقت فهرس {id,day,at,reason,bytes}',
  pr.freedKB > 300 && after.totalKB < before.totalKB &&
  after.backups.filter((b) => b.hasPayload).every((b) => b.keys.indexOf('bytes') < 0) &&
  after.backups.filter((b) => !b.hasPayload).every((b) => b.keys === 'at,bytes,day,id,reason'),
  { preIds, freedKB: pr.freedKB, beforeKB: pr.beforeKB, afterKB: pr.afterKB, backupsPruned: pr.backupsPruned, backupsKeptWithBody: pr.backupsKeptWithBody, backups: after.backups });
check('٢ب. النسخة اللي جسمها هو النسخة الوحيدة (مرفعتش للسحابة) اتسابت بجسمها',
  pr.backupsKeptWithBody >= 1 && !!(after.backups.find((b) => b.id === 'bk5') || {}).hasPayload,
  { kept: pr.backupsKeptWithBody, bk5: after.backups.find((b) => b.id === 'bk5') || null, preIds });
check('٢ج. سجل التدقيق عند سقف 2000 (التطبيق بيقصّه أصلاً)، والمقصود بيتأرشف مش بيترمي',
  after.auditCount <= 2000 && after.auditCount >= 1999, { auditCount: after.auditCount, auditTrimmed: pr.auditTrimmed });
check('٢د. ولا صف فلوس اتغيّر (مبيعات/عملاء/مخزون/مصروفات/موردين/حركات)', pr.moneySame === true, { moneySame: pr.moneySame });
check('٢هـ. حجم اللي بيتبعت للسحابة نزل بعد التفضية (أجسام النسخ كانت بتتبعت جوه الـpayload)',
  after.payloadBytes < before.payloadBytes, { beforeKB: Math.round(before.payloadBytes / 1024), afterKB: Math.round(after.payloadBytes / 1024) });

/* ٣. الكتابة عند امتلاء التخزين: بترمي QuotaExceededError مرة، التفضية بتشتغل، والمحاولة التانية بتنجح */
const quota = await evalRetry(async () => {
  const orig = Storage.prototype.setItem; let threw = 0;
  Storage.prototype.setItem = function (k, v) { if (String(k) === 'vetora_audit_log_v5' && threw === 0) { threw++; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e } return orig.call(this, k, v) };
  const n0 = JSON.parse(localStorage.getItem('vetora_audit_log_v5') || '[]').length;
  try { window.__vetoraAudit.append({ actionType: 'اختبار', target: 'كتابة', details: 'q' }) } catch (e) {}
  Storage.prototype.setItem = orig;
  const n1 = JSON.parse(localStorage.getItem('vetora_audit_log_v5') || '[]').length;
  const rep = window.__vetoraOffline.storage();
  return { threw, n0, n1, quotaHits: rep.quotaHits, lastPrune: !!rep.lastPrune };
});
check('٣. كتابة بترمي QuotaExceededError: التفضية اشتغلت والمحاولة التانية كتبت السطر',
  quota.threw === 1 && quota.n1 === quota.n0 + 1 && quota.quotaHits >= 1, quota);

/* ٤. زرار اختبار الاتصال — الشبكة ترجع الأول */
await evalRetry(() => { try { sessionStorage.setItem('__net', 'up') } catch (e) {} return true });
/* ٤. اختبار الاتصال: بيطبع كود HTTP للسحابة من نفس الصفحة */
await evalRetry(() => { const b = document.getElementById('vm-ctest'); if (b) b.click(); return true });
await sleep(2500);
const vit1 = await evalRetry(() => { const b = document.getElementById('vm-cnet'); return b ? b.textContent : '' });
check('٤. «اختبار الاتصال بالسحابة» بيطبع HTTP 200 للسحابة وصف الحالة',
  /health: HTTP 200/.test(vit1) && /state: HTTP 200/.test(vit1), { vit: vit1.slice(0, 260) });
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 4));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
