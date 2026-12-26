/* شاشة الموظفين والحسابات (نسخة العرض): بتقرا الموظفين من البيانات المحلية، ومش بتكلم السيرفر خالص.
   الفحص المهم هنا: مفيش أي طلب شبكة لما الشاشة تترسم، والأزرار معطّلة وسببها مكتوب. */
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 430, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-acc'));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([
    { id: 'st-owner', name: 'عصام', code: '4321', active: true },
    { id: 'st-2', name: 'محمد', code: '1234', active: true },
    { id: 'st-3', name: 'سارة', code: '9876', active: false },
  ]));
  window.__netCalls = [];
  const of = window.fetch;
  window.fetch = function () { window.__netCalls.push(String(arguments[0])); return of.apply(this, arguments) };
});
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'accounts');
await sleep(8000);

const built = await p.evaluate(async () => {
  const mod = document.createElement('script');
  mod.src = 'ui/accounts.js';
  await new Promise((res, rej) => { mod.onload = res; mod.onerror = rej; document.head.appendChild(mod) });
  /* التطبيق بيعيد كتابة مفاتيحه من حالته عند التحميل، فبنحط الموظفين قبل الرسم مباشرة */
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([
    { id: 'st-owner', name: 'عصام', code: '4321', active: true },
    { id: 'st-2', name: 'محمد', code: '1234', active: true },
    { id: 'st-3', name: 'سارة', code: '9876', active: false },
  ]));
  window.__netCalls = [];
  const host = document.createElement('div');
  host.id = 'acc-host';
  document.body.appendChild(host);
  const ok = window.__vetoraAccounts.render(host);
  const rows = window.__vetoraAccounts.people();
  return { ok, rows, net: window.__netCalls.slice(0, 5) };
});
check('الشاشة اترسمت', built.ok === true, built.ok);
check('الموظفين اتقروا من البيانات المحلية', built.rows.length === 3 && built.rows[1].name === 'محمد', built.rows);
check('الرسم مش بيكلم السيرفر', built.net.length === 0, built.net);

const view = await p.evaluate(() => {
  const box = document.getElementById('vt-accounts');
  const btns = [...box.querySelectorAll('button')].map((b) => ({ t: (b.innerText || '').trim(), dis: b.disabled }));
  return { text: (box.innerText || '').replace(/\n+/g, ' | '), btns, note: (document.getElementById('vt-accounts-note') || {}).textContent || '' };
});
check('الأسماء ظاهرة في الشاشة', /عصام/.test(view.text) && /محمد/.test(view.text) && /سارة/.test(view.text), view.text.slice(0, 120));
check('الموظف الموقوف مكتوب موقوف', /سارة.*موقوف/.test(view.text), view.text.slice(0, 160));
check('كل الأزرار معطّلة', view.btns.length === 2 && view.btns.every((b) => b.dis === true), view.btns);
check('السبب مكتوب على الشاشة', /لوحة الإدارة/.test(view.note), view.note);
check('no page errors', errs.length === 0, errs.slice(0, 3));

await br.close();
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok })) }));
process.exit(R.pass ? 0 : 1);
