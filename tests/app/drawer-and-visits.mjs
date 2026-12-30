/* App-level regression tests. See tests/app/README.md. Synthetic workspace only.
 *   MODE=drawer  a cash sale raises the drawer by its total, a return takes it back, and every
 *                sale carries the shift it was rung in, so a second shift never counts the first's
 *   MODE=visit   a sale rung from a home visit keeps its link both ways, the stock moves once,
 *                the drawer takes the money as a normal sale, and the visit cannot be cancelled
 */
import fs from 'fs';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const MOCK_ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const MODE = process.env.MODE || 'drawer';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const RESULT = { mode: MODE, checks: [], pass: true };
const check = (name, ok, detail) => { RESULT.checks.push({ name, ok: !!ok, detail }); if (!ok) RESULT.pass = false };

import { seedRows, shift1 } from './seed.mjs';
import { fixtureCheck } from './lib/fixture.mjs';
const now = new Date();
const YMD = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
/* the mock loads its rows once at startup, so the runner seeds the file first
   (node tests/app/seed.mjs <mode>) and starts mock.py after it */
const served = (() => { try { return JSON.parse(fs.readFileSync(MOCK_ROWS, 'utf8'))[WS + '|main'] } catch (e) { return null } })();
const seededVisits = served && served.payload && Array.isArray(served.payload.homeVisits) ? served.payload.homeVisits.length : 0;
if (!served || (MODE === 'visit' && seededVisits === 0)) {
  console.error('the mock is not serving the ' + MODE + ' seed — run: node tests/app/seed.mjs ' + MODE + ' && restart mock.py');
  process.exit(2);
}
const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/apptest-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1450, height: 1200 } });
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', async (d) => { try { await d.accept(d.type() === 'prompt' ? '123456' : undefined) } catch (e) {} });
await p.evaluateOnNewDocument((MOCK) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCK, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
}, MOCK);
const VIS = "(el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 }";
const click = (l) => p.evaluate((x) => { const b = [...document.querySelectorAll('button,a')].find((y) => (y.textContent || '').trim().includes(x)); if (b) { b.click(); return true } return false }, l);
const press = (t) => p.evaluate((txt, visSrc) => { const vis = eval(visSrc); const l = [...document.querySelectorAll('button,a')].filter((b) => vis(b) && (b.textContent || '').trim() === txt); const b = l[l.length - 1]; if (!b) return false; b.click(); return true }, t, VIS);
const typeInto = async (sel, val) => {
  const bx = await p.evaluate((s, visSrc) => { const vis = eval(visSrc); const l = [...document.querySelectorAll(s)].filter(vis); const i = l[l.length - 1]; if (!i) return null; const r = i.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } }, sel, VIS);
  if (!bx) return false;
  await p.mouse.click(bx.x, bx.y); await sleep(140); await p.keyboard.type(val, { delay: 50 }); await sleep(220); return true;
};
const ownerUnlock = async () => {
  if (await p.evaluate(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } })) return;
  await p.evaluate(() => { const c = [...document.querySelectorAll('button,a')].filter((b) => /كلمة المرور|وضع المالك|مالك/.test(b.textContent || '')); const b = c[c.length - 1]; if (b) b.click() });
  await sleep(1300);
  if (await typeInto('input[type=password]', '123456')) { await press('تأكيد ودخول'); await sleep(1400) }
};
const sales = () => p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]'));
const stock = () => p.evaluate(() => (JSON.parse(localStorage.getItem('vetora_inventory_v5') || '[]')[0] || {}).quantity);
const visits = () => p.evaluate(() => JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]'));
const drawer = () => p.evaluate(() => {
  const t = document.body.innerText || '';
  const i = t.indexOf('الدرج فيه كام دلوقتي');
  if (i < 0) return null;
  const chunk = t.slice(i, i + 120);
  const digits = chunk.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/\d[\d,.]*/g);
  return { text: chunk.replace(/\n+/g, ' '), numbers: digits };
});
const openReports = async () => {
  await ownerUnlock();            // the owner session lapses after a few steps
  await click('المبيعات والتقارير'); await sleep(1800);
  if (await typeInto('input[placeholder="••••"]', '123456')) { await press('تأكيد ودخول'); await sleep(2600) }
  await click('الكل'); await sleep(900);
};
try {
  await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, RESULT, 'drawer-and-visits');
  await sleep(13000);
  await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });
  await p.evaluate(() => { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; const ins = [...document.querySelectorAll('input')].filter((i) => i.offsetParent !== null); for (const i of ins) { set.call(i, i.type === 'text' ? 'د. محمد' : '123456'); i.dispatchEvent(new Event('input', { bubbles: true })) } });
  await sleep(300); await click('حفظ وبدء'); await sleep(2000);
  await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(13500);
  await ownerUnlock();
  check('owner mode reached', await p.evaluate(() => window.__vetoraMode.isOwner()));

  if (MODE === 'drawer') {
    await openReports();
    const d0 = await drawer();
    check('the drawer starts at the opening cash only (the older shift is not counted)', !!d0 && d0.numbers && d0.numbers.indexOf('500') >= 0, d0);
    await click('الكاشير'); await sleep(2800);
    const liveShift = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}'));
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /شامبو/.test(x.innerText || '') && !x.disabled); if (b) b.click() });
    await sleep(900); await click('إتمام الفاتورة'); await sleep(4000);
    await press('إغلاق'); await sleep(700);   // the receipt preview covers the nav
    const s1 = await sales();
    const todaySale = s1.find((x) => x.invoiceNum !== 'VET-OLD-0001');
    check('a cash sale is stored', !!todaySale && Number(todaySale.total) === 100, { n: s1.length, total: todaySale && todaySale.total });
    check('the sale carries the shift it was rung in', !!todaySale && String(todaySale.shiftId) === String(liveShift.openedAtMs), { shiftId: todaySale && todaySale.shiftId, shift: liveShift.openedAtMs });
    const oldSale = s1.find((x) => x.invoiceNum === 'VET-OLD-0001');
    check('the older shift keeps its own sale', !!oldSale && oldSale.shiftId !== String(liveShift.openedAtMs), { oldShift: oldSale && oldSale.shiftId });
    check('stock fell by one', (await stock()) === 6, { stock: await stock() });
    RESULT.whereAfterSale = await p.evaluate(() => {
      const navs = [...document.querySelectorAll('button,a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 2 && r.height > 2 }).map((b) => (b.textContent || '').trim().slice(0, 18));
      return { navs: navs.slice(0, 30), head: (document.body.innerText || '').slice(0, 120).replace(/\n+/g, ' | ') };
    });
    await p.screenshot({ path: '/tmp/apptest-after-sale.png' });
    await openReports();
    RESULT.whereReports = await p.evaluate(() => (document.body.innerText || '').slice(0, 140).replace(/\n+/g, ' | '));
    const d1 = await drawer();
    check('the drawer shows the opening cash plus today\'s sale only', !!d1 && d1.numbers && d1.numbers.indexOf('600') >= 0, d1);
    await p.evaluate((visSrc) => { const vis = eval(visSrc); const b = [...document.querySelectorAll('table tbody tr td button')].find((x) => (x.textContent || '').trim() === 'مرتجع'); if (b) b.click() }, VIS);
    await sleep(1600);
    RESULT.pinFields = await p.evaluate((visSrc) => { const vis = eval(visSrc); return [...document.querySelectorAll('input[type=password]')].filter(vis).map((x) => x.placeholder) }, VIS);
    if (await typeInto('input[type=password]', '123456')) { await press('تأكيد ودخول'); await sleep(3000) }
    const s2 = await sales();
    check('the return is recorded on the invoice', (s2.find((x) => x.invoiceNum === (todaySale && todaySale.invoiceNum)) || {}).status === 'مرتجع', { status: (s2.find((x) => x.invoiceNum === (todaySale && todaySale.invoiceNum)) || {}).status });
    check('the return put the stock back', (await stock()) === 7, { stock: await stock() });
    const d2 = await drawer();
    check('the drawer goes back to the opening cash', !!d2 && d2.numbers && d2.numbers.indexOf('500') >= 0, d2);
  }

  if (MODE === 'visit') {
    /* الشاشة القديمة «الزيارات المنزلية» اتشالت: الزيارة المنزلية بقت بتتفتح من العميل
       (تسجيل حالة → زيارة منزلية)، والبيع المرتبط بيها من نفس المكان. */
    await click('العيادة والعملاء'); await sleep(2400);
    await p.evaluate(() => { try { window.__vetoraCaseFlow.mount() } catch (e) {} }); await sleep(500);
/* بانل «تسجيل حالة» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="case-flow-toggle"]'); if (b) b.click() }); await sleep(600);
    const picked = await p.evaluate(() => {
      const h = document.getElementById('vt-case-flow');
      if (!h) return null;
      const sel = h.querySelector('select');
      const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      const row = [...sel.options].find((o) => /منى/.test(o.textContent || '')) || [...sel.options].find((o) => o.value && o.value !== '');
      if (!row) return null;
      set.call(sel, row.value); sel.dispatchEvent(new Event('change', { bubbles: true }));
      return row.value;
    });
    await sleep(700);
    await p.evaluate(() => { const b = document.querySelector('[data-case-kind="home"]'); if (b) b.click() }); await sleep(900);
    const sold = await p.evaluate(() => { const b = document.querySelector('[data-case-sell]'); if (!b) return false; b.click(); return true });
    check('the home visit opens from the client and can be sold to', !!picked && sold, { picked, sold });
    await sleep(3000);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /شامبو/.test(x.innerText || '') && !x.disabled); if (b) b.click() });
    await sleep(900); await click('إتمام الفاتورة'); await sleep(4200);
    await press('إغلاق'); await sleep(700);
    const s1 = await sales();
    const v1 = await visits();
    check('the sale is stored once', s1.length === 1, { n: s1.length });
    check('the sale carries the visit id', s1[0] && s1[0].visitId === 'hv-1', { visitId: s1[0] && s1[0].visitId });
    check('the visit keeps the invoice id', v1[0] && (v1[0].saleIds || []).includes(s1[0].id), { saleIds: v1[0] && v1[0].saleIds });
    check('stock moved exactly once', (await stock()) === 9, { stock: await stock() });
    const mv = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_movements_v1') || '[]').filter((m) => m.type === 'sale').length);
    check('the drawer took one sale movement', mv === 1, { saleMovements: mv });
    await click('العيادة والعملاء'); await sleep(2200);
    await p.evaluate(() => { try { window.__vetoraCaseFlow.mount() } catch (e) {} }); await sleep(400);
/* بانل «تسجيل حالة» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="case-flow-toggle"]'); if (b) b.click() }); await sleep(600);
    await p.evaluate(() => {
      const h = document.getElementById('vt-case-flow');
      if (!h) return;
      const sel = h.querySelector('select');
      const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      const row = [...sel.options].find((o) => o.value && o.value !== '');
      if (row) { set.call(sel, row.value); sel.dispatchEvent(new Event('change', { bubbles: true })) }
    });
    await sleep(600);
    await p.evaluate(() => { const b = document.querySelector('[data-case-kind="home"]'); if (b) b.click() }); await sleep(900);
    await p.evaluate(() => { const b = document.querySelector('[data-case-cancel]'); if (b) b.click() });
    await sleep(1600);
    const v2 = await visits();
    check('a visit with an invoice cannot be cancelled', v2[0].status === 'paid', { status: v2[0].status });
  }

  check('no page errors', errs.length === 0, errs.slice(0, 3));
} catch (e) {
  check('run completed', false, String(e).slice(0, 200));
} finally {
  try { await p.close(); await br.close() } catch (e) {}
  fs.writeFileSync(OUT_DIR + '/app-test-' + MODE + '.json', JSON.stringify(RESULT, null, 1));
  console.log(JSON.stringify(RESULT, null, 1));
  process.exit(RESULT.pass ? 0 : 1);
}
