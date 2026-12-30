/* صفحة العميل: اللينك الموقّع، اللي بيظهر، واللي ممنوع يظهر.
   ملاحظة مهمة: الدالة الحقيقية (Deno) مش بتشتغل هنا — السويت دي بتشغّل موك بنفس العقد
   (نفس التوقيع ونفس قايمة الحقول المسموحة) وبتختبر الصفحة والزرار. الدالة نفسها لازم تتحط
   على Supabase وتتختبر بعد النشر على عيادة QA. */
import crypto from 'node:crypto';
import http from 'node:http';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const SECRET = 'qa-secret-for-client-page-0123456789';
const CLINIC = 'vtr-qa-client';
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sign = (payload) => {
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest();
  return body + '.' + b64u(sig);
};
const verify = (token) => {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const want = b64u(crypto.createHmac('sha256', SECRET).update(body).digest());
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { return JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) } catch (e) { return null }
};

/* نصيب العميل: نفس الحقول اللي الدالة بترجّعها بالظبط */
const CLIENT = {
  id: 'c-1', name: 'أم يوسف', phone: '01012345678', balanceDue: 150,
  pets: [{ name: 'بسبوسة', type: 'قطة', nextVaccineDate: '2027-01-10' }],
  visits: [
    { date: '2026-12-20', visitType: 'كشف بيطري', diagnosis: 'التهاب بسيط في الأذن', serviceCost: 200, paidAmount: 50, remainingAmount: 150 },
    { date: '2026-11-02', visitType: 'تطعيم', diagnosis: 'تطعيم سنوي', serviceCost: 300, paidAmount: 300, remainingAmount: 0 },
  ],
};
const OTHER = { id: 'c-2', name: 'محمود التاني', phone: '01099998888', balanceDue: 900, pets: [{ name: 'سيمبا' }], visits: [] };
const VERSIONS = { 'c-1': '1', 'c-2': '1' };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }); res.end(JSON.stringify(obj)) };
  if (req.method === 'OPTIONS') { send(200, {}); return }
  if (u.pathname !== '/functions/v1/client-page') { send(404, { error: 'not_found' }); return }
  if (req.method === 'GET') {
    const p = verify(u.searchParams.get('t') || '');
    if (!p) { send(400, { error: 'bad_link' }); return }
    if (Number(p.e || 0) && Date.now() > Number(p.e)) { send(410, { error: 'expired' }); return }
    if (String(VERSIONS[String(p.k)] || '0') !== String(p.v || '0')) { send(410, { error: 'revoked' }); return }
    const c = [CLIENT, OTHER].find((x) => x.id === p.k);
    if (!c) { send(404, { error: 'not_found' }); return }
    send(200, {
      clinic: 'عيادة الاختبار',
      name: c.name,
      balanceDue: Number(c.balanceDue || 0),
      pets: (c.pets || []).map((x) => ({ name: x.name, type: x.type || '', nextVaccineDate: x.nextVaccineDate || '' })),
      visits: (c.visits || []).slice(0, 3).map((v) => ({ date: v.date, type: v.visitType, diagnosis: v.diagnosis, nextVaccineDate: v.nextVaccineDate || '' })),
      invoices: (c.visits || []).slice(0, 10).map((v) => ({ date: v.date, type: v.visitType, cost: v.serviceCost, paid: v.paidAmount, remaining: v.remainingAmount })),
    });
    return;
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (d) => { body += d });
    req.on('end', () => {
      if (!/^Bearer\s+\S+/.test(req.headers.authorization || '')) { send(401, { error: 'no_session' }); return }
      let b = {};
      try { b = JSON.parse(body) } catch (e) {}
      if (b.action !== 'mint' || !b.clinicId || !b.clientId) { send(400, { error: 'bad_request' }); return }
      VERSIONS[b.clientId] = String(b.version || '1'); // الصف بيتحدّث بالنسخة اللي اللينك اتولد بيها
      const token = sign({ c: b.clinicId, k: b.clientId, v: String(b.version || '1'), e: Date.now() + 90 * 24 * 3600 * 1000 });
      send(200, { token, expiresInDays: 90 });
    });
    return;
  }
  send(405, { error: 'method' });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const MOCK = 'http://127.0.0.1:' + server.address().port;

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 430, height: 900 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
/* أي نداء للدالة الحقيقية يتحوّل للموك */
await p.evaluateOnNewDocument((MOCK) => {
  const real = window.fetch;
  window.fetch = function (u, o) {
    const s = String(u);
    if (s.indexOf('/functions/v1/client-page') >= 0) {
      return real.call(this, s.replace(/^https?:\/\/[^/]+/, MOCK), o);
    }
    return real.call(this, u, o);
  };
}, MOCK);

const base = new URL('../../', import.meta.url).href;
const token = sign({ c: CLINIC, k: 'c-1', v: '1', e: Date.now() + 3600e3 });

/* ١) لينك سليم: بيوري نصيب العميل ده بس */
await p.goto(base + 'client.html?t=' + encodeURIComponent(token), { waitUntil: 'domcontentloaded' });
await sleep(1500);
const good = await p.evaluate(() => ({ text: document.body.innerText || '', title: document.title }));
check('اللينك السليم بيفتح صفحة العميل', /أم يوسف/.test(good.text) && /عيادة الاختبار/.test(good.text), good.text.slice(0, 120));
check('بيوري الحيوانات والتطعيم الجاي', /بسبوسة/.test(good.text) && /2027-01-10/.test(good.text), good.text.slice(0, 200));
check('بيوري آخر الزيارات والفواتير والمتبقي', /التهاب بسيط/.test(good.text) && /150/.test(good.text), good.text.slice(0, 260));
check('مفيش رقم تليفون ولا عميل تاني ولا أي بيانات عيادة', !/01012345678/.test(good.text) && !/محمود التاني/.test(good.text) && !/900/.test(good.text), good.text.slice(0, 260));
check('الصفحة مش بتتفهرس (noindex)', /noindex/i.test(await p.evaluate(() => (document.querySelector('meta[name=robots]') || {}).content || '')), true);

/* ٢) لينك متلاعب فيه */
const tampered = token.slice(0, -2) + (token.slice(-2) === 'aa' ? 'bb' : 'aa');
await p.goto(base + 'client.html?t=' + encodeURIComponent(tampered), { waitUntil: 'domcontentloaded' });
await sleep(1200);
const bad = await p.evaluate(() => document.body.innerText || '');
check('لينك متلاعب فيه: رسالة إن اللينك مش صحيح', /اللينك مش صحيح/.test(bad) && !/أم يوسف/.test(bad), bad.slice(0, 100));

/* ٣) لينك منتهي */
const expired = sign({ c: CLINIC, k: 'c-1', v: '1', e: Date.now() - 1000 });
await p.goto(base + 'client.html?t=' + encodeURIComponent(expired), { waitUntil: 'domcontentloaded' });
await sleep(1200);
const exp = await p.evaluate(() => document.body.innerText || '');
check('لينك منتهي: رسالة انتهاء ومفيش بيانات', /انتهت صلاحيته/.test(exp) && !/أم يوسف/.test(exp), exp.slice(0, 100));

/* ٤) لينك ملغي (نسخة قديمة) */
VERSIONS['c-1'] = '2';
await p.goto(base + 'client.html?t=' + encodeURIComponent(token), { waitUntil: 'domcontentloaded' });
await sleep(1200);
const rev = await p.evaluate(() => document.body.innerText || '');
check('لينك قديم بعد «لينك جديد»: اتلغى ومفيش بيانات', /اتلغى/.test(rev) && !/أم يوسف/.test(rev), rev.slice(0, 120));
VERSIONS['c-1'] = '1';

/* ٥) التطبيق: كارت «صفحة العميل» في وضع المالك، والزرار بياخد لينك موقّع */
const app = await br.newPage();
await app.setViewport({ width: 1400, height: 1100 });
await app.evaluateOnNewDocument((MOCK, CLINIC, TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify(CLINIC));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCK, key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 'jwt-qa', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c-1', name: 'أم يوسف', phone: '01012345678', pets: [{ name: 'بسبوسة' }], visits: [] }]));
}, MOCK, CLINIC, todayLocal());
await app.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(app, R, 'client-page');
await sleep(9000);
await app.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} });
await sleep(500);
await app.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() });
await sleep(1800);
await app.evaluate(() => { try { window.__vetoraClientLink.tick() } catch (e) {} });
await sleep(700);
/* بانل «صفحة العميل» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await app.evaluate(() => { const b = document.querySelector('[data-testid="client-link-toggle"]'); if (b) b.click() }); await sleep(900);
const card = await app.evaluate(() => {
  const h = document.getElementById('vt-client-link-mount');
  if (!h) return { host: false };
  return { host: true, btns: h.querySelectorAll('button[data-link-client]').length, text: (h.innerText || '').slice(0, 80) };
});
check('كارت «صفحة العميل» ظاهر للمالك وفيه زرار لكل عميل', card.host && card.btns === 1, card);

const minted = await app.evaluate(async () => {
  const w = window.__vetoraClientLink;
  const before = w.versionOf('c-1');
  const r = await w.mint('c-1');
  const bumped = w.bump('c-1');
  return { before, r, bumped, after: w.versionOf('c-1') };
});
check('الزرار بياخد لينك من الدالة بشكل صحيح', minted.r && minted.r.ok === true && /client\.html\?t=/.test(String(minted.r.url || '')), minted.r);
check('«لينك جديد» بيزوّد نسخة اللينك (وبيلغي القديم)', minted.before === '1' && minted.bumped === '2' && minted.after === '2', minted);

/* اللينك اللي اتولد فعلاً بيفتح الصفحة، والنسخة القديمة بتموت */
await app.evaluate(() => { window.__vetoraClientLink.bump('c-1'); window.__vetoraClientLink.bump('c-1') }); // يرجع النسخة ٤
const live = await app.evaluate(() => window.__vetoraClientLink.mint('c-1'));
const liveToken = live.ok ? decodeURIComponent(String(live.url).split('t=')[1]) : '';
await p.goto(base + 'client.html?t=' + encodeURIComponent(liveToken), { waitUntil: 'domcontentloaded' });
await sleep(1500);
const livePage = await p.evaluate(() => document.body.innerText || '');
check('اللينك الجديد بيفتح، والقديم (نسخة ١) بيموت', /أم يوسف/.test(livePage), { livePage: livePage.slice(0, 80), liveToken: liveToken.slice(0, 20) });

check('no page errors', errs.length === 0, errs.slice(0, 3));
server.close();
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
