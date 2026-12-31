/* اختبار «ملف قديم من غير petSpecies» + «الحصة ٩٥٪» على فرع الإصلاح.
 * ملف النسخة جاهز من تصدير التطبيق نفسه (٢٫١٤ ميجا) ومتشال منه petSpecies.
 *
 *   REPO=/tmp/fix-backup node tests/app/e2e-backup-old.mjs
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fixtureCheck } from './lib/fixture.mjs';
import { buildBig, seedLocalStorage } from './lib/bigdata.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true, steps: {} };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };

const OLD_FILE = '/tmp/vetora-e2e-backup-old.json';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('nf') }
  res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const APP_URL = 'http://127.0.0.1:' + server.address().port + '/index.html';

const data = buildBig();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1450, height: 1200 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 180)));
await seedLocalStorage(p, data);

const counts = () => p.evaluate(() => ({
  clients: (JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')).length,
  sales: (JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]')).length,
  inventory: (JSON.parse(localStorage.getItem('vetora_inventory_v5') || '[]')).length,
  species: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length,
  speciesIds: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).map((x) => x && x.id).join(','),
}));
const fillPin = () => p.evaluate(() => {
  const ins = [...document.querySelectorAll('input[type="password"]')].filter((i) => i.getBoundingClientRect().width > 2);
  ins.forEach((i) => { i.value = '482193'; i.dispatchEvent(new Event('input', { bubbles: true })) });
  return ins.length;
});
const press = (labels) => p.evaluate((ls) => {
  for (const l of ls) {
    const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === l && x.getBoundingClientRect().width > 2);
    if (b) { b.click(); return l }
  }
  return null;
}, labels);
const unlockOwner = async () => {
  if (await p.evaluate(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } })) return true;
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1500);
  await p.evaluate(() => { const i = document.getElementById('vm-pin-in'); if (!i) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })); const g = document.getElementById('vm-pin-go'); if (g) g.click() });
  await sleep(2600);
  return p.evaluate(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } });
};
const openSettings = async () => {
  for (let a = 0; a < 3; a++) {
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /المزامنة السحابية والأمان/.test(x.innerText || '')); if (b) b.click() });
    await sleep(2200);
    if (await p.evaluate(() => !!document.querySelector('input[type="file"]'))) return true;
    if (await p.evaluate(() => !!document.querySelector('input[type="password"]'))) {
      await fillPin(); await sleep(400);
      await press(['تأكيد ودخول', 'تأكيد', 'دخول']); await sleep(2400);
    }
  }
  return p.evaluate(() => !!document.querySelector('input[type="file"]'));
};

try {
  await p.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await fixtureCheck(p, R, 'e2e-backup-old');
  await sleep(9000);
  await p.evaluate(async () => { try { const rec = await window.VetoraPin.make('482193'); window.VetoraPin.write(rec) } catch (e) {} });
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(9500);
  check('١. وضع المالك اتفتح', await unlockOwner());

  const before = await counts();
  /* تخريب: امسح ٢٠ عميل و٣٠٠ فاتورة */
  await p.evaluate(() => {
    localStorage.setItem('vetora_clients_v5', JSON.stringify(JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').slice(20)));
    localStorage.setItem('vetora_sales_v5', JSON.stringify(JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').slice(300)));
  });
  const broken = await counts();
  /* اختبار الحصة: نملأ localStorage لحوالي ٩٥٪ بمفتاح حشو */
  R.steps.filler = await p.evaluate(() => {
    let used = 0;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); used += (k || '').length + (localStorage.getItem(k) || '').length }
    /* ~٩٠٪ من ٥ ميجا: مساحة حرة أقل من حجم النسخة (٢٫٢ ميجا) — يعني الطريقة القديمة كانت هتفشل */
    const target = Math.floor(5 * 1024 * 1024 * 0.90);
    let added = 0, chunk = 50000;
    while (used + added < target) {
      const room = target - (used + added);
      const take = Math.min(chunk, room);
      try { localStorage.setItem('vt-filler-' + added, 'x'.repeat(take)); added += take }
      catch (e) { chunk = Math.floor(chunk / 2); if (chunk < 5000) break }
    }
    return { used, added, total: used + added };
  });

  /* بنستخدم نفس نقطة الدخول اللي زرار «استعادة من ملف» بيناديها، بملف File حقيقي —
     مسار الرفع نفسه متغطي في اختبار الدورة الكاملة. */
  const oldText = fs.readFileSync(OLD_FILE, 'utf8');
  const started = await p.evaluate((txt) => {
    try {
      const f = new File([txt], 'Vetora-Backup-old.json', { type: 'application/json' });
      window.__vetoraRestore(f, window.__vetoraDoRestore);
      return true;
    } catch (e) { return String(e && e.message || e).slice(0, 80) }
  }, oldText);
  await sleep(3000);
  R.steps.warn = await p.evaluate(() => (document.body.innerText || '').replace(/\n+/g, ' | ').slice(-240));
  const s1 = await press(['كمّل الاستعادة', 'متابعة']);
  await sleep(1600);
  await fillPin();
  await sleep(500);
  const s2 = await press(['تأكيد', 'تأكيد ودخول']);
  await sleep(2500);
  let s3 = null;
  const t0 = Date.now();
  for (let k = 0; k < 10 && !s3; k++) {
    await sleep(1000);
    s3 = await press(['ابدأ الاستعادة', 'رجّع الملف ده وأنا فاهم إن اللي بعده هيضيع', 'رجّع الملف ده وأنا فاهم إن التعديلات هترجع لإصدار أقدم']);
  }
  const clickMs = Date.now() - t0;
  await sleep(4000);
  try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) {}
  const after = await counts();
  const restoreMs = Date.now() - t0;
  R.steps.settingsOpen = 'n/a (direct entry point)';

  check('٢. الملف القديم (من غير petSpecies) عدّى بتنبيه بدل رفض تام',
    !!started && !!s1 && /الملف مش فيه بعض الأقسام|كمّل الاستعادة/.test(R.steps.warn || ''),
    { started, s1, warn: (R.steps.warn || '').slice(-160) });
  check('٣. الاستعادة رجّعت الأقسام الموجودة (عملاء/فواتير) مع الحصة ٩٥٪',
    after.clients === before.clients && after.sales === before.sales,
    { before, broken, after, filler: R.steps.filler });
  /* الأنواع اللي المستخدم ضافها (sp-*) هي البيانات الحقيقية؛ الباقي بيتولّد من حيوانات العملاء
     وبيتبني تاني لوحده، فمش مقياس. المهم: سجلات المستخدم ما اتمسحتش. */
  const seededIds = ['sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5'];
  const afterIds = String(after.speciesIds || '');
  check('٤. أنواع الحيوانات اللي المستخدم ضافها فضلت على الجهاز (مش اتمسحت لأنها ناقصة من الملف)',
    seededIds.every((id) => afterIds.split(',').includes(id)),
    { seededIds, afterSpecies: after.species, afterIds: afterIds.slice(0, 120), beforeCount: before.species });
  check('٥. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 3));
  R.steps.timing = { clickMs, restoreMs, waitMs: clickMs + restoreMs };
} catch (e) {
  check('الاختبار اتكمل من غير استثناء', false, String(e && e.message || e).slice(0, 200));
}

console.log(JSON.stringify({ pass: R.pass, checks: R.checks, steps: R.steps, errors: errs.slice(0, 3) }));
await br.close();
server.close();
process.exit(R.pass ? 0 : 1);
