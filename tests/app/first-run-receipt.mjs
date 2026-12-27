/* A clinic set up by the first run: its invoice and its header must carry its own name and none of
 * the numbers the build ships with. Synthetic workspace only. */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/frr-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((MOCKURL) => {
  const t = new Date();
  const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  /* exactly what the first run leaves behind */
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ brandName: 'Vetora', tagline: 'Veterinary Clinic - Grooming - Pet Shop', slogan: 'Where Care Meets Comfort', branchName: 'عيادة الاختبار', ownerName: 'أحمد', phone1: '', phone2: '', address: '', phonesCleared: true }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st-owner', name: 'أحمد', code: '4321' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st-owner', name: 'أحمد', at: t.toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: Date.now() - 3600000, openingCash: 750, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
  /* الصنف لازم يكون له قسم زي ما أول تشغيل بيسجله: من غير قسم، كارت الكاشير بيفتح بس الإضافة ما بتنفذش */
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([{ id: 'inv-fr-1', name: 'دراي فود قطط', category: 'دراي فود', supplierName: '', packagingType: 'unit', bagWeightKg: 1, unitName: 'كيس', quantity: 5, minStock: 1, buyPrice: 0, sellPrice: 120, pricePerKg: 0, totalCost: 0, paidAmount: 0, purchaseQty: 5, paymentSource: '', expiryDate: '', by: 'أحمد' }]));
}, MOCK);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'first-run-receipt');
await sleep(9000);
const clickT = (t) => p.evaluate((t) => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').trim() === t && x.getBoundingClientRect().width > 0); if (!b) return false; b.click(); return true; }, t);
await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec); } catch (e) {} });
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(10000);
R.header = await p.evaluate(() => document.body.innerText.slice(0, 600));
check('the header shows the clinic\'s own name', R.header.indexOf('عيادة الاختبار') >= 0, R.header.slice(0, 100));
check('the header carries no built-in phone number', R.header.indexOf('01005319103') < 0 && R.header.indexOf('01286163173') < 0, 'numbers found');
/* owner mode is a session and lapses: unlock before the POS */
await clickT('افتح بكلمة المرور'); await sleep(900);
await p.evaluate(() => { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; const i = Array.from(document.querySelectorAll('input')).find((x) => x.type === 'password' && x.getBoundingClientRect().width > 0); if (i) { set.call(i, '123456'); i.dispatchEvent(new Event('input', { bubbles: true })); } });
await sleep(400); await clickT('تأكيد ودخول'); await sleep(2500);
/* زر الكاشير في الشريط اسمه «الكاشير (POS)» — «فتح الكاشير (POS)» بيبقى على كارت الرئيسية بس */
if (!(await clickT('فتح الكاشير (POS)'))) { await clickT('الكاشير (POS)'); }
await sleep(2500);
R.steps = {};
R.steps.afterPos = await p.evaluate(() => ({ head: (document.body.innerText || '').slice(0, 160).replace(/\n+/g, ' | '), buttons: Array.from(document.querySelectorAll('button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || '').trim().slice(0, 20)).slice(0, 25), shift: JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}').isOpen, sales: JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length }));
const readTotal = () => p.evaluate(() => { const m = (document.body.innerText || '').match(/إجمالي الفاتورة:\s*([\d٠-٩]+)/); return m ? m[1] : null; });
/* «دراي فود» لوحدها تبويب قسم — الصنف نفسه اسمه «دراي فود قطط» */
const picked = await p.evaluate(() => {
  const cards = Array.from(document.querySelectorAll('button')).filter((x) => /دراي فود قطط/.test(x.innerText || '') && !x.disabled && x.getBoundingClientRect().width > 0);
  const b = cards[cards.length - 1];
  if (!b) return false; b.click(); return true;
});
await sleep(1000);
R.steps.totalAfterProduct = await readTotal();
R.steps.modeState = await p.evaluate(() => {
  let owner = null, ro = null;
  try { owner = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()) } catch (e) {}
  try { ro = !!(window.__vetoraMode && window.__vetoraMode.isReadonly && window.__vetoraMode.isReadonly()) } catch (e) {}
  const keys = Object.keys(localStorage).filter((k) => /lock|readonly|view/i.test(k));
  return { owner, readonly: ro, keys, staff: (() => { try { return window.__vetoraStaff.who() } catch (e) { return null } })() };
});
/* لو السلة لسه صفر: المنتج بيتحدد الأول وبعدين «+ أضف» */
if (!R.steps.totalAfterProduct || /^[٠0]$/.test(String(R.steps.totalAfterProduct).trim())) {
  R.steps.addClicked = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').trim().indexOf('أضف') >= 0 && !x.disabled && x.getBoundingClientRect().width > 0); if (!b) return false; b.click(); return true; });
  await sleep(1000);
  R.steps.totalAfterAdd = await readTotal();
}
R.steps.afterPick = await p.evaluate(() => {
  const body = document.body.innerText || '';
  const total = (body.match(/إجمالي الفاتورة[\s\S]{0,40}/) || [''])[0].replace(/\n+/g, ' ');
  const cartLines = (body.match(/(دراي فود)[^\n]{0,40}/g) || []).slice(0, 4);
  return { totalText: total, cartLines, allButtons: Array.from(document.querySelectorAll('button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || '').trim()).filter((t) => t && t.length < 40) };
});
/* زر الإتمام على شاشة الكاشير اسمه الكامل «إتمام الفاتورة وطباعة الإيصال»،
   وبيرفض يشتغل قبل ما تتحدد طريقة دفع — فبنضغط «كاش» الأول ونسجّل الحالة قبل وبعد */
const checkoutState = () => p.evaluate(() => {
  const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('إتمام الفاتورة') >= 0);
  return b ? { found: true, disabled: !!b.disabled, text: (b.innerText || '').trim() } : { found: false };
});
R.steps.checkoutBefore = await checkoutState();
const pickedCash = await clickT('كاش');
await sleep(600);
R.steps.checkoutAfterCash = await checkoutState();
const done = (await clickT('إتمام الفاتورة')) || (await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('إتمام الفاتورة') >= 0 && !x.disabled && x.getBoundingClientRect().width > 0); if (!b) return false; b.click(); return true; }));
R.steps.cash = pickedCash;
/* الإيصال بيظهر لحظة الإتمام، والتطبيق بيعمل تحميل بعده بشوية — فبنمسك الإيصال
   أول ما يبان (استطلاع كل ٢٠٠ مللي) بدل ما نقيس بعد مدة ثابتة. */
let receiptSnap = '';
for (let i = 0; i < 40; i++) {
  await sleep(200);
  const snap = await p.evaluate(() => document.body.innerText || '');
  if (/فاتورة|الإجمالي|إجمالي الفاتورة/.test(snap)) { receiptSnap = snap; }
  if (/عيادة الاختبار/.test(snap) && /فاتورة|الإجمالي/.test(snap)) { receiptSnap = snap; break; }
}
R.steps.afterDone = await p.evaluate(() => ({ head: (document.body.innerText || '').slice(0, 200).replace(/\n+/g, ' | '), sales: JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length, err: (document.body.innerText || '').match(/خطأ|ممنوع|لازم|افتح وردية[\s\S]{0,60}/)?.[0] || '' }));
R.pageErrorsNow = errs.slice(0, 5);
R.receipt = (receiptSnap || '').slice(0, 3000) || (await p.evaluate(() => document.body.innerText.slice(0, 3000)));
/* تشخيص لحظة القراءة: ملف العيادة زي ما هو متخزن، والهيدر، وهل الإيصال مرسوم فعلاً */
R.diag = await p.evaluate(() => {
  const prof = (() => { try { return JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null') } catch (e) { return 'bad-json' } })();
  const head = (document.body.innerText || '').slice(0, 240).replace(/\n+/g, ' | ');
  const rcpt = document.querySelector('#vt-receipt, [id*=receipt], [class*=receipt]');
  return {
    profile: prof && { branchName: prof.branchName, ownerName: prof.ownerName, phone1: prof.phone1, phone2: prof.phone2, phonesCleared: prof.phonesCleared },
    head,
    receiptEl: rcpt ? (rcpt.innerText || '').slice(0, 160) : null,
    hasClinicName: (document.body.innerText || '').indexOf('عيادة الاختبار') >= 0,
    builtinPhone: /01005319103|01286163173/.test(document.body.innerText || ''),
    profileKeyAt: (() => { try { return JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null') ? 'present' : 'missing' } catch (e) { return 'bad' } })(),
  };
});
check('a sale went through', picked && done, { picked, done });
const isReceipt = /فاتورة|إجمالي|الإجمالي/.test(R.receipt);
check('the receipt carries the clinic\'s own name', isReceipt && R.receipt.indexOf('عيادة الاختبار') >= 0, R.receipt.slice(0, 160));
check('the receipt carries no built-in phone number', isReceipt && R.receipt.indexOf('01005319103') < 0 && R.receipt.indexOf('01286163173') < 0, 'numbers found');
check('no page errors', errs.length === 0, errs.slice(0, 3));
R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/first-run-receipt.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok })) }));
await br.close();
