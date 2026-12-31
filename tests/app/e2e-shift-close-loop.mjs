/* تقفيل الوردية القديمة من البوابة: اليوم الجديد لازم يفضل مفتوح بعد الـreload،
 * وميضيعش لأن صف السحابة لسه شايف الوردية القديمة مفتوحة.
 *
 *   REPO=/tmp/fix-shift node tests/app/e2e-shift-close-loop.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const SHOTS = process.env.SHOTS || '/downloads';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };

const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PORT = Number(process.env.PORT || 30331);
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent((q.url || '/').split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

const day = (off) => { const d = new Date(Date.now() + (off || 0) * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const YDAY = day(-1), TODAY = day(0);
const STALE = { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openedBy: 'محمد', openingCash: 500, history: [] };
const CLOUD_PAYLOAD = {
  shift: STALE,
  clients: [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }],
  sales: [{ id: 's1', invoiceNum: 'V-1', date: YDAY, time: '10:00', total: 300, paid: 300, remaining: 0, status: 'مكتمل', paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 300 }], items: [{ name: 'دراي فود', productId: 'p1', qty: 3, price: 100 }] }],
  inventory: [{ id: 'p1', name: 'دراي فود', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }],
  expenses: [], payables: [], movements: [], grooming: [], auditLogs: [], staffList: [], petSpecies: [],
};

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
const CLOUD_MODE = process.env.CLOUD_MODE === 'reject' ? 'reject' : 'accept';
await p.evaluateOnNewDocument((TODAY, YDAY, STALE, CLOUD_PAYLOAD, PORT, CLOUD_MODE) => {
  const fresh = window.name !== 'vt-shiftloop';
  window.name = 'vt-shiftloop';
  if (fresh) {
  const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  set('vetora_workspace_code', 'vtr-qa-shiftloop');
  set('vetora_offline_dev_v1', 'off-qa-shiftloop');
  set('vetora_clinic_device_v1', { deviceId: 'off-qa-shiftloop', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
  set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT + '/cloud', anonKey: 'k', enabled: true });
  set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
  set('vetora_role_v1', 'owner');
  set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
  set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
  set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
  set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
  set('vetora_shift_v5', STALE);
  set('vetora_inventory_v5', CLOUD_PAYLOAD.inventory);
  set('vetora_clients_v5', CLOUD_PAYLOAD.clients);
  set('vetora_sales_v5', CLOUD_PAYLOAD.sales);
  ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5'].forEach((k) => set(k, []));
  /* السحابة الوهمية بتتحفظ في sessionStorage عشان تفضل بعد الـreload */
  try { if (!sessionStorage.getItem('__cloud')) sessionStorage.setItem('__cloud', JSON.stringify({ payload: CLOUD_PAYLOAD, version: 5, writes: 0 })) } catch (e) {}
  }
  /* سجل كتابات vetora_shift_v5 بستاك، بيفضل عبر الـreload */
  try {
    const origSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      try { origSet(k, v) } catch (e) {}
      try {
        if (String(k) === 'vetora_shift_v5') {
          const lg = JSON.parse(sessionStorage.getItem('__slog') || '[]');
          lg.push({ t: Date.now(), doc: window.__doc || 0, val: String(v).slice(0, 90), st: String((new Error()).stack || '').split('\n').slice(1, 4).map((x) => x.trim().slice(0, 90)) });
          sessionStorage.setItem('__slog', JSON.stringify(lg.slice(-14)));
        }
      } catch (e) {}
    };
    window.__doc = Date.now();
  } catch (e) {}
  /* stub الشبكة بيتحط في كل مستند — ده اللي بيمثل السحابة */
  const orig = window.fetch;
  const loadCloud = () => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}') } catch (e) { return { payload: {}, version: 1, writes: 0 } } };
  const saveCloud = (c) => { try { sessionStorage.setItem('__cloud', JSON.stringify(c)) } catch (e) {} };
  window.__cloud = loadCloud();
  window.fetch = function (u, o) {
    const s = String((u && u.url) || u || '');
    if (s.indexOf('/rest/v1/vetora_state') >= 0) {
      const m = String((o && o.method) || 'GET').toUpperCase();
      const c = loadCloud();
      if (m === 'GET') {
        return Promise.resolve(new Response(JSON.stringify([{ payload: c.payload, updated_at: new Date().toISOString(), version: c.version, updated_by: 'other' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      if (CLOUD_MODE === 'reject') {
        /* السحابة بترفض الكتابة: ده وضع العيادة اللي النت فيها مش واصل للكتابة */
        try { const cc = loadCloud(); cc.rejects = Number(cc.rejects || 0) + 1; saveCloud(cc) } catch (e) {}
        return Promise.resolve(new Response(JSON.stringify({ message: 'write rejected' }), { status: 500, headers: { 'Content-Type': 'application/json' } }));
      }
      try {
        const b = JSON.parse((o && o.body) || '{}');
        if (b && b.payload) { c.payload = b.payload; c.version = Number(b.version || c.version + 1); c.writes = Number(c.writes || 0) + 1; saveCloud(c); }
      } catch (e) {}
      return Promise.resolve(new Response(JSON.stringify([{ payload: c.payload, updated_at: new Date().toISOString(), version: c.version, updated_by: 'me' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return orig.apply(this, arguments);
  };
}, TODAY, YDAY, STALE, CLOUD_PAYLOAD, PORT, CLOUD_MODE);

/* التطبيق بيعمل reload بنفسه بعد التقفيل — بنستنى مستند مستقر ونعيد المحاولة */
const settle = async (ms) => {
  const t0 = Date.now(); const limit = ms || 15000;
  while (Date.now() - t0 < limit) {
    try { const ok = await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root') && document.getElementById('root').children.length > 0);
      if (ok) { await sleep(900); return true } } catch (e) {}
    await sleep(600);
  }
  return false;
};
const evalRetry = async (fn) => {
  for (let i = 0; i < 6; i++) {
    try { return await p.evaluate(fn) } catch (e) {
      if (!/Execution context|detached|Target closed|Navigat|Cannot find context/i.test(String((e && e.message) || e))) throw e;
      await sleep(1500); await settle(8000);
    }
  }
  throw new Error('page never settled');
};
const shift = () => evalRetry(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash, hist0: s.history && s.history[0] && { date: s.history[0].date, isOpen: s.history[0].isOpen, actualCash: s.history[0].actualCash } } : null });
const cloudShift = () => evalRetry(() => { const c = (() => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}') } catch (e) { return {} } })(); const s = c && c.payload && c.payload.shift; return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash, hist0: s.history && s.history[0] && { date: s.history[0].date, actualCash: s.history[0].actualCash } } : null });

await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await sleep(9000);
const gateUp = await p.evaluate(() => !!document.getElementById('vm-cgo'));
const gateHead = await evalRetry(() => ([...document.querySelectorAll('h3')].map((h) => (h.innerText || '').trim())[0] || null));
check('١. بوابة «تقفيل وردية» ظهرت للوردية القديمة', gateUp && /تقفيل وردية/.test(gateHead || ''), { gateUp, gateHead });

if (gateUp) {
  await p.evaluate(() => { const i = document.getElementById('vm-cash'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '750'); i.dispatchEvent(new Event('input', { bubbles: true })) });
  await sleep(400);
  await p.evaluate(() => { const b = document.getElementById('vm-cgo'); if (b) b.click() });
  await sleep(7000);
  const afterClose = await shift();
  check('٢. الزرار قفل الوردية القديمة وفتح يوم جديد محليًا', !!afterClose && afterClose.isOpen === true && afterClose.date === TODAY && Number(afterClose.openingCash) === 750 && afterClose.hist0 && afterClose.hist0.date === YDAY && Number(afterClose.hist0.actualCash) === 750, { afterClose, TODAY });
  const cloudAfter = await cloudShift();
  const cloudWrites = await evalRetry(() => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}').writes || 0 } catch (e) { return -1 } });
  if (CLOUD_MODE === 'reject') {
    const rejects = await evalRetry(() => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}').rejects || 0 } catch (e) { return -1 } });
    check('٣. السحابة رفضت الكتابة (الوضع الحقيقي) — والصف لسه شايف الوردية القديمة مفتوحة',
      rejects > 0 && !!cloudAfter && cloudAfter.isOpen === true && cloudAfter.date === YDAY, { rejects, cloudAfter, cloudWrites });
  } else {
    check('٣. السحابة استلمت التقفيل (صفها مابقاش فاتح الوردية القديمة)', !!cloudAfter && !(cloudAfter.isOpen === true && cloudAfter.date === YDAY), { cloudAfter, cloudWrites });
  }

  await p.evaluate(() => { try { location.reload() } catch (e) {} }).catch(() => {});
  await sleep(11000);
  await settle(20000);
  const gateBack = await evalRetry(() => !!document.getElementById('vm-cgo'));
  const headBack = await evalRetry(() => ([...document.querySelectorAll('h3')].map((h) => (h.innerText || '').trim())[0] || null));
  const afterReload = await shift();
  check('٤. بعد الـreload: مفيش بوابة تقفيل، واليوم الجديد مفتوح برصيده',
    gateBack === false && !!afterReload && afterReload.isOpen === true && afterReload.date === TODAY && Number(afterReload.openingCash) === 750,
    { gateBack, headBack, afterReload });
  await p.screenshot({ path: SHOTS + '/shift-loop-after-reload.png' });

}
check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, mode: CLOUD_MODE, checks: R.checks }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
