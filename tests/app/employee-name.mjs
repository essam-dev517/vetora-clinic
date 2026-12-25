import { fixtureCheck } from './lib/fixture.mjs';
/* The name in «الشغال دلوقتي» on the cashier header.
 *
 *   MODE=normal: enter the code once, then refresh the page six times — the name must still be
 *   there every time. MODE=quota: the browser refuses to store the sign-in (storage full, the one
 *   failure the app used to swallow). The header must still say who is working, and the app must
 *   say out loud that it could not save it, instead of quietly going blank.
 *
 * Synthetic workspace only: the clinic row is answered in the page, nothing leaves the browser.
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MODE = process.env.MODE || 'normal';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const day = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/en-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 430, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', (d) => { d.dismiss().catch(() => {}); });

await p.evaluateOnNewDocument((TODAY) => {
  if (localStorage.getItem('qa_fail_signed') === '1') {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k) === 'vetora_staff_signed_v1') { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
      return real.apply(this, arguments);
    };
  }
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phone1: '01111111111', phone2: '01222222222' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  window.__xhrSeen = [];
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) { this.__fake = true; window.__xhrSeen.push(String(u)); }
    return open.apply(this, arguments);
  };
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    if (!this.__fake) return send.apply(this, arguments);
    const self = this;
    setTimeout(function () {
      Object.defineProperty(self, 'status', { value: 200, configurable: true });
      Object.defineProperty(self, 'responseText', { value: '[{"payload":{}}]', configurable: true });
      Object.defineProperty(self, 'readyState', { value: 4, configurable: true });
      if (typeof self.onload === 'function') self.onload();
    }, 200);
  };
  const native = window.fetch;
  window.fetch = function (u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    return native.apply(this, arguments);
  };
}, day(new Date()));

const URL = 'file:///downloads/repo/index.html';
const ev = async (fn, arg) => {
  for (let i = 0; i < 6; i++) {
    try { return await p.evaluate(fn, arg); } catch (e) { await sleep(600); }
  }
  return null;
};
const chip = async () => ev(() => {
  const t = String(document.body.innerText || '');
  const m = t.match(/الشغال دلوقتي:[^\n]*/);
  if (m) return m[0].trim();
  if (t.indexOf('مفيش حد مسجل') >= 0) return 'مفيش حد مسجل — دخل بالكود';
  return '';
});
const signIn = async (code) => ev((c) => {
  const i = document.getElementById('vm-code');
  if (!i) return false;
  i.value = c;
  i.dispatchEvent(new Event('input', { bubbles: true }));
  const b = document.getElementById('vm-go');
  if (!b) return false;
  b.click();
  return true;
}, code);

await p.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'employee-name');
await sleep(7000);
check('الـ gate بيسأل مين اللي شغال', !!(await ev(() => !!document.getElementById('vm-code'))), '');
if (MODE === 'quota') {
  /* من هنا المتصفح بيرفض يحفظ التوقيع — زي ما مساحة التخزين تكون مليانة */
  await ev(() => localStorage.setItem('qa_fail_signed', '1'));
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(6500);
}
check('الكود اتدخل', await signIn('1234'), '');
await sleep(4500);

if (MODE === 'normal') {
  const first = await chip();
  check('بعد الدخول: الاسم ظاهر', /الشغال دلوقتي:\s*محمد/.test(first || ''), first || '(فاضي)');
  for (let i = 1; i <= 6; i++) {
    await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(4500);
    const c = await chip();
    check('بعد refresh ' + i + ': الاسم لسه ظاهر', /الشغال دلوقتي:\s*محمد/.test(c || ''), c || '(فاضي)');
  }
  const key = await ev(() => localStorage.getItem('vetora_staff_signed_v1'));
  check('مفتاح التوقيع موجود', !!key && key.indexOf('محمد') > 0, String(key || '').slice(0, 80));
} else {
  const c = await chip();
  check('التخزين رفض الحفظ: الاسم لسه ظاهر', /محمد/.test(c || ''), c || '(فاضي)');
  const said = await ev(() => {
    const t = String(document.body.innerText || '');
    const m = t.match(/[^\n]*(سجل الحضور|مساحة المتصفح|مش قادر أحفظ)[^\n]*/);
    return m ? m[0] : '';
  });
  check('التطبيق قال إنه مش قادر يحفظ', !!said, said || '(ماقالش حاجة)');
  const key = await ev(() => localStorage.getItem('vetora_staff_signed_v1'));
  check('التوقيع نفسه ما اتحفظش (زي ما المتصفح رفض)', !key, String(key || '').slice(0, 60));
}

R.errs = errs.slice(0, 5);
console.log(JSON.stringify(R, null, 1));
await br.close();
process.exit(R.pass ? 0 : 1);
