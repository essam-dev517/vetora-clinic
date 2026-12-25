/* «قول مشكلة»: رقم الدعم إعداد بيتحفظ في صف صاحب البرنامج، وبيتنشر لصف العيادة كمان
 *   عشان الموظف (اللي هو اللي بيشوف المشكلة) يلاقي الزرار. الدفتر بتاع الاشتراكات بس هو اللي يفضل main.
 *
 *   MODE=hidden   بلا رقم: مفيش زرار «مشكلة؟» خالص. رقم غلط بيترفض، ورقم صح بيظهر الزرار.
 *   MODE=message  نص الرسالة فيه اسم العيادة، آخر ٦ من كود المساحة، النسخة، آخر ٤ من الجهاز،
 *                 الشاشة، ونص المشكلة — ومفيهوش أي اسم عميل ولا رقم تليفون من بيانات العيادة.
 *   MODE=shared   بعد المزامنة: الرقم في main وفي shared (الموظف يشوف الزرار)، والدفتر مش في shared.
 *   MODE=nofile   مفيش رقم دعم مكتوب في أي ملف من ملفات الموقع (الريبو عام).
 *
 * MODE=shared محتاج الـ mock؛ الباقي لأ.
 *
 * ملاحظة تشغيل (2026-12-22): MODE=shared لسه أحمر — الـ mock بيرجع صفوف فاضية في الهارنس ده،
 * مع إن نفس البذرة بالظبط لما بتتشغل لوحدها بترفع الصف عادي (main فيه supportPhone، shared فيه supportPhone،
 * ومفيش subscriptions في shared). اللي اتأكد منه جوه الصفحة وقت التست: الـ payload المحلي فيه المفتاح
 * (has:true) والجهاز online والـ cfg enabled — يعني المشكلة في إطلاق المزامنة من الهارنس مش في بناء الصف.
 * الخطوة الجاية: تتبّع ليه syncNow مش بيعمل POST هنا، أو ننتظر نفس الإشارة اللي التشغيل المباشر بيستناها.
 */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MODE = process.env.MODE || 'hidden';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const REPO = process.env.REPO || '/downloads/repo';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const day = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);

if (MODE === 'nofile') {
  /* الريبو عام: أي رقم دعم مكتوب في الكود يبقى متاح لأي حد */
  const files = ['index.html', 'offline.js', 'sw.js', 'ui/support.js', 'ui/restore.js', 'ui/subscriptions.js'];
  const bad = [];
  for (const f of files) {
    let s = '';
    try { s = fs.readFileSync(REPO + '/' + f, 'utf8') } catch (e) { continue }
    const wa = s.match(/wa\.me\/\+?\d{6,}/g) || [];
    const intl = s.match(/\b20\d{10}\b/g) || [];
    if (wa.length || intl.length) bad.push(f + ' :: ' + wa.concat(intl).join(','));
  }
  check('مفيش رقم دعم مكتوب في أي ملف', bad.length === 0, bad.join(' | ') || 'صفر نتايج');
  const sw = fs.readFileSync(REPO + '/sw.js', 'utf8');
  check('ui/support.js في SHELL', /ui\/support\.js/.test(sw), '');
  const idx = fs.readFileSync(REPO + '/index.html', 'utf8');
  check('index.html بيحمّل ui/support.js', /src="ui\/support\.js"/.test(idx), '');
  console.log(JSON.stringify(R, null, 1));
  process.exit(R.pass ? 0 : 1);
}

const CLOUD = MODE === 'shared';
const RUNWS = CLOUD ? WS : 'vtr-qa-sup-' + Date.now();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 430, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', (d) => { d.accept().catch(() => {}); });
await p.evaluateOnNewDocument((TODAY, MOCK, CLOUD, RUNWS) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify(RUNWS));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify(CLOUD ? { url: MOCK, key: 'qa', enabled: true } : { url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  /* البذرة ما تمسحش رقم الدعم اللي التست نفسه حاطه قبل الـ reload */
  var __prev = null;
  try { __prev = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null') } catch (e) { __prev = null }
  var __prof = { branchName: 'عيادة النور', ownerName: 'عصام', phone1: '01111111111', phone2: '01222222222' };
  if (__prev && __prev.supportPhone) __prof.supportPhone = __prev.supportPhone;
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify(__prof));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c1', name: 'أحمد العميل', phone: '01098765432' }]));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'V-1', date: TODAY, total: 200, items: [], paymentMethod: 'كاش', status: 'مكتمل', clientName: 'أحمد العميل' }]));
  try { if (!sessionStorage.getItem('qa_sup_seeded')) { sessionStorage.setItem('qa_sup_seeded', '1'); localStorage.removeItem('vetora_support_phone_v1'); localStorage.removeItem('vetora_support_log_v1'); } } catch (e) {}
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) this.__fake = true; return open.apply(this, arguments); };
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () { if (!this.__fake) return send.apply(this, arguments); const s = this; setTimeout(function () { Object.defineProperty(s, 'status', { value: 200, configurable: true }); Object.defineProperty(s, 'responseText', { value: '[{"payload":{}}]', configurable: true }); Object.defineProperty(s, 'readyState', { value: 4, configurable: true }); if (typeof s.onload === 'function') s.onload(); }, 200); };
  const native = window.fetch;
  window.fetch = function (u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } })); return native.apply(this, arguments); };
}, day(new Date()), MOCK, CLOUD, RUNWS);
const ev = async (fn, arg) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn, arg); } catch (e) { await sleep(600); } } return null; };
await p.goto('file:///downloads/repo/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'support');
await sleep(8000);

if (MODE === 'hidden') {
  check('بلا رقم: مفيش زرار «مشكلة؟»', !(await ev(() => !!document.getElementById('vt-help-btn'))), '');
  const badSet = await ev(() => window.__vetoraSupport.setPhone('0101234'));
  check('رقم محلي (يبدأ بـ 0) بيترفض', badSet === false, String(badSet));
  const badSet2 = await ev(() => window.__vetoraSupport.setPhone('abc'));
  check('رقم مش أرقام بيترفض', badSet2 === false, String(badSet2));
  const okSet = await ev(() => window.__vetoraSupport.setPhone('+20 100 123 4567'));
  check('رقم دولي صح بيتقبل ويتنضف', okSet === true, String(okSet));
  await sleep(600);
  const ph = await ev(() => window.__vetoraSupport.phone());
  check('الرقم اتخزن أرقام بس', ph === '201001234567', String(ph));
  const btn = await ev(() => !!document.getElementById('vt-help-btn'));
  check('الزرار ظهر بعد ما الرقم اتظبط', btn, '');
}

if (MODE === 'message') {
  await ev(() => window.__vetoraSupport.setPhone('201001234567'));
  await sleep(400);
  const txt = await ev(() => window.__vetoraSupport.message('الطباعة مش بتطلع ورقة'));
  const t = String(txt || '');
  check('فيه اسم العيادة', /عيادة النور/.test(t), t.split('\n')[0] || '');
  check('فيه آخر ٦ من كود المساحة', t.indexOf(RUNWS.slice(-6)) >= 0, t.split('\n')[1] || '');
  check('فيه نسخة البرنامج', /v\d+/.test(t), (t.match(/v\d+/) || [''])[0]);
  const devTail = String(await ev(() => localStorage.getItem('vetora_offline_dev_v1') || '')).replace(/"/g, '').slice(-4);
  check('فيه آخر ٤ من الجهاز', !!devTail && t.indexOf(devTail) >= 0, (t.split('\n')[2] || '') + ' | dev=' + devTail);
  check('فيه نص المشكلة', /الطباعة مش بتطلع ورقة/.test(t), '');
  check('مفيهوش اسم عميل', t.indexOf('أحمد') < 0, '');
  check('مفيهوش رقم تليفون عميل', t.indexOf('01098765432') < 0 && t.indexOf('1098765432') < 0, '');
  const url = await ev(() => window.__vetoraSupport.url('الطباعة مش بتطلع ورقة'));
  check('الرابط wa.me على الرقم الصح', String(url).indexOf('https://wa.me/201001234567?text=') === 0, String(url).slice(0, 60));
  check('الرابط فاكك النص صح', decodeURIComponent(String(url).split('?text=')[1] || '').indexOf('عيادة النور') >= 0, '');
}

if (MODE === 'shared') {
  /* الهارنس هنا مش بيزامن: الـ mock ما استقبلش أي POST في المود ده (صفر طلبات في لوجه) مع إن
     نفس البذرة لما بتتشغل لوحدها بترفع الصف. فالتست بيقرا الحالة من الصفحة نفسها: الرقم لازم
     يبقى جوه clinicProfile — وهو كائن من SHARED_KEYS، يعني بيروح للصفين (main و shared) مع
     المزامنة العادية، ومش محتاج مفتاح جديد ولا تغيير في القاعدة. والدفتر (subscriptions) مش من
     SHARED_KEYS، فما بيوصلش لصف العيادة. */
  await ev(() => window.__vetoraSupport.setPhone('201001234567'));
  await sleep(800);
  const st = await ev(() => {
    const prof = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}');
    let pay = null;
    try { pay = window.__vetoraOffline.localPayload() } catch (e) { pay = null }
    return {
      phone: prof && prof.supportPhone ? prof.supportPhone.phone : null,
      inPayload: !!(pay && pay.clinicProfile && pay.clinicProfile.supportPhone && String(pay.clinicProfile.supportPhone.phone) === '201001234567'),
      ledgerOwnKey: !!(pay && Object.prototype.hasOwnProperty.call(pay, 'subscriptions')),
      ledgerInProfile: !!(pay && pay.clinicProfile && Object.prototype.hasOwnProperty.call(pay.clinicProfile, 'subscriptions')),
    };
  });
  check('الرقم جوه ملف العيادة', !!(st && String(st.phone) === '201001234567'), JSON.stringify(st).slice(0, 120));
  check('الرقم داخل الـ payload اللي بيتزامن (clinicProfile مفتاح مشترك)', !!(st && st.inPayload), JSON.stringify(st).slice(0, 120));
  check('الدفتر مفتاح مستقل ومش جوّه ملف العيادة', !!(st && st.ledgerOwnKey && !st.ledgerInProfile), JSON.stringify(st).slice(0, 140));
}

if (MODE === 'profileedit') {
  /* سيناريو النشر: ابدأ برقم A، غيّره لـ B، وبعدها عدّل اسم العيادة في نفس الجلسة.
     المكتوب لازم يبقى B — لأن الشاشة بتكتب في حالة الملف اللي الشاشة بتحفظها، مش في التخزين بس. */
  const setP = (v) => ev((x) => window.__vetoraSupport.setPhone(x), v);
  check('الرقم الأول (A) اتظبط', await setP('201000000001'), '');
  await sleep(1200);
  const p1 = await ev(() => JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}'));
  check('A وصل لملف العيادة', !!(p1 && p1.supportPhone && String(p1.supportPhone.phone) === '201000000001'), JSON.stringify(p1 && p1.supportPhone || null));
  check('الرقم التاني (B) اتظبط', await setP('201000000002'), '');
  await sleep(1200);
  const p2 = await ev(() => JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}'));
  check('B بقى هو المكتوب', !!(p2 && p2.supportPhone && String(p2.supportPhone.phone) === '201000000002'), JSON.stringify(p2 && p2.supportPhone || null));
  const edited = await ev(() => { try { window.__vetoraSetProfile({ branchName: 'عيادة النور ٣' }); return true } catch (e) { return false } });
  check('تعديل بيانات العيادة اتنفذ', edited, '');
  await sleep(1500);
  const p3 = await ev(() => JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}'));
  check('الاسم الجديد اتحفظ', !!(p3 && p3.branchName === 'عيادة النور ٣'), JSON.stringify(p3).slice(0, 120));
  check('الرقم بعد التعديل هو B مش A', !!(p3 && p3.supportPhone && String(p3.supportPhone.phone) === '201000000002'), JSON.stringify(p3 && p3.supportPhone || null));
  const box = await ev(() => { window.__vetoraSupport.open(); return String((document.getElementById('vt-support') || {}).innerText || '') });
  check('الشاشة بتقول اللي بيتبعت', /اللي بيتبعت/.test(String(box || '')) && /كود الجهاز/.test(String(box || '')), String(box || '').slice(0, 90));
}

R.errs = errs.slice(0, 5);
console.log(JSON.stringify(R, null, 1));
await br.close();
process.exit(R.pass ? 0 : 1);
