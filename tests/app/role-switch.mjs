/* تبديل الدور على نفس الجهاز: دكتور يدخل ويخرج، وبعده مساعد — لازم الدور يتغير ومفيش دور قديم بيلزق. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-roleswitch'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([
    { id: 'st2', name: 'د. سارة', code: '1111', active: true, access: 'doctor' },
    { id: 'st3', name: 'منى', code: '2222', active: true, access: 'assistant' },
    { id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' }]));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  if (!localStorage.getItem('rs-init')) { localStorage.setItem('rs-init', '1'); }
}, todayLocal());
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'role-switch');
await sleep(9000);

const state = () => p.evaluate(() => {
  const s = (function () { try { return JSON.parse(localStorage.getItem('vetora_staff_signed_v1') || 'null') } catch (e) { return null } })();
  const c = window.__vetoraCaps;
  const t = document.body.innerText || '';
  return {
    gate: !!document.getElementById('vm-code'),
    signed: s ? s.name : null,
    role: window.__vetoraRole.get(),
    capsRole: c ? c.role() : null,
    canSell: c ? c.can('sell') : null,
    canSales: c ? c.canScreen('sales') : null,
    canInventory: c ? c.canScreen('inventory') : null,
    writeInventory: c && c.canWrite ? c.canWrite('inventory') : null,
    canRefund: c ? c.can('refund') : null,
    showMoney: window.__vetoraRoles ? window.__vetoraRoles.showMoney() : null,
    posVisible: /الكاشير \(POS\)/.test(t),
  };
});
const signIn = async (code) => {
  for (let i = 0; i < 3; i++) {
    const s = await p.evaluate(() => !!document.getElementById('vm-code'));
    if (s) break;
    await p.evaluate(() => { try { window.__vetoraStaff.setSigned(null) } catch (e) {} });
    await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(8500);
  }
  const typed = await p.evaluate((c) => {
    const i = document.getElementById('vm-code'); if (!i) return false;
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, c); i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = document.getElementById('vm-go'); if (!b) return false; b.click(); return true;
  }, code);
  await sleep(10000);
  return { typed, ...(await state()) };
};

/* ١) أول دخول: كود الدكتور */
const s0 = await state();
check('أول تحميل: شاشة الكود مفتوحة ومفيش حد داخل', s0.gate === true && s0.signed === null, s0);
const doc1 = await signIn('1111');
check('دخل بكود الدكتور: الدور doctor والاسم د. سارة', doc1.typed && doc1.role === 'doctor' && doc1.signed === 'د. سارة', doc1);
check('والشاشات بتاعة الدكتور: مخزن قراءة، مفيش كاشير، مفيش كروت فلوس', doc1.canInventory === true && doc1.writeInventory === false && doc1.canSales === false && doc1.showMoney === false, doc1);

/* ٢) خروج من الحساب زي ما البرنامج بيعمل (نفس مسار زر الخروج) */
/* الخروج بالمسار الحقيقي: زر «الشغال دلوقتي» في الهيدر بيفتح البانل، وجواه زر «تسجيل خروج <الاسم>» */
const headerClick = await p.evaluate(() => {
  const all = [...document.querySelectorAll('button,a,[role=button],div')];
  const t = all.filter(e => (e.textContent || '').trim().startsWith('الشغال دلوقتي'));
  if (!t.length) return 'none';
  t[t.length - 1].click();
  return 'clicked:' + t.length;
});
await sleep(1500);
const outBtn = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim().startsWith('تسجيل خروج'))[0];
  if (!b) return 'no-btn';
  b.click();
  return 'clicked';
});
await sleep(2500);
const afterOutSamePage = await state();
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(8500);
const afterOut = await state();
check('الخروج من الزر الحقيقي: الحساب اتفك فوراً ومفيش اسم', headerClick !== 'none' && outBtn === 'clicked' && afterOutSamePage.signed === null, { headerClick, outBtn, afterOutSamePage });
check('وبعد الريلود: شاشة الكود رجعت ومفيش دور متبقي', afterOut.gate === true && afterOut.signed === null, afterOut);

/* ٣) دخول بكود المساعد على نفس الجهاز */
const asst = await signIn('2222');
check('دخل بكود المساعد بعد الدكتور: الدور بقى assistant والاسم منى', asst.typed && asst.role === 'assistant' && asst.signed === 'منى', asst);
check('والشاشات اتغيرت: كاشير شغال ومخزن كتابة، مرتجع لسه مقفول، كروت الفلوس مخفية', asst.canSell === true && asst.canInventory === true && asst.writeInventory === true && asst.canRefund === false && asst.showMoney === false, asst);
check('ومفيش أثر من دور الدكتور اللي قبل كده (مخزن قراءة مش كتابة، الكاشير مفتوح)', asst.canSell === true && asst.canInventory === true && asst.writeInventory === true && asst.role === 'assistant', asst);

/* ٤) وبعده الموظف القديم على نفس الجهاز */
const emp = await signIn('1234');
check('دخل بكود الموظف بعد المساعد: الدور employee والاسم عصام', emp.typed && emp.role === 'employee' && emp.signed === 'عصام', emp);
check('والشاشات بتاعة الموظف القديم زي ما كانت: كاشير شغال، كروت الفلوس ظاهرة', emp.canSell === true && emp.showMoney === true, emp);

check('no page errors', errs.length === 0, errs.slice(0, 3));
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
