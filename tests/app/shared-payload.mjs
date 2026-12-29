/* الصف المشترك: مفتاح واحد زيادة = الاستعادة كلها ترجع.
 *
 *   vetora_restore (sql/07-restore-atomic.sql) بتقبل للصف المشترك قائمة مفاتيح محددة بس،
 *   وبترمي 22023 قبل أي كتابة لو فيه مفتاح برّه. والقائمة دي مصدرها ملف الـ SQL، فالملف ده
 *   بيقراها منه ويقارنها بالـ payload اللي التطبيق بيبنيه فعلاً — من غير mock ومن غير شبكة،
 *   عشان الحتة دي ما تفضلش من غير تغطية (تست الـ shared القديم كان محتاج مزامنة ما اشتغلتش).
 *
 *   اللي اتقفل: `clinic` (سجل جهاز العيادة) كان بيتحط في الصفين، فخلّى استعادة واحدة توقف
 *   كل حفظ على الجهاز. المفتاح بقى لصف المالك بس.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const REPO = process.env.REPO || '/downloads/repo';
const PORT = Number(process.env.PORT || 8798);
const R = { checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false; };

/* ١) القائمة المسموحة من ملف الدالة نفسه */
const sql = fs.readFileSync(path.join(REPO, 'sql/07-restore-atomic.sql'), 'utf8');
const m = sql.match(/v_shared_keys\s+text\[\]\s*:=\s*array\[([\s\S]*?)\];/);
const ALLOW = m ? (m[1].match(/'([^']+)'/g) || []).map((x) => x.replace(/'/g, '')) : [];
check('قائمة الصف المشترك اتقرت من ملف الـ SQL', ALLOW.length >= 10, ALLOW.join(','));

/* ٢) الصفحة: نقرا اللي التطبيق بيبنيه لكل صف */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent((req.url || '/').split('?')[0]);
  if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 800 } });
const p = await br.newPage();
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-shared'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة النور', ownerName: 'عصام', phone1: '01111111111', supportPhone: { phone: '201014450201', at: new Date().toISOString() } }));
  localStorage.setItem('vetora_clinic_device_v1', JSON.stringify({ deviceId: 'dev-qa-1234', at: new Date().toISOString(), label: 'لابتوب العيادة', by: 'عصام' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'V-1', date: TODAY, total: 200, items: [], paymentMethod: 'كاش', status: 'مكتمل' }]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c1', name: 'عميل', phone: '01000000000' }]));
  localStorage.setItem('vetora_subscriptions_v1', JSON.stringify([{ id: 'sub-1', name: 'باقة', price: 100 }]));
  const native = window.fetch;
  window.fetch = function (u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    return native.apply(this, arguments);
  };
}, new Date().toISOString().slice(0, 10));
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await fixtureCheck(p, R, 'shared-payload');
await new Promise((r) => setTimeout(r, 2500));

/* رقم الدعم بيتحط من الشاشة (نفس مسار v110)، مش بالكتابة في التخزين: الشاشة بتحدّث
   البروفايل اللي في الذاكرة، واللي بيتحفظ بعد كده هو اللي بيتقاس هنا */
/* الشاشة لازم تكون جاهزة قبل ما نضبط الرقم: في الجدول الكامل التحميل بياخد أطول،
   وكان الـ try/catch بياكل الخطأ فالتشيك اللي بعده بيفشل من غير ما يقول ليه.
   بنستنى الـ setter والـ outbound، وبنعيد الضبط لو التحميل كتب فوقه، وبنسجّل السبب. */
const setRes = await p.evaluate(async () => {
  const waitFor = async (fn, ms) => { const until = Date.now() + ms; while (Date.now() < until) { if (fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false };
  const ready = await waitFor(() => typeof window.__vetoraSetProfile === 'function' && window.__vetoraOffline && typeof window.__vetoraOffline.outbound === 'function', 15000);
  const set = () => window.__vetoraSetProfile({ supportPhone: { phone: '201014450201', at: new Date().toISOString() } });
  if (ready) set();
  const readBack = () => {
    try { const sh = window.__vetoraOffline.outbound('shared') || {}; return (sh.clinicProfile && sh.clinicProfile.supportPhone) || null } catch (e) { return null }
  };
  let got = ready ? readBack() : null;
  let retried = false;
  if (ready && (!got || got.phone !== '201014450201')) { retried = true; set(); await new Promise((r) => setTimeout(r, 600)); got = readBack() }
  return { ready, retried, got, hasSetter: typeof window.__vetoraSetProfile === 'function' };
});
check('شاشة رقم الدعم بقت جاهزة قبل الضبط (مفيش سباق صامت)', setRes.ready === true && !!setRes.got, JSON.stringify(setRes));
await new Promise((r) => setTimeout(r, 700));

const built = await p.evaluate(() => {
  const o = window.__vetoraOffline;
  if (!o || !o.outbound) return null;
  const shared = o.outbound('shared') || {};
  const owner = o.outbound('owner') || {};
  return { sharedKeys: Object.keys(shared).sort(), ownerKeys: Object.keys(owner).sort(), shared: shared, owner: owner };
});
check('التطبيق بيبني payload الصف المشترك', !!built, built ? built.sharedKeys.length + ' مفتاح' : 'مفيش outbound');
if (built) {
  const extra = built.sharedKeys.filter((k) => ALLOW.indexOf(k) < 0);
  check('كل مفاتيح الصف المشترك في قائمة vetora_restore', extra.length === 0, extra.length ? 'برّه القائمة: ' + extra.join(',') : 'صفر مفاتيح زيادة');
  check('`clinic` مش في الصف المشترك', built.sharedKeys.indexOf('clinic') < 0, built.sharedKeys.indexOf('clinic') < 0 ? 'غايب' : 'موجود');
  check('`clinic` لسه في صف المالك', built.ownerKeys.indexOf('clinic') >= 0, built.ownerKeys.indexOf('clinic') >= 0 ? 'موجود' : 'غايب');
  check('`subscriptions` مش في الصف المشترك', built.sharedKeys.indexOf('subscriptions') < 0, '');
  check('`clinicProfile` في الصف المشترك (عشان رقم الدعم يوصل للموظف)', built.sharedKeys.indexOf('clinicProfile') >= 0, '');
  const sp = built.shared.clinicProfile && built.shared.clinicProfile.supportPhone;
  check('`supportPhone` جوّه clinicProfile مش مفتاح جديد', !!sp && sp.phone === '201014450201', sp ? JSON.stringify(sp) : 'مفيش');
  check('مفيش مفتاح من صف المالك (expenses/payables/auditLogs/...) في المشترك', built.sharedKeys.filter((k) => ['expenses', 'payables', 'movements', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases', 'backups', 'homeVisits', 'subscriptions'].indexOf(k) >= 0).length === 0, '');
  R.sharedKeys = built.sharedKeys;
}
await br.close();
server.close();
console.log(JSON.stringify(R, null, 1));
process.exit(R.pass ? 0 : 1);
