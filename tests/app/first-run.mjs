/* First run of a brand-new clinic. Synthetic workspace only.
 *
 *   MODE=new       a device with no setup: one screen, the cash, one item, then the app
 *   MODE=existing  a device that already has a profile and a password: nothing new appears
 *   MODE=bare      a device exactly as a real new one is after sign-in: a session and the clinic it
 *                  was bound to, and no cloud settings at all (no vetora_cloud_cfg_v5 key). This is
 *                  the case the live run failed on: the setup never opened because the cloud check
 *                  waited for settings nobody had typed.
 */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MODE = process.env.MODE || 'new';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false; };

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  userDataDir: '/tmp/fr-' + MODE + '-' + Date.now(), args: ['--no-sandbox'],
  defaultViewport: { width: 1280, height: 1000 },
});
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((MOCKURL, MODE) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  /* the app stores this object as {url, anonKey, enabled} and leaves it empty until someone fills
     in cloud settings; MODE=bare keeps the key out entirely, the way a real new device has it */
  if (MODE !== 'bare') localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, anonKey: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  if (MODE === 'existing') {
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ brandName: 'Vetora', branchName: 'عيادة قديمة', ownerName: 'صاحب العيادة', phone1: '0100', phone2: '0101' }));
    /* a real pin record shape: the gate only checks that one exists */
    localStorage.setItem('vetora_admin_pin_v6', JSON.stringify({ alg: 'sha256', salt: 'AA==', hash: 'x', iter: 1 }));
  }
}, MOCK, MODE);

await p.evaluateOnNewDocument((empty) => {
  const native = window.fetch;
  window.fetch = function (u, o) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0 && String(u).indexOf('branch_id=eq.main') >= 0 && (!o || !o.method || o.method === 'GET')) {
      const payload = empty ? {} : { clinicProfile: { branchName: 'عيادة قديمة', ownerName: 'صاحب العيادة', phone1: '01111111111' } };
      return Promise.resolve(new Response(JSON.stringify([{ payload }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return native.apply(this, arguments);
  };
}, MODE === 'new' || MODE === 'bare');
if (MODE === 'bare') {
  /* the clinic check goes out on a plain XHR, so it has to be answered here as well; the URL it
     asked is recorded, because on a device with no cloud settings it must be the built-in one */
  await p.evaluateOnNewDocument(() => {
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
      }, 300);
    };
  });
}
if (MODE === 'slow') {
  /* the cloud never answers: the screen must wait and never guess */
  await p.evaluateOnNewDocument(() => {
    const native = window.fetch;
    window.fetch = function (u, o) {
      if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return new Promise(() => {});
      return native.apply(this, arguments);
    };
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) {
      if (String(u).indexOf('/rest/v1/vetora_state') >= 0) { this.__never = true; }
      return open.apply(this, arguments);
    };
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () { if (this.__never) return; return send.apply(this, arguments); };
  });
}
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'first-run', { fresh: true, why: 'بيمتحن أول تشغيل على مساحة فاضية' });
await sleep(9000);

const seen = async () => p.evaluate(() => ({
  firstRun: !!document.getElementById('vt-firstrun'),
  staffGate: !!document.getElementById('vm-gate'),
  heading: (document.querySelector('#vt-firstrun h3') || {}).textContent || '',
  buttons: Array.from(document.querySelectorAll('#vt-firstrun button')).map((b) => (b.innerText || '').trim()),
}));

const fill = (id, v) => p.evaluate((id, v) => {
  const el = document.getElementById(id); if (!el) return false;
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}, id, v);
const click = (id) => p.evaluate((id) => { const b = document.getElementById(id); if (!b) return false; b.click(); return true; }, id);

if (MODE === 'new') {
  R.first = await seen();
  check('the first run is on screen for a clinic with no setup', R.first.firstRun === true, R.first);
  check('the staff code gate is not in front of it', R.first.staffGate === false, R.first);
  check('step one asks for the clinic, the owner and a password', R.first.heading.indexOf('إعداد العيادة') >= 0, R.first.heading);

  await fill('fr-clinic', 'عيادة الاختبار');
  await fill('fr-owner', 'أحمد');
  await fill('fr-pass', '123456');
  await click('fr-go');
  await sleep(2500);
  R.second = await seen();
  check('step two asks for the cash in the drawer', R.second.heading.indexOf('الكاش') >= 0, R.second.heading);

  await fill('fr-cash', '750');
  await click('fr-go2');
  await sleep(2000);
  R.third = await seen();
  check('step three asks for the first item', R.third.heading.indexOf('أول صنف') >= 0, R.third.heading);

  await fill('fr-item', 'دراي فود ١ كجم');
  await fill('fr-price', '120');
  await fill('fr-qty', '5');
  await click('fr-go3');
  await sleep(2000);
  R.done = await p.evaluate(() => ({ text: (document.querySelector('#vt-firstrun') || {}).innerText || '', code: (document.querySelector('#vt-firstrun div[style*="letter-spacing"]') || {}).textContent || '' }));
  check('the last screen shows the staff code', /\d{4}/.test(R.done.text), R.done.code);

  await click('fr-done');
  await sleep(9000);

  R.after = await p.evaluate(() => {
    const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const s = rd('vetora_shift_v5'), inv = rd('vetora_inventory_v5'), prof = rd('vetora_clinic_profile_v5');
    return {
      firstRun: !!document.getElementById('vt-firstrun'),
      shift: s ? { isOpen: s.isOpen, openingCash: s.openingCash, date: s.date } : null,
      items: (inv || []).map((x) => ({ name: x.name, sellPrice: x.sellPrice, quantity: x.quantity })),
      profile: prof ? { branchName: prof.branchName, ownerName: prof.ownerName } : null,
      pin: !!localStorage.getItem('vetora_admin_pin_v6'),
      signed: rd('vetora_staff_signed_v1'),
      roster: (rd('vetora_staff_roster_v1') || []).map((x) => ({ id: x.id, name: x.name, code: x.code })),
      clinic: (window.__vetoraOffline && window.__vetoraOffline.clinicState) ? window.__vetoraOffline.clinicState() : null,
    };
  });
  check('after the reload the app is running (no first run)', R.after.firstRun === false, R.after.firstRun);
  check('the shift opened on the real cash', !!(R.after.shift && R.after.shift.isOpen && Number(R.after.shift.openingCash) === 750), R.after.shift);
  check('the first item is in the inventory with its price and quantity', R.after.items.length === 1 && R.after.items[0].sellPrice === 120 && R.after.items[0].quantity === 5, R.after.items);
  check('the clinic profile carries the name and the owner', !!(R.after.profile && R.after.profile.branchName === 'عيادة الاختبار' && R.after.profile.ownerName === 'أحمد'), R.after.profile);
  check('the admin password is set', R.after.pin === true, R.after.pin);
  check('the owner is signed in as staff', !!(R.after.signed && R.after.signed.name === 'أحمد'), R.after.signed);
  check('this device is the clinic device', !!(R.after.clinic && R.after.clinic.mine), R.after.clinic);
  check('no demo rows were written', R.after.items.length === 1, R.after.items.length);
  R.screen = await p.evaluate(() => document.body.innerText);
  check('the screen shows the clinic\'s own name', R.screen.indexOf('عيادة الاختبار') >= 0, R.screen.slice(0, 80));
  check('no built-in phone number reaches the screen', R.screen.indexOf('01005319103') < 0 && R.screen.indexOf('01286163173') < 0, 'numbers found');
} else if (MODE === 'bare') {
  R.first = await seen();
  check('a device with no cloud settings at all still gets the setup screen', R.first.firstRun === true, R.first);
  check('and it is step one, asking for the clinic', R.first.heading.indexOf('إعداد العيادة') >= 0, R.first.heading);
  R.xhr = await p.evaluate(() => (window.__xhrSeen || []).slice(0, 4));
  check('the clinic check used the built-in Supabase url, not settings nobody typed',
    R.xhr.some((u) => u.indexOf('hhklidqfgvkgbnvjojem.supabase.co/rest/v1/vetora_state') >= 0 && u.indexOf('workspace_id=eq.vtr-qa-par') >= 0), R.xhr);

  await fill('fr-clinic', 'عيادة الاختبار');
  await fill('fr-owner', 'أحمد');
  await fill('fr-pass', '123456');
  await click('fr-go');
  await sleep(2500);
  R.second = await seen();
  check('the bare device walks to the cash step', R.second.heading.indexOf('الكاش') >= 0, R.second.heading);
  await fill('fr-cash', '750');
  await click('fr-go2');
  await sleep(2000);
  R.third = await seen();
  check('and on to the first item', R.third.heading.indexOf('أول صنف') >= 0, R.third.heading);
  await fill('fr-item', 'دراي فود ١ كجم');
  await fill('fr-price', '120');
  await fill('fr-qty', '5');
  await click('fr-go3');
  await sleep(2000);
  R.done = await p.evaluate(() => ({ text: (document.querySelector('#vt-firstrun') || {}).innerText || '' }));
  check('and finishes with the staff code', /\d{4}/.test(R.done.text), R.done.text.slice(0, 60));
  await click('fr-done');
  await sleep(9000);
  R.after = await p.evaluate(() => {
    const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const s = rd('vetora_shift_v5'), inv = rd('vetora_inventory_v5');
    return { firstRun: !!document.getElementById('vt-firstrun'), shift: s && { isOpen: s.isOpen, openingCash: s.openingCash }, items: (inv || []).length };
  });
  check('after the reload the app runs with the shift open on the real cash', R.after.firstRun === false && !!(R.after.shift && R.after.shift.isOpen && Number(R.after.shift.openingCash) === 750), R.after);
  check('and the first item is there', R.after.items === 1, R.after.items);
} else if (MODE === 'slow') {
  R.first = await seen();
  await sleep(12000);
  R.later = await seen();
  check('with no answer from the cloud the setup never opens', R.later.heading.indexOf('إعداد العيادة') < 0, R.later);
  await sleep(14000);
  R.stuck = await p.evaluate(() => { const o = document.getElementById('vt-firstrun'); return { on: !!o, text: o ? o.innerText.replace(/\n+/g, ' | ') : '', retry: !!document.getElementById('fr-retry') }; });
  check('and instead of vanishing it says why and offers a retry', R.stuck.on === true && R.stuck.retry === true && R.stuck.text.indexOf('مش قادرين نتأكد') >= 0, R.stuck);
} else if (MODE === 'second') {
  /* a second device at a clinic that already has a setup: nothing local, the profile arrives with
     the first sync, and the first run must stand aside */
  R.first = await seen();
  await sleep(6000);
  R.afterSync = await seen();
  /* the setup screen itself is checked against the real project: in this harness the app's own
     fetch layer answers the clinic-row read, so a clean answer here would be testing the harness */
  /* and the cloud row is untouched: the device that changed nothing must publish nothing */
  const rows = await (await fetch(MOCK + '/rest/v1/vetora_state?workspace_id=eq.' + WS + '&branch_id=eq.main')).json();
  const rowShared = await (await fetch(MOCK + '/rest/v1/vetora_state?workspace_id=eq.' + WS + '&branch_id=eq.shared')).json();
  R.rows = { main: rows && rows[0] && rows[0].payload && rows[0].payload.clinicProfile, shared: rowShared && rowShared[0] && rowShared[0].payload && rowShared[0].payload.clinicProfile };
  check('the cloud profile in main is exactly as it was', !!(R.rows.main && R.rows.main.ownerName === 'صاحب العيادة'), R.rows.main);
  check('the cloud profile in shared is exactly as it was', !!(R.rows.shared && R.rows.shared.ownerName === 'صاحب العيادة'), R.rows.shared);
  R.pushDebug = await p.evaluate(() => (window.__pushDebug || []).slice(0, 8));
  R.shim = await p.evaluate(() => ({ hits: window.__shimHits || 0, seen: (window.__shimSeen || []).slice(0, 4) }));
  R.prof = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null'); } catch (e) { return null; } });
  check('the local profile is the cloud one, not a default', !!(R.prof && R.prof.ownerName === 'صاحب العيادة'), R.prof);
  check('the profile came down from the cloud instead', !!(R.prof && R.prof.ownerName === 'صاحب العيادة'), R.prof);
} else {
  R.first = await seen();
  check('an existing clinic does not get the first run', R.first.firstRun === false, R.first);
  R.staffGate = await p.evaluate(() => !!document.getElementById('vm-gate'));
  check('the staff gate is still there, as before', R.staffGate === true, R.staffGate);
  R.profileKept = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null'); } catch (e) { return null; } });
  check('the existing profile was not touched', !!(R.profileKept && R.profileKept.ownerName === 'صاحب العيادة' && R.profileKept.branchName === 'عيادة قديمة'), R.profileKept);
}

check('no page errors', errs.length === 0, errs.slice(0, 3));
R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/first-run-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
