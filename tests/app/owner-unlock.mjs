/* Owner mode on a device that was set up by the first run.
 *
 *   the first run writes the admin password; after the reload that ends it, the owner must be able
 *   to open owner mode again from «افتح بكلمة المرور» — a field on the page, not a browser prompt,
 *   because a phone that added the app to its home screen never shows a prompt.
 *
 * Synthetic workspace only: the clinic row is answered in the page, nothing leaves the browser.
 */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MODE = process.env.MODE || 'firstrun';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/ou-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 430, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
/* a browser prompt blocks the page until something answers it. Nothing here answers one: the field
   has to be on the page itself, so a prompt is recorded and dismissed and the test carries on. */
const dialogs = [];
p.on('dialog', (d) => { dialogs.push(d.type() + ': ' + d.message()); d.dismiss().catch(() => {}); });
/* a device as a real new one is after sign-in: the clinic it was bound to and a session, no cloud
   settings at all */
await p.evaluateOnNewDocument((MODE) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  if (MODE === 'existing') {
    /* a clinic that was set up long ago: a profile with an owner, a shift already open, a sale
       rung today, the owner signed in on the device. The admin password is written below through
       the app's own helper, because only its hash is kept. */
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة قايمة', ownerName: 'عصام', phone1: '01111111111', phone2: '01222222222' }));
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st-owner', name: 'عصام', at: new Date().toISOString() }));
    localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st-owner', name: 'عصام', code: '4321' }]));
    localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: '2026-12-22', openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
    localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's-old', invoiceNum: 'VET-OLD-0001', date: '2026-12-22', total: 250, items: [{ name: 'شامبو', qty: 1, price: 250 }], paymentMethod: 'كاش', status: 'مكتمل' }]));
  }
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
    }, 250);
  };
  const native = window.fetch;
  window.fetch = function (u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    return native.apply(this, arguments);
  };
}, MODE);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'owner-unlock', { fresh: true, why: 'بيمتحن أول تشغيل على مساحة فاضية' });
await sleep(9000);

const seen = () => p.evaluate(() => ({
  firstRun: !!document.getElementById('vt-firstrun'),
  heading: (document.querySelector('#vt-firstrun h3') || {}).textContent || '',
  ownerBar: !!document.getElementById('vm-owner-bar'),
  pinInput: !!document.getElementById('vm-pin-in'),
  owner: (function () { try { return window.__vetoraMode.isOwner(); } catch (e) { return null; } })(),
}));
const fill = (id, v) => p.evaluate((id, v) => {
  const el = document.getElementById(id); if (!el) return false;
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}, id, v);
const click = (id) => p.evaluate((id) => { const b = document.getElementById(id); if (!b) return false; b.click(); return true; }, id);
const clickText = (t) => p.evaluate((t) => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').trim() === t && x.getBoundingClientRect().width > 0); if (!b) return false; b.click(); return true; }, t);
const cardText = () => p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('المبيعات والتقارير') >= 0 && x.getBoundingClientRect().width > 0); return b ? (b.innerText || '').replace(/\n+/g, ' | ').trim() : null; });

/* ---- how the device got its admin password ---- */
if (MODE === 'firstrun') {
  /* the first run, exactly as a new clinic walks it */
  R.fr = await seen();
  check('the first run is on screen for this device', R.fr.firstRun === true, R.fr);
  await fill('fr-clinic', 'عيادة الاختبار'); await fill('fr-owner', 'عصام'); await fill('fr-pass', '482193');
  await click('fr-go'); await sleep(2500);
  await fill('fr-cash', '900'); await click('fr-go2'); await sleep(2000);
  await fill('fr-item', 'دراي فود قطط'); await fill('fr-price', '150'); await fill('fr-qty', '7');
  await click('fr-go3'); await sleep(2000);
  await click('fr-done'); await sleep(11000);
  R.afterSetup = await seen();
  check('after the setup the app runs with no first-run screen', R.afterSetup.firstRun === false, R.afterSetup);
} else {
  /* an existing clinic: the password was set long ago, so only its record exists */
  R.fr = await seen();
  check('an existing clinic never sees the first run', R.fr.firstRun === false, R.fr);
  await p.evaluate(async () => { const rec = await window.VetoraPin.make('482193'); window.VetoraPin.write(rec); });
  await sleep(600);
  R.afterSetup = await seen();
  check('and its app runs with the shift open', R.afterSetup.firstRun === false, R.afterSetup);
}

/* ---- the owner button, which is what this test is about ---- */
R.cardBefore = await cardText();
R.barBefore = await p.evaluate(() => { const b = document.getElementById('vm-owner-bar'); return b ? b.innerText.replace(/\n+/g, ' | ') : null; });
check('the owner bar offers the password', !!(R.barBefore && R.barBefore.indexOf('افتح بكلمة المرور') >= 0), R.barBefore);
check('owner mode is off after the reload', R.afterSetup.owner === false, R.afterSetup.owner);

R.clicked = await clickText('افتح بكلمة المرور');
await sleep(1500);
R.pin = await seen();
check('pressing it puts a password field on the page', R.pin.pinInput === true, R.pin);
if (R.pin.pinInput) {
  await fill('vm-pin-in', 'غلط');
  await click('vm-pin-go');
  await sleep(1200);
  R.wrong = await p.evaluate(() => ({ err: (document.getElementById('vm-pin-err') || {}).textContent || '', owner: (function () { try { return window.__vetoraMode.isOwner(); } catch (e) { return null; } })(), still: !!document.getElementById('vm-pin-in') }));
  check('a wrong password is refused and the field stays', R.wrong.err.indexOf('غلط') >= 0 && R.wrong.owner === false && R.wrong.still === true, R.wrong);
  await fill('vm-pin-in', '482193');
  await click('vm-pin-go');
  await sleep(1500);
}
R.unlocked = await seen();
check('the right password turns owner mode on', R.unlocked.owner === true, R.unlocked);
check('and the dialog is gone', R.unlocked.pinInput === false, R.unlocked);
R.cardAfter = await cardText();
check('the locked owner bar is gone once owner mode is on', R.unlocked.ownerBar === false, R.unlocked);

/* ---- and the screen it unlocks really opens ---- */
await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('المبيعات والتقارير') >= 0 && x.getBoundingClientRect().width > 0); if (b) b.click(); });
await sleep(2000);
/* قرار المالك (٢٦ ديسمبر): صفحة المبيعات بتسأل كلمة المرور تاني حتى بعد فتح وضع المالك.
   فالتست بيدخلها زي المستخدم بالظبط، وبعدها بيشوف التقرير. */
R.salesAsked = await p.evaluate(() => !!document.querySelector('input[placeholder="••••"]'));
if (R.salesAsked) {
  const box = await p.evaluate(() => { const i = Array.from(document.querySelectorAll('input[placeholder="••••"]')).find((x) => x.getBoundingClientRect().width > 0); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } });
  if (box) { await p.mouse.click(box.x, box.y); await p.keyboard.type('482193', { delay: 40 }) }
  await sleep(400);
  await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').trim() === 'تأكيد ودخول'); if (b) b.click(); });
}
await sleep(3000);
R.salesScreen = await p.evaluate(() => document.body.innerText);
check('صفحة المبيعات بتسأل كلمة المرور تاني (قرار المالك)', R.salesAsked === true, R.salesAsked);
check('the sales and reports screen opens with owner mode on', R.salesScreen.indexOf('الشاشة دي للمالك بس') < 0 && R.salesScreen.indexOf('تقرير الدرج') >= 0, R.salesScreen.slice(-260));
check('and the drawer report is on screen, not a locked placeholder', R.salesScreen.indexOf('سجل الأيام') >= 0, R.salesScreen.slice(-260));
R.afterUnlockButtons = await p.evaluate(() => Array.from(document.querySelectorAll('button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || '').trim().replace(/\n+/g, ' ').slice(0, 34)).slice(0, 24));
R.cardTexts = { before: R.cardBefore, after: R.cardAfter };

R.dialogs = dialogs.slice(0, 3);
check('the password is never asked for in a browser prompt', dialogs.length === 0, R.dialogs);
check('no page errors', errs.length === 0, errs.slice(0, 3));
R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/owner-unlock-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
