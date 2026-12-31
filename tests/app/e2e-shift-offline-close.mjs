/* التقفيل والسحابة مش موجودة خالص: كل طلب للسحابة بيفشل على مستوى الشبكة
 * («Failed to fetch» مش 500). ده وضع العيادة الحقيقي.
 * المطلوب: التقفيل يتحفظ على الجهاز، بعد الـreload البوابة ما ترجعش، اليوم الجديد يفتح،
 * والتقفيل يفضل في الهيستوري. ولما الشبكة ترجع، التقفيل يتدفع لبره والصف يتصلّح.
 *
 *   REPO=/tmp/fix-shift node tests/app/e2e-shift-offline-close.mjs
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
const PORT = Number(process.env.PORT || 30401);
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
const STALE = { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, history: [] };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((TODAY, YDAY, STALE, PORT) => {
  const fresh = window.name !== 'vt-offclose';
  window.name = 'vt-offclose';
  if (fresh) {
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    set('vetora_workspace_code', 'vtr-qa-off');
    set('vetora_offline_dev_v1', 'off-qa-off');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-off', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT + '/cloud', anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
    set('vetora_role_v1', 'owner');
    set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
    set('vetora_shift_v5', STALE);
    set('vetora_inventory_v5', [{ id: 'p1', name: 'دراي فود', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }]);
    set('vetora_clients_v5', [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }]);
    set('vetora_sales_v5', [{ id: 's1', invoiceNum: 'V-1', date: YDAY, time: '10:00', total: 300, paid: 300, remaining: 0, status: 'مكتمل', paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 300 }], items: [{ name: 'دراي فود', productId: 'p1', qty: 3, price: 100 }] }]);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5'].forEach((k) => set(k, []));
    try { sessionStorage.setItem('__net', 'down') } catch (e) {}
  }
  const orig = window.fetch;
  window.fetch = function (u, o) {
    const s = String((u && u.url) || u || '');
    if (s.indexOf('/rest/v1/vetora_state') >= 0) {
      const net = (() => { try { return sessionStorage.getItem('__net') || 'down' } catch (e) { return 'down' } })();
      if (net === 'down') return Promise.reject(new TypeError('Failed to fetch'));   /* زي ما المتصفح بيعمل بالحرف */
      return Promise.resolve(new Response(JSON.stringify([{ payload: { shift: STALE, clients: [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }], sales: [], inventory: [], expenses: [], payables: [], movements: [], grooming: [], auditLogs: [], staffList: [], petSpecies: [] }, updated_at: new Date().toISOString(), version: 3, updated_by: 'other' }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return orig.apply(this, arguments);
  };
}, TODAY, YDAY, STALE, PORT);

const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
const shiftNow = () => evalRetry(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash, hist0: s.history && s.history[0] && { date: s.history[0].date, actualCash: s.history[0].actualCash } } : null });

await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(7000);

const gateUp = await evalRetry(() => !!document.getElementById('vm-cgo'));
check('١. البوابة ظهرت والنت مقطوع تمامًا', gateUp === true, { gateUp });

/* التقفيل بكاش معدود */
await evalRetry(() => { const i = document.getElementById('vm-cash'); if (!i) return false; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '750'); i.dispatchEvent(new Event('input', { bubbles: true })); return true });
await sleep(400);
const clicked = await evalRetry(() => { const b = document.getElementById('vm-cgo'); if (!b) return false; b.click(); return true });
await sleep(1200);
const noteAfter = await evalRetry(() => { const n = document.getElementById('vm-cnote'); return n ? (n.innerText || '').trim() : null });
const vit = await evalRetry(() => { const b = document.getElementById('vm-vitals'); return b ? (b.innerText || '').replace(/\n+/g, ' | ') : null });
check('٢. الرسالة صادقة: محفوظ على الجهاز + نص خطأ المزامنة بالحرف',
  clicked && !!noteAfter && /محفوظ على الجهاز/.test(noteAfter) && /Failed to fetch|فشلت/.test(noteAfter + ' ' + (vit || '')), { noteAfter, vit: (vit || '').slice(0, 220) });
check('٣. التشخيص المدمج بيوري نص الخطأ ونتيجة كتابة الوردية',
  !!vit && /خطأ:/.test(vit) && /كتابة الوردية:/.test(vit), { vit: (vit || '').slice(0, 240) });

await sleep(4000);
const afterClose = await shiftNow();
check('٤. التقفيل اتحفظ على الجهاز واليوم الجديد فتح', !!afterClose && afterClose.isOpen === true && afterClose.date === TODAY && Number(afterClose.openingCash) === 750 && afterClose.hist0 && afterClose.hist0.date === YDAY && Number(afterClose.hist0.actualCash) === 750, { afterClose });

/* reload والنت لسه مقطوع */
await p.evaluate(() => { try { location.reload() } catch (e) {} }).catch(() => {});
await sleep(12000); await settle(15000);
const gateBack = await evalRetry(() => !!document.getElementById('vm-cgo'));
const afterReload = await shiftNow();
check('٥. بعد reload والنت مقطوع: البوابة ما رجعتش، واليوم الجديد لسه مفتوح، والتقفيل في الهيستوري',
  gateBack === false && !!afterReload && afterReload.isOpen === true && afterReload.date === TODAY && afterReload.hist0 && afterReload.hist0.date === YDAY, { gateBack, afterReload });
await p.screenshot({ path: SHOTS + '/shift-offline-after-reload.png' });

/* الشبكة رجعت: التقفيل لازم يتدفع والصف يتصلّح */
await p.evaluate(() => { try { sessionStorage.setItem('__net', 'up') } catch (e) {} });
await p.evaluate(async () => { try { await window.__vetoraOffline.syncNow('net-back'); } catch (e) {} });
await sleep(5000);
const rowShift = await evalRetry(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash } : null });
const stateNow = await evalRetry(() => { try { return String(window.__vetoraOffline.state()) } catch (e) { return '?' } });
check('٦. لما الشبكة رجعت: الجهاز فضل على وردية النهاردة (السحابة ما استبدلتهاش)',
  !!rowShift && rowShift.isOpen === true && rowShift.date === TODAY && Number(rowShift.openingCash) === 750, { rowShift, state: stateNow });

check('٧. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
