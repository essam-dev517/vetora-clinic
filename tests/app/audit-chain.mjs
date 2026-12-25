/* The audit log's tamper evidence: one chain per device, checked at boot and on the audit screen.
 *
 * Detection, not prevention — the hash is FNV-1a and anyone who can change the code can rebuild the
 * chain. What these checks hold is that an entry edited or removed by hand in storage is named,
 * with its device and its line, instead of passing as history.
 */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/ac-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1200, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phone1: '', phone2: '', phonesCleared: true }));
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) this.__fake = true; return open.apply(this, arguments); };
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () { if (!this.__fake) return send.apply(this, arguments); const s = this; setTimeout(function () { Object.defineProperty(s, 'status', { value: 200, configurable: true }); Object.defineProperty(s, 'responseText', { value: '[{"payload":{}}]', configurable: true }); Object.defineProperty(s, 'readyState', { value: 4, configurable: true }); if (typeof s.onload === 'function') s.onload(); }, 150); };
  const native = window.fetch;
  window.fetch = function (u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response('[{"payload":{}}]', { status: 200, headers: { 'Content-Type': 'application/json' } })); return native.apply(this, arguments); };
});
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'audit-chain');
await sleep(9000);

const ev = (fn, arg) => p.evaluate(fn, arg);
R.api = await ev(() => ({ has: !!window.__vetoraAudit, keys: window.__vetoraAudit ? Object.keys(window.__vetoraAudit) : [] }));
check('the audit api is on the page', R.api.has === true, R.api);

/* three entries from this device */
R.written = await ev(() => {
  const A = window.__vetoraAudit;
  A.append({ idSuffix: 't1', actionType: 'بيعة', target: 'فاتورة 1', details: 'بيع 100', severity: 'info' });
  A.append({ idSuffix: 't2', actionType: 'تعديل صنف', target: 'شامبو', details: 'السعر 100 → 120', severity: 'warning' });
  A.append({ idSuffix: 't3', actionType: 'حذف عميل', target: 'عميل 2', details: 'اتحذف', severity: 'danger' });
  const list = JSON.parse(localStorage.getItem('vetora_audit_log_v5') || '[]');
  return { n: list.length, seqs: list.map((x) => x.seq), dev: list[0] && list[0].deviceId, hashes: list.map((x) => !!x.h), prevs: list.map((x) => x.prev ? 1 : 0), actor: list[0] && list[0].actorId };
});
check('entries carry a device, a sequence and a hash', R.written.n === 3 && R.written.seqs.join(',') === '3,2,1' && !!R.written.dev && R.written.hashes.every(Boolean), R.written);
R.ok0 = await ev(() => window.__vetoraAudit.verify());
check('a fresh chain verifies', R.ok0.ok === true, R.ok0);

/* an entry edited by hand */
R.edited = await ev(() => {
  const k = 'vetora_audit_log_v5';
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  list[1].details = 'السعر 100 → 90';
  localStorage.setItem(k, JSON.stringify(list));
  return window.__vetoraAudit.verify();
});
check('an edited entry is caught, with its device and its line', R.edited.ok === false && R.edited.problems[0].reason === 'edited' && R.edited.problems[0].seq === 2 && !!R.edited.problems[0].deviceId, R.edited);

/* put it back, then remove one from the middle */
R.missing = await ev(() => {
  const k = 'vetora_audit_log_v5';
  const A = window.__vetoraAudit;
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  list[1].details = 'السعر 100 → 120';
  localStorage.setItem(k, JSON.stringify(list));
  const good = A.verify();
  const keep = list.slice();
  const cut = list.filter((x) => x.seq !== 2);
  localStorage.setItem(k, JSON.stringify(cut));
  const bad = A.verify();
  localStorage.setItem(k, JSON.stringify(keep)); /* back to whole for the next case */
  return { good: good.ok, cut: bad };
});
check('the untouched chain verifies again', R.missing.good === true, R.missing.good);
check('a line removed from the middle is caught', R.missing.cut.ok === false && R.missing.cut.problems[0].reason === 'missing', R.missing.cut);

/* the tail: append two, drop the newest, and the tip kept in meta names the missing line */
R.tail = await ev(() => {
  const k = 'vetora_audit_log_v5';
  const A = window.__vetoraAudit;
  A.append({ idSuffix: 'a1', actionType: 'بيعة', target: 'فاتورة A', details: 'x', severity: 'info' });
  A.append({ idSuffix: 'a2', actionType: 'بيعة', target: 'فاتورة B', details: 'y', severity: 'info' });
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  const kept = list.filter((x) => x.id.indexOf('a2') < 0);
  localStorage.setItem(k, JSON.stringify(kept));
  const bad = A.verify();
  localStorage.setItem(k, JSON.stringify(list)); /* whole again */
  return bad;
});
check('an entry removed from the end of a chain is caught', R.tail.ok === false && R.tail.problems[0].reason === 'tail', R.tail);

/* two devices, each with its own chain, merged into one log */
R.two = await ev(() => {
  const k = 'vetora_audit_log_v5';
  const A = window.__vetoraAudit;
  const mine = A.append({ idSuffix: 'm1', actionType: 'بيعة', target: 'A', details: 'a', severity: 'info' });
  /* a line another device wrote: its own chain, its own sequence, built the same way */
  const o = { id: 'aud-other-1', date: '2026-12-22', time: '10:00 ص', ts: Date.now() - 60000, actionType: 'بيعة', target: 'B', details: 'b', severity: 'info', by: 'سارة', actorId: 'st2', deviceId: 'off-other', seq: 1, prev: '' };
  o.h = A.fnv1a(A.canon(o));
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  localStorage.setItem(k, JSON.stringify([o].concat(list)));
  const v = A.verify();
  return { ok: v.ok, problems: v.problems, devices: [list[0] && list[0].deviceId, o.deviceId] };
});
check('two device chains merged both verify', R.two.ok === true && R.two.devices[0] !== R.two.devices[1], R.two);

/* the screen says it out loud, and so does a reload */
/* كلمة المرور بقت ٦ أرقام من v116: make('1234') بترفض، وكانت بترمي فتفشل معاها unlock في نفس الـtry */
await ev(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });
await ev(() => { try { window.__vetoraMode.unlock() } catch (e) {} });
await sleep(800);
R.whole = await ev(() => { window.__vetoraOffline.syncNow && window.__vetoraOffline.syncNow('audit-test'); return window.__vetoraAudit.verify().ok; });
check('the chain is whole before the screen check', R.whole === true, R.whole);
await p.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => (x.innerText || '').indexOf('سجل الرقابة') >= 0 && x.getBoundingClientRect().width > 0); if (b) b.click(); });
await sleep(2500);
R.bannerGood = await ev(() => { const el = document.getElementById('vt-audit-chain'); return el ? el.textContent : null; });
check('the audit screen says the log is consistent', !!(R.bannerGood && R.bannerGood.indexOf('متسق') >= 0), R.bannerGood);
R.broken = await ev(() => {
  const k = 'vetora_audit_log_v5';
  const list = JSON.parse(localStorage.getItem(k) || '[]');
  list[list.length - 1].details = 'متعدّل بإيد';
  localStorage.setItem(k, JSON.stringify(list));
  window.__vetoraOffline.syncNow && window.__vetoraOffline.syncNow('audit-break');
  return window.__vetoraAudit.verify();
});
await sleep(2000);
R.bannerBad = await ev(() => { const el = document.getElementById('vt-audit-chain'); return el ? el.textContent : null; });
check('and says which line on which device when it is not', !!(R.bannerBad && R.bannerBad.indexOf('اتعدّل') >= 0 && R.bannerBad.indexOf('جهاز') >= 0), R.bannerBad);

await p.reload({ waitUntil: 'domcontentloaded' });
await sleep(10000);
R.afterReload = await ev(() => window.__vetoraAudit.verify());
check('the check still catches it after a reload', R.afterReload.ok === false && R.afterReload.problems[0].reason === 'edited', R.afterReload);

check('no page errors', errs.length === 0, errs.slice(0, 3));
R.pageErrors = errs.slice(0, 5);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/audit-chain.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
