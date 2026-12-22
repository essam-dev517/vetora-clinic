/* A device that has never synced must not push its built-in defaults over the clinic's own copy.
 *
 *   MODE=fresh     empty base, local default profile, cloud profile -> the cloud profile wins
 *   MODE=synced    base matches the local profile, cloud holds an older one -> local wins
 *   MODE=safety    empty base, cloud holds rows -> nothing in the cloud is lost
 *
 * The shipped offline.js carries no test hook: this builds a throwaway copy of the app and injects
 * one line into that copy only.
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MODE = process.env.MODE || 'fresh';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE, checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false; };

/* the built-in default the app boots with when nothing is stored (index.html: the `On` object) */
const DEFAULT_PROFILE = { brandName: 'Vetora', tagline: 'Veterinary Clinic - Grooming - Pet Shop', slogan: 'Where Care Meets Comfort', phone1: '01005319103', phone2: '01286163173', branchName: 'الفرع الرئيسي', ownerName: '', address: '' };
const CLOUD_PROFILE = { brandName: 'Vetora', tagline: 'Veterinary Clinic - Grooming - Pet Shop', slogan: 'Where Care Meets Comfort', phone1: '01111111111', phone2: '01222222222', branchName: 'عيادة النور', ownerName: 'صاحب العيادة', address: 'الجيزة' };

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  userDataDir: '/tmp/mb-' + MODE + '-' + Date.now(), args: ['--no-sandbox'],
  defaultViewport: { width: 1280, height: 900 },
});
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((MOCKURL, profile) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify(profile));
}, MOCK, MODE === 'synced' ? { ...CLOUD_PROFILE, branchName: 'عيادة محلية' } : DEFAULT_PROFILE);

const REPO = new URL('../../', import.meta.url);
const APP_DIR = '/tmp/mb-app-' + Date.now();
fs.cpSync(REPO.pathname, APP_DIR, {
  recursive: true,
  filter: (src) => !src.includes('/.git') && !src.includes('/node_modules') && !src.endsWith('.png'),
});
const HOOK_ANCHOR = '  try {\n    window.__vetoraDevice = {';
const HOOK = "  try {\n    if (typeof location !== 'undefined' && /[?&]selftest=1/.test(location.search)) {\n      window.__vetoraSelftest = { merge: merge, foldShared: foldShared, baseOf: baseOfLocal, hash: hash, meta: function () { return meta } };\n    }\n  } catch (e) {}\n";
const appOffline = fs.readFileSync(APP_DIR + '/offline.js', 'utf8');
if (appOffline.split(HOOK_ANCHOR).length !== 2) throw new Error('hook anchor not unique in offline.js');
fs.writeFileSync(APP_DIR + '/offline.js', appOffline.replace(HOOK_ANCHOR, HOOK + HOOK_ANCHOR));

const url = new URL('file://' + APP_DIR + '/index.html');
url.searchParams.set('selftest', '1');
await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(9000);

R.result = await p.evaluate((MODE, DEF, CLOUD) => {
  const T = window.__vetoraSelftest;
  if (!T) return { missing: true };
  const localProfile = MODE === 'synced' ? Object.assign({}, CLOUD, { branchName: 'عيادة محلية' }) : DEF;
  const local = { clinicProfile: localProfile, shift: { isOpen: false, openedAtMs: 0, history: [] }, sales: [], clients: [] };
  const remote = { clinicProfile: CLOUD, shift: { isOpen: false, openedAtMs: 0, history: [] }, sales: [{ id: 's1', total: 100 }, { id: 's2', total: 50 }], clients: [{ id: 'c1', name: 'عميل' }] };
  /* a device that has synced carries the hash of what the server had */
  const base = MODE === 'synced'
    ? { a: {}, o: { '#clinicProfile': T.hash(CLOUD), '#shift': null }, q: {} }
    : {};
  const res = T.merge(remote, local, base);
  const out = (res && res.payload) || res || {};
  return {
    missing: false,
    profile: out.clinicProfile,
    sales: (out.sales || []).map((x) => x.id),
    clients: (out.clients || []).map((x) => x.id),
  };
}, MODE, DEFAULT_PROFILE, CLOUD_PROFILE);

if (R.result.missing) {
  check('the self-test hook is present', false, R.result);
} else if (MODE === 'fresh') {
  check('the cloud profile wins over the built-in default', R.result.profile && R.result.profile.ownerName === 'صاحب العيادة', R.result.profile);
  check('the default phone numbers did not replace the clinic\'s', R.result.profile && R.result.profile.phone1 === '01111111111', R.result.profile && R.result.profile.phone1);
  check('the cloud branch name survived', R.result.profile && R.result.profile.branchName === 'عيادة النور', R.result.profile && R.result.profile.branchName);
} else if (MODE === 'synced') {
  check('a device that has synced keeps its own profile', R.result.profile && R.result.profile.branchName === 'عيادة محلية', R.result.profile);
} else {
  check('the cloud rows are not lost', (R.result.sales || []).length === 2 && (R.result.clients || []).length === 1, { sales: R.result.sales, clients: R.result.clients });
}
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/merge-base-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
