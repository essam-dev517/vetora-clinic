/* مكان الحيوان: عيادة ولا زيارة منزلية.
 *
 * التسجيل بقى من «العيادة والعملاء» بس: كارت الحيوان فيه خانة «عيادة / زيارة منزلية»،
 * وشاشة «زيارة منزلية جديدة» ما بقاش فيها اسم حيوان نص حر — بتختار من حيوانات العميل.
 * القيم القديمة تفضل «عيادة» لحد ما حد يقلبها بنفسه.
 */
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const TODAY = (() => { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })();

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/pp-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', (d) => { d.dismiss().catch(() => {}); });

await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true, phone1: '', phone2: '' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    { id: 'cl-1', name: 'منى', phone: '01000000001', balanceDue: 0, visits: [], pets: [
      { id: 'pet-1', name: 'لوسي', type: 'قطة', breed: '', age: '2', place: 'home' },
      { id: 'pet-2', name: 'ريكس', type: 'كلب', breed: '', age: '3' } ] },
  ]));
  localStorage.setItem('vetora_home_visits_v1', JSON.stringify([
    { id: 'hv-1', date: TODAY, clientId: 'cl-1', clientName: 'منى', petName: 'ريكس', address: '', doctor: '', kind: 'كشف منزلي', fee: 300, method: 'كاش', note: '', saleIds: [], status: 'paid' },
  ]));
  const native = window.fetch;
  window.fetch = function (u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    return native.apply(this, arguments);
  };
  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) this.__fake = true; return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (!this.__fake) return send.apply(this, arguments);
    const self = this;
    setTimeout(function () {
      Object.defineProperty(self, 'status', { value: 200, configurable: true });
      Object.defineProperty(self, 'responseText', { value: '[{"payload":{}}]', configurable: true });
      Object.defineProperty(self, 'readyState', { value: 4, configurable: true });
      if (typeof self.onload === 'function') self.onload();
    }, 150);
  };
}, TODAY);

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'pet-place');
await sleep(11000);
await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec); } catch (e) {} });
await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} });
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(11000);
await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} });
await sleep(1200);

const nav = (src) => p.evaluate((src) => {
  const r = new RegExp(src);
  const all = [...document.querySelectorAll('button,a,[role=button]')].filter((x) => r.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 2);
  const b = all[all.length - 1]; if (!b) return false; b.click(); return true;
}, src);

const clinicOk = await nav('العيادة والعملاء');
await sleep(2600);
/* دليل الحيوانات بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="animals-guide-toggle"]'); if (b) b.click() }); await sleep(1200);
check('the clinic screen opens', clinicOk, clinicOk);
const cards = await p.evaluate(() => [...document.querySelectorAll('.vetora-animal-card')].map((c) => c.innerText.replace(/\n+/g, ' | ')));
check('both animals are listed', cards.length === 2, cards);
check('the card says the animal lives in home visits', cards.some((t) => /لوسي/.test(t) && /زيارة منزلية/.test(t)), cards);
check('an animal with no place shows as clinic', cards.some((t) => /ريكس/.test(t) && /عيادة/.test(t)), cards);

await p.evaluate(() => { const c = [...document.querySelectorAll('.vetora-animal-card')].find((x) => /لوسي/.test(x.innerText || '')); if (c) c.click(); });
await sleep(1500);
const toggles = await p.evaluate(() => { const host = document.querySelector('[title^="مكان الحيوان"]'); return host ? [...host.querySelectorAll('button')].map((b) => (b.innerText || '').trim()) : []; });
check('the animal file offers the place switch', toggles.length >= 2, toggles);
/* مفتاح المكان جوه ملف الحيوان — مش فلتر «عيادة» اللي فوق */
const flip = (lab) => p.evaluate((lab) => {
  const host = document.querySelector('[title^="مكان الحيوان"]');
  const b = host ? [...host.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === lab) : null;
  if (!b) return false; b.click(); return true;
}, lab);
await flip('عيادة');
await sleep(1200);
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').map((c) => (c.pets || []).map((x) => x.name + ':' + (x.place || 'none'))));
check('flipping to clinic is saved on the animal', JSON.stringify(saved).indexOf('لوسي:clinic') >= 0, saved);

/* ونرجعها زيارة منزلية تاني: التحويل في الاتجاهين، والقايمة لازم تعرض الجديد */
await flip('زيارة منزلية');
await sleep(1200);
const back = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').map((c) => (c.pets || []).map((x) => x.name + ':' + (x.place || 'none'))));
check('flipping back to home visits is saved too', JSON.stringify(back).indexOf('لوسي:home') >= 0, back);

/* الشاشة القديمة «الزيارات المنزلية» اتشالت بقرار من عصام (تسجيل الحالة بقى من العميل).
   الفحوص اللي تحت بتقيس نفس السلوك في المسار الجديد، مش الشاشة الملغية.
   اللي اتشال بقصد: اقتراح «حيوانات عندها زيارات ومسجلة عيادة» وزرار «حوّله لزيارة منزلية» —
   دول كانوا جزء من الشاشة القديمة، والنوع بقى بيتختار لكل حالة. */
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() }); await sleep(2400);
await p.evaluate(() => { try { window.__vetoraCaseFlow.mount() } catch (e) {} }); await sleep(500);
/* بانل «تسجيل حالة» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="case-flow-toggle"]'); if (b) b.click() }); await sleep(600);
const flow = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  if (!h) return null;
  const sel = h.querySelector('select');
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  set.call(sel, 'cl-1'); sel.dispatchEvent(new Event('change', { bubbles: true }));
  return { kinds: [...h.querySelectorAll('[data-case-kind]')].map((b) => b.getAttribute('data-case-kind')) };
});
check('the case flow asks for the type at the client', !!flow && flow.kinds.join(',') === 'clinic,home', flow);
await sleep(700);
await p.evaluate(() => { const b = document.querySelector('[data-case-kind="home"]'); if (b) b.click() }); await sleep(700);
const newForm = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  const btn = h && h.querySelector('[data-case-new="home"]');
  if (btn) btn.click();
  return !!btn;
});
await sleep(700);
const petOpts = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  const sels = [...(h ? h.querySelectorAll('select') : [])];
  const sel = sels.find((s) => [...s.options].some((o) => /لوسي/.test(o.textContent || '')));
  return sel ? [...sel.options].map((o) => o.textContent.trim()) : null;
});
check('the new home-visit form lists the client\'s animals from his file', !!petOpts && petOpts.some((t) => /لوسي/.test(t)) && petOpts.some((t) => /ريكس/.test(t)), petOpts);
check('an animal marked home is still marked in the new list', !!petOpts && petOpts.some((t) => /لوسي/.test(t) && /زيارة منزلية/.test(t)), petOpts);

/* النوع بقى لكل حالة: حيوان مسجّل «عيادة» يقدر ياخد زيارة منزلية من المسار الجديد */
const perCase = await p.evaluate(async () => {
  const h = document.getElementById('vt-case-flow');
  const fee = [...h.querySelectorAll('input')].find((i) => i.type === 'number');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(fee, '250'); fee.dispatchEvent(new Event('input', { bubbles: true }));
  const pets = [...h.querySelectorAll('select')].find((s) => [...s.options].some((o) => /ريكس/.test(o.textContent || '')));
  if (pets) { const ps = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set; const rex = [...pets.options].find((o) => /ريكس/.test(o.textContent || '')); ps.call(pets, rex.value); pets.dispatchEvent(new Event('change', { bubbles: true })) }
  const btn = [...h.querySelectorAll('button')].find((b) => /سجّل الزيارة/.test(b.textContent || ''));
  btn.click();
  await new Promise((r) => setTimeout(r, 900));
  const hv = JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]');
  const row = hv[0] || {};
  const cl = JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]');
  const rex = ((cl.find((c) => c.id === 'cl-1') || {}).pets || []).find((x) => /ريكس/.test(x.name || '')) || {};
  return { fee: row.fee, petName: row.petName, place: row.place, petFlag: rex.place || 'none' };
});
check('a pet marked clinic still gets a home visit (type is per case now)', perCase.fee === 250 && /ريكس/.test(String(perCase.petName)) && perCase.place === 'home' && perCase.petFlag !== 'home', perCase);
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
const fs = await import('node:fs');
fs.writeFileSync('/tmp/pet-place.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, detail: c.detail })) }));
await br.close();
process.exit(R.pass ? 0 : 1);
