/* الباركود: كود فريد لكل صنف، شاشة للمالك، وسكانر USB في الكاشير بيفتح الصنف ويضيفه للسلة.
   مفيش كاميرا ومفيش أي قراءة صور — سكانر بيكتب أرقام ويدوس Enter. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-bc'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة النور', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([]));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([]));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([
    { id: 'i1', name: 'درامز كلاب', category: 'دراي فود', quantity: 10, price: 200, sellMode: 'unit', cost: 120 },
    { id: 'i2', name: 'شامبو قطط', category: 'البيت شوب', quantity: 8, price: 100, sellMode: 'unit', cost: 60 },
  ]));
}, todayLocal());
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'barcode');
await sleep(9000);
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} });
await sleep(500);

/* ١) الوحدة: صنف بكود، كود مكرر مرفوض، بحث بالكود */
const unit = await p.evaluate(() => {
  const w = window.__vetoraBarcode;
  if (!w) return null;
  const items = w.items().map((x) => ({ id: x.id, name: x.name }));
  const ok = w.setCode('i1', '6221031456789', {});
  const dup = w.setCode('i2', '6221031456789', w.codes());
  const found = w.byCode('6221031456789');
  return { items, ok, dup, found: found && found.name, codes: w.codes() };
});
check('المخزن فيه الصنفين والكود اتسجل على الأول', unit && unit.items.length === 2 && unit.ok.ok && unit.codes.i1 === '6221031456789', unit && { items: unit.items, ok: unit.ok, codes: unit.codes });
check('كود مكرر مرفوض وبيقول اسم الصنف التاني', unit && unit.dup.ok === false && unit.dup.why === 'duplicate' && unit.dup.other === 'درامز كلاب', unit && unit.dup);
check('البحث بالكود بيرجّع الصنف الصح', unit && unit.found === 'درامز كلاب', unit && unit.found);

/* ٢) شاشة «أكواد الباركود» في وضع المالك */
const goInv = async () => {
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'المخزن والجرد'); if (b) b.click() });
  await sleep(1800);
};
await goInv();
await p.evaluate(() => { try { window.__vetoraBarcode.tick() } catch (e) {} });
await sleep(800);
const screen = await p.evaluate(() => {
  const host = document.getElementById('vt-barcode-mount');
  if (!host) return { host: false };
  const ins = [...host.querySelectorAll('input[data-bc-item]')];
  return { host: true, count: ins.length, ids: ins.map((i) => i.getAttribute('data-bc-item')), values: ins.map((i) => i.value) };
});
check('شاشة «أكواد الباركود» ظاهرة للمالك وفيها خانة لكل صنف', screen.host && screen.count === 2 && screen.ids.join(',') === 'i1,i2', screen);
check('الكود المسجل ظاهر في خانته', screen.host && screen.values[0] === '6221031456789', screen.values);

/* ٣) الكاشير: سكانر بيكتب الكود ويدوس Enter → الصنف يتحدد ويتضاف للسلة */
const goPos = async () => {
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'الكاشير (POS)'); if (b) b.click() });
  await sleep(2000);
};
await goPos();
const hasSearch = await p.evaluate(() => !!window.__vetoraBarcode.searchInput());
const total0 = await p.evaluate(() => { const t = document.body.innerText || ''; const m = t.match(/الإجمالي[^\d٠-٩]{0,12}([٠-٩\d,\.]+)/); return m ? m[1] : null });
const searchBefore = await p.evaluate(() => { const el = window.__vetoraBarcode.searchInput(); return el ? el.value : null });
await p.evaluate(() => { const el = window.__vetoraBarcode.searchInput(); if (el) el.focus() });
await p.keyboard.type('6221031456789', { delay: 4 });
await p.keyboard.press('Enter');
await sleep(2500);
const scan = await p.evaluate(() => {
  const el = window.__vetoraBarcode.searchInput();
  const body = document.body.innerText || '';
  return {
    search: el ? el.value : null,
    occurrences: (body.match(/درامز كلاب/g) || []).length,
    cartLine: /درامز كلاب[\s\S]{0,40}1 قطعة/.test(body),
    note: (document.getElementById('vt-bc-note') || {}).textContent || '',
  };
});
check('الكاشير فيه خانة بحث والسكانر بيكتب فيها', hasSearch === true, { hasSearch, searchBefore });
check('سكان الكود بيفتح الصنف في البحث', scan.search === 'درامز كلاب', scan);
check('والصنف بيتضاف للسلة (سطر في السلة: درامز كلاب ١ قطعة)', scan.cartLine === true && scan.occurrences >= 2, { total0, scan });

/* ٤) كود مش متسجل: رسالة واضحة ومفيش إضافة */
const beforeBad = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length);
await p.evaluate(() => { const el = window.__vetoraBarcode.searchInput(); if (el) { el.focus(); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })) } });
await p.keyboard.type('999999999', { delay: 4 });
await p.keyboard.press('Enter');
await sleep(1200);
const bad = await p.evaluate(() => ({ note: (document.getElementById('vt-bc-note') || {}).textContent || '', sales: JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length }));
check('كود مش متسجل: رسالة «مش متسجل» ومفيش أي إضافة', /مش متسجل/.test(bad.note) && bad.sales === beforeBad, bad);

/* ٥) صنف من غير كود لسه بيتلاقى بالبحث بالاسم */
await p.evaluate(() => { const el = window.__vetoraBarcode.searchInput(); if (el) { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, 'شامبو'); el.dispatchEvent(new Event('input', { bubbles: true })) } });
await sleep(900);
const byName = await p.evaluate(() => (document.body.innerText || '').indexOf('شامبو قطط') >= 0);
check('صنف من غير كود لسه بيتلاقى بالبحث بالاسم', byName === true, byName);

check('no page errors', errs.length === 0, errs.slice(0, 3));
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
