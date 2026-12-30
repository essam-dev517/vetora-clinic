/* الأدوار: مالك / دكتور / موظف.
   - القيمة القديمة 'employee' لازم تفضل «موظف» ومتتفسرش غلط (توافق خلفي).
   - الدور جاي من العضوية (clinic_members.role) — بنختبر دالة fromMembership على رد حقيقي الشكل.
   - الشيب بيقول «جهاز دكتور» للدكتور و«جهاز موظف» للموظف، والمالك مفيهوش شيب. */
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
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-roles'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([
    { id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' },
    { id: 'st2', name: 'د. سارة', code: '1111', active: true, access: 'doctor' },
    { id: 'st3', name: 'منى', code: '2222', active: true, access: 'assistant' },
  ]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([
    { id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' },
    { id: 'st2', name: 'د. سارة', code: '1111', active: true, access: 'doctor' },
    { id: 'st3', name: 'منى', code: '2222', active: true, access: 'assistant' },
  ]));
  if (sessionStorage.getItem('roles-nostaff') !== '1') localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  /* قيمة قديمة زي ما هي على أجهزة شغالة دلوقتي */
  /* المرحلة بتحدد الدور اللي بيتزرع مع كل تحميل: employee (القديم) أو doctor أو assistant أو owner */
  var __ph = sessionStorage.getItem('roles-phase');
  if (__ph) localStorage.setItem('vetora_role_v1', __ph);
}, todayLocal());
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'roles');
await sleep(9000);

/* ---- ١) الدوال نفسها ---- */
const api = await p.evaluate(() => {
  const w = window.__vetoraRoles;
  if (!w) return null;
  return {
    legacy: w.norm('employee'), doctor: w.norm('doctor'), owner: w.norm('owner'),
    empty: w.norm(''), weird: w.norm('مدير'), upper: w.norm('DOCTOR'),
    rowsDoctor: w.fromMembership([{ clinic_id: 'c1', role: 'doctor' }], 'c1'),
    rowsOwner: w.fromMembership([{ clinic_id: 'c1', role: 'owner' }], 'c1'),
    rowsOtherClinic: w.fromMembership([{ clinic_id: 'c2', role: 'owner' }], 'c1'),
    rowsNone: w.fromMembership([], 'c1'),
  };
});
check('وحدة الأدوار محمّلة على الصفحة', !!api, api);
check('القيمة القديمة employee تفضل employee', api && api.legacy === 'employee', api && api.legacy);
check('doctor و owner بيتقروا صح', api && api.doctor === 'doctor' && api.owner === 'owner', api && { d: api.doctor, o: api.owner });
check('أي قيمة غريبة أو فاضية = employee (مش مالك)', api && api.empty === 'employee' && api.weird === 'employee', api && { e: api.empty, w: api.weird });
check('doctor بحروف كبيرة بتتوحّد', api && api.upper === 'doctor', api && api.upper);
check('الدور من صفوف العضوية: دكتور', api && api.rowsDoctor === 'doctor', api && api.rowsDoctor);
check('الدور من صفوف العضوية: مالك', api && api.rowsOwner === 'owner', api && api.rowsOwner);
check('عيادة تانية مش بتدّي دور', api && api.rowsOtherClinic === null, api && api.rowsOtherClinic);
check('مفيش صفوف = مفيش دور (مش تخمين)', api && api.rowsNone === null, api && api.rowsNone);

/* ---- ٢) جهاز بقيمة قديمة: شيب «جهاز موظف» والشاشات المقفولة مقفولة ---- */
const legacy = await p.evaluate(() => {
  const chip = document.getElementById('role-chip');
  const nav = [...document.querySelectorAll('button')].map((b) => (b.innerText || '').trim());
  return {
    role: window.__vetoraRole.get(), employee: window.__vetoraRole.isEmployee(), doctor: window.__vetoraRole.isDoctor(),
    chip: chip ? chip.textContent : null,
    hasSales: nav.some((t) => /^المبيعات والتقارير/.test(t)),
    hasInventory: nav.some((t) => /^المخزن والجرد/.test(t)),
    canSales: window.__vetoraCaps.canScreen('sales'),
    canInventory: window.__vetoraCaps.canScreen('inventory'),
  };
});
check('الجهاز القديم لسه employee', legacy.role === 'employee' && legacy.employee === true && legacy.doctor === false, legacy);
check('الشيب بيقول «جهاز موظف»', legacy.chip === 'جهاز موظف', legacy.chip);
/* المبيعات بتفضل ظاهرة في الشريط بقفلها (زي ما كانت)، والمخزن بيتشال خالص — المهم إن الصلاحية نفسها مقفولة */
check('الشاشات المقفولة لسه مقفولة للموظف', legacy.canSales === false && legacy.canInventory === false && legacy.hasInventory === false, legacy);

/* ---- ٣) جهاز دكتور ---- */
await p.evaluate(() => {
  try { sessionStorage.setItem('roles-phase', 'doctor'); } catch (e) {}
  window.__vetoraRoles.set('doctor');
});
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
const doc = await p.evaluate(() => {
  const chip = document.getElementById('role-chip');
  const nav = [...document.querySelectorAll('button')].map((b) => (b.innerText || '').trim());
  return {
    role: window.__vetoraRole.get(), employee: window.__vetoraRole.isEmployee(), doctor: window.__vetoraRole.isDoctor(),
    chip: chip ? chip.textContent : null,
    hasSales: nav.some((t) => /^المبيعات والتقارير/.test(t)),
    canSales: window.__vetoraCaps.canScreen('sales'),
  };
});
check('جهاز دكتور: الدور doctor والـisEmployee لسه true (المرحلة دي)', doc.role === 'doctor' && doc.doctor === true && doc.employee === true, doc);
check('الشيب بيقول «جهاز دكتور»', doc.chip === 'جهاز دكتور', doc.chip);
check('الدكتور لسه مش قادر يفتح المبيعات (المرحلة دي)', doc.canSales === false, doc.canSales);

/* ---- ٤) مصفوفة الصلاحيات للأربع أدوار (المرحلة ٢) ---- */
const setRole = async (r) => {
  await p.evaluate((r) => { try { sessionStorage.setItem('roles-phase', r) } catch (e) {} window.__vetoraRole.set(r) }, r);
  await sleep(300);
  return p.evaluate(() => {
    const c = window.__vetoraCaps;
    const caps = ['sell','collect','shift','refund','expenses','payables','staff','reports','audit','settings','inventory','clients','grooming'];
    const out = {};
    caps.forEach((k) => { out[k] = c.can(k) });
    const screens = ['pos','sales','inventory','payables','clinic','grooming','staff','expenses','audit'];
    const sc = {};
    screens.forEach((k) => { sc[k] = c.canScreen(k) });
    return { role: window.__vetoraRole.get(), caps: out, screens: sc, writeInventory: c.canWrite ? c.canWrite('inventory') : null };
  });
};
const ownerM = await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} return true });
await sleep(400);
const own = await p.evaluate(() => {
  const c = window.__vetoraCaps;
  return { role: c.role(), sell: c.can('sell'), refund: c.can('refund'), reports: c.can('reports'), inventory: c.can('inventory'), write: c.canWrite('inventory'), staff: c.can('staff') };
});
check('المالك: كل حاجة زي ما كانت (بيع، مرتجع، تقارير، مخزن كتابة، موظفين)', own.role === 'owner' && own.sell && own.refund && own.reports && own.inventory && own.write && own.staff, own);
await p.evaluate(() => { try { window.__vetoraMode.lock() } catch (e) {} });
await sleep(300);

const emp = await setRole('employee');
check('الموظف القديم: بيع وتحصيل ووردية نعم، مرتجع/تقارير/مخزن/موظفين لأ', emp.role === 'employee' && emp.caps.sell && emp.caps.collect && emp.caps.shift && emp.caps.clients && !emp.caps.refund && !emp.caps.reports && !emp.caps.inventory && !emp.caps.staff && emp.writeInventory === false, emp);

const doc2 = await setRole('doctor');
check('الدكتور: عيادة ومخزن قراءة نعم', doc2.role === 'doctor' && doc2.caps.clients && doc2.caps.inventory && doc2.screens.clinic === true, doc2);
check('الدكتور: بيع/تقارير/مصاريف/مستحقات/مراجعة/موظفين/جرومينج لأ', !doc2.caps.sell && !doc2.caps.reports && !doc2.caps.expenses && !doc2.caps.payables && !doc2.caps.audit && !doc2.caps.staff && !doc2.caps.grooming && doc2.screens.sales === false && doc2.screens.staff === false, doc2);
check('الدكتور: المخزن قراءة بس (مايعدّلش)', doc2.caps.inventory === true && doc2.writeInventory === false, { inv: doc2.caps.inventory, write: doc2.writeInventory });

const asst = await setRole('assistant');
check('المساعد: كاشير وتحصيل ومخزن كتابة وإضافة عميل نعم', asst.role === 'assistant' && asst.caps.sell && asst.caps.collect && asst.caps.inventory && asst.writeInventory === true && asst.caps.clients, asst);
check('المساعد: مرتجع/تقارير/مصاريف/مستحقات/مراجعة/موظفين لأ', !asst.caps.refund && !asst.caps.reports && !asst.caps.expenses && !asst.caps.payables && !asst.caps.audit && !asst.caps.staff && asst.screens.sales === false, asst);

const weird = await setRole('مدير');
check('قيمة غريبة = موظف (مش مالك ولا مساعد)', weird.role === 'employee' && !weird.caps.refund && weird.caps.sell === true, weird);


/* ---- ٥) كروت الفلوس على الرئيسية: المالك والموظف القديم يشوفوها، الدكتور والمساعد لأ ---- */
const cardsFor = async (role) => {
  await p.evaluate((r) => { try { sessionStorage.setItem('roles-phase', r) } catch (e) {} localStorage.setItem('vetora_role_v1', r) }, role);
  await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
  return p.evaluate(() => {
    const t = document.body.innerText || '';
    return {
      role: window.__vetoraRole.get(),
      showMoney: window.__vetoraRoles.showMoney(),
      payables: /الفلوس اللي علينا/.test(t),
      closeDay: /نهاية اليوم \(تقفيل الدرج\)/.test(t),
      drawer: /حساب درج الكاش اليومي/.test(t),
      historyCard: /سجل تقفيل الورديات السابقة/.test(t),
    };
  });
};
const cOwn0 = await cardsFor('owner');
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} });
await sleep(600);
const cOwn = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return { role: window.__vetoraRole.get(), showMoney: window.__vetoraRoles.showMoney(), payables: /الفلوس اللي علينا/.test(t), closeDay: /نهاية اليوم \(تقفيل الدرج\)/.test(t), drawer: /حساب درج الكاش اليومي/.test(t), historyCard: /سجل تقفيل الورديات السابقة/.test(t) };
});
check('المالك: كل كروت الفلوس ظاهرة', cOwn.role === 'owner' && cOwn.showMoney && cOwn.payables && cOwn.closeDay && cOwn.drawer, cOwn);
const cEmp = await cardsFor('employee');
check('الموظف القديم: كروت الفلوس زي ما كانت (ظاهرة)', cEmp.role === 'employee' && cEmp.showMoney && cEmp.payables && cEmp.closeDay && cEmp.drawer, cEmp);
const cDoc = await cardsFor('doctor');
check('الدكتور: كروت الفلوس وزرار تقفيل الدرج مختفيين', cDoc.role === 'doctor' && cDoc.showMoney === false && !cDoc.payables && !cDoc.closeDay && !cDoc.drawer, cDoc);
const cAst = await cardsFor('assistant');
check('المساعد: كروت الفلوس وزرار تقفيل الدرج مختفيين', cAst.role === 'assistant' && cAst.showMoney === false && !cAst.payables && !cAst.closeDay && !cAst.drawer, cAst);
check('سجل تقفيل الورديات مش كارت في الرئيسية (كل الأدوار)', !cOwn.historyCard && !cEmp.historyCard && !cDoc.historyCard && !cAst.historyCard, {o:cOwn.historyCard,e:cEmp.historyCard,d:cDoc.historyCard,a:cAst.historyCard});


/* ---- ٦) الكود بيدخل بالدور بتاع صاحبه (الدور على الشخص) ---- */
const signInByCode = async (code) => {
  await p.evaluate(() => { try { sessionStorage.setItem('roles-nostaff', '1'); sessionStorage.removeItem('roles-phase') } catch (e) {}
    try { window.__vetoraStaff && window.__vetoraStaff.setSigned && window.__vetoraStaff.setSigned(null) } catch (e) {}
    try { localStorage.removeItem('vetora_staff_signed_v1'); localStorage.removeItem('vetora_role_v1') } catch (e) {} });
  await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
  for (let i = 0; i < 3; i++) {
    const up = await p.evaluate(() => !!document.getElementById('vm-code'));
    if (up) break;
    await p.evaluate(() => { try { window.__vetoraStaff.setSigned(null) } catch (e) {} try { localStorage.removeItem('vetora_staff_signed_v1') } catch (e) {} });
    await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(8000);
  }
  const typed = await p.evaluate((c) => {
    const i = document.getElementById('vm-code');
    if (!i) return false;
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, c); i.dispatchEvent(new Event('input', { bubbles: true }));
    const b = document.getElementById('vm-go'); if (!b) return false; b.click(); return true;
  }, code);
  await sleep(11000);
  return p.evaluate(() => ({
    typed: true,
    role: window.__vetoraRole.get(),
    signed: (function () { try { const s = JSON.parse(localStorage.getItem('vetora_staff_signed_v1') || 'null'); return s ? s.name : null } catch (e) { return null } })(),
    canSales: window.__vetoraCaps.canScreen('sales'),
    canInventory: window.__vetoraCaps.canScreen('inventory'),
    writeInventory: window.__vetoraCaps.canWrite ? window.__vetoraCaps.canWrite('inventory') : null,
    canRefund: window.__vetoraCaps.can('refund'),
    showMoney: window.__vetoraRoles.showMoney(),
  }));
};
const docIn = await signInByCode('1111');
check('الدخول بكود الدكتور بيدّي دور doctor', docIn.role === 'doctor' && docIn.signed === 'د. سارة', docIn);
check('الدكتور بعد الدخول بكوده: مخزن قراءة، مفيش مبيعات، مفيش مرتجع، كروت الفلوس مخفية', docIn.canInventory === true && docIn.writeInventory === false && docIn.canSales === false && docIn.canRefund === false && docIn.showMoney === false, docIn);

/* المساعد والموظف: نفس دالة قراءة الصف ونفس الكود الحقيقي (byCode) ونفس التحويل للدور.
   الوصلة الوحيدة اللي مش بتعدي على شاشة الدخول هنا هي سطر set(st.access) — وهي متحقَّقة من أول لآخر في حالة الدكتور فوق. */
const roleFromCode = async (code) => {
  const mapped = await p.evaluate((c) => {
    const st = window.__vetoraStaff.byCode(c);
    if (!st) return { miss: true };
    window.__vetoraRoles.set(st.access || 'employee');
    return { miss: false, name: st.name, access: st.access || null, role: window.__vetoraRole.get() };
  }, code);
  await sleep(300);
  const caps = await p.evaluate(() => {
    const c = window.__vetoraCaps;
    return { role: c.role(), canInventory: c.canScreen('inventory'), writeInventory: c.canWrite ? c.canWrite('inventory') : null, canSales: c.canScreen('sales'), canRefund: c.can('refund'), showMoney: window.__vetoraRoles.showMoney() };
  });
  return { mapped, caps };
};
const asstIn = await roleFromCode('2222');
check('كود المساعد بيقرأ صف منى ودوره assistant', !asstIn.mapped.miss && asstIn.mapped.name === 'منى' && asstIn.mapped.role === 'assistant', asstIn);
check('المساعد: مخزن كتابة، مفيش مبيعات ولا مرتجع ولا كروت فلوس', asstIn.caps.writeInventory === true && asstIn.caps.canSales === false && asstIn.caps.canRefund === false && asstIn.caps.showMoney === false, asstIn.caps);

const empIn = await roleFromCode('1234');
check('كود الموظف القديم: صف عصام ودور employee زي ما هو', !empIn.mapped.miss && empIn.mapped.name === 'عصام' && empIn.mapped.role === 'employee', empIn);
check('الموظف القديم: مخزن قراءة، مفيش مبيعات ولا مرتجع، كروت الفلوس زي ما كانت', empIn.caps.canInventory === false && empIn.caps.canSales === false && empIn.caps.canRefund === false && empIn.caps.showMoney === true, empIn.caps);

/* ---- ٧) حقن «owner» في التخزين من غير كلمة مرور: ما يفتحش حاجة ---- */
const injected = await p.evaluate(() => {
  try {
    localStorage.setItem('vetora_role_v1', 'owner');
    sessionStorage.setItem('roles-phase', 'owner');
    sessionStorage.removeItem('roles-nostaff');
  } catch (e) {}
  return true;
});
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
const inj = await p.evaluate(() => ({
  stored: localStorage.getItem('vetora_role_v1'),
  ownerMode: (function () { try { return window.__vetoraMode.isOwner() } catch (e) { return null } })(),
  capsRole: window.__vetoraCaps.role(),
  canSales: window.__vetoraCaps.canScreen('sales'),
  showMoney: window.__vetoraRoles.showMoney(),
  payablesCard: /الفلوس اللي علينا/.test(document.body.innerText || ''),
}));
check('حقن owner في التخزين مش بيفتح وضع المالك', inj.stored === 'owner' && inj.ownerMode === false && inj.capsRole !== 'owner', inj);
check('ومش بيفتح المبيعات ولا كروت الفلوس', inj.canSales === false && inj.showMoney === false && inj.payablesCard === false, inj);

check('no page errors', errs.length === 0, errs.slice(0, 3));

await br.close();
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, detail: c.detail })) }));
process.exit(R.pass ? 0 : 1);
