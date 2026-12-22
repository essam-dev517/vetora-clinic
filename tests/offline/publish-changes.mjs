/* What a device publishes, and what it must not.
 *
 *   MODE=close    a synced device closes its shift -> the close reaches the cloud
 *   MODE=fresh    a device that never synced -> the cloud's open shift and profile are untouched
 *   MODE=profile  a synced device edits the profile and edits it back -> both edits are published
 *
 * Synthetic workspace only; the mock keeps the rows in memory and the runner seeds them.
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MODE = process.env.MODE || 'close';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const row = async (branch) => {
  const r = await fetch(MOCK + '/rest/v1/vetora_state?workspace_id=eq.' + WS + '&branch_id=eq.' + branch);
  const j = await r.json();
  return (j && j[0] && j[0].payload) || {};
};

const OPEN_AT = Date.now() - 3600000;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/pc-' + MODE + '-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1100, height: 800 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
await p.evaluateOnNewDocument((MOCKURL, MODE, openAt) => {
  const t = new Date(openAt);
  const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'QA', at: new Date().toISOString() }));
  if (MODE !== 'fresh') {
    localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: openAt, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
    if (MODE === 'profile') localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ brandName: 'Vetora', branchName: 'عيادة النور', ownerName: 'صاحب العيادة', phone1: '01111111111' }));
  }
}, MOCK, MODE, OPEN_AT);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(12000);
await p.evaluate(() => window.__vetoraOffline.syncNow('pc-base'));
await sleep(4000);
R.afterBase = { main: await row('main'), shared: await row('shared') };

if (MODE === 'close') {
  await p.evaluate(async () => {
    const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    const now = new Date();
    s.isOpen = false;
    s.closedAt = now.toISOString();
    s.history = (s.history || []).concat([{ id: 'pc-close-' + Date.now(), date: s.date, openedAtMs: s.openedAtMs, closedAt: now.toISOString(), actualCash: 500, closedBy: 'count' }]);
    localStorage.setItem('vetora_shift_v5', JSON.stringify(s));
    await window.__vetoraOffline.syncNow('pc-close');
  });
  await sleep(5000);
  const m = await row('main'), sh = await row('shared');
  R.main = m.shift; R.shared = sh.shift;
  check('the close reaches the main row', !!(m.shift && m.shift.isOpen === false), m.shift);
  check('the close reaches the shared row', !!(sh.shift && sh.shift.isOpen === false), sh.shift);
  check('the close record is on the row', !!(m.shift && (m.shift.history || []).some((h) => /^pc-close-/.test(String(h.id)))), m.shift && m.shift.history);
}

if (MODE === 'fresh') {
  await p.evaluate(() => window.__vetoraOffline.syncNow('pc-fresh'));
  await sleep(5000);
  const m = await row('main'), sh = await row('shared');
  R.main = m.shift; R.profile = m.clinicProfile;
  check('the cloud shift is still open at the same opening', !!(m.shift && m.shift.isOpen === true && Number(m.shift.openedAtMs) === Number(R.afterBase.main.shift && R.afterBase.main.shift.openedAtMs)), { before: R.afterBase.main.shift && R.afterBase.main.shift.openedAtMs, after: m.shift && m.shift.openedAtMs });
  check('the cloud profile is untouched', !!(m.clinicProfile && m.clinicProfile.ownerName === (R.afterBase.main.clinicProfile || {}).ownerName), m.clinicProfile);
  check('the shared row is untouched too', !!(sh.shift && sh.shift.isOpen === true), sh.shift);
}

if (MODE === 'profile') {
  const set = (name) => p.evaluate(async (name) => {
    const pr = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}');
    pr.branchName = name;
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify(pr));
    await window.__vetoraOffline.syncNow('pc-profile');
  }, name);
  await set('عيادة معدّلة');
  await sleep(5000);
  R.edited = (await row('main')).clinicProfile;
  check('an edit to the profile is published', !!(R.edited && R.edited.branchName === 'عيادة معدّلة'), R.edited);
  await set('عيادة النور');
  await sleep(5000);
  R.back = (await row('main')).clinicProfile;
  check('editing it back is published too', !!(R.back && R.back.branchName === 'عيادة النور'), R.back);
}

check('no page errors', errs.length === 0, errs.slice(0, 3));
R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/publish-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ mode: MODE, pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok })) }));
await br.close();
