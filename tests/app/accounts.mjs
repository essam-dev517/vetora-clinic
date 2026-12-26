/* شاشة «الموظفين والحسابات»: تظهر في وضع المالك على شاشة الأطباء والجرومرز بس،
   والموظف مش بيشوفها خالص، والرسم مش بيكلم السيرفر.
   كل فحص هنا بيشتغل على بيانات متزرعة فعلًا (سطر fixture بيقوله). */
import fs from 'fs'; import http from 'http'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const REPO = process.env.REPO || '/downloads/repo', PORT = Number(process.env.PORT || 8840), SHOTS = process.env.SHOTS || '/downloads';
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent((q.url || '/').split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': TY[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-acc'));
  /* الزرع بيتنفذ مع كل تحميل، فبنحترم المرحلة: بعد ما نحول الجهاز لموظف منخليهش يرجّعه مالك */
  if (sessionStorage.getItem('acc-phase') !== 'employee') localStorage.setItem('vetora_role_v1', 'owner');
  /* جلسة دخول: من غيرها التطبيق بيحط شاشة تسجيل الدخول فوق كل حاجة، واللقطة تطلع للوجين مش للشاشة */
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  /* كلمة مرور إدارة موجودة أصلًا: من غيرها التطبيق بيفتح مودال «اعمل كلمة مرور» فوق الشاشة كلها */
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true }, { id: 'st2', name: 'محمد', code: '5678', active: true }, { id: 'st3', name: 'سارة', code: '9012', active: false }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true }, { id: 'st2', name: 'محمد', code: '5678', active: true }, { id: 'st3', name: 'سارة', code: '9012', active: false }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  window.__netCalls = [];
  const of = window.fetch;
  window.fetch = function () { window.__netCalls.push(String(arguments[0])); return of.apply(this, arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'accounts');
await sleep(9000);
const clickT = (re) => p.evaluate((re) => {
  const b = [...document.querySelectorAll('button')].find((x) => new RegExp(re).test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 0);
  if (!b) return false; b.click(); return true;
}, re);

/* ---- ١) وضع المالك: الشاشة ظاهرة ---- */
const owner = await p.evaluate(() => { try { window.__vetoraMode.unlock(); return window.__vetoraMode.isOwner() } catch (e) { return false } });
check('وضع المالك اتفعّل', owner === true, owner);
await sleep(600);
const toStaff = await clickT('^الأطباء والجرومرز');
await sleep(2200);
const panel = await p.evaluate(() => {
  const host = document.getElementById('vt-accounts-mount');
  const box = document.getElementById('vt-accounts');
  const btns = box ? [...box.querySelectorAll('button')].map((b) => ({ t: (b.innerText || '').trim(), dis: b.disabled })) : [];
  return { host: !!host, box: !!box, text: box ? (box.innerText || '').replace(/\n+/g, ' | ') : null, btns, note: (document.getElementById('vt-accounts-note') || {}).textContent || '', net: (window.__netCalls || []).filter((u) => /rest\/v1|auth\/v1/.test(u)).length };
});
check('شاشة الأطباء والجرومرز اتفتحت', toStaff === true, toStaff);
check('لوحة الحسابات ظاهرة في وضع المالك', panel.host && panel.box, { host: panel.host, box: panel.box });
check('الموظفين التلاتة ظاهرين بأسمائهم', /عصام/.test(panel.text || '') && /محمد/.test(panel.text || '') && /سارة/.test(panel.text || ''), panel.text && panel.text.slice(0, 120));
check('الموظف الموقوف مكتوب موقوف', /سارة.*موقوف/.test(panel.text || ''), panel.text && panel.text.slice(0, 160));
check('الأزرار معطّلة والسبب مكتوب', panel.btns.length === 2 && panel.btns.every((b) => b.dis) && /لوحة الإدارة/.test(panel.note), { btns: panel.btns, note: panel.note });
/* عزل: بنشيل اللوحة ونرسمها تاني لوحدها، ونعدّ طلبات الشبكة في اللحظة دي بس —
   التطبيق نفسه بيعمل مزامنة وهو داخل، فمش صح نحسب طلباته على اللوحة */
const isolated = await p.evaluate(() => {
  const host = document.getElementById('vt-accounts-mount'); if (host && host.parentNode) host.parentNode.removeChild(host);
  window.__netCalls = [];
  window.__vetoraAccounts.tick();
  return { mounted: !!document.getElementById('vt-accounts-mount'), net: (window.__netCalls || []).length };
});
check('رسم اللوحة مش بيكلم السيرفر', isolated.mounted === true && isolated.net === 0, isolated);
const overlay = await p.evaluate(() => /ادخل بإيميلك وكلمة المرور/.test(document.body.innerText || ''));
check('مفيش شاشة دخول فوق اللوحة وقت اللقطة', overlay === false, overlay);
/* مفيش عنصر جوه اللوحة طالع بره حدودها (ده اللي كان بيحصل قبل التصليح) */
const fit = await p.evaluate(() => {
  const box = document.getElementById('vt-accounts'); if (!box) return null;
  const p = box.getBoundingClientRect();
  const out = [...box.querySelectorAll('*')].filter((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && (b.right > p.right + 1 || b.left < p.left - 1) });
  return { over: out.length, sample: out.slice(0, 3).map((x) => (x.innerText || '').slice(0, 20)) };
});
check('مفيش عنصر طالع بره كارت اللوحة (١٢٨٠)', fit && fit.over === 0, fit);
const und1280 = await p.evaluate(() => { const m = (document.body.innerText || '').match(/.{0,30}undefined.{0,20}/); return m ? m[0] : null });
check('مفيش «undefined» في نص الشاشة (١٢٨٠)', und1280 === null, und1280);
await p.screenshot({ path: SHOTS + '/accounts-owner.png', fullPage: false });

/* ---- الموبايل: عمود واحد، ومفيش خروج بره الشاشة ---- */
await p.setViewport({ width: 430, height: 950 });
await p.evaluate(() => { const h = document.getElementById('vt-accounts-mount'); if (h && h.parentNode) h.parentNode.removeChild(h); try { window.__vetoraAccounts.tick() } catch (e) {} });
await sleep(1200);
const mob = await p.evaluate(() => {
  const box = document.getElementById('vt-accounts'); if (!box) return null;
  const rows = [...box.querySelectorAll('[data-acc-row]')];
  const widths = rows.map((r) => Math.round(r.getBoundingClientRect().width));
  const p = box.getBoundingClientRect();
  const out = [...box.querySelectorAll('*')].filter((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && (b.right > p.right + 1 || b.left < p.left - 1) });
  return { rows: rows.length, widths, over: out.length, boxW: Math.round(p.width), viewport: window.innerWidth };
});
check('على ٤٣٠ اللوحة في عمود واحد جوه الشاشة', mob && mob.rows === 3 && mob.over === 0 && mob.boxW <= mob.viewport, mob);
const und430 = await p.evaluate(() => { const m = (document.body.innerText || '').match(/.{0,30}undefined.{0,20}/); return m ? m[0] : null });
check('مفيش «undefined» في نص الشاشة (٤٣٠)', und430 === null, und430);
await p.screenshot({ path: SHOTS + '/accounts-owner-430.png', fullPage: false });
await p.setViewport({ width: 1280, height: 1000 });
await sleep(800);
R.shotOwner = SHOTS + '/accounts-owner.png';

/* ---- ٢) مش ظاهرة على شاشة تانية ---- */
await clickT('^الرئيسية والوردية');
await sleep(1800);
const elsewhere = await p.evaluate(() => !!document.getElementById('vt-accounts-mount'));
check('مش ظاهرة على الرئيسية', elsewhere === false, elsewhere);
const undDash = await p.evaluate(() => { const m = (document.body.innerText || '').match(/.{0,30}undefined.{0,20}/); return m ? m[0] : null });
check('الرئيسية مفيهاش «undefined» (وقت فتح الوردية)', undDash === null, undDash);

/* ---- ٣) وضع الموظف: مش ظاهرة خالص ---- */
await p.evaluate(() => {
  try { sessionStorage.setItem('acc-phase', 'employee'); } catch (e) {}
  try { window.__vetoraRole.set('employee'); } catch (e) {}
  try { localStorage.setItem('vetora_role_v1', 'employee'); } catch (e) {}
});
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
const emp = await p.evaluate(() => ({
  role: (function () { try { return window.__vetoraRole.get(); } catch (e) { return null } })(),
  owner: (function () { try { return window.__vetoraMode.isOwner(); } catch (e) { return null } })(),
  mount: !!document.getElementById('vt-accounts-mount'),
  staffBtn: !![...document.querySelectorAll('button')].find((x) => /^الأطباء والجرومرز/.test((x.innerText || '').trim())),
}));
await sleep(1800);
const empAfter = await p.evaluate(() => !!document.getElementById('vt-accounts-mount'));
check('الجهاز بقى في وضع الموظف', emp.role === 'employee' && emp.owner === false, emp);
check('الموظف مش شايف زرار شاشة الأطباء', emp.staffBtn === false, emp.staffBtn);
check('لوحة الحسابات مش موجودة في وضع الموظف', emp.mount === false && empAfter === false, { mount: emp.mount, after: empAfter });
await p.screenshot({ path: SHOTS + '/accounts-employee.png', fullPage: false });
R.shotEmployee = SHOTS + '/accounts-employee.png';
check('no page errors', errs.length === 0, errs.slice(0, 3));

await br.close(); srv.close();
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, detail: c.detail })) }));
process.exit(R.pass ? 0 : 1);
