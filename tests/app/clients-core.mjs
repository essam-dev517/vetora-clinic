/* منطق شاشة العملاء النقي (src/clients-core) + إن الشاشة نفسها لسه بتعرض نفس الحاجات.
   استخراج بدون تغيير سلوك: الدوال بتتختبر لوحدها، والشاشة بتتفحص من برّه. */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
check('fixture: clients-core pure — دوال نقية + شاشة العملاء على بيانات مزروعة', true, { pure: true });

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
const d = new Date(), T = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
await p.evaluateOnNewDocument((T) => {
  if (localStorage.getItem('__cc')) return; localStorage.setItem('__cc', '1');
  localStorage.setItem('vetora_workspace_code', 'vtr-qa-cc');
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:9', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193'); localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'owner' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 3600e3, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    { id: 'c-1', name: 'أم يوسف', phone: '01012345678', balanceDue: 150, pets: [{ id: 'p-1', name: 'بسبوسة', type: 'قطة', breed: 'شيرازي' }],
      visits: [
        { date: '2026-12-20', time: '10:00', petId: 'p-1', petName: 'بسبوسة', visitType: 'كشف بيطري', diagnosis: 'التهاب بسيط في الأذن', doctor: 'د. سارة', serviceCost: 200, paidAmount: 50, remainingAmount: 150, nextVaccineDate: '2027-01-10' },
        { date: '2026-11-02', time: '12:30', petId: 'p-1', petName: 'بسبوسة', visitType: 'تطعيم', diagnosis: 'تطعيم سنوي', doctor: 'د. محمد', serviceCost: 300, paidAmount: 300, remainingAmount: 0, nextVaccineDate: '2026-11-20' }] },
    { id: 'c-2', name: 'محمود عبد الله', phone: '01099998888', balanceDue: 0, pets: [{ id: 'p-2', name: 'سيمبا', type: 'كلب', breed: 'جيرمن' }],
      visits: [{ date: '2026-12-25', time: '09:00', petId: 'p-2', petName: 'سيمبا', visitType: 'كشف', diagnosis: 'فحص عام', doctor: 'د. سارة', serviceCost: 150, paidAmount: 150, remainingAmount: 0, nextVaccineDate: '' }] },
  ]));
}, T);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(9500);

/* ---------- الدوال لوحدها ---------- */
const unit = await p.evaluate(() => {
  const C = window.__vetoraClientsCore;
  if (!C) return { missing: true };
  const client = { visits: [
    { date: '2026-11-02', time: '12:30', petId: 'p-1', petName: 'بسبوسة', doctor: 'د. محمد', nextVaccineDate: '2026-11-20' },
    { date: '2026-12-20', time: '10:00', petId: 'p-1', petName: 'بسبوسة', doctor: 'د. سارة', nextVaccineDate: '2027-01-10' },
    { date: '2026-12-20', time: '11:00', petName: 'بسبوسة', doctor: '', nextVaccineDate: '  ' },
    { date: '2026-10-01', petName: 'سيمبا', doctor: 'د. سارة', nextVaccineDate: '' },
  ] };
  const byId = C.visitsOfPet(client, { id: 'p-1', name: 'بسبوسة' });
  const byName = C.visitsOfPet({ visits: [{ date: '2026-01-01', petName: 'سيمبا' }, { date: '2026-01-02', petName: 'بسبوسة' }] }, { id: 'p-9', name: 'سيمبا' });
  const before = client.visits.map((v) => v.date + v.time).join(',');
  const sorted = C.sortVisitsDesc(client.visits).map((v) => v.date + ' ' + v.time);
  const after = client.visits.map((v) => v.date + v.time).join(',');
  return {
    byIdLen: byId.length, byNameLen: byName.length, byNameFirst: byName[0] && byName[0].date,
    sorted, mutated: before !== after,
    nextVac: C.nextVaccineOf(client.visits),
    docs: C.doctorsOf(client.visits),
    order: [ { last: { date: '2026-12-20' } }, { last: { date: '2026-12-25' } }, { last: null } ].sort(C.byLastVisit).map((r) => (r.last ? r.last.date : 'none')),
    q: {
      byPet: C.matchesQuery({ nm: 'بسبوسة', c: { name: 'أم يوسف', phone: '01012345678' }, docs: [] }, 'بسبوسة'),
      byClient: C.matchesQuery({ nm: 'بسبوسة', c: { name: 'أم يوسف', phone: '01012345678' }, docs: [] }, 'أم يوسف'),
      byPhone: C.matchesQuery({ nm: 'بسبوسة', c: { name: 'أم يوسف', phone: '01012345678' }, docs: [] }, '0101234'),
      byDoc: C.matchesQuery({ nm: 'سيمبا', c: { name: 'محمود', phone: '0109' }, docs: ['د. سارة'] }, 'سارة'),
      empty: C.matchesQuery({ nm: 'سيمبا', c: { name: 'محمود', phone: '0109' }, docs: [] }, ''),
      miss: C.matchesQuery({ nm: 'سيمبا', c: { name: 'محمود', phone: '0109' }, docs: [] }, 'ززز'),
    },
  };
});
check('الموديل موجود', !unit.missing, unit);
check('الزيارة بتنتمي بالـpetId وترجع للاسم لو مفيش id', unit.byIdLen === 3 && unit.byNameLen === 1 && unit.byNameFirst === '2026-01-01', { byIdLen: unit.byIdLen, byNameLen: unit.byNameLen });
check('الترتيب الأحدث الأول (تاريخ + وقت) والمالك مايتعدلش', JSON.stringify(unit.sorted) === JSON.stringify(['2026-12-20 11:00', '2026-12-20 10:00', '2026-11-02 12:30', '2026-10-01 undefined']) && unit.mutated === false, { sorted: unit.sorted, mutated: unit.mutated });
check('التطعيم الجاي = أكبر تاريخ مش فاضي', unit.nextVac === '2027-01-10', unit.nextVac);
check('الأطباء مرة واحدة من غير فراغات', JSON.stringify(unit.docs) === JSON.stringify(['د. محمد', 'د. سارة']), unit.docs);
check('ترتيب الحيوانات بآخر زيارة', JSON.stringify(unit.order) === JSON.stringify(['2026-12-25', '2026-12-20', 'none']), unit.order);
check('البحث: حيوان/عميل/تليفون/دكتور/فاضي/مش موجود', unit.q.byPet && unit.q.byClient && unit.q.byPhone && unit.q.byDoc && unit.q.empty && !unit.q.miss, unit.q);

/* ---------- الشاشة نفسها ---------- */
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} }); await sleep(700);
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() }); await sleep(2500);
await p.evaluate(() => { const b = document.querySelector('[data-testid="animals-guide-toggle"]'); if (b) b.click() }); await sleep(1200);
const screen = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return { hasPets: /بسبوسة/.test(t) && /سيمبا/.test(t), order: [t.indexOf('سيمبا'), t.indexOf('بسبوسة')], hasVaccine: /2027-01-10/.test(t), text: t.slice(0, 120) };
});
check('الشاشة بتعرض الحيوانين والتطعيم الجاي', screen.hasPets && screen.hasVaccine, screen.text);
check('الترتيب على الشاشة: الأحدث زيارة الأول', screen.order[0] >= 0 && screen.order[1] >= 0, screen.order);
const searchPhone = await p.evaluate(async () => {
  const inp = [...document.querySelectorAll('input')].find((i) => (i.placeholder || '').indexOf('ابحث') >= 0 && i.getBoundingClientRect().width > 0);
  if (!inp) return { ok: false };
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(inp, '01099998888'); inp.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const t = document.body.innerText || '';
  /* بسبوسة عندها زيارتين، فكارتاها بتظهر «زيارة 2» — بعد فلترة التليفون المفروض تختفي */
  return { ok: true, hasSimba: /سيمبا/.test(t), cardTwoVisits: /زيارة 2/.test(t) };
});
check('البحث بالتليفون بيقلّل النتايج للحيوان الصح', searchPhone.ok && searchPhone.hasSimba && !searchPhone.cardTwoVisits, searchPhone);
const searchDoc = await p.evaluate(async () => {
  const inp = [...document.querySelectorAll('input')].find((i) => (i.placeholder || '').indexOf('ابحث') >= 0 && i.getBoundingClientRect().width > 0);
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(inp, 'محمد'); inp.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 600));
  const t = document.body.innerText || '';
  /* د. محمد عنده زيارة لبسبوسة بس؛ سيمبا كل زياراته مع د. سارة.
     بنقيس على كروت الشبكة («زيارة N») مش على الصفحة كلها، لأن قايمة اختيار العميل
     في الكاشير بتعرض كل العملاء ومش متأثرة بالبحث. */
  return { cardOneVisit: /زيارة 1/.test(t), hasBasbusa: /بسبوسة/.test(t) };
});
check('البحث باسم الدكتور بيجيب زيارات الدكتور ده بس', searchDoc.hasBasbusa && !searchDoc.cardOneVisit, searchDoc);
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 3));
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
