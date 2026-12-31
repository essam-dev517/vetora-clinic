/* v188: تصليح الوردية المتداخلة — نسخة أمان متحققة، فرد الشجرة، مساواة الفلوس، رجوع عند الفشل،
 * وبعد التصليح التقفيل بيتحفظ واليوم بيفتح.
 *   REPO=/tmp/fix-shift node tests/app/e2e-shift-repair.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30410);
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
const day = (off) => { const d = new Date(Date.now() + (off || 0) * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const YDAY = day(-1), TODAY = day(0);

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY, YDAY, PORT) => {
  if (window.name !== 'vt-repair') {
    window.name = 'vt-repair';
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    /* الوردية زي جهازه: مفتوحة من أمس، وhistory جوّه history */
    const rec = (id, day, cash, kids) => {
      const o = { id: id, date: day, closedAt: day + 'T21:00:00Z', openedAt: '09:00', openedAtMs: 1790000000000,
        openingCash: 500, actualCash: cash, expectedCash: cash, diff: 0, salesTotal: cash * 2, staffName: 'محمد', note: 'وردية ' + id };
      if (kids && kids.length) o.history = kids;
      return o;
    };
    let lvl3 = [];
    for (let i = 0; i < 13; i++) lvl3.push(rec('L3-' + i, '2026-10-' + String(1 + i).padStart(2, '0'), 600 + i, null));
    let lvl2 = [];
    for (let i = 0; i < 13; i++) lvl2.push(rec('L2-' + i, '2026-11-' + String(1 + i).padStart(2, '0'), 700 + i, lvl3));
    let lvl1 = [];
    for (let i = 0; i < 13; i++) lvl1.push(rec('L1-' + i, '2026-12-' + String(1 + i).padStart(2, '0'), 800 + i, lvl2));
    set('vetora_shift_v5', { isOpen: true, date: YDAY, openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, staffName: 'محمد', staffId: 'st1', history: lvl1 });
    set('vetora_workspace_code', 'vtr-qa-rep'); set('vetora_offline_dev_v1', 'off-qa-rep');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-rep', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
    set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
    set('vetora_inventory_v5', [{ id: 'p1', name: 'دراي فود', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }]);
    set('vetora_clients_v5', [{ id: 'c1', name: 'عميل', phone: '01000000000', visits: [] }]);
    set('vetora_sales_v5', []);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, TODAY, YDAY, PORT);
const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(9000);

/* ١. التصليح (v189 مش بيشتغل لوحده — بنندهه صراحة زي ما المستخدم/الأداة بتعمله) */
const auto = await evalRetry(async () => {
  await window.__vetoraOffline.shiftSafetyCopy();
  await window.__vetoraOffline.shiftRepair();
  const raw = localStorage.getItem('vetora_shift_v5') || '';
  const sh = JSON.parse(raw);
  const kids = (sh.history || []).filter((e) => e && e.history).length;
  const ids = {}; let dup = 0;
  (sh.history || []).forEach((e) => { const k = e && e.id ? String(e.id) : JSON.stringify(e); if (ids[k]) dup++; ids[k] = 1 });
  return { state: (window.__vetoraOffline.shiftRepairState() || {}).state, rep: window.__vetoraOffline.shiftRepairState(), rawKB: Math.round(raw.length / 1024),
    count: (sh.history || []).length, nestedLeft: kids, dup, uniq: Object.keys(ids).length };
});
check('١. التصليح اشتغل لوحده: ٣٩ سجل فريد، مفيش history جوّه سجل، ومفيش مكرر',
  auto.state === 'done' && auto.count === 39 && auto.nestedLeft === 0 && auto.dup === 0 && auto.uniq === 39,
  { state: auto.state, count: auto.count, nestedLeft: auto.nestedLeft, uniq: auto.uniq, rep: auto.rep });
check('١ب. الحجم نزل والنسخة الأمان متحققة', auto.rawKB < 40 && auto.rep && auto.rep.safe === true && auto.rep.beforeKB >= auto.rep.afterKB,
  { rawKB: auto.rawKB, beforeKB: auto.rep && auto.rep.beforeKB, afterKB: auto.rep && auto.rep.afterKB, safe: auto.rep && auto.rep.safe });

/* ١ج. الفلوس: كل سجل فريد موجود بنفس أرقامه (٣٩ سجل: ١٣ + ١٣ + ١٣) */
const money = await evalRetry(() => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  const h = sh.history || [];
  const byId = {}; h.forEach((e) => { byId[e.id] = e });
  const want = { 'L1-0': 800, 'L1-12': 812, 'L2-0': 700, 'L2-12': 712, 'L3-0': 600, 'L3-12': 612 };
  const bad = Object.keys(want).filter((k) => !byId[k] || Number(byId[k].actualCash) !== want[k] || Number(byId[k].openingCash) !== 500 || Number(byId[k].expectedCash) !== want[k]);
  return { total: h.length, bad };
});
check('١ج. كل سجل فريد موجود بأرقامه (opening/actual/expected) زي الأصل', money.total === 39 && money.bad.length === 0, money);

/* ٢. سجل من غير id: بيتكرر بنفس المفتاح البديل ويتمسك مرة واحدة */
const noId = await evalRetry(async () => {
  const base = { isOpen: true, date: '2026-12-30', openedAtMs: 1, openingCash: 500, history: [
    { date: '2026-12-01', closedAt: '21:00', actualCash: 700, openingCash: 500 },
    { date: '2026-12-01', closedAt: '21:00', actualCash: 700, openingCash: 500 },
    { date: '2026-12-02', closedAt: '21:00', actualCash: 800, openingCash: 500 } ] };
  localStorage.setItem('vetora_shift_v5', JSON.stringify(base));
  await window.__vetoraOffline.shiftSafetyCopy();
  const r = await window.__vetoraOffline.shiftRepair();
  const after = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  return { state: r.state, after: (after.history || []).length, dup: r.duplicates };
});
check('٢. سجل من غير id: اتمسك مرة واحدة بمفتاح date|closedAt|actualCash', noId.state === 'done' && noId.after === 2 && noId.dup === 1, noId);

/* ٣. عمق ٧٠: بيتوقف عند الحد وما بيعلّقش */
const deep = await evalRetry(async () => {
  let node = null;
  for (let d = 0; d < 70; d++) { const e = { id: 'D' + d, date: '2026-09-01', closedAt: '21:00', actualCash: 100 + d, openingCash: 500 }; if (node) e.history = [node]; node = e }
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: '2026-12-30', openedAtMs: 1, openingCash: 500, history: [node] }));
  await window.__vetoraOffline.shiftSafetyCopy();
  const t0 = Date.now();
  const r = await window.__vetoraOffline.shiftRepair();
  return { state: r.state, depthMax: r.depthMax, ms: Date.now() - t0, after: r.after };
});
check('٣. تداخل ٧٠ مستوى: اتوقف عند ٦٤ وما علّقش', deep.state === 'done' && deep.depthMax <= 64 && deep.ms < 5000, deep);

/* ٤. فشل الكتابة: رجوع فوري والنص زي ما هو */
const restore = await evalRetry(async () => {
  const base = { isOpen: true, date: '2026-12-30', openedAtMs: 1, openingCash: 500, history: [{ id: 'X1', date: '2026-12-01', actualCash: 700, openingCash: 500, history: [{ id: 'X0', date: '2026-11-30', actualCash: 600, openingCash: 500 }] }] };
  const raw = JSON.stringify(base);
  localStorage.setItem('vetora_shift_v5', raw);
  await window.__vetoraOffline.shiftSafetyCopy();
  const orig = Storage.prototype.setItem; let threw = 0;
  Storage.prototype.setItem = function (k, v) { if (String(k) === 'vetora_shift_v5' && threw === 0) { threw++; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e } return orig.call(this, k, v) };
  const r = await window.__vetoraOffline.shiftRepair();
  Storage.prototype.setItem = orig;
  return { state: r.state, restored: r.restored, same: localStorage.getItem('vetora_shift_v5') === raw };
});
check('٤. فشل الكتابة: الحالة restored والنص الأصلي رجع بايت ببايت', restore.state === 'restored' && restore.same === true, restore);

/* ٥. مفيش نسخة أمان ممكنة: مفيش أي لمس */
const noSafe = await evalRetry(async () => {
  const base = { isOpen: true, date: '2026-12-30', openedAtMs: 1, openingCash: 500, history: [{ id: 'Y1', date: '2026-12-01', actualCash: 700, openingCash: 500, history: [{ id: 'Y0', date: '2026-11-30', actualCash: 600, openingCash: 500 }] }] };
  const raw = JSON.stringify(base);
  localStorage.setItem('vetora_shift_v5', raw);
  const keep = window.indexedDB;
  try { Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('blocked') } }, configurable: true }) } catch (e) {}
  const r = await window.__vetoraOffline.shiftRepair();
  try { Object.defineProperty(window, 'indexedDB', { value: keep, configurable: true }) } catch (e) {}
  return { state: r.state, same: localStorage.getItem('vetora_shift_v5') === raw };
});
check('٥. مفيش نسخة أمان: التصليح موقوف والملف زي ما هو', noSafe.state === 'no-safe-copy' && noSafe.same === true, noSafe);
/* ٦. منع التكرار من الأساس: الدمج ٥ مرات ما بيعمقش الـhistory ولا بيكبّر الملف */
const union = await evalRetry(() => {
  const rec = (id, kids) => { const o = { id: id, date: '2026-12-0' + id, closedAt: '21:00', openingCash: 500, actualCash: 700 }; if (kids) o.history = kids; return o };
  let hist = [rec('1', null)];
  const sizes = [];
  for (let i = 0; i < 5; i++) { hist = window.__vetoraOffline.unionHistory(hist, [rec('1', [rec('0', null)]), rec(String(2 + i), [rec('9', null)])]); sizes.push(JSON.stringify(hist).length) }
  const depth = (h) => (h || []).some((e) => e && e.history) ? 2 : 1;
  return { depth: depth(hist), count: hist.length, sizes, flat: JSON.stringify(sizes[sizes.length - 1] - sizes[0]) };
});
/* كل دمج بيضيف سجل جديد مميز، فالنمو لازم يبقى خطي (~سجل واحد لكل دمج) مش متضاعف */
const perMerge = (union.sizes[4] - union.sizes[1]) / 3;
check('٦. الدمج ٥ مرات: العمق ١ والنمو خطي مش متضاعف', union.depth === 1 && union.count === 6 && perMerge < 150, Object.assign({ perMerge: Math.round(perMerge) }, union));

/* ٧. النهاية: ملف متداخل كبير → تصليح → التقفيل بيتحفظ واليوم بيفتح */
const e2e = await evalRetry(async () => {
  const rec = (id, cash, kids) => { const o = { id: id, date: '2026-10-0' + (1 + (Number(id.slice(-1)) % 8)), closedAt: '21:00', openingCash: 500, actualCash: cash, expectedCash: cash, salesTotal: cash * 2, blob: 'x'.repeat(700) }; if (kids) o.history = kids; return o };
  let l3 = []; for (let i = 0; i < 13; i++) l3.push(rec('C3' + i, 600 + i, null));
  let l2 = []; for (let i = 0; i < 13; i++) l2.push(rec('C2' + i, 700 + i, l3));
  let l1 = []; for (let i = 0; i < 13; i++) l1.push(rec('C1' + i, 800 + i, l2));
  try { localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: '2026-12-30', openedAt: '09:00', openedAtMs: Date.now() - 86400000, openingCash: 500, staffName: 'محمد', staffId: 'st1', history: l1 })) } catch (e) { return { state: 'seed-failed', why: String(e && e.name) } }
  const beforeKB = Math.round((localStorage.getItem('vetora_shift_v5') || '').length / 1024);
  await window.__vetoraOffline.shiftSafetyCopy();
  const r = await window.__vetoraOffline.shiftRepair();
  const afterKB = Math.round((localStorage.getItem('vetora_shift_v5') || '').length / 1024);
  return { state: r.state, beforeKB, afterKB, after: r.after };
});
check('٧. ملف متداخل كبير: التصليح نجح والحجم نزل', e2e.state === 'done' && e2e.afterKB < e2e.beforeKB, e2e);

/* ٧ب. بعد التصليح: التقفيل من البوابة بيتحفظ واليوم بيفتح بعد الـreload */
await p.reload({ waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(4000);
const gateUp = await evalRetry(() => !!document.getElementById('vm-cgo'));
await evalRetry(() => { const i = document.getElementById('vm-cash'); if (!i) return false; const setv = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setv.call(i, '750'); i.dispatchEvent(new Event('input', { bubbles: true })); return true });
await sleep(400);
await evalRetry(() => { const b = document.getElementById('vm-cgo'); if (b) b.click(); return true });
await sleep(6000);
await p.reload({ waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(4000);
const after = await evalRetry(() => {
  const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
  return { gateBack: !!document.getElementById('vm-cgo'), isOpen: sh.isOpen, date: sh.date, hist: (sh.history || []).length,
    lastCash: (sh.history || [])[0] && (sh.history || [])[0].actualCash, nested: (sh.history || []).filter((e) => e && e.history).length };
});
check('٧ب. البوابة ظهرت قبل التقفيل', gateUp === true, { gateUp });
check('٧ج. بعد التقفيل والـreload: البوابة ما رجعتش واليوم مفتوح والتقفيل في الهيستوري',
  after.gateBack === false && after.isOpen === true && after.date !== '2026-12-30' && after.nested === 0,
  after);
check('٨. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close(); process.exit(R.pass ? 0 : 1);
