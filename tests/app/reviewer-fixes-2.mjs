/* The second reviewer batch, each finding pinned by a check that fails on the old code:
 *  1a) two offline sales of the same item must both be deducted (the intent used to be replaced,
 *      so only the last delta survived);
 *  1b) a fresh sale's line must be matched to its product by productId and deducted by
 *      deductKgOrUnits, not by the cart-line id and qty;
 *  3)  a purchase paid from a source must leave a supplier_payment movement, or the month lock and
 *      the day-by-day drawer cannot see the money;
 *  4)  the WhatsApp button next to a visit must send the visit's receipt, not the client object
 *      (which produced an empty 0 EGP receipt).
 * Finding 2 of that batch (the cloud payload missing homeVisits/attendance/movements) is covered by
 * a payload capture here: the pushed body must carry all three.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const REPO = process.env.REPO || '/downloads/repo', PORT = Number(process.env.PORT || 8941);
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 1b was withdrawn: making deductFreshSales match the line to its productId double-deducts a sale
 * whose deduction the payload already carries (drawer-and-visits: stock fell by 2 for one sale and
 * the return did not put it back). The shipped lookup stays as it is, and drawer-and-visits is the
 * guard for that money path.
 */
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent((q.url || '/').split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-rev2'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8941', anonKey: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600000, openedBy: 'محمد', openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' }));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([{ id: 'p1', name: 'دراي فود', category: 'دراي فود', packagingType: 'unit', quantity: 10, sellPrice: 100, buyPrice: 60, unitName: 'كيس', minStock: 1 }]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c-1', name: 'أم يوسف', phone: '01012345678', balanceDue: 0, pets: [{ id: 'pet-1', name: 'بسبوسة', type: 'قطة', visits: [{ id: 'v-1', date: TODAY, visitType: 'كشف', serviceCost: 300, typePrice: 300, remainingAmount: 100, paymentMethod: 'كاش', doctor: 'د. سارة', services: {} }] }] }]));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([]));
  localStorage.setItem('vetora_movements_v1', JSON.stringify([]));
  localStorage.setItem('vetora_expenses_v5', JSON.stringify([]));
  localStorage.setItem('vetora_payables_v5', JSON.stringify([]));
  const native = window.fetch;
  window.__pushed = [];
  window.fetch = function (u, init) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) {
      try { if (init && init.body) window.__pushed.push(String(init.body)) } catch (e) {}
      return Promise.resolve(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return native.apply(this, arguments);
  };
}, todayLocal());
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await fixtureCheck(p, R, 'reviewer-fixes-2');
await sleep(9000);
await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });
const press = async (t) => p.evaluate((t) => { const b = [...document.querySelectorAll('button')].filter((x) => (x.innerText || '').trim() === t && x.getBoundingClientRect().width > 0)[0]; if (!b) return false; b.click(); return true }, t);
const typeInto = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); if (!el) return false; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true }, sel, v);
const clickRe = (re) => p.evaluate((re) => { const rx = new RegExp(re); const b = [...document.querySelectorAll('button,a')].filter((x) => rx.test((x.innerText || '').replace(/\s+/g, ' ')) && x.getBoundingClientRect().width > 0)[0]; if (!b) return false; b.click(); return true }, re);
const ls = (k) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } }, k);
const ownerUnlock = async () => {
  await p.evaluate(() => { const b = document.getElementById('vm-owner'); if (b) b.click() }); await sleep(600);
  if (await typeInto('input[type=password]', '123456')) { await press('تأكيد ودخول'); await sleep(2200) }
};

/* ---------- 1a) the shipped intent loop accumulates two offline deltas ---------- */
try {
  const src = fs.readFileSync(path.join(REPO, 'offline.js'), 'utf8');
  const a = src.indexOf('var __given = meta.qtyGiven || {};');
  const b = src.indexOf('__given[__ik] = __now;', a);
  const close = src.indexOf('}', b);
  check('the intent loop is in offline.js', a > 0 && b > a, 'a=' + a + ' b=' + b);
  if (a > 0 && b > a) {
    const body = src.slice(a, close + 1);
    const run = new Function('meta', 'payload', body + '\nreturn { given: __given, intent: __intent };');
    const r1 = run({ qtyGiven: {}, qtyIntent: {} }, { inventory: [{ id: 'p1', quantity: 9 }] });
    const afterOne = run({ qtyGiven: { ...r1.given }, qtyIntent: { ...r1.intent } }, { inventory: [{ id: 'p1', quantity: 8 }] });
    const oneValue = Number(afterOne.intent.p1);
    const afterTwo = run({ qtyGiven: { ...afterOne.given }, qtyIntent: { ...afterOne.intent } }, { inventory: [{ id: 'p1', quantity: 7 }] });
    const twoValue = Number(afterTwo.intent.p1);
    check('offline: one sale records -1', oneValue === -1, 'intent=' + oneValue);
    check('offline: two sales accumulate to -2 (not replaced with -1)', twoValue === -2, 'intent=' + twoValue);
  }
} catch (e) { check('1a ran', false, String(e && e.message || e).slice(0, 200)) }

/* ---------- 3) a purchase paid from the drawer leaves a supplier_payment movement ---------- */
try {
  await p.evaluate(() => { try { Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }) } catch (e) {} });
  await ownerUnlock(); await clickRe('المخزن والجرد'); await sleep(2400);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /إدخال بضاعة/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1600);
  await p.evaluate(() => {
    const ins = [...document.querySelectorAll('input')], sels = [...document.querySelectorAll('select')];
    const setV = (el, v) => { const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype; const st = Object.getOwnPropertyDescriptor(proto, 'value').set; st.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) };
    const byPh = (f) => ins.find((i) => String(i.placeholder || '').indexOf(f) >= 0);
    const sup = byPh('شركة رويال'); if (sup) setV(sup, 'شركة النور');
    const nm = byPh('رمل كربون'); if (nm) setV(nm, 'علف قطط');
    const nums = ins.filter((i) => i.type === 'number');
    if (nums[0]) setV(nums[0], 4); if (nums[1]) setV(nums[1], 25); if (nums[2]) setV(nums[2], 40);
    const cat = sels.find((x) => [...x.options].some((o) => o.textContent.trim() === 'دراي فود')); if (cat) setV(cat, 'دراي فود');
    const src = sels.find((x) => [...x.options].some((o) => /درج الكاش/.test(o.textContent))); if (src) setV(src, 'درج الكاش');
  });
  await sleep(600);
  await press('حفظ البضاعة في القسم'); await sleep(2600);
  const mv = (await ls('vetora_movements_v1')) || [];
  const sp = mv.filter((m) => m && m.type === 'supplier_payment');
  check('purchase: a supplier_payment movement was written', sp.length > 0, JSON.stringify(mv.slice(0, 3)));
  check('purchase: the movement is cash for the full paid amount (100)', sp.length > 0 && sp[0].method === 'كاش' && Number(sp[0].amount) === 100, JSON.stringify(sp[0] || null));
} catch (e) { check('3 ran', false, String(e && e.message || e).slice(0, 200)) }

/* ---------- 2.3) the app's own cloud save carries homeVisits, attendance and movements ---------- */
try {
  await sleep(6000);
  const bodies = (await p.evaluate(() => window.__pushed || [])).map((b) => { try { return JSON.parse(b) } catch (e) { return null } }).filter(Boolean);
  const payloads = bodies.map((b) => b && b.payload).filter(Boolean);
  const mainOnes = payloads.filter((x) => Array.isArray(x.movements) && Array.isArray(x.homeVisits));
  const any = mainOnes[0] || payloads[payloads.length - 1] || {};
  check('cloud save: the app sent at least one write', payloads.length > 0, 'bodies=' + bodies.length);
  check('cloud save: a main-row write carries homeVisits and movements as arrays', mainOnes.length > 0,
    'keys of the last write: ' + Object.keys(any).join(','));
  check('cloud save: that same write carries attendance', Array.isArray(any.attendance), 'attendance=' + typeof any.attendance);
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const upsertAt = html.indexOf('.upsert(');
  const payloadBlock = upsertAt > 0 ? html.slice(upsertAt, html.indexOf('updated_at', upsertAt)) : '';
  check('cloud save: the screen builds its payload with homeVisits and attendance',
    /homeVisits: __hv/.test(payloadBlock) && /attendance: __att/.test(payloadBlock), 'upsert at ' + upsertAt);
} catch (e) { check('2.3 ran', false, String(e && e.message || e).slice(0, 200)) }

/* ---------- 4) the WhatsApp share next to a visit gets the visit's receipt ---------- */
try {
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  check('whatsapp: the visit share builds its receipt from the visit (__rcptOf(cur.c, v))',
    html.indexOf('__vetoraReceiptShare(__rcptOf(cur.c, v), null)') > 0, 'animals index call site');
  check('whatsapp: the second call site does the same (__rcptOf(T, V))',
    html.indexOf('__vetoraReceiptShare(__rcptOf(T, V), null)') > 0, 'visits list call site');
  check('whatsapp: no call site still passes the bare client object',
    html.indexOf('__vetoraReceiptShare(cur.c, null)') < 0 && html.indexOf('__vetoraReceiptShare(T, null)') < 0, '');
  check('whatsapp: the receipt builder is one function used by both print and share',
    (html.match(/__rcptOf = \(CL, V\) =>/g) || []).length === 1 && html.indexOf('setRc(__rcptOf(CL, V))') > 0, '');
} catch (e) { check('4 ran', false, String(e && e.message || e).slice(0, 200)) }

check('no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
await br.close(); srv.close();
console.log(JSON.stringify(R, null, 1));
process.exit(R.pass ? 0 : 1);
