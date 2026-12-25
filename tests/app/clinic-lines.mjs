/* The clinic's own lines on screen and on the printed invoice. Synthetic only.
 *
 *   MODE=lines  the function that feeds both the header and the invoice
 *
 * A clinic the first run set up has its phones cleared: nothing may show instead of another
 * clinic's numbers. A clinic that never cleared them keeps exactly what it has, and a profile with
 * no numbers at all keeps the built-in ones, which is how the existing clinic opens today.
 */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/cl-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1000, height: 800 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((MOCKURL) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
}, MOCK);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'clinic-lines', { pure: true, why: 'بتقيس دالة نقيّة (__vetoraClinicLines) + نص الملفات، مش شاشة على بيانات' });
await sleep(8000);

R.lines = await p.evaluate(() => {
  const f = window.__vetoraClinicLines;
  if (typeof f !== 'function') return { missing: true };
  return {
    fresh: f({ phonesCleared: true, branchName: 'عيادة الاختبار', ownerName: 'أحمد', phone1: '', phone2: '' }),
    existing: f({ branchName: 'عيادة النور', ownerName: 'صاحب', phone1: '01111111111', phone2: '01222222222' }),
    noNumbers: f({ branchName: 'الفرع الرئيسي', ownerName: '' }),
  };
});

if (R.lines.missing) {
  check('the clinic-lines function is on the page', false, R.lines);
} else {
  check('a first-run clinic shows its own name', R.lines.fresh.name === 'عيادة الاختبار', R.lines.fresh);
  check('a first-run clinic shows no phone number', R.lines.fresh.phone1 === '' && R.lines.fresh.phone2 === '', R.lines.fresh);
  check('an existing clinic keeps its own numbers', R.lines.existing.phone1 === '01111111111' && R.lines.existing.phone2 === '01222222222', R.lines.existing);
  check('a profile with no numbers keeps the built-in ones (the existing clinic today)', R.lines.noNumbers.phone1 === '01005319103' && R.lines.noNumbers.phone2 === '01286163173', R.lines.noNumbers);
}

/* the export must not carry the clinic's contact details at all: if someone wires them in later,
   this fails and the decision gets looked at again */
const exportsSrc = ['src/report-export/index.js', 'src/audit-export/index.js'].map((f) => { try { return fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'); } catch (e) { return ''; } }).join('\n');
check('the export never reads the clinic profile or its numbers', !/clinicProfile|phone1|phone2|branchName/.test(exportsSrc), exportsSrc.match(/clinicProfile|phone1|phone2|branchName/g));
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/clinic-lines.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok })) }));
await br.close();
