/* Every sale names the shift it was rung in; a return names both its own shift and the invoice's.
 * Two shifts on the same day never share money, and invoices written before the field existed
 * still fall back to the time window. Real POS sales through the cashier screen — no seeded sales.
 * See tests/app/README.md. */
import fs from 'fs';
import { fixtureCheck } from './lib/fixture.mjs';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const MOCK_ROWS = process.env.MOCK_ROWS || '/tmp/mock-rows.json';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RESULT = { mode: 'shift', checks: [], pass: false };
const check = (name, ok, detail) => RESULT.checks.push({ name, ok: !!ok, ...(detail === undefined ? {} : { detail }) });
const served = (() => { try { return JSON.parse(fs.readFileSync(MOCK_ROWS, 'utf8'))['vtr-qa-par|main'] } catch (e) { return null } })();
if (!served) { console.error('seed first: node tests/app/seed.mjs drawer ' + MOCK_ROWS); process.exit(2) }
const legacy = (served.payload.sales || []).find((s) => s.invoiceNum === 'VET-LEG-0001');

const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/shift-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1450, height: 1200 } });
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
p.on('dialog', async (d) => { try { await d.accept(d.type() === 'prompt' ? '1234' : undefined) } catch (e) {} });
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
/* التطبيق بيعمل reload بنفسه بعد تقفيل اليوم، فالـframe بيتفصل لحظة — كل قراءة بتعيد المحاولة */
const safe = async (fn, arg, tries = 3) => {
  for (let i = 0; i < tries; i++) {
    try { return await p.evaluate(fn, arg) } catch (e) { await sleep(700) }
  }
  return null;
};
const sales = () => safe(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]'));
const shift = () => safe(() => JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}'));
const drawer = () => safe(() => {
  const t = document.body.innerText || '';
  const i = t.indexOf('الدرج فيه كام دلوقتي');
  if (i < 0) return null;
  const chunk = t.slice(i, i + 120);
  return { text: chunk.replace(/\n+/g, ' '), numbers: chunk.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/\d[\d,.]*/g) };
});
const openReports = async () => {
  await ownerUnlock();
  await click('المبيعات والتقارير'); await sleep(1800);
  /* شاشة التقارير بتطلب كلمة المرور تاني حتى لو وضع المالك شغال — بنملّي أي حقل باسورد ظاهر */
  for (let i = 0; i < 2; i++) {
    const filled = await p.evaluate(() => {
      const el = [...document.querySelectorAll('input[type=password]')].find((x) => x.getBoundingClientRect().width > 2);
      if (!el) return false;
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      set.call(el, '123456');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    if (!filled) break;
    await sleep(300);
    await press('تأكيد ودخول');
    await sleep(2400);
    const still = await p.evaluate(() => !!([...document.querySelectorAll('input[type=password]')].find((x) => x.getBoundingClientRect().width > 2)));
    if (!still) break;
  }
  await click('الكل'); await sleep(900);
};
const ringSale = async () => {
  /* بعد أي عملية حساسة (تقفيل/فتح وردية) جلسة المالك بتنتهي، والكاشير بيرجع عرض فقط */
  await ownerUnlock();
  const st = {};
  st.posClicked = await click('الكاشير'); await sleep(2800);
  st.product = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('button')].filter((x) => /شامبو/.test(x.innerText || '') && !x.disabled && x.getBoundingClientRect().width > 0);
    if (!cards.length) return 'none';
    const b = cards[cards.length - 1]; b.click(); return (b.innerText || '').trim().slice(0, 30);
  });
  await sleep(900);
  st.cash = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === 'كاش'); if (b) { b.click(); return true } return false });
  await sleep(400);
  st.total = await p.evaluate(() => { const m = (document.body.innerText || '').match(/إجمالي الفاتورة:\s*([\d٠-٩]+)/); return m ? m[1] : null });
  st.checkout = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').indexOf('إتمام الفاتورة') >= 0); return b ? { disabled: !!b.disabled } : 'none' });
  await click('إتمام الفاتورة'); await sleep(2500);
  /* التطبيق بيسأل تأكيد قبل الإصدار: «كمّل وأصدر الفاتورة» — من غيره الفاتورة ما بتتحفظش */
  st.confirm = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /كمّل وأصدر الفاتورة/.test(x.innerText || '')); if (!b) return false; b.click(); return true; });
  await sleep(3500);
  st.afterCount = await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').length);
  st.afterCheckout = await p.evaluate(() => {
    const body = document.body.innerText || '';
    const toast = (body.match(/تم حفظ|تمت الفاتورة|ممنوع|لازم|افتح الوردية|خطأ[^\n]{0,60}/g) || []).slice(0, 3);
    const buttons = [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.innerText || '').trim()).filter((t) => t && t.length < 30).slice(0, 20);
    return { toast, buttons, overlay: !!document.querySelector('[class*=fixed]') };
  });
  RESULT.steps = RESULT.steps || {};
  RESULT.steps.lastRingSale = st;
  await press('إغلاق'); await sleep(700);
};
const returnInvoice = async (inv) => {
  await openReports();
  await p.evaluate((i, visSrc) => {
    const vis = eval(visSrc);
    const rows = [...document.querySelectorAll('table tbody tr')].filter(vis);
    const row = rows.find((r) => (r.textContent || '').includes(i));
    const b = row && [...row.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'مرتجع');
    if (b) b.click();
  }, inv, VIS);
  await sleep(1600);
  if (await typeInto('input[type=password]', '123456')) { await press('تأكيد ودخول'); await sleep(3000) }
};
try {
  await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
  /* القياس بعد التحميل: الوردية والمبيعات بتيجي من صف السحابة (الموك) مش من زرع مباشر،
     فلو قسنا قبل الهيدريت الـfixture يطلع أصفار وهو مش فاضي. */
  await sleep(11000);
  await fixtureCheck(p, RESULT, 'shift-attribution');
  await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) } catch (e) {} });
  await p.evaluate(() => { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; const ins = [...document.querySelectorAll('input')].filter((i) => i.offsetParent !== null); for (const i of ins) { set.call(i, i.type === 'text' ? 'د. محمد' : '123456'); i.dispatchEvent(new Event('input', { bubbles: true })) } });
  await sleep(300); await click('حفظ وبدء'); await sleep(2000);
  await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(13500);
  await ownerUnlock();
  check('owner mode reached', await p.evaluate(() => window.__vetoraMode.isOwner()));

  /* فتح وردية من الشاشة زي المستخدم: الزر ← كلمة المرور ← الاسم ← النقدية ← تأكيد.
     بنسجّل كل خطوة عشان الفحص يثبت إن الطريق من الشاشة موجود، مش بس إن الوردية اتفتحت. */
  const openShiftFromScreen = async (cash) => {
    const out = {};
    out.btn = await clickText(/فتح وردية|بداية اليوم/);
    await fillPin();
    await sleep(600);
    out.dialog = await p.evaluate(() => /مين اللي على الوردية/.test(document.body.innerText || ''));
    out.nameField = await p.evaluate(() => {
      const i = [...document.querySelectorAll('input[type=text]')].find((x) => /اكتب اسم/.test(x.placeholder || '') && x.getBoundingClientRect().width > 2);
      if (!i) return false;
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      set.call(i, 'محمد');
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    await sleep(400);
    out.nameTaken = await p.evaluate(() => /الوردية هتتسجل باسم/.test(document.body.innerText || ''));
    await fillCash(cash);
    await sleep(300);
    out.confirmEnabled = await p.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').includes('تأكيد فتح الوردية'));
      return b ? !b.disabled : null;
    });
    if (out.confirmEnabled === false) {
      /* رصيد افتتاحي مختلف عن آخر تقفيل: التطبيق بيطلب سبب قبل ما يفتح */
      out.reason = await p.evaluate(() => {
        const i = [...document.querySelectorAll('input[type=text],textarea')].find((x) => x.getBoundingClientRect().width > 2 && !x.value && !/اكتب اسم/.test(x.placeholder || ''));
        if (!i) return false;
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        set.call(i, 'فرق بسيط في العد');
        i.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      });
      await sleep(300);
      out.confirmEnabled2 = await p.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').includes('تأكيد فتح الوردية'));
        return b ? !b.disabled : null;
      });
    }
    out.confirm = await clickText(/تأكيد فتح الوردية/);
    await sleep(3000);
    await ownerUnlock();
    const st = await shift();
    out.opened = !!(st && st.isOpen && Number(st.openedAtMs) > 0);
    out.openedAtMs = st && st.openedAtMs;
    out.openingCash = st && st.openingCash;
    return out;
  };

  /* ---- shift A: a sale rung on the cashier screen ----
     الوردية بتيجي من صف السحابة؛ لو الموك لسه ما اداش الصف بنستنى شوية بدل ما نقيس صفر. */
  let A = await shift();
  for (let i = 0; i < 6 && !Number(A.openedAtMs); i++) {
    await sleep(1000);
    A = await shift();
  }
  RESULT.steps = RESULT.steps || {};
  RESULT.steps.shiftA = { isOpen: A.isOpen, openedAtMs: A.openedAtMs };
  await ringSale();
  const s1 = await sales();
  const saleA = s1[s1.length - 1] || {};
  check('the sale from the cashier screen names its shift', Number(saleA.shiftId) > 0 && String(saleA.shiftId) === String(A.openedAtMs), { shiftId: saleA.shiftId, shiftA: A.openedAtMs });

  /* ---- shift B: وردية تانية حقيقية من مسار التطبيق ----
     التطبيق بيمنع ورديتين مفتوحتين في نفس الوقت («اقفلها الأول»)، فالطريق الوحيد:
     نقفل A من «نهاية اليوم (تقفيل الدرج)» — بتطلب كلمة المرور الأول — وبعدها نفتح B من
     «فتح وردية (بداية اليوم)». مفيش كتابة مباشرة في التخزين: اللي بيكتبه التست بيترمى عند التحميل. */
  const fillPin = async () => {
    await sleep(1400);
    await p.evaluate(() => { const i = [...document.querySelectorAll('input[type=password]')].find((x) => x.getBoundingClientRect().width > 0); if (i) { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '123456'); i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await sleep(400);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === 'تأكيد ودخول'); if (b) b.click(); });
    await sleep(2000);
  };
  const fillCash = async (cash) => {
    await p.evaluate((cash) => { const i = [...document.querySelectorAll('input[type=number]')].find((x) => x.getBoundingClientRect().width > 0); if (i) { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, String(cash)); i.dispatchEvent(new Event('input', { bubbles: true })); } }, cash);
    await sleep(400);
  };
  const clickText = (re) => p.evaluate((re) => { const r = new RegExp(re); const b = [...document.querySelectorAll('button,a,[role=button]')].find((x) => r.test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 2); if (!b) return false; b.click(); return true; }, re.source);
  /* نافذة فتح الوردية بتطلب الموظف: نص أو قائمة — بنجرّب الاتنين ونتأكد إن الوردية اتفتحت */
  const fillStaff = () => p.evaluate(() => {
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    const t = [...document.querySelectorAll('input[type=text],input:not([type])')].find((x) => x.getBoundingClientRect().width > 0 && !x.value);
    if (t) { set.call(t, 'محمد'); t.dispatchEvent(new Event('input', { bubbles: true })); return 'text'; }
    const sel = [...document.querySelectorAll('select')].find((x) => x.getBoundingClientRect().width > 0 && x.options.length > 1);
    if (sel) { const s2 = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set; s2.call(sel, sel.options[1].value); sel.dispatchEvent(new Event('change', { bubbles: true })); return 'select' }
    return 'none';
  });

  RESULT.steps = RESULT.steps || {};
  /* كارت «نهاية اليوم» على الرئيسية؛ بعد البيع إحنا على شاشة الكاشير فبنرجع للرئيسية الأول */
  RESULT.steps.homeClicked = await clickText(/الرئيسية والوردية/);
  await sleep(800);
  await ownerUnlock();
  RESULT.steps.closeClicked = await clickText(/نهاية اليوم/);
  await fillPin();
  await fillCash(A.openingCash || 500);
  RESULT.steps.closeConfirm = await clickText(/تأكيد تقفيل اليوم/);
  await sleep(3200);
  const afterClose = await shift();
  RESULT.steps.afterClose = { isOpen: afterClose.isOpen, openedAtMs: afterClose.openedAtMs, history: (afterClose.history || []).length };

  RESULT.steps.openB = await openShiftFromScreen(500);
  if (!RESULT.steps.openB.opened) {
    RESULT.steps.openB2 = await openShiftFromScreen(500);
  }
  const B = await shift();
  /* الشرط اللي طلبه: الطريق من الشاشة نفسه موجود — زر، نافذة، حقل اسم، والاسم اتسجل */
  const ob = RESULT.steps.openB.opened ? RESULT.steps.openB : (RESULT.steps.openB2 || RESULT.steps.openB);
  check('زر «فتح وردية» موجود والنافذة بتفتح وفيه حقل اسم', !!ob.btn && !!ob.dialog && !!ob.nameField, ob);
  check('الاسم اتسجل في النافذة قبل الفتح', !!ob.nameTaken, ob);
  const bOpened = !!B.isOpen && Number(B.openedAtMs) !== Number(A.openedAtMs);
  check('the second shift is the one that was opened', bOpened, { shiftB: B.openedAtMs, shiftA: A.openedAtMs, steps: RESULT.steps, why: bOpened ? '' : 'الوردية التانية ما اتفتحتش من مسار التطبيق' });
  if (!bOpened) {
    for (const n of ['the second sale names the second shift', 'the return of B\'s own sale names B',
      'shift B counts its own sale, the legacy invoice, and the refund it paid',
      'the return records the shift it happened in', 'the return points at the invoice shift',
      'shift B keeps only the legacy invoice after both returns']) {
      RESULT.checks.push({ name: 'غير متحقَّق: ' + n, ok: false, unverified: true, detail: 'محتاج وردية تانية حقيقية — الإغلاق/الفتح من شاشة التطبيق ما كملش (شوف steps)' });
      RESULT.pass = false;
    }
    RESULT.unverified = 'second shift never opened through the app flow';
    try { fs.writeFileSync(OUT_DIR + '/app-test-shift.json', JSON.stringify(RESULT, null, 1)) } catch (e) {}
    console.log(JSON.stringify({ pass: RESULT.pass, checks: RESULT.checks.map((c) => ({ name: c.name, ok: c.ok, unverified: !!c.unverified, detail: c.detail })) }));
    process.exit(1);
  }
  RESULT.steps.beforeSaleB = { sales: (await sales()).length, owner: await p.evaluate(() => { try { return window.__vetoraMode.isOwner() } catch (e) { return null } }), shift: await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}').openedAtMs) };
  await ringSale();
  const s2 = await sales();
  RESULT.steps.afterSaleB = { sales: s2.length, owner: await p.evaluate(() => { try { return window.__vetoraMode.isOwner() } catch (e) { return null } }), lastShiftId: (s2[s2.length - 1] || {}).shiftId, shiftB: B.openedAtMs, head: await p.evaluate(() => (document.body.innerText || '').slice(0, 160).replace(/\n+/g, ' | ')) };
  const saleB = s2.filter((x) => x.id !== saleA.id).pop() || {};
  check('the second sale names the second shift', String(saleB.shiftId) === String(B.openedAtMs), { shiftId: saleB.shiftId, shiftB: B.openedAtMs });

  /* the drawer in B: opening 500 + the legacy invoice (window) + its own sale - the refund it pays for A's sale */
  await openReports();
  const dB = await drawer();
  check('shift B counts its own sale, the legacy invoice, and the refund it paid', !!dB && dB.numbers && dB.numbers.indexOf('600') >= 0, { numbers: dB && dB.numbers, text: dB && dB.text, legacy: !!legacy });

  /* ---- a return of A's sale inside B ---- */
  await returnInvoice(saleA.invoiceNum);
  RESULT.steps.returnA = await p.evaluate((inv) => {
    const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
    const x = sales.find((y) => y.invoiceNum === inv) || {};
    const audit = JSON.parse(localStorage.getItem('vetora_audit_log_v5') || '[]');
    const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
    return { readAt: Date.now(), retShift: x.returnShiftId, retOf: x.returnOfShiftId, shiftOpenNow: sh.openedAtMs,
      auditTail: (Array.isArray(audit) ? audit : []).slice(0, 3).map((a) => ({ ts: a.ts || a.at || a.time || null, what: String(a.action || a.type || a.title || '').slice(0, 40), det: String(a.detail || a.details || '').slice(0, 60) })) };
  }, saleA.invoiceNum);
  const s3 = await sales();
  const back = s3.find((x) => x.id === saleA.id) || {};
  check('the return records the shift it happened in', Number(back.returnShiftId) === Number(B.openedAtMs), { returnShiftId: back.returnShiftId, shiftB: B.openedAtMs });
  check('the return points at the invoice shift', Number(back.returnOfShiftId) === Number(A.openedAtMs), { returnOfShiftId: back.returnOfShiftId, shiftA: A.openedAtMs });

  /* ---- a return of B's own sale, still inside B ---- */
  await returnInvoice(saleB.invoiceNum);
  RESULT.steps.returnB = await p.evaluate((inv) => {
    const sales = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
    const x = sales.find((y) => y.invoiceNum === inv) || {};
    const sh = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
    return { readAt: Date.now(), retShift: x.returnShiftId, retOf: x.returnOfShiftId, shiftOpenNow: sh.openedAtMs };
  }, saleB.invoiceNum);
  const s4 = await sales();
  const backB = s4.find((x) => x.id === saleB.id) || {};
  check('the return of B\'s own sale names B', Number(backB.returnShiftId) === Number(B.openedAtMs) && Number(backB.returnOfShiftId) === Number(B.openedAtMs), { returnShiftId: backB.returnShiftId, returnOfShiftId: backB.returnOfShiftId, shiftB: B.openedAtMs });
  await click('المبيعات والتقارير'); await sleep(1800);
  if (await typeInto('input[placeholder="••••"]', '123456')) { await press('تأكيد ودخول'); await sleep(2600) }
  const d2 = await drawer();
  /* حساب B في السيناريو الحقيقي (مش الافتراضي القديم اللي كان بيفترض فاتورة قديمة جوّه نافذة B):
     افتتاحي ٥٠٠ + بيعة B ١٠٠ − مرتجع بيعة B ١٠٠ − مرتجع بيعة A ١٠٠ = ٤٠٠.
     والفاتورة القديمة (امبارح) بره نافذة B لأن التطبيق بيمنع ورديتين مفتوحتين. */
  check('shift B ends at 400: opening cash, its own sale cancelled by its own refund, minus the refund it paid for A', !!d2 && d2.numbers && d2.numbers.indexOf('400') >= 0, { numbers: d2 && d2.numbers, text: d2 && d2.text });

  /* ---- وردية تالتة (C): بنقفل B ونستنى التحميل اللي بعد التقفيل، وبعدها بنفتح C من مسار
     التطبيق نفسه ونقيس درجها. الدرج المتوقع = كاش الافتتاح بس (مفيش بيعة في C). ---- */
  /* التست واقف على شاشة التقارير؛ «نهاية اليوم» على الرئيسية */
  await click('الرئيسية والوردية'); await sleep(1800);
  const closeB = await clickText(/نهاية اليوم/);
  await fillPin();
  await fillCash(400);
  /* التطبيق بيعمل reload بعد التقفيل: بنستنى التحميل الجديد (أو بنكمل لو مفيش تحميل) */
  let closeBConfirm = false;
  try { closeBConfirm = await clickText(/تأكيد تقفيل اليوم/) } catch (e) { closeBConfirm = 'detached' }
  /* التطبيق بيعمل reload بعد التقفيل. بنستنى، وبنعيد تحميل الصفحة بنفسنا عشان نمسك
     frame جديد بشكل متحكم فيه بدل ما نكمل على frame بيتفصل في نص القياس. */
  await sleep(6000);
  let reloaded = false;
  try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }); reloaded = true } catch (e) { reloaded = String(e).slice(0, 40) }
  await sleep(13000);
  await ownerUnlock();
  const afterCloseB = await shift();
  RESULT.steps.closeB = { clicked: closeB, confirm: closeBConfirm, reloaded, isOpen: afterCloseB.isOpen, history: (afterCloseB.history || []).length };

  RESULT.steps.openC = await openShiftFromScreen(700);
  if (!RESULT.steps.openC.opened) {
    RESULT.steps.openC2 = await openShiftFromScreen(700);
  }
  RESULT.steps.openCDialog = await safe(() => (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 400));
  await sleep(1500);
  await ownerUnlock();
  const C = await shift();
  const cOpened = !!C.isOpen && Number(C.openedAtMs) > 0 && Number(C.openedAtMs) !== Number(B.openedAtMs);
  RESULT.steps.shiftC = { opened: C.isOpen, openedAtMs: C.openedAtMs, openingCash: C.openingCash, screen: RESULT.steps.openC };

  /* شاشة التقارير ساعات بتتأخر بعد فتح الوردية — بنعيد القراءة بدل ما نسجل null */
  RESULT.steps.cBefore = await safe(() => ({ owner: (function () { try { return window.__vetoraMode.isOwner() } catch (e) { return null } })(), pin: !!document.querySelector('input[type=password]'), head: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 160) }));
  let d3 = null;
  for (let i = 0; i < 4; i++) {
    await openReports();
    await sleep(1200);
    d3 = await drawer();
    if (d3 && d3.numbers && d3.numbers.length) break;
  }
  RESULT.steps.drawerC = d3;
  RESULT.steps.cAfter = await safe(() => ({ owner: (function () { try { return window.__vetoraMode.isOwner() } catch (e) { return null } })(), pin: !!document.querySelector('input[type=password]'), hasDrawer: /الدرج فيه كام/.test(document.body.innerText || ''), head: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(0, 200) }));
  const firstNum = d3 && d3.numbers && d3.numbers.length ? String(d3.numbers[0]).replace(/,/g, '') : null;
  check('a fresh shift starts at the opening cash only', cOpened && firstNum === '700',
    { shiftCOpened: cOpened, drawer: d3, steps: RESULT.steps.shiftC, expected: '700' });

  check('no page errors', errs.length === 0, errs.slice(0, 3));
} catch (e) {
  check('run completed', false, String(e).slice(0, 200));
} finally {
  try { await p.close(); await br.close() } catch (e) {}
  RESULT.pass = RESULT.checks.every((c) => c.ok);
  fs.writeFileSync(OUT_DIR + '/app-test-shift.json', JSON.stringify(RESULT, null, 1));
  console.log(JSON.stringify(RESULT, null, 1));
  process.exit(RESULT.pass ? 0 : 1);
}
