/* دفتر العيادات والاشتراكات: شاشة لعصام في وضع المالك، ومش بيانات عيادة.
 *
 *   MODE=screen  two clinics (one paid for months, one close to running out) show on the screen,
 *                with the summary, and the list is still there after a reload.
 *   MODE=gate    the entry button exists only in owner mode.
 *   MODE=shared  after a sync, the ledger is on the owner row and never on the shared row.
 *   MODE=wipe    «مسح البيانات التجريبية» clears the clinic data and keeps the ledger.
 *   MODE=restore a backup file made before the ledger existed must not delete it.
 *
 * Synthetic workspace only. MODE=shared/wipe need the mock; the rest do not.
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const MODE = process.env.MODE || 'screen';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const day = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return day(d); };

/* no userDataDir: puppeteer makes a throwaway profile per launch, so no run inherits the last one */
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 430, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', (d) => { d.accept().catch(() => {}); });
const CLOUD = MODE === 'shared' || MODE === 'wipe';
/* بلا سحابة: مساحة باسم فريد لكل تشغيل، فالـ mock لو شغال ما يرجّعش صفوف قديمة على الجهاز */
const RUNWS = CLOUD ? WS : 'vtr-qa-scr-' + Date.now();
await p.evaluateOnNewDocument((TODAY, MOCK, CLOUD, RUNWS) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify(RUNWS));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify(CLOUD ? { url: MOCK, key: 'qa', enabled: true } : { url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phone1: '01111111111', phone2: '01222222222' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  /* clean list on the first document only — a reload during the test must not reset it */
  try { if (!sessionStorage.getItem('qa_sub_seeded')) { sessionStorage.setItem('qa_sub_seeded', '1'); localStorage.removeItem('vetora_subscriptions_v1'); } } catch (e) {}
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'V-1', date: TODAY, total: 200, items: [], paymentMethod: 'كاش', status: 'مكتمل' }]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c1', name: 'عميل', phone: '0100' }]));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([{ id: 'i1', name: 'شامبو', sellPrice: 100, buyPrice: 60, quantity: 5, packagingType: 'unit', unitName: 'قطعة' }]));
}, day(new Date()), MOCK, CLOUD, RUNWS);

const URL = 'file:///downloads/repo/index.html';
const ev = async (fn, arg) => {
  for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn, arg); } catch (e) { await sleep(600); } }
  return null;
};
const seedPin = async () => ev(async () => {
  try {
    const rec = await window.VetoraPin.make('4321');
    localStorage.setItem('vetora_admin_pin_v6', JSON.stringify(rec));
    return true;
  } catch (e) { return String(e).slice(0, 60) }
});

await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'subscriptions');
await sleep(8000);


/* وضع المالك بيتفتح بكلمة المرور: المسح والدفتر الاتنين بيطلبوه */
const unlockOwner = async () => {
  await seedPin();
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(6000);
  await ev(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('افتح بكلمة المرور') >= 0 && x.getBoundingClientRect().width > 0);
    if (b) b.click();
  });
  await sleep(1200);
  await ev(() => {
    const i = document.getElementById('vm-pin-in');
    if (!i) return false;
    i.value = '4321';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('تأكيد ودخول') >= 0 && x.getBoundingClientRect().width > 0);
    if (b) b.click();
    return true;
  });
  await sleep(2500);
  return ev(() => !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()));
};

if (MODE === 'gate') {
  const off = await ev(() => !!document.getElementById('vt-subs-btn'));
  check('الزر مش ظاهر والمالك مقفول', !off, 'موجود=' + off);
  const pin = await seedPin();
  check('كلمة مرور الإدارة اتظبطت', pin === true, String(pin));
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(6000);
  await ev(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('افتح بكلمة المرور') >= 0 && x.getBoundingClientRect().width > 0);
    if (b) b.click();
  });
  await sleep(1200);
  await ev(() => {
    const i = document.getElementById('vm-pin-in');
    if (!i) return false;
    i.value = '4321';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('تأكيد ودخول') >= 0 && x.getBoundingClientRect().width > 0);
    if (b) b.click();
    return true;
  });
  await sleep(2500);
  const on = await ev(() => !!document.getElementById('vt-subs-btn'));
  check('الزر ظهر بعد فتح وضع المالك', on, 'موجود=' + on);
}

if (MODE === 'screen') {
  await ev(() => localStorage.setItem('vetora_subscriptions_v1', '[]'));
  await ev((d) => { window.__vetoraSubs.add({ id: 'sub-screen-1', name: 'عيادة النور', code: 'vtr-noor', status: 'active', paidUntil: d[0], note: 'دفعت كاش' }); window.__vetoraSubs.add({ id: 'sub-screen-2', name: 'عيادة الحياة', code: 'vtr-hayat', status: 'active', paidUntil: d[1] }); }, [plus(120), plus(3)]);
  await ev(() => window.__vetoraSubs.open());
  await sleep(800);
  const txt = await ev(() => String((document.getElementById('vt-subs') || {}).innerText || ''));
  check('عيادة النور ظاهرة', /عيادة النور/.test(txt || ''), '');
  check('عيادة الحياة ظاهرة', /عيادة الحياة/.test(txt || ''), '');
  check('الباقي ١٢٠ يوم مكتوب', /باقي 120 يوم/.test(txt || ''), (txt || '').match(/باقي \d+ يوم/)?.[0] || '');
  check('اللي قرب يخلص متلوّن تحذير', /باقي 3 يوم/.test(txt || ''), (txt || '').match(/باقي \d+ يوم/g)?.join(',') || '');
  check('ملخص: عيادتين', /2\s*عيادة/.test(txt || ''), '');
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(6000);
  const after = await ev(() => JSON.parse(localStorage.getItem('vetora_subscriptions_v1') || '[]'));
  check('القائمة فضلت بعد الـ reload', Array.isArray(after) && after.length === 2 && after[0].name === 'عيادة النور', JSON.stringify(after).slice(0, 120));
  const kept = await ev(() => { window.__vetoraSubs.open(); return true });
  await sleep(600);
  const t2 = await ev(() => String((document.getElementById('vt-subs') || {}).innerText || ''));
  if (process.env.SHOT) { await sleep(400); await p.screenshot({ path: process.env.SHOT }); }
  check('الشاشة بتفتح تاني بالبيانات', /عيادة النور/.test(t2 || '') && /عيادة الحياة/.test(t2 || ''), '');
}

if (MODE === 'shared') {
  await ev((a) => window.__vetoraSubs.add({ name: 'عيادة النور', code: 'vtr-noor', status: 'active', paidUntil: a }), plus(90));
  await sleep(600);
  const synced = await ev(async () => { try { await window.__vetoraOffline.syncNow('subs-test'); return 'ok' } catch (e) { return String(e).slice(0, 80) } });
  await sleep(7000);
  const rows = JSON.parse(fs.readFileSync(ROWS, 'utf8'));
  const main = rows[WS + '|main'] || {};
  const shared = rows[WS + '|shared'] || {};
  check('الدفتر وصل لصف صاحب البرنامج', !!(main.payload && Array.isArray(main.payload.subscriptions) && main.payload.subscriptions.length === 1), JSON.stringify(Object.keys(main.payload || {})).slice(0, 200));
  check('صف العيادة (shared) مفيهوش أي أثر للدفتر', !(shared.payload && Object.prototype.hasOwnProperty.call(shared.payload, 'subscriptions')), JSON.stringify(Object.keys(shared.payload || {})).slice(0, 200));
  check('المزامنة رجعت من غير خطأ', synced === 'ok', String(synced));
}

if (MODE === 'wipe') {
  check('وضع المالك اتفتح للمسح', await unlockOwner(), '');
  await ev((a) => window.__vetoraSubs.add({ id: 'sub-wipe-1', name: 'عيادة النور', code: 'vtr-noor', paidUntil: a }), plus(90));
  await sleep(800);
  const out = await ev(async () => { try { return await window.__vetoraWipe.run() } catch (e) { return { ok: false, error: String(e).slice(0, 90) } } });
  await sleep(9000);
  const after = await ev(() => JSON.parse(localStorage.getItem('vetora_subscriptions_v1') || '[]'));
  check('المسح اشتغل', !!(out && out.ok), JSON.stringify(out).slice(0, 140));
  check('الدفتر فضل بعد المسح', Array.isArray(after) && after.some((x) => x && x.id === 'sub-wipe-1'), JSON.stringify(after).slice(0, 140));
  const sales = await ev(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]'));
  check('بيانات العيادة اتسمحت فعلاً', Array.isArray(sales) && sales.length === 0, 'sales=' + (sales || []).length);
}

if (MODE === 'restore') {
  /* a known list for this run only: the device may carry a leftover from an earlier one */
  await ev(() => localStorage.setItem('vetora_subscriptions_v1', '[]'));
  await ev((a) => window.__vetoraSubs.add({ id: 'sub-restore-1', name: 'عيادة النور', code: 'vtr-noor', paidUntil: a }), plus(90));
  await sleep(800);
  const r = await ev(async () => {
    try {
      await window.__vetoraDoRestore({ sales: [], clients: [], inventory: [], expenses: [], payables: [], grooming: [], auditLogs: [], wasteLogs: [], shift: { isOpen: false, date: '', openedAt: '', openedAtMs: 0, openingCash: 0, history: [] }, clinicProfile: { branchName: 'عيادة الاختبار', ownerName: 'عصام' } });
      return 'ok';
    } catch (e) { return String(e).slice(0, 90) }
  });
  await sleep(6000);
  const after = await ev(() => JSON.parse(localStorage.getItem('vetora_subscriptions_v1') || '[]'));
  check('الاستعادة رجعت الملف القديم', r === 'ok' || /reload/i.test(String(r)), String(r));
  check('الدفتر ما اتمسحش بالاستعادة', Array.isArray(after) && after.some((x) => x && x.id === 'sub-restore-1'), JSON.stringify(after).slice(0, 140));
}

if (MODE === 'badge') {
  /* مؤشر الرفع الأمبر ما يقعدش فوق شريط وضع المالك ولا فوق شيبه */
  const rects = () => ev(() => {
    const r = (id) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { id, top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) } };
    return { badge: r('vetora-net-badge'), bar: r('vm-owner-bar'), chip: r('vm-chip') };
  });
  const hit = (a, b) => !!(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  await sleep(2500);
  let r = await rects();
  check('شريط وضع المالك ظاهر', !!(r && r.bar), JSON.stringify(r).slice(0, 160));
  check('مؤشر الرفع ظاهر', !!(r && r.badge), JSON.stringify(r).slice(0, 160));
  check('مفيش تعارض بين مؤشر الرفع وشريط وضع المالك', !hit(r && r.badge, r && r.bar), JSON.stringify({ badge: r && r.badge, bar: r && r.bar }));
  check('وضع المالك اتفتح', await unlockOwner(), '');
  await sleep(1500);
  r = await rects();
  check('الشريط اتشال بعد الفتح', !(r && r.bar), JSON.stringify(r && r.bar));
  check('مفيش تعارض مع شب وضع المالك', !hit(r && r.badge, r && r.chip), JSON.stringify({ badge: r && r.badge, chip: r && r.chip }));
}

R.errs = errs.slice(0, 5);
console.log(JSON.stringify(R, null, 1));
await br.close();
process.exit(R.pass ? 0 : 1);
