/* الصلاحية: لوحة على الرئيسية بعدد وقيمة، حد ٣٠/٦٠/٩٠، توست مرة في اليوم، وفتح المخزن مفلتر. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const TODAY = todayLocal();
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return todayLocal(d) };

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/ex-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY, m3, d5, d20, d80) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true, phone1: '', phone2: '' }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([
    { id: 'i1', name: 'دراي فود منتهي', category: 'دراي فود', packagingType: 'unit', quantity: 10, buyPrice: 60, sellPrice: 100, unitName: 'كيس', expiryDate: m3 },
    { id: 'i2', name: 'شامبو قريب', category: 'دراي فود', packagingType: 'unit', quantity: 4, buyPrice: 50, sellPrice: 90, unitName: 'قطعة', expiryDate: d5 },
    { id: 'i3', name: 'رمل قريب', category: 'دراي فود', packagingType: 'unit', quantity: 2, buyPrice: 80, sellPrice: 120, unitName: 'كيس', expiryDate: d20 },
    { id: 'i4', name: 'لعبة بعيدة', category: 'دراي فود', packagingType: 'unit', quantity: 3, buyPrice: 30, sellPrice: 60, unitName: 'قطعة', expiryDate: d80 },
  ]));
}, TODAY, plus(-3), plus(5), plus(20), plus(80));

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'expiry');
await sleep(11000);

const panel = () => p.evaluate(() => {
  const host = document.getElementById('vt-expiry-mount');
  const api = window.__vetoraExpiryPanel;
  return { text: host ? (host.innerText || '').replace(/\n+/g, ' | ') : null, calc: api ? api.calc() : null,
    toast: (() => { const t = document.getElementById('vt-expiry-note'); return t ? (t.innerText || '').slice(0, 90) : null })() };
});
const first = await panel();
check('the expiry panel is on the home screen', !!first.text && /الصلاحية/.test(first.text), first.text);
check('one expired item worth 600', !!first.calc && first.calc.exp.n === 1 && first.calc.exp.v === 600, first.calc && first.calc.exp);
check('two items expiring inside 30 days worth 360', !!first.calc && first.calc.soon.n === 2 && first.calc.soon.v === 360, first.calc && first.calc.soon);
check('the panel shows both counts and their money', /١|1/.test(first.text || '') && /٦٠٠|600/.test(first.text || '') && /٣٦٠|360/.test(first.text || ''), first.text);
check('the once-a-day note fires', !!first.toast && /منتهي/.test(first.toast), first.toast);

/* الحد: ٩٠ يوم يضمّ الصنف البعيد */
await p.evaluate(() => {
  const sel = document.querySelector('#vt-expiry-mount select');
  if (!sel) return;
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  set.call(sel, '90'); sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await sleep(1200);
const wide = await panel();
check('changing the threshold to 90 days widens the window', !!wide.calc && wide.calc.th === 90 && wide.calc.soon.n === 3, wide.calc && { th: wide.calc.th, soon: wide.calc.soon });
check('the threshold is saved for next time', (await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('vetora_expiry_days_v1')) } catch (e) { return null } })) === 90, 'vetora_expiry_days_v1');

/* التوست ما بيرجعش تاني في نفس اليوم */
await p.evaluate(() => { const t = document.getElementById('vt-expiry-note'); if (t && t.parentNode) t.parentNode.removeChild(t) });
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(11000);
const again = await panel();
check('the note does not come back the same day', !again.toast, again.toast);

/* الفتح على المخزن مفلتر — شاشة المخزن للمالك، فلازم وضع المالك يتفتح قبل الدوس
   (__vetoraMode في الذاكرة بس، وأي reload بيرجّعه موظف) */
const owner = await p.evaluate(() => {
  try { window.__vetoraMode.unlock() } catch (e) { return false }
  const caps = window.__vetoraCaps;
  return { owner: window.__vetoraMode.isOwner(), screen: caps ? caps.canScreen('inventory') : null };
});
await sleep(1200);
R.ownerMode = owner;
const clicked = await p.evaluate(() => {
  /* البلاطة نفسها (الابن) مش الحاوية اللي فيها البلاطتين */
  const b = document.getElementById('vt-expiry-tile-expired');
  if (!b) return false; b.click(); return true;
});
R.clickedTile = clicked;
/* المخزن شاشة أقسام والأصناف جوّه القسم: اللوحة بتفتح القسم اللي فيه المنتهي وتفلتر جدوله */
await sleep(9000);
const filtered = await p.evaluate(() => {
  const bar = document.getElementById('vt-expiry-filter-bar');
  const rows = [...document.querySelectorAll('table tbody tr')];
  const vis = rows.filter((r) => r.style.display !== 'none').map((r) => (r.innerText || '').slice(0, 20));
  const body = (document.body.innerText || '').replace(/\n+/g, ' | ');
  return { bar: bar ? (bar.innerText || '').replace(/\n+/g, ' ') : null, rows: rows.length, visible: vis.slice(0, 5), hidden: rows.length - vis.length,
    tables: document.querySelectorAll('table').length, owner: window.__vetoraMode.isOwner(), screen: window.__vetoraCaps.canScreen('inventory'), body: body.slice(0, 300) };
});
check('the stock screen opens with a filter bar', !!filtered.bar && /بتشوف المنتهي/.test(filtered.bar) && /قسم دراي فود/.test(filtered.bar), filtered.bar);
check('only the expired item stays visible', filtered.hidden > 0 && filtered.visible.every((t) => !/لعبة بعيدة|شامبو قريب/.test(t)), filtered);
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
const fs = await import('node:fs');
fs.writeFileSync('/tmp/expiry.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, detail: c.detail })) }));
await br.close();
process.exit(R.pass ? 0 : 1);
