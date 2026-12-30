/* صاحب الحالة في زيارة العيادة: الزيارة ما تتحفظش على كارت من غير اسم، والاسم بيتكتب من غير ما تضيع الزيارة. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-vo'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة النور', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    {
      id: 'c-named', name: 'أحمد علي', phone: '01012345678', balanceDue: 0,
      pets: [{ id: 'p1', name: 'بسبس', type: 'كلب', place: 'clinic' }],
      visits: [],
    },
    {
      /* كارت قديم من غير اسم صاحب حالة، وله زيارة قديمة من غير اسم كمان */
      id: 'c-noname', name: '', phone: '01098765432', balanceDue: 0,
      pets: [{ id: 'p2', name: 'كوكو', type: 'قط', place: 'clinic' }],
      visits: [{ id: 'v-old', date: '2026-12-01', visitType: 'كشف بيطري', diagnosis: 'قديم', cost: 100, paid: 100, status: 'مكتمل' }],
    },
  ]));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([]));
}, todayLocal());
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'visit-owner');
await sleep(9000);

/* ١) الوحدة شايفة الكارت اللي من غير اسم */
const api = await p.evaluate(() => {
  const w = window.__vetoraVisitOwner;
  if (!w) return null;
  const list = w.nameless();
  return { count: list.length, ids: list.map((c) => c.id), target: (w.targetFor('كوكو') || {}).id || null, targetNamed: (w.targetFor('بسبس') || {}).id || null };
});
check('فيه كارت واحد من غير اسم صاحب حالة، والوحدة بتلاقيه من اسم الحيوان', api && api.count === 1 && api.ids[0] === 'c-noname' && api.target === 'c-noname', api);
check('الكارت اللي ليه اسم مش بيتحدد كهدف', api && api.targetNamed === null, api && api.targetNamed);

/* ٢) فتح شاشة العيادة والكارت والزيارة */
const openClinic = async () => {
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() });
  await sleep(1800);
};
await openClinic();
const opened = await p.evaluate(() => {
  const inputs = [...document.querySelectorAll('input')].filter((i) => i.getBoundingClientRect().width > 2);
  const search = inputs.find((i) => /بحث/.test(i.placeholder || ''));
  if (!search) return { search: false };
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(search, 'كوكو');
  search.dispatchEvent(new Event('input', { bubbles: true }));
  return { search: true };
});
await sleep(1500);
/* الكارت اللي من غير اسم صفّه في القائمة بيبان برقم التليفون بس — فبندوس عليه بالرقم */
const cardClicked = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('button')].filter((x) => /01098765432/.test(x.textContent || '') && x.getBoundingClientRect().width > 2);
  if (rows.length) { rows[rows.length - 1].click(); return 'by-phone' }
  return 'none';
});
await sleep(1200);
/* نموذج الزيارة بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم (بيظهر بعد اختيار العميل) */
await p.waitForFunction(()=>!!document.querySelector('[data-testid="visit-form-toggle"]'),{timeout:15000}).catch(()=>{});
await p.evaluate(()=>{const b=document.querySelector('[data-testid="visit-form-toggle"]'); if(b) b.click()});
await sleep(1000);
await sleep(1500);
const visitFormOpened = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /تسجيل كشف/.test(x.textContent || ''));
  if (b) { b.click(); return true }
  return false;
});
await sleep(1500);
const formReady = await p.evaluate(() => {
  const f = [...document.querySelectorAll('form')].find((x) => /اسم الحيوان/.test(x.innerText || ''));
  return f ? { ok: true, text: (f.innerText || '').slice(0, 120) } : { ok: false, head: (document.body.innerText || '').slice(0, 160) };
});
check('فورم الزيارة فتح فعلاً (وفيه اسم الحيوان)', formReady.ok, { opened, cardClicked, visitFormOpened, formReady });

/* ٣) حفظ من غير اسم = مرفوض + نافذة الاسم بتظهر، والزيارة لسه ما اتحفظتش */
const before = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_clients_v5')).find((c) => c.id === 'c-noname').visits.length);
/* الفورم عنده حقول مطلوبة (التكلفة) — بنملاها زي ما الدكتور بيملاها قبل الحفظ */
const fillForm = async () => {
  await p.evaluate(() => {
    const f = [...document.querySelectorAll('form')].find((x) => /اسم الحيوان/.test(x.innerText || ''));
    if (!f) return;
    const setI = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    [...f.querySelectorAll('input')].forEach((i) => {
      if (i.getBoundingClientRect().width < 2) return;
      if (i.type === 'number' || /cost|price|paid/i.test(i.name || '')) {
        setI.call(i, '200'); i.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (!i.value && i.type === 'text') {
        setI.call(i, 'فحص'); i.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  });
  await sleep(400);
};
await fillForm();
const submitted = await p.evaluate(() => {
  const f = [...document.querySelectorAll('form')].find((x) => /اسم الحيوان/.test(x.innerText || ''));
  if (!f) return 'no-form';
  const btn = [...f.querySelectorAll('button')].find((x) => /تسجيل|حفظ|احفظ/.test(x.textContent || ''));
  if (btn) { btn.click(); return 'clicked' }
  if (typeof f.requestSubmit === 'function') { f.requestSubmit(); return 'requestSubmit' }
  return 'none';
});
await sleep(1200);
const asked = await p.evaluate(() => ({
  modal: !!document.getElementById('vt-vo-ask'),
  label: (document.getElementById('vt-vo-ask') || {}).innerText || '',
}));
const afterBlocked = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_clients_v5')).find((c) => c.id === 'c-noname').visits.length);
check('حفظ زيارة على كارت من غير اسم: اتوقف ونافذة «اسم صاحب الحالة» ظهرت', asked.modal === true && /اسم صاحب الحالة/.test(asked.label), { submitted, asked });
check('والزيارة ما اتحفظتش قبل ما الاسم يتكتب', afterBlocked === before, { before, afterBlocked });

/* ٤) كتابة الاسم = الاسم بيتحفظ على الكارت والزيارة بتكمّل */
const saved = await p.evaluate(() => {
  const inp = document.getElementById('vt-vo-name');
  if (!inp) return 'no-input';
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(inp, 'محمود عبد الله');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('vt-vo-save').click();
  return 'saved';
});
await sleep(2500);
const state = await p.evaluate(() => {
  const c = JSON.parse(localStorage.getItem('vetora_clients_v5')).find((x) => x.id === 'c-noname');
  return { name: c.name, visits: c.visits.length, old: (c.visits.find((v) => v.id === 'v-old') || {}), modal: !!document.getElementById('vt-vo-ask'), note: (document.getElementById('vt-vo-note') || {}).textContent || '' };
});
check('الاسم اتكتب على الكارت والزيارة اتحفظت بعده', saved === 'saved' && state.name === 'محمود عبد الله' && state.visits === before + 1 && !state.modal, { saved, name: state.name, visits: state.visits, before });
check('الزيارة القديمة ما اتلمستش (ولا اسمها اتخترع)', state.old && state.old.id === 'v-old' && state.old.diagnosis === 'قديم' && !state.old.ownerName, state.old);

/* ٤ب) الفاتورة اللي اتولدت من الزيارة بتحمل الاسم اللي اتكتب */
const inv = await p.evaluate(() => {
  const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  const last = sales[sales.length - 1] || null;
  return { count: sales.length, name: last && last.clientName, pet: last && last.petName, total: last && last.total };
});
check('الفاتورة اتولدت باسم صاحب الحالة اللي اتكتب', inv.count >= 1 && inv.name === 'محمود عبد الله', inv);

/* ٥) الكارت اللي ليه اسم: مفيش نافذة، والزيارة بتتحفظ على طول */
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /إغلاق|رجوع/.test(x.textContent || '') && x.getBoundingClientRect().width > 2); if (b) b.click() });
await sleep(800);
await openClinic();
await p.evaluate(() => {
  const inputs = [...document.querySelectorAll('input')].filter((i) => i.getBoundingClientRect().width > 2);
  const search = inputs.find((i) => /بحث/.test(i.placeholder || ''));
  if (search) { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(search, '01012345678'); search.dispatchEvent(new Event('input', { bubbles: true })) }
});
await sleep(1500);
await p.evaluate(() => { const rows = [...document.querySelectorAll('button')].filter((x) => /01012345678/.test(x.textContent || '') && x.getBoundingClientRect().width > 2); if (rows.length) rows[rows.length - 1].click() });
await sleep(1500);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تسجيل كشف/.test(x.textContent || '')); if (b) b.click() });
await sleep(1500);
const namedBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_clients_v5')).find((c) => c.id === 'c-named').visits.length);
await fillForm();
await p.evaluate(() => {
  const f = [...document.querySelectorAll('form')].find((x) => /اسم الحيوان/.test(x.innerText || ''));
  if (!f) return;
  const btn = [...f.querySelectorAll('button')].find((x) => /تسجيل|حفظ|احفظ/.test(x.textContent || ''));
  if (btn) btn.click();
});
await sleep(2000);
const named = await p.evaluate(() => ({
  modal: !!document.getElementById('vt-vo-ask'),
  visits: JSON.parse(localStorage.getItem('vetora_clients_v5')).find((c) => c.id === 'c-named').visits.length,
}));
check('كارت ليه اسم: مفيش نافذة والزيارة بتتحفظ على طول', named.modal === false && named.visits === namedBefore + 1, { named, namedBefore });

check('no page errors', errs.length === 0, errs.slice(0, 3));
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
