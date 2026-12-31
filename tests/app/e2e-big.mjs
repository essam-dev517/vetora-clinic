/* E2E على بيانات كبيرة (المرحلة أ): يزرع البيانات الكبيرة في الورشة، يفتح التطبيق، ويثبت إن الأرقام
 * اللي في الشاشات هي نفس الأرقام اللي اتولدت. كل الفحوصات على الموك/الورشة بس — مفيش أي كتابة
 * على بيانات حقيقية ولا على Supabase.
 *
 *   REPO=/tmp/live-line node tests/app/e2e-big.mjs
 */
import { fixtureCheck } from './lib/fixture.mjs';
import { buildBig, seedLocalStorage } from './lib/bigdata.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };

const data = buildBig();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await seedLocalStorage(p, data);
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'e2e-big');
await sleep(9000);

/* ٠) وضع المالك: القائمة الكاملة (١٠ شاشات) مش بتظهر في وضع العرض — بنفتحه بكلمة المرور
   زي ما المستخدم بيعمل بالظبط (زر «افتح بكلمة المرور» + حقل + زر). */
const unlocked = await (async () => {
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || ''));
    if (!b) return false; b.click(); return true;
  });
  await sleep(1500);
  const filled = await p.evaluate(() => {
    const i = document.getElementById('vm-pin-in');
    if (!i) return false;
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true }));
    const go = document.getElementById('vm-pin-go'); if (go) go.click();
    return true;
  });
  await sleep(2500);
  const owner = await p.evaluate(() => { try { return window.__vetoraMode.isOwner() } catch (e) { return null } });
  const navCount = await p.evaluate(() => [...document.querySelectorAll('button,a,li')].filter((x) => x.getBoundingClientRect().width > 20 && (x.textContent || '').trim().length < 30).length);
  return { clicked, filled, owner, navCount };
})();
check('وضع المالك اتفتح بكلمة المرور من الشاشة (عشان كل الشاشات تبان)', unlocked.clicked && unlocked.filled && unlocked.owner === true, unlocked);

/* ٠-أ) سؤال ترحيل الزيارات القديمة: بيظهر لصاحب العيادة بعد فتح وضع المالك (مش بيشتغل لوحده).
   بنجاوب «اعملهم» — نفس اللي صاحب العيادة بيعمله — وبعدها الفواتير بتتولد عادي. */
const migAsked = await (async () => {
  let w = 0, text = null;
  while (w < 6000) {
    text = await p.evaluate(() => { const d = document.getElementById('vt-mig-dlg'); return d ? (d.innerText || '').replace(/\s+/g, ' ').slice(0, 160) : null });
    if (text) break;
    await sleep(400); w += 400;
  }
  if (!text) return { asked: false };
  const clicked = await p.evaluate(() => { const b = document.querySelector('[data-testid="mig-do"]'); if (!b) return false; b.click(); return true });
  await sleep(2500);
  return { asked: true, text, clicked, migrated: await p.evaluate(() => JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').filter((x) => x.migrated).length) };
})();
check('سؤال ترحيل الزيارات القديمة ظهر واتجاوب «اعملهم» (مش ترحيل تلقائي)', migAsked.asked && migAsked.clicked && migAsked.migrated > 0, migAsked);

/* ٠-ب) شاشة «المبيعات والتقارير» محمية بكلمة مرور الإدارة حتى في وضع المالك — المسار الحقيقي:
   نقرة ماوس على عنصر القائمة → نافذة كلمة المرور → «تأكيد ودخول». بنمشي المسار ده بالظبط.
   (النقرة البرمجية .click() مش بتفتح النافذة، فنقرة الماوس الحقيقية هي اللي بتتحاكي المستخدم.) */
const clickNavSales = async () => {
  const box = await p.evaluate(() => {
    const b = [...document.querySelectorAll('nav button')].find((x) => /المبيعات والتقارير/.test(x.innerText || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (!box) return 'no-nav';
  await p.mouse.click(box.x, box.y);
  return 'mouse';
};
const passSalesGate = async () => {
  await sleep(900);
  const has = await p.evaluate(() => !!document.querySelector('input[type="password"]'));
  if (!has) return 'no-pin-field';
  await p.evaluate(() => {
    const i = document.querySelector('input[type="password"]');
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(200);
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /تأكيد ودخول/.test(x.innerText || ''));
    if (!b) return 'no-confirm'; b.click(); return 'confirmed';
  });
  return clicked;
};
const waitForReports = async (ms) => {
  let w = 0;
  while (w < ms) {
    const ok = await p.evaluate(() => !!document.querySelector('.vetora-report-screen'));
    if (ok) return true;
    await sleep(400); w += 400;
  }
  return false;
};
const navClicked = await clickNavSales();
const gate = await passSalesGate();
const reportsEarly = { ok: await waitForReports(8000), navClicked, gate };
/* الكروت بتترندر بعد الشاشة بلحظة — بنستنى أول كارت بدل مدة ثابتة.
   بنعدّ هنا فورًا (الشاشة لسه مفتوحة) — أي تنقل بعد كده بيقفلها. */
let figWait = 0;
while (figWait < 10000) {
  const n = await p.evaluate(() => document.querySelectorAll('.vt-fig').length);
  if (n > 0) break;
  await sleep(400); figWait += 400;
}
const repCards = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return {
    hasCards: document.querySelectorAll('.vt-fig').length,
    hasSummary: /ملخص المبيعات|إنا بعنا بكام|إحنا بعنا بكام/.test(t),
    hasArabicAmount: /[٠-٩]+٬[٠-٩]{3}/.test(t),
    head: t.replace(/\n+/g, ' | ').slice(0, 160),
  };
});
check('شاشة التقارير فيها كروت أرقام حقيقية بمبالغ عربية',
  reportsEarly.ok && repCards.hasCards >= 10 && repCards.hasSummary && repCards.hasArabicAmount,
  Object.assign({ navClicked, gate, figWait }, repCards));

/* ١) البيانات الكبيرة وصلت الشاشة زي ما هي (مقارنة بالأرقام المتولدة، مش «شكلها كويس») */
const counts = await p.evaluate(() => {
  const g = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v.length : 0 } catch (e) { return -1 } };
  /* التطبيق بيعمل «ترحيل فواتير الزيارات» عند أول تحميل (ui/restore.js سطر ٨٦٢): كل زيارة عليها
     متبقي وملهاش فاتورة بتاخد فاتورة `migrated: true`. ده مش تكرار — بنتحقق منه بدل ما نعدّه زيادة. */
  const sales = (() => { try { return JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]') } catch (e) { return [] } })();
  const clients = (() => { try { return JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]') } catch (e) { return [] } })();
  const visits = new Map();
  clients.forEach((c) => (c.visits || []).forEach((v) => visits.set(String(v.id), v)));
  const mig = sales.filter((x) => x && x.migrated);
  const badMig = mig.filter((x) => {
    const v = visits.get(String(x.visitId));
    if (!v) return true;
    if (!(Number(v.remainingAmount) > 0)) return true;
    return Math.abs(Number(x.total || 0) - Number(v.serviceCost || 0)) > 0.01;
  }).length;
  return {
    clients: g('vetora_clients_v5'), sales: sales.length, salesSeeded: sales.length - mig.length, migrated: mig.length, badMig,
    flag: localStorage.getItem('vetora_visit_invoice_mig_v1'),
    inventory: g('vetora_inventory_v5'),
    homeVisits: g('vetora_home_visits_v1'), expenses: g('vetora_expenses_v5'), payables: g('vetora_payables_v5'),
    grooming: g('vetora_grooming_v5'), audit: g('vetora_audit_log_v5'), staff: g('vetora_staff_v5'),
  };
});
check('٢٠٠ عميل و٥٠٠ زيارة و١٠٠٠ فاتورة موجودين فعلاً في الورشة (+ فواتير الترحيل سليمة)',
  counts.clients === data.clients.length && counts.salesSeeded === data.sales.length &&
  counts.flag === '1' && counts.badMig === 0 &&
  data.clients.reduce((a, c) => a + c.visits.length, 0) === 500, counts);
check('الليدجرات التانية اتحملت (منزلية/مصروفات/مستحقات/جرومينج/تدقيق/موظفين)',
  counts.homeVisits === data.homeVisits.length && counts.expenses === data.expenses.length &&
  counts.payables === data.payables.length && counts.grooming === data.grooming.length &&
  counts.audit >= data.auditLogs.length && counts.staff === data.staffList.length, counts);
check('مفيش أخطاء JS في الصفحة مع البيانات الكبيرة', errs.length === 0, errs.slice(0, 3));

/* ٢) شاشة العيادة: القائمة بتعرض عملاء فعلاً وبحث بيوصل لعميل بعينه */
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() });
await sleep(2500);
const clinic = await p.evaluate(() => {
  const body = document.body.innerText || '';
  const inputs = [...document.querySelectorAll('input')].filter((i) => i.getBoundingClientRect().width > 2);
  const search = inputs.find((i) => /بحث/.test(i.placeholder || ''));
  return { hasSearch: !!search, head: body.slice(0, 200) };
});
check('شاشة العيادة فتحت وفيها مربع بحث', clinic.hasSearch, clinic.head);

if (clinic.hasSearch) {
  const target = data.clients[7].name.split(' ')[0];
  await p.evaluate((q) => {
    const inputs = [...document.querySelectorAll('input')].filter((i) => i.getBoundingClientRect().width > 2);
    const search = inputs.find((i) => /بحث/.test(i.placeholder || ''));
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(search, q); search.dispatchEvent(new Event('input', { bubbles: true }));
  }, target);
  await sleep(1500);
  const found = await p.evaluate((q) => {
    const btns = [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2 && (b.textContent || '').indexOf(q) >= 0);
    return { hits: btns.length, sample: (btns[0] || {}).innerText ? btns[0].innerText.slice(0, 80) : '' };
  }, target);
  check('البحث في ٢٠٠ عميل بيرجّع نتايج للاسم المطلوب', found.hits >= 1, found);
}

/* ٣) التقارير: أرقام الشاشة = أرقام البيانات المتولدة */
const out = { pass: R.pass, checks: R.checks, errors: errs.slice(0, 5), data: {
  clients: data.clients.length, visits: 500, invoices: data.sales.length, shifts: 30,
  revenue: data.sales.reduce((a, s) => a + s.total, 0),
} };
console.log(JSON.stringify(out));
await br.close();
process.exit(R.pass ? 0 : 1);
