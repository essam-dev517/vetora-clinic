/* القاعدة الحاكمة: وردية الجهاز المفتوحة بتاريخ النهاردة ما تتستبدلش بوردية أقدم من السحابة.
 * بنشغّل مسار القراءة الحقيقي (readRemote → handleRead → keepOpenShift → enforceLocalShift →
 * الكتابة على localStorage) على الحالة الحقيقية بالظبط، من غير أي محاكاة للمنطق:
 *   السحابة: وردية أمس مفتوحة · الجهاز: وردية النهاردة مفتوحة وفيها تقفيل أمس في الهيستوري.
 * وبنعيد نفس الفحص ودفع السحابة فاشل (500).
 *
 *   REPO=/tmp/fix-shift node tests/app/e2e-shift-merge-invariant.mjs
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
const PORT = Number(process.env.PORT || 30381);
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
const CLOUD_SHIFT = { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, history: [] };
const CLOSE_REC = { isOpen: false, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, closedAt: '21:30', closedAtMs: Date.now() - 3600000, actualCash: 750, expectedCash: 800, closedBy: 'gate' };
const LOCAL_SHIFT = { isOpen: true, date: TODAY, openedAt: '21:31', openedAtMs: Date.now() - 3000000, openingCash: 750, staffName: 'محمد', history: [CLOSE_REC] };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((TODAY, YDAY, CLOUD_SHIFT, LOCAL_SHIFT, PORT) => {
  const fresh = window.name !== 'vt-merge-inv';
  window.name = 'vt-merge-inv';
  if (fresh) {
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    set('vetora_workspace_code', 'vtr-qa-inv');
    set('vetora_offline_dev_v1', 'off-qa-inv');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-inv', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT + '/cloud', anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
    set('vetora_role_v1', 'owner');
    set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
    set('vetora_shift_v5', LOCAL_SHIFT);           /* الجهاز: النهاردة مفتوح */
    set('vetora_inventory_v5', [{ id: 'p1', name: 'دراي فود', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }]);
    set('vetora_clients_v5', [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }]);
    set('vetora_sales_v5', [{ id: 's1', invoiceNum: 'V-1', date: TODAY, time: '10:00', total: 300, paid: 300, remaining: 0, status: 'مكتمل', paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 300 }], items: [{ name: 'دراي فود', productId: 'p1', qty: 3, price: 100 }] }]);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5'].forEach((k) => set(k, []));
  }
  try { if (!sessionStorage.getItem('__cloud')) sessionStorage.setItem('__cloud', JSON.stringify({ payload: { shift: CLOUD_SHIFT, clients: [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }], sales: [], inventory: [], expenses: [], payables: [], movements: [], grooming: [], auditLogs: [], staffList: [], petSpecies: [] }, version: 7, writes: 0, rejects: 0, mode: 'accept' })) } catch (e) {}
  const orig = window.fetch;
  const load = () => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}') } catch (e) { return {} } };
  const save = (c) => { try { sessionStorage.setItem('__cloud', JSON.stringify(c)) } catch (e) {} };
  window.fetch = function (u, o) {
    const s = String((u && u.url) || u || '');
    if (s.indexOf('/rest/v1/vetora_state') >= 0) {
      const m = String((o && o.method) || 'GET').toUpperCase();
      const c = load();
      if (m === 'GET') return Promise.resolve(new Response(JSON.stringify([{ payload: c.payload, updated_at: new Date().toISOString(), version: c.version, updated_by: 'other' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      if (c.mode === 'reject') { c.rejects = Number(c.rejects || 0) + 1; save(c); return Promise.resolve(new Response(JSON.stringify({ message: 'rejected' }), { status: 500, headers: { 'Content-Type': 'application/json' } })) }
      try { const b = JSON.parse((o && o.body) || '{}'); if (b && b.payload) { c.payload = b.payload; c.version = Number(c.version || 0) + 1; c.writes = Number(c.writes || 0) + 1; save(c) } } catch (e) {}
      return Promise.resolve(new Response(JSON.stringify([{ payload: c.payload, updated_at: new Date().toISOString(), version: c.version, updated_by: 'me' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return orig.apply(this, arguments);
  };
}, TODAY, YDAY, CLOUD_SHIFT, LOCAL_SHIFT, PORT);

const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(600); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
const shiftNow = () => evalRetry(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash, hist0: s.history && s.history[0] && { date: s.history[0].date, actualCash: s.history[0].actualCash } } : null });
const setMode = (m) => p.evaluate((mode) => { const c = JSON.parse(sessionStorage.getItem('__cloud') || '{}'); c.mode = mode; sessionStorage.setItem('__cloud', JSON.stringify(c)) }, m);
const doRead = () => p.evaluate(async () => { try { await window.__vetoraOffline.readRemote(); return 'ok' } catch (e) { return String(e && e.message || e) } });

await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000);
await sleep(6000);

const before = await shiftNow();
check('٠. البداية: الجهاز مفتوح النهاردة وفي الهيستوري تقفيل أمس', !!before && before.isOpen === true && before.date === TODAY && before.hist0 && before.hist0.date === YDAY && Number(before.hist0.actualCash) === 750, { before, TODAY, YDAY });

/* ١) السحابة بترجّع وردية أمس مفتوحة — القراءة الحقيقية */
const r1 = await doRead();
await sleep(3500);
const after1 = await shiftNow();
check('١. بعد قراءة السحابة: وردية النهاردة لسه مفتوحة (السحابة ما استبدلتهاش)', !!after1 && after1.isOpen === true && after1.date === TODAY && Number(after1.openingCash) === 750, { read: r1, after1 });

/* ١ب) نفس الحالة من غير سجل تقفيل في الهيستوري: لسه وردية النهاردة هي اللي تكسب */
await p.evaluate((TODAY) => {
  const cur = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const noHist = { isOpen: true, date: TODAY, openedAt: cur.openedAt || '21:31', openedAtMs: cur.openedAtMs || (Date.now() - 600000), openingCash: 750, history: [] };
  localStorage.setItem('vetora_shift_v5', JSON.stringify(noHist));
}, TODAY);
await sleep(600);
const r1b = await doRead();
await sleep(3500);
const after1b = await shiftNow();
check('١ب. من غير سجل تقفيل في الهيستوري كمان: وردية النهاردة هي اللي تكسب', !!after1b && after1b.isOpen === true && after1b.date === TODAY && Number(after1b.openingCash) === 750, { read: r1b, after1b });

/* ٢) نفس الفحص والدفع فاشل (500) */
await setMode('reject');
const push1 = await p.evaluate(async () => { try { await window.__vetoraOffline.syncNow('test-reject'); return 'ok' } catch (e) { return String(e && e.message || e) } });
const r2 = await doRead();
await sleep(4000);
const after2 = await shiftNow();
const rejects = await evalRetry(() => { try { return JSON.parse(sessionStorage.getItem('__cloud') || '{}').rejects || 0 } catch (e) { return -1 } });
check('٢. والدفع فاشل (500): وردية النهاردة لسه مفتوحة', !!after2 && after2.isOpen === true && after2.date === TODAY && rejects > 0, { push: push1, read: r2, after2, rejects });

/* ٣) بعد reload البوابة مش بتظهر */
await p.evaluate(() => { try { location.reload() } catch (e) {} }).catch(() => {});
await sleep(12000); await settle(15000);
const gateBack = await evalRetry(() => !!document.getElementById('vm-cgo'));
const after3 = await shiftNow();
check('٣. بعد reload: مفيش بوابة تقفيل، والوردية النهاردة مفتوحة', gateBack === false && !!after3 && after3.isOpen === true && after3.date === TODAY, { gateBack, after3 });

/* ٤) زرار «تشخيص» جوه البوابة: بنرجّع وردية أمس مفتوحة عشان البوابة تظهر، وبنضغط الزرار */
await p.evaluate((YDAY) => {
  const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const stale = { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, history: [] };
  localStorage.setItem('vetora_shift_v5', JSON.stringify(stale));
}, YDAY);
await p.evaluate(() => { try { location.reload() } catch (e) {} }).catch(() => {});
await sleep(12000); await settle(15000);
const gateForDiag = await evalRetry(() => !!document.getElementById('vm-cgo'));
/* ٤أ) رقم النسخة ظاهر في البوابة، ومطابق لاسم الكاش في sw.js (مفيش drift) */
const swSrc = fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8');
const cacheName = (swSrc.match(/vetora-shell-v\d+/) || [''])[0];
const verText = await evalRetry(() => { const e = document.getElementById('vm-ver'); return e ? (e.innerText || '').trim() : null });
check('٤أ. رقم النسخة ظاهر في البوابة ومطابق لاسم الكاش في sw.js', !!verText && verText.indexOf(cacheName.replace('vetora-shell-', '')) >= 0, { verText, cacheName });
/* ٤ب) التشخيص مدمج في بوابة التقفيل من غير أي زرار */
const vit = await evalRetry(() => { const b = document.getElementById('vm-vitals'); return b ? (b.innerText || '').replace(/\n+/g, ' | ') : null });
await p.screenshot({ path: SHOTS + '/shift-gate-v183.png' });
check('٤ب. التشخيص مدمج في البوابة (جهازك/السحابة/الصف/الدمج/المزامنة)',
  !!vit && /جهازك:/.test(vit) && /السحابة:/.test(vit) && /الصف:/.test(vit) && /الدمج:/.test(vit) && /المزامنة:/.test(vit), { vit: (vit || '').slice(0, 240) });
const diagBtn = await evalRetry(() => { const b = document.getElementById('vm-cdiag'); if (!b) return 'no-button'; b.click(); return 'clicked' });
await sleep(2500);
const panel = await evalRetry(() => { const d = document.getElementById('vt-diag'); return d ? (d.innerText || '').replace(/\n+/g, ' | ').slice(0, 200) : null });
check('٤. زرار «تشخيص» بيفتح لوحة التشخيص', gateForDiag === true && diagBtn === 'clicked' && !!panel && /تشخيص الوردية/.test(panel), { gateForDiag, diagBtn, panel });
await p.screenshot({ path: SHOTS + '/shift-diag-button.png' });

/* ٦) «تحديث البرنامج»: بيلغي الـSW ويمسح الكاش ويعيد التحميل، والبيانات بتفضل، والنسخة تفضل ظاهرة */
const beforeClients = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')).length);
const cachesBefore = await evalRetry(() => (window.caches ? caches.keys() : Promise.resolve([]))).catch(() => []);
const forceClick = await evalRetry(() => { const b = document.getElementById('vm-cforce'); if (!b) return 'no-button'; b.click(); return 'clicked' });
await sleep(9000); await settle(15000);
const afterReloadUrl = await evalRetry(() => location.search || '');
/* بعد التحديث القسري بنرجّع وردية أمس مفتوحة عشان البوابة تظهر، وبنقرا رقم النسخة اللي شغالة */
await p.evaluate((YDAY) => {
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, history: [] }));
}, YDAY);
await p.evaluate(() => { try { location.reload() } catch (e) {} }).catch(() => {});
await sleep(12000); await settle(15000);
const gateAfterForce = await evalRetry(() => !!document.getElementById('vm-cgo'));
const verAfter = await evalRetry(() => { const e = document.getElementById('vm-ver'); return e ? (e.innerText || '').trim() : null });
const clientsAfter = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')).length);
const cachesAfter = await evalRetry(() => (window.caches ? caches.keys() : Promise.resolve([]))).catch(() => []);
check('٦. «تحديث البرنامج»: مسح الكاش وأعاد التحميل، البيانات سليمة، والنسخة ظاهرة',
  forceClick === 'clicked' && String(afterReloadUrl).indexOf('v=') >= 0 && clientsAfter === beforeClients && gateAfterForce === true && !!verAfter && verAfter.indexOf(cacheName.replace('vetora-shell-', '')) >= 0,
  { forceClick, afterReloadUrl, clientsBefore: beforeClients, clientsAfter, gateAfterForce, verAfter, cachesBefore, cachesAfter });

check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
