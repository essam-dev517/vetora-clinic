/* Live v101 check on the QA clinic. PHASE=a | b | c
 * Uses the real app on the live URL against the real Supabase row of vtr-qa-rls-a.
 * The browser profile is kept between phases so the app's own storage survives a real reload.
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const PHASE = process.env.PHASE || 'a';
const APP = 'https://essam-dev517.github.io/vetora-clinic/';
const PROFILE = '/tmp/v101qa';
const OUT = process.env.OUT_DIR || '/tmp/v101';
const TOKEN = fs.readFileSync('/tmp/qa-token.txt', 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { phase: PHASE, steps: [] };
const note = (k, v) => { R.steps.push({ k, v }); };

fs.mkdirSync(OUT, { recursive: true });

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: PROFILE,
  args: ['--no-sandbox', '--disable-dev-shm-usage'], defaultViewport: { width: 1280, height: 900 },
});
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((TOKEN) => {
  if (!localStorage.getItem('vetora_workspace_code')) {
    localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-rls-a'));
    localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'https://hhklidqfgvkgbnvjojem.supabase.co', key: 'sb_publishable_Pf9_-lxqm2prbA0w11JRiQ_daBQT5iS', enabled: true }));
    localStorage.setItem('vetora_role_v1', 'owner');
    localStorage.setItem('vetora_pin_skip_v1', '1');
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'qa-1', name: 'QA', at: new Date().toISOString() }));
    localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'qa-1', name: 'QA', code: '1234' }]));
  }
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: TOKEN, refresh_token: '', expires_at: Date.now() + 3000000, email: 'qa-rls-a@vetora.test' }));
}, TOKEN);

const safeEval = async (fn, arg) => {
  for (let i = 0; i < 3; i++) {
    try { return await p.evaluate(fn, arg); } catch (e) { await sleep(4000); }
  }
  return { error: 'context lost' };
};
const readMeta = () => safeEval(() => {
  const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}');
  const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
  const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
  return { lastSync: m.lastSync || null, lastError: m.lastError || '', dirty: !!m.dirty, state: m.state || null,
    shift: s ? { isOpen: s.isOpen, openedAtMs: s.openedAtMs, hist: (s.history || []).map((h) => ({ id: h.id, actualCash: h.actualCash, closedBy: h.closedBy })) } : null,
    sales: (sales || []).map((x) => ({ id: x.id, total: x.total, payMethod: x.payMethod, shiftId: x.shiftId })) };
});

await p.goto(APP, { waitUntil: 'domcontentloaded', timeout: 60000 });
await sleep(14000);

if (PHASE === 'a') {
  R.caches = await safeEval(async () => await caches.keys());
  R.afterBoot = await readMeta();

  /* the shift dialog, driven the way React reads inputs */
  R.ui = await p.evaluate(async () => {
    const byText = (t) => Array.from(document.querySelectorAll('button')).filter((b) => (b.innerText || '').trim().indexOf(t) >= 0 && b.getBoundingClientRect().width > 0);
    const open = byText('افتح وردية')[0] || byText('فتح وردية')[0];
    if (!open) return { found: false, buttons: Array.from(document.querySelectorAll('button')).map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 40) };
    open.click();
    await new Promise((r) => setTimeout(r, 1200));
    const setVal = (el, v) => {
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      set.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const inputs = Array.from(document.querySelectorAll('input')).filter((i) => i.getBoundingClientRect().width > 0 && i.type !== 'password');
    const cash = inputs.find((i) => /كاش|نقدي|رصيد/.test(i.placeholder || '')) || inputs[inputs.length - 1];
    if (cash) setVal(cash, '500');
    const name = inputs.find((i) => i !== cash && /اسم|موظف/.test(i.placeholder || ''));
    if (name) setVal(name, 'QA');
    await new Promise((r) => setTimeout(r, 600));
    const confirm = byText('تأكيد فتح الوردية')[0] || byText('تأكيد')[0];
    if (!confirm) return { found: true, confirmed: false, inputs: inputs.map((i) => i.placeholder) };
    if (confirm.disabled) return { found: true, confirmed: false, disabled: true, inputs: inputs.map((i) => i.placeholder) };
    confirm.click();
    await new Promise((r) => setTimeout(r, 1500));
    const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    return { found: true, confirmed: true, isOpen: s && s.isOpen, openedAtMs: s && s.openedAtMs };
  });

  R.afterOpen = await readMeta();
  if (!(R.afterOpen.shift && R.afterOpen.shift.isOpen)) {
    /* the dialog did not take: the shift is opened through the app's own storage + sync */
    R.openedViaStorage = await p.evaluate(async () => {
      const t = new Date();
      const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
      localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: Date.now(), openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] }));
      await window.__vetoraOffline.syncNow('qa-open');
      return true;
    });
    await sleep(4000);
    R.afterOpen = await readMeta();
  }

  /* one small cash sale, then a sync */
  R.sale = await p.evaluate(async () => {
    const t = new Date();
    const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
    sales.push({ id: 'qa-v101-sale-' + Date.now(), date: ymd, total: 150, payMethod: 'cash', shiftId: s && s.openedAtMs ? String(s.openedAtMs) : undefined, items: [], clientName: 'QA' });
    localStorage.setItem('vetora_sales_v5', JSON.stringify(sales));
    await window.__vetoraOffline.syncNow('qa-sale');
    return sales.length;
  });
  await sleep(5000);
  R.afterSale = await readMeta();
  R.pageErrors = errs.slice(0, 5);
}

if (PHASE === 'b') {
  R.before = await readMeta();
  /* close it with no counted cash: the clash/superseded shape the fix is about */
  R.closed = await p.evaluate(async () => {
    const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    const t = new Date();
    const ymd = s && s.date ? s.date : (t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2));
    const h = (s && s.history) || [];
    h.push({ id: 'qa-close-' + Date.now(), date: ymd, openedAtMs: s && s.openedAtMs, actualCash: null, closedBy: 'clash', closedAt: t.toISOString() });
    const next = Object.assign({}, s, { isOpen: false, closedAt: t.toISOString(), history: h });
    localStorage.setItem('vetora_shift_v5', JSON.stringify(next));
    await window.__vetoraOffline.syncNow('qa-close');
    return { isOpen: next.isOpen, hist: h.length };
  });
  await sleep(5000);
  R.afterClose = await readMeta();
  R.pageErrors = errs.slice(0, 5);
}

if (PHASE === 'c') {
  /* round one, after a full reload: the shift must still be closed and the sale still there */
  R.afterReload = await readMeta();
  R.caches = await safeEval(async () => await caches.keys());

  /* round two: open, sell, close - the same cycle again on the same device */
  R.round2 = await safeEval(async () => {
    const t = new Date();
    const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
    const prev = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    const open = { isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs: Date.now(), openingCash: 300, debtCollectionsCash: 0, refundsCash: 0, history: (prev && prev.history) || [] };
    localStorage.setItem('vetora_shift_v5', JSON.stringify(open));
    await window.__vetoraOffline.syncNow('qa-open-2');
    await new Promise((r) => setTimeout(r, 1500));
    const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
    sales.push({ id: 'qa-v101-sale2-' + Date.now(), date: ymd, total: 90, payMethod: 'cash', shiftId: String(open.openedAtMs), items: [], clientName: 'QA' });
    localStorage.setItem('vetora_sales_v5', JSON.stringify(sales));
    await window.__vetoraOffline.syncNow('qa-sale-2');
    await new Promise((r) => setTimeout(r, 1500));
    const cur = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null');
    const h = (cur.history || []).slice();
    h.push({ id: 'qa-close2-' + Date.now(), date: ymd, openedAtMs: cur.openedAtMs, actualCash: null, closedBy: 'clash', closedAt: new Date().toISOString() });
    localStorage.setItem('vetora_shift_v5', JSON.stringify(Object.assign({}, cur, { isOpen: false, closedAt: new Date().toISOString(), history: h })));
    await window.__vetoraOffline.syncNow('qa-close-2');
    return { openedAtMs: open.openedAtMs, sales: sales.length };
  });
  await sleep(5000);
  R.round2After = await readMeta();
  R.pageErrors = errs.slice(0, 5);
}

if (PHASE === 'd') {
  R.at3s = await readMeta();
  await sleep(5000);
  R.at8s = await readMeta();
  await sleep(6000);
  R.afterReload2 = await readMeta();
  R.caches = await safeEval(async () => await caches.keys());
  R.pageErrors = errs.slice(0, 5);
}

fs.writeFileSync(OUT + '/v101-' + PHASE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
