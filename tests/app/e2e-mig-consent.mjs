/* ترحيل فواتير الزيارات القديمة: لازم يسأل صاحب العيادة الأول.
 * ٣ سيناريوهات: «مش دلوقتي» (صفر فواتير + ما بيسألش تاني + الزرار في الإعدادات بيشتغل)،
 * «اعملهم» (فواتير صح)، وورشة من غير زيارات قديمة (مفيش سؤال ولا فواتير).
 *
 *   REPO=/tmp/fix-mig node tests/app/e2e-mig-consent.mjs
 */
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-mig';
const SHOTS = process.env.SHOTS || '/downloads';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const AR = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => {
  const s = String(Math.round(Number(n) * 100) / 100).replace(/\.00$/, '');
  const p = s.split('.');
  p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return p.join('.').replace(/[0-9]/g, (d) => AR[Number(d)]);
};
const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })();

const visitsFull = [
  { id: 'v1', date: today, time: '10:00', doctor: 'د. سارة', serviceCost: 500, paidAmount: 200, remainingAmount: 300, paymentMethod: 'كاش' },
  { id: 'v2', date: today, time: '11:00', doctor: 'د. سارة', serviceCost: 400, paidAmount: 0, remainingAmount: 400, paymentMethod: 'آجل' },
  { id: 'v3', date: today, time: '12:00', doctor: 'د. سارة', serviceCost: 600, paidAmount: 400, remainingAmount: 200, paymentMethod: 'كاش' },
  { id: 'v4', date: today, time: '13:00', doctor: 'د. سارة', serviceCost: 300, paidAmount: 300, remainingAmount: 0, paymentMethod: 'كاش' },
];
const EXPECT = { count: 3, remaining: 900, totals: [500, 400, 600], paid: [200, 0, 400], rem: [300, 400, 200] };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1000 } });

const seed = (visits) => (TODAY, VISITS) => {
  const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  /* كل صفحة جديدة = ورشة جديدة، والزرع بيحصل مرة واحدة بس عند أول تحميل في التاب ده.
     إعادة التحميل بتحافظ على اللي حصل (فواتير الترحيل والأعلام) — ده اللي بيتقاس في «ما بيسألش تاني». */
  /* window.name بيفضل مع التاب عبر إعادة التحميل ومش بيتشارك بين التابات — عشان كل صفحة
     تبقى ورشة جديدة، وإعادة التحميل تحافظ على اللي حصل. */
  const fresh = window.name !== 'vt-mig-seeded';
  window.name = 'vt-mig-seeded';
  if (!fresh) return;
  /* ورشة جديدة = أعلام الترحيل بتتمسح (زي جهاز لسه متحدّث) */
  try { localStorage.removeItem('vetora_visit_invoice_mig_v1'); localStorage.removeItem('vetora_visit_invoice_mig_declined_v1') } catch (e) {}
  set('vetora_workspace_code', 'vtr-qa-mig');
  set('vetora_offline_dev_v1', 'off-qa-mig');
  set('vetora_clinic_device_v1', { deviceId: 'off-qa-mig', label: 'جهاز الاختبار', at: new Date().toISOString(), by: 'owner' });
  set('vetora_cloud_cfg_v5', { url: '', anonKey: '', enabled: false });
  set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
  set('vetora_role_v1', 'owner');
  set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
  set('vetora_staff_roster_v1', [{ id: 'st1', name: 'محمد', code: '1234' }]);
  set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
  set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
  set('vetora_shift_v5', { isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600000, openedAt: '10:00', openedBy: 'محمد', openingCash: 500, history: [] });
  set('vetora_inventory_v5', []);
  set('vetora_sales_v5', []);
  set('vetora_clients_v5', [
    { id: 'c1', name: 'عميل أ', phone: '01000000001', balanceDue: 700, visits: VISITS.slice(0, 2) },
    { id: 'c2', name: 'عميل ب', phone: '01000000002', balanceDue: 200, visits: VISITS.slice(2) },
  ]);
  set('vetora_home_visits_v1', []);
  ['vetora_movements_v1', 'vetora_expenses_v5', 'vetora_payables_v5', 'vetora_grooming_v5', 'vetora_audit_log_v5'].forEach((k) => set(k, []));
  const n = window.fetch;
  window.fetch = function (u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })); return n.apply(this, arguments) };
};

const openWorkspace = async (visits, width) => {
  const p = await br.newPage();
  await p.setViewport({ width: width || 1400, height: width && width < 600 ? 900 : 1000 });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await p.evaluateOnNewDocument(seed(visits), today, visits);
  await p.goto('file://' + REPO + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(5000);
  await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(5200);
  for (let i = 0; i < 3; i++) {
    const isOwner = await p.evaluate(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } });
    if (isOwner) break;
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
    await sleep(1200);
    await p.evaluate(() => { const i2 = document.getElementById('vm-pin-in'); if (!i2) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i2, '123456'); i2.dispatchEvent(new Event('input', { bubbles: true })); const go = document.getElementById('vm-pin-go'); if (go) go.click() });
    await sleep(2500);
  }
  await sleep(2500);
  return { p, errs };
};
const dlgText = (p) => p.evaluate(() => { const d = document.getElementById('vt-mig-dlg'); return d ? (d.innerText || '') : null });
const salesCount = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length);
const flags = (p) => p.evaluate(() => ({ done: localStorage.getItem('vetora_visit_invoice_mig_v1'), declined: localStorage.getItem('vetora_visit_invoice_mig_declined_v1') }));
const clickDlg = (p, tid) => p.evaluate((t) => { const b = document.querySelector('[data-testid="' + t + '"]'); if (!b) return false; b.click(); return true }, tid);
const migSales = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').filter((s) => s.migrated).map((s) => ({ id: s.id, visitId: s.visitId, total: s.total, paid: s.paid, remaining: s.remaining })));

try {
  /* ── أ) «مش دلوقتي»: صفر فواتير، ما بيسألش تاني، والزرار في الإعدادات بيشتغل ── */
  const A = await openWorkspace(visitsFull);
  await fixtureCheck(A.p, R, 'e2e-mig-consent');
  const tA = await dlgText(A.p);
  check('أ١. السؤال ظهر بالعدد والمبلغ الصح',
    !!tA && tA.includes(arNum(EXPECT.count)) && tA.includes(arNum(EXPECT.remaining)) && /نعملهم فواتير/.test(tA),
    { text: (tA || '').replace(/\s+/g, ' ').slice(0, 180), wantCount: arNum(EXPECT.count), wantRemaining: arNum(EXPECT.remaining) });
  const clickedLater = await clickDlg(A.p, 'mig-later');
  await sleep(1200);
  const afterLater = { sales: await salesCount(A.p), flags: await flags(A.p) };
  check('أ٢. «مش دلوقتي»: صفر فواتير اتولدت + علم declined اتقفل',
    clickedLater && afterLater.sales === 0 && afterLater.flags.declined === '1' && !afterLater.flags.done, afterLater);

  await A.p.reload({ waitUntil: 'domcontentloaded' }); await sleep(6500);
  await A.p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1200);
  await A.p.evaluate(() => { const i2 = document.getElementById('vm-pin-in'); if (!i2) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i2, '123456'); i2.dispatchEvent(new Event('input', { bubbles: true })); const go = document.getElementById('vm-pin-go'); if (go) go.click() });
  await sleep(6000);
  const tA2 = await dlgText(A.p);
  check('أ٣. بعد إعادة التحميل: ما بيسألش تاني لوحده', tA2 === null, { dialog: tA2 ? String(tA2).slice(0, 80) : null });

  /* الزرار في الإعدادات */
  await A.p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /المزامنة السحابية والأمان/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1500);
  const gate = await A.p.evaluate(() => !!document.querySelector('input[type="password"]'));
  if (gate) {
    await A.p.evaluate(() => { const i2 = document.querySelector('input[type="password"]'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i2, '123456'); i2.dispatchEvent(new Event('input', { bubbles: true })) });
    await sleep(200);
    await A.p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد ودخول/.test(x.innerText || '')); if (b) b.click() });
  }
  await sleep(4000);
  const settingsBtn = await A.p.evaluate(() => { const b = document.querySelector('[data-testid="mig-settings-run"]'); return b ? (b.innerText || '').trim() : null });
  check('أ٤. زرار «ترحيل فواتير الزيارات القديمة» موجود في الإعدادات (وضع المالك)', !!settingsBtn, { settingsBtn, gate });
  const ranFromSettings = await A.p.evaluate(() => { const b = document.querySelector('[data-testid="mig-settings-run"]'); if (!b) return false; b.click(); return true });
  await sleep(1500);
  const tA3 = await dlgText(A.p);
  const confirmed = await clickDlg(A.p, 'mig-do');
  await sleep(2500);
  const migA = await migSales(A.p);
  const flagsA = await flags(A.p);
  check('أ٥. الزرار شغّل الترحيل: ٣ فواتير صح + علم done',
    ranFromSettings && !!tA3 && confirmed && migA.length === EXPECT.count && flagsA.done === '1' &&
    migA.map((m) => m.total).sort((x, y) => x - y).join(',') === EXPECT.totals.slice().sort((x, y) => x - y).join(','),
    { mig: migA, flags: flagsA, dialog: tA3 ? String(tA3).replace(/\s+/g, ' ').slice(0, 90) : null });
  check('أ٦. مفيش أخطاء JS في سيناريو «مش دلوقتي»', A.errs.length === 0, A.errs.slice(0, 3));
  await A.p.close();

  /* ── ب) «اعملهم»: نفس الترحيل الصح + سكرين شوت ── */
  const B = await openWorkspace(visitsFull, 1280);
  const tB = await dlgText(B.p);
  await B.p.screenshot({ path: SHOTS + '/mig-consent-1280.png' });
  /* نفس السؤال على موبايل ٤٣٠ */
  await B.p.setViewport({ width: 430, height: 900 });
  await sleep(900);
  const tM = await dlgText(B.p);
  await B.p.screenshot({ path: SHOTS + '/mig-consent-430.png' });
  await B.p.setViewport({ width: 1280, height: 1000 });
  await sleep(700);
  check('ب٥. السؤال بيظهر صح على موبايل ٤٣٠', !!tM && /نعملهم فواتير/.test(tM), { text: (tM || '').replace(/\s+/g, ' ').slice(0, 90) });
  const okB = await clickDlg(B.p, 'mig-do');
  await sleep(2500);
  const migB = await migSales(B.p);
  const flagsB = await flags(B.p);
  const sumRem = migB.reduce((a, m) => a + Number(m.remaining || 0), 0);
  check('ب١. «اعملهم»: ٣ فواتير ترحيل صحيحة (إجمالي/مدفوع/متبقي)',
    okB && migB.length === EXPECT.count && sumRem === EXPECT.remaining &&
    migB.map((m) => m.total).sort((x, y) => x - y).join(',') === EXPECT.totals.slice().sort((x, y) => x - y).join(','), { mig: migB, sumRem });
  check('ب٢. السؤال كان ظاهر قبل التنفيذ (سكرين شوت)', !!tB && /نعملهم فواتير/.test(tB), { text: (tB || '').replace(/\s+/g, ' ').slice(0, 120) });
  await B.p.reload({ waitUntil: 'domcontentloaded' }); await sleep(5200);
  const afterReload = { sales: await salesCount(B.p), dlg: await dlgText(B.p), flags: await flags(B.p) };
  check('ب٣. بعد إعادة التحميل: مفيش فواتير زيادة ومفيش سؤال تاني',
    afterReload.sales === EXPECT.count && afterReload.dlg === null && afterReload.flags.done === '1', afterReload);
  check('ب٤. مفيش أخطاء JS في سيناريو «اعملهم»', B.errs.length === 0, B.errs.slice(0, 3));

  await B.p.close();

  /* ── ج) ورشة من غير زيارات قديمة: مفيش سؤال ومفيش فواتير ── */
  const paidOnly = visitsFull.map((v) => ({ ...v, paidAmount: v.serviceCost, remainingAmount: 0 }));
  const C = await openWorkspace(paidOnly);
  const tC = await dlgText(C.p);
  const flagsC = await flags(C.p);
  check('ج١. من غير زيارات عليها متبقي: مفيش سؤال + صفر فواتير + العلم اتقفل',
    tC === null && (await salesCount(C.p)) === 0 && flagsC.done === '1', { dialog: tC, flags: flagsC });
  check('ج٢. مفيش أخطاء JS في السيناريو الفاضي', C.errs.length === 0, C.errs.slice(0, 3));
  await C.p.close();
} catch (e) {
  check('السيناريوهات اتكملت من غير استثناء', false, String((e && e.message) || e).slice(0, 200));
}

console.log(JSON.stringify({ pass: R.pass, checks: R.checks }));
await br.close();
process.exit(R.pass ? 0 : 1);
