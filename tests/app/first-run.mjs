/* First run of a brand-new clinic. Synthetic workspace only.
 *
 *   MODE=new       a device with no setup: one screen, the cash, one item, then the app
 *   MODE=existing  a device that already has a profile and a password: nothing new appears
 */
import fs from 'fs';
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
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  if (MODE === 'second') {
    /* the mock cannot answer the clinic-row read the way Supabase does (the preflight from a
       file:// page is refused), so that one request is answered here with what the cloud holds.
       The transport itself is proven on the real project by the live first-run run. */
    const native = window.fetch;
    window.__shimHits = 0;
    window.__shimSeen = [];
    window.fetch = function (u, o) {
      try { window.__shimSeen.push(String(u).slice(0, 100)); } catch (e) {}
      if (String(u).indexOf('/rest/v1/vetora_state') >= 0 && String(u).indexOf('branch_id=eq.main') >= 0 && (!o || !o.method || o.method === 'GET')) {
        window.__shimHits++;
        return Promise.resolve(new Response(JSON.stringify([{ payload: { clinicProfile: { branchName: 'عيادة قديمة', ownerName: 'صاحب العيادة' }, sales: [] } }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return native.apply(this, arguments);
    };
  }
  if (MODE === 'existing') {
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ brandName: 'Vetora', branchName: 'عيادة قديمة', ownerName: 'صاحب العيادة', phone1: '0100', phone2: '0101' }));
    /* a real pin record shape: the gate only checks that one exists */
    localStorage.setItem('vetora_admin_pin_v6', JSON.stringify({ alg: 'sha256', salt: 'AA==', hash: 'x', iter: 1 }));
  }
}, MOCK, MODE);

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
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
  await fill('fr-pass', '1234');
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
} else if (MODE === 'second') {
  /* a second device at a clinic that already has a setup: nothing local, the profile arrives with
     the first sync, and the first run must stand aside */
  R.first = await seen();
  await sleep(6000);
  R.afterSync = await seen();
  check('a second device at an existing clinic does not get the first run', R.afterSync.firstRun === false, R.afterSync);
  R.shim = await p.evaluate(() => ({ hits: window.__shimHits || 0, seen: (window.__shimSeen || []).slice(0, 4) }));
  R.prof = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null'); } catch (e) { return null; } });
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
