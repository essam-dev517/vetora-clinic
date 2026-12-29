/* Reviewer findings (Claude, 29 Dec 2026), each one pinned by a check that fails on the old code:
 *  1) the wipe-lost card read `ev` inside a function that receives `info`, so it threw and the
 *     warning never appeared;
 *  2) the service worker stored every navigation under the index.html key, so opening client.html
 *     once could make the offline app open the customer page instead of the cashier;
 *  3) the restore-conflict card read the pending restore after computing its own flag;
 *  4) the month-lock figures counted a migrated invoice's total but none of its money, because the
 *     migrated row carries paid/paymentMethod and no payments array.
 */
import http from 'http'; import fs from 'fs'; import path from 'path'; import vm from 'node:vm';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const REPO = process.env.REPO || '/downloads/repo', PORT = Number(process.env.PORT || 8921);
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent((q.url || '/').split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

/* ---------- 2) the service worker's navigation cache, in a sandbox ---------- */
try {
  const src = fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8');
  const puts = [];
  let fetchHandler = null;
  const scope = 'https://clinic.test/vetora-clinic/';
  const sandbox = {
    console,
    self: {
      registration: { scope },
      location: { origin: 'https://clinic.test' },
      addEventListener: (name, fn) => { if (name === 'fetch') fetchHandler = fn },
      clients: { claim: () => Promise.resolve() },
    },
    caches: {
      open: async () => ({
        add: async () => {},
        put: async (k, v) => { puts.push(String((k && k.url) || k)) },
        match: async () => null,
        keys: async () => [],
      }),
      keys: async () => [],
      delete: async () => {},
    },
    fetch: async () => new Response('<html>ok</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
    Response, Request, URL, Promise, setTimeout,
    URLSearchParams,
  };
  sandbox.self.caches = sandbox.caches;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  check('sw.js registers a fetch listener', typeof fetchHandler === 'function', typeof fetchHandler);
  const dispatch = (urlStr) => {
    puts.length = 0;
    let responded = null;
    fetchHandler({ request: { url: urlStr, method: 'GET', mode: 'navigate' }, respondWith: (p) => { responded = p } });
    return responded;
  };
  const pApp = dispatch('https://clinic.test/vetora-clinic/index.html');
  if (pApp) await pApp;
  await sleep(60);
  check('sw: opening the app stores it under the index.html key', puts.some((k) => k.endsWith('/vetora-clinic/index.html')), JSON.stringify(puts));
  const pClient = dispatch('https://clinic.test/vetora-clinic/client.html');
  if (pClient) await pClient;
  await sleep(60);
  check('sw: opening client.html does NOT overwrite the app shell', !puts.some((k) => k.endsWith('/vetora-clinic/index.html')), JSON.stringify(puts));
  check('sw: client.html is cached under its own key instead', puts.some((k) => k.endsWith('/client.html')), JSON.stringify(puts));
} catch (e) {
  check('sw: navigation cache test ran', false, String(e && e.message || e).slice(0, 200));
}

/* ---------- the page: 1) wipe-lost card, 3) restore-conflict card, 4) month lock money ---------- */
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-rev'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: '', anonKey: '', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600000, openedBy: 'محمد', openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' }));
  localStorage.setItem('vetora_inventory_v5', JSON.stringify([{ id: 'p1', name: 'دراي فود', category: 'دراي فود', packagingType: 'unit', quantity: 5, sellPrice: 100, buyPrice: 60, unitName: 'كيس', minStock: 1 }]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([]));
  /* an invoice migrated from the old visit shape: paid + paymentMethod, no payments array */
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's-mig', invoiceNum: '1001', date: TODAY, time: '١٢:٠٠ م', total: 300, paid: 300, paymentMethod: 'كاش', remaining: 0, items: [{ name: 'كشف', qty: 1, price: 300 }], status: 'مكتمل' }]));
  localStorage.setItem('vetora_movements_v1', JSON.stringify([]));
  localStorage.setItem('vetora_expenses_v5', JSON.stringify([]));
  /* the current month is already locked with the figures the app computed before the invoice */
  const now = new Date(), m = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2);
  localStorage.setItem('vetora_period_locks_v1', JSON.stringify([{ id: 'lock-' + m, month: m, at: new Date().toISOString(), atMs: Date.now(), by: '', figures: { sales: 0, cash: 0, visa: 0, invoices: 0, refunds: 0, purchases: 0, expenses: 0, waste: 0, net: 0 } }]));
  const native = window.fetch; window.fetch = function (u) {
    if (String(u).indexOf('/rest/v1/vetora_state') >= 0) return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    return native.apply(this, arguments);
  };
}, todayLocal());
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await fixtureCheck(p, R, 'reviewer-fixes');
await sleep(9000);
await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });

/* 1) the wipe-lost card: a wipe that came from another device */
const w1 = await p.evaluate(() => {
  try {
    window.dispatchEvent(new CustomEvent('vetora-wipe-lost', { detail: { total: 3, counts: { sales: [1] }, by: 0 } }));
  } catch (e) { return { err: String(e).slice(0, 120) } }
  const el = document.getElementById('vt-wipe-lost');
  return { shown: !!el, text: el ? (el.innerText || '').replace(/\n+/g, ' | ').slice(0, 220) : '' };
});
check('wipe-lost: the card appears when a wipe from another device removed rows', w1.shown === true, JSON.stringify(w1));
check('wipe-lost: it says the wipe came from another device', /مسح من جهاز تاني شال شغل من الجهاز ده/.test(w1.text || ''), String(w1.text || '').slice(0, 160));

/* 3) the restore-conflict card: an unconfirmed pending restore */
const w3 = await p.evaluate(() => {
  try { localStorage.removeItem('vetora_restore'); } catch (e) {}
  try {
    const off = window.__vetoraOffline || (window.__vetoraOffline = {});
    off.pendingReplace = () => ({ confirmed: false, force: false, why: 'moved' });
  } catch (e) { return { err: String(e).slice(0, 120) } }
  window.dispatchEvent(new CustomEvent('vetora-restore-conflict'));
  const el = document.getElementById('vt-restore-conflict');
  const box = el && el.firstElementChild;
  const title = box && box.firstElementChild ? (box.firstElementChild.textContent || '').trim() : '';
  return { shown: !!el, title, text: el ? (el.innerText || '').replace(/\n+/g, ' | ').slice(0, 220) : '' };
});
check('restore-conflict: the card appears', w3.shown === true, JSON.stringify(w3));
check('restore-conflict: the card TITLE says the restore is pending on this device', /فيه استعادة معلّقة على الجهاز ده/.test(w3.title || ''), JSON.stringify({ title: w3.title }));

/* 4) the month lock: a migrated invoice's money must count in cash */
const unlock = async () => {
  await p.evaluate(() => { const b = document.getElementById('vm-owner'); if (b) b.click() });
  await sleep(600);
  await p.evaluate(() => { const el = document.querySelector('input[type=password]'); if (!el) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, '123456'); el.dispatchEvent(new Event('input', { bubbles: true })) });
  await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => (x.innerText || '').trim() === 'تأكيد ودخول' && x.getBoundingClientRect().width > 0)[0]; if (b) b.click() });
  await sleep(2200);
};
await unlock();
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a')].filter((x) => /المبيعات والتقارير/.test(x.innerText || ''))[0]; if (b) b.click() });
await sleep(2200);
await p.evaluate(() => { const el = document.querySelector('input[placeholder="••••"]'); if (!el) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(el, '123456'); el.dispatchEvent(new Event('input', { bubbles: true })) });
await sleep(300);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => (x.innerText || '').trim() === 'تأكيد ودخول' && x.getBoundingClientRect().width > 0)[0]; if (b) b.click() });
await sleep(2600);
const w4 = await p.evaluate(() => {
  const el = document.getElementById('vt-lock-card');
  return { shown: !!el, text: el ? (el.innerText || '').replace(/\n+/g, ' | ') : '' };
});
check('month lock: the card is on the page', w4.shown === true, String(w4.text || '').slice(0, 200));
check('month lock: the migrated invoice counts 300 in cash (not 0)', /كاش\s*\|\s*٠ ج\.م -> ٣٠٠ ج\.م/.test(String(w4.text || '')), String(w4.text || '').slice(0, 500));
const norm = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]')[0] } catch (e) { return null } });
check('diagnostic: the app gives the migrated row a payments array before the lock card reads it',
  Array.isArray(norm && norm.payments) && norm.payments.length > 0,
  JSON.stringify(norm && { paid: norm.paid, method: norm.paymentMethod, payments: norm.payments }));
check('month lock: the change after the lock shows as a correction', /تعديل بعد القفل/.test(w4.text || ''), String(w4.text || '').slice(0, 400));

check('no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
await br.close(); srv.close();
console.log(JSON.stringify(R, null, 1));
process.exit(R.pass ? 0 : 1);
