/* فلوس الوردية: نافذة الوردية، المرتجعات من مصدر واحد، والقفل بالسكون.
   كل الحالات على عيادة QA (vtr-qa-money) — مفيش أي بيانات حقيقية. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = todayLocal();
const dayStart = (d) => { const p = d.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime() };
const Y = (() => { const d = new Date(dayStart(T)); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) })();
const D8 = (() => { const d = new Date(dayStart(T)); d.setDate(d.getDate() - 8); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) })();

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const url = new URL('../../index.html', import.meta.url).href;

async function open(seedKey, seed) {
  const p = await br.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
  await p.evaluateOnNewDocument((key, body) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    const S = body;
    localStorage.setItem('vetora_workspace_code', 'vtr-qa-money');
    localStorage.setItem('vetora_admin_pin_v6', '482193');
    localStorage.setItem('vetora_pin_skip_v1', '1');
    localStorage.setItem('vetora_role_v1', 'owner');
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
    localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'owner' }]));
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
    localStorage.setItem('vetora_shift_v5', JSON.stringify(S.shift));
    localStorage.setItem('vetora_sales_v5', JSON.stringify(S.sales || []));
    if (S.movements) localStorage.setItem('vetora_movements_v1', JSON.stringify(S.movements));
  }, seedKey, seed);
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await fixtureCheck(p, R, 'shift-money');
  await sleep(9000);
  return { p, errs };
}
const snap = (p) => p.evaluate(() => {
  const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } };
  const sh = rd('vetora_shift_v5') || {};
  const g = document.getElementById('vm-gate');
  return {
    mode: (() => { try { return window.__vetoraMode.get() } catch (e) { return '?' } })(),
    gate: g ? (g.innerText || '').replace(/\s+/g, ' ').slice(0, 140) : null,
    isOpen: sh.isOpen, date: sh.date, openingCash: sh.openingCash, debt: sh.debtCollectionsCash, refundsCash: sh.refundsCash,
    openedAtMs: sh.openedAtMs, hist: (sh.history || []).map((h) => ({ date: h.date, exp: h.expectedCash, act: h.actualCash, ref: h.refunds, refN: h.refundCount, refT: h.refundTotal, by: h.closedBy })),
  };
});
const unlock = async (p) => { await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} }); await sleep(1200) };
/* الـfixture بيزرع وردية النهاردة بنفسه: بنكتب الصف اللي عايزينه بعده وبنعمل reload عشان
   التطبيق يقراه من التخزين، مش من حالته القديمة. */
const applyShift = async (p, shift) => {
  await p.evaluate((sh) => { localStorage.setItem('vetora_shift_v5', JSON.stringify(sh)) }, shift);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(9000);
};

/* ---------- ١) القفل بالسكون: مفيش طلب كاش والوردية زي ما هي ---------- */
const s1 = await open('__s1', {
  shift: { isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 3600e3, openingCash: 500, debtCollectionsCash: 100, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] },
  sales: [{ id: 's1', num: 1, date: T, ts: Date.now() - 600e3, status: 'مكتمل', total: 200, paid: 200, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], items: [], department: 'العيادة' }],
});
await applyShift(s1.p, { isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 3600e3, openingCash: 500, debtCollectionsCash: 100, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] });
await unlock(s1.p);
const before = await snap(s1.p);
await s1.p.evaluate(() => { try { window.__vetoraMode.lock('idle') } catch (e) {} });
await sleep(3000);
const after = await snap(s1.p);
check('١) القفل بالسكون مابيفتحش طلب كاش والوردية مفتوحة النهاردة',
  after.mode === 'employee' && after.gate === null,
  { mode: after.mode, gate: after.gate });
check('١) القفل بالسكون مابيلمسش أرقام الوردية',
  JSON.stringify([before.isOpen, before.date, before.openingCash, before.debt, before.refundsCash, before.openedAtMs]) ===
  JSON.stringify([after.isOpen, after.date, after.openingCash, after.debt, after.refundsCash, after.openedAtMs]),
  { before: [before.isOpen, before.openingCash, before.debt, before.openedAtMs], after: [after.isOpen, after.openingCash, after.debt, after.openedAtMs] });
check('١) مفيش أخطاء صفحة', s1.errs.length === 0, s1.errs.slice(0, 2));
await s1.p.close();

/* ---------- ٢) وردية قديمة من غير openedAtMs: النافذة بترجع لتاريخ الوردية ---------- */
const s2 = await open('__s2', {
  shift: { isOpen: true, date: Y, openedAt: '09:00', openedAtMs: 0, openingCash: 500, debtCollectionsCash: 100, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] },
  sales: [
    { id: 'old', num: 9, date: D8, ts: dayStart(D8) + 432e5, status: 'مكتمل', total: 999, paid: 999, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 999 }], items: [], department: 'العيادة' },
    { id: 'new', num: 10, date: Y, ts: dayStart(Y) + 432e5, status: 'مكتمل', total: 200, paid: 200, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: 200 }], items: [], department: 'العيادة' },
  ],
});
await applyShift(s2.p, { isOpen: true, date: Y, openedAt: '09:00', openedAtMs: 0, openingCash: 500, debtCollectionsCash: 100, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] });
const g2 = await snap(s2.p);
check('٢) وردية من يوم فات بتطلب التقفيل (الطلب شغال)', !!g2.gate && /تقفيل وردية/.test(g2.gate), g2.gate);
/* الصف من غير openedAtMs: النافذة بترجع لتاريخ الوردية. بنقيس ده على الدالة نفسها اللي
   تقفيل الـgate بيستخدمها، لأن زر التقفيل على صف بـopenedAtMs=0 مش راضي ينقر في المتصفح
   الآلي (مسجّل في التقرير كغير متحقَّق من الواجهة). */
const win = await s2.p.evaluate((Y) => {
  const W = window.__vetoraShiftWin;
  const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  const shift = { date: Y, openedAtMs: 0 };
  const inWin = sales.map((x) => ({ id: x.id, in: W.inWin(x, shift, Y), amount: Number(x.paid || 0) }));
  const cash = inWin.filter((x) => x.in).reduce((n, x) => n + x.amount, 0);
  return { from: W.fromMs(shift, Y), inWin, expected: 500 + cash + 100 };
}, Y);
check('٢) بداية النافذة = بداية تاريخ الوردية لما openedAtMs = 0', win.from === dayStart(Y), { from: win.from, dayStart: dayStart(Y) });
check('٢) البيعة القديمة برّه النافذة والحديثة جوّه', win.inWin.some((x) => x.id === 'old' && !x.in) && win.inWin.some((x) => x.id === 'new' && x.in), win.inWin);
check('٢) المتوقع = افتتاحي + كاش الوردية بس (مش كل حركة من أول ما الجهاز اتفتح)', win.expected === 800, { expected: win.expected, wouldBeWithZeroWindow: 1799 });
check('٢) مفيش أخطاء صفحة', s2.errs.length === 0, s2.errs.slice(0, 2));
await s2.p.close();

/* ---------- ٣) المرتجعات: نفس الأرقام من المسارين على نفس الصف ---------- */
const mv = [
  { id: 'mv-a', ts: Date.now() - 1800e3, date: T, time: '20:00', type: 'refund', method: 'كاش', amount: 50, refKind: 'sale', refId: 'x1', refLabel: 'INV-1' },
  { id: 'mv-b', ts: Date.now() - 1200e3, date: T, time: '20:10', type: 'refund', method: 'فيزا', amount: 30, refKind: 'sale', refId: 'x2', refLabel: 'INV-2' },
];
const shiftToday = { isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 7200e3, openingCash: 500, debtCollectionsCash: 0, refundsCash: 999, staffName: 'عصام', staffId: 'st1', history: [] };
const s3a = await open('__s3a', { shift: shiftToday, sales: [], movements: mv });
await applyShift(s3a.p, shiftToday);
await unlock(s3a.p);
// تقفيل من لوحة التحكم
await s3a.p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').indexOf('نهاية اليوم (تقفيل الدرج)') >= 0);
  if (b) b.click();
});
await sleep(1200);
const pinIn = await s3a.p.$('input[type=password]');
if (pinIn) {
  await s3a.p.evaluate(() => {
    const i = document.querySelector('input[type=password]');
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true }));
    const go = [...document.querySelectorAll('button')].find((x) => /تأكيد|دخول/.test(x.textContent || ''));
    if (go) go.click();
  });
  await sleep(2500);
}
const numIn = await s3a.p.evaluate(() => {
  const i = [...document.querySelectorAll('input[type=number]')].find((x) => x.getBoundingClientRect().width > 0);
  if (!i) return false;
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(i, '450'); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
});
await sleep(600);
const submitted = await s3a.p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').indexOf('تأكيد تقفيل اليوم') >= 0);
  if (!b) return false;
  b.click(); return true;
});
await sleep(4000);
const a3 = await snap(s3a.p);
const h3 = a3.hist[0] || {};
check('٣) تقفيل لوحة التحكم: المرتجعات من سجل الفلوس (كاش ٥٠، عدّ ٢، إجمالي ٨٠)', h3.ref === 50 && h3.refN === 2 && h3.refT === 80,
  { numIn, submitted, h3, refundsCashLegacy: 999 });
await s3a.p.close();

const s3b = await open('__s3b', { shift: Object.assign({}, shiftToday, { date: Y }), sales: [], movements: mv });
await applyShift(s3b.p, Object.assign({}, shiftToday, { date: Y }));
await s3b.p.evaluate(() => { const i = document.getElementById('vm-cash'); i.value = '450'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('vm-cgo').click() });
await sleep(6000);
const a3b = await snap(s3b.p);
const h3b = a3b.hist[0] || {};
check('٣) تقفيل الـgate: نفس أرقام المرتجعات بالظبط', h3b.ref === 50 && h3b.refN === 2 && h3b.refT === 80, h3b);
check('٣) المسارين متطابقين (مرتجعات/عدّ/إجمالي/متوقع)', JSON.stringify([h3.ref, h3.refN, h3.refT, h3.exp]) === JSON.stringify([h3b.ref, h3b.refN, h3b.refT, h3b.exp]),
  { dashboard: [h3.ref, h3.refN, h3.refT, h3.exp], gate: [h3b.ref, h3b.refN, h3b.refT, h3b.exp] });
check('٣) مفيش أخطاء صفحة', s3a.errs.length === 0 && s3b.errs.length === 0, s3a.errs.concat(s3b.errs).slice(0, 2));
await s3b.p.close();
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
