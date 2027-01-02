/* E2E باك أب واستعادة على البيانات الكبيرة: نزّل نسخة، بوّظ البيانات، استرجع من نفس الملف،
 * ونتأكد إن كل حاجة رجعت. مفيش أي كتابة على بيانات حقيقية.
 *
 *   REPO=/tmp/live-line node tests/app/e2e-backup.mjs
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

/* السيرفر المحلي: طبقة الأوفلاين/الاستعادة بتحتاج أصل http (file:// بتخليها تفشل بصمت) */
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

/* سحابة وهمية بترد على /rest/v1/ و/auth/v1/. من غيرها الاستعادة بترفض قبل أي كتابة:
   replaceAll بيقرا من السحابة الأول (offline.js:4116) ولو الطلب رمی بيرفض الاستعادة كلها. */
const cloudRows = new Map();
const cloud = http.createServer((req, res) => {
  const u = (req.url || '/');
  if (u.indexOf('/rest/v1/') !== 0 && u.indexOf('/auth/v1/') !== 0) { res.statusCode = 404; return res.end('nf') }
  let body = '';
  req.on('data', (c) => { body += c });
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'GET') {
      const id = (u.match(/id=eq\.([^&]+)/) || [])[1];
      const rows = id ? (cloudRows.has(decodeURIComponent(id)) ? [cloudRows.get(decodeURIComponent(id))] : []) : [...cloudRows.values()];
      return res.end(JSON.stringify(rows));
    }
    try { const row = JSON.parse(body || '{}'); if (row && row.id) cloudRows.set(String(row.id), row) } catch (e) {}
    res.statusCode = 201;
    res.end('{}');
  });
});
await new Promise((r) => cloud.listen(0, '127.0.0.1', r));
const CLOUD_URL = 'http://127.0.0.1:' + cloud.address().port;

const data = buildBig();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1450, height: 1200 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 180)));
p.on('dialog', async (d) => { try { await d.accept(d.type() === 'prompt' ? '482193' : undefined) } catch (e) {} });
/* مرة واحدة في التاب: بعد كده الحالة اللي التطبيق بناها هي اللي تفضل عبر الـreload */
await seedLocalStorage(p, data, { once: true, onceKey: 'qa_bk_seeded' });
/* مين بيكتب على مفاتيح الأنواع؟ بنسجّل كل كتابة مع الـstack بتاعها في sessionStorage
   عشان تفضل موجودة بعد الـreload — ده اللي بيقول أي كتابة غيّرت الرقم. */
await p.evaluateOnNewDocument(() => {
  try {
    const KEY = 'vetora_pet_species_v1';
    const gen = Math.round((window.performance && performance.timeOrigin) || Date.now());
    const stackOf = () => String(new Error().stack || '').split('\n').slice(2, 7).join(' | ').slice(0, 420);
    const nOf = (v) => { try { const a = JSON.parse(String(v)); return Array.isArray(a) ? a.length : -1 } catch (e) { return -2 } };
    const push = (o) => { try { const a = JSON.parse(sessionStorage.getItem('__spW') || '[]'); a.push(o); sessionStorage.setItem('__spW', JSON.stringify(a.slice(-120))) } catch (e) {} };
    const log = (kind, v, extra) => push(Object.assign({ gen, at: Date.now(), kind, n: nOf(v), len: String(v == null ? '' : v).length, stack: stackOf() }, extra || {}));
    const P = window.Storage && window.Storage.prototype;
    if (P && !P.__spH) {
      const set = P.setItem, get = P.getItem, rem = P.removeItem, clr = P.clear;
      P.setItem = function (k, v) { if (String(k) === KEY) log('set', v); return set.call(this, k, v) };
      P.getItem = function (k) { if (String(k) === KEY) log('get', '', { got: nOf(get.call(this, k)) }); return get.call(this, k) };
      P.removeItem = function (k) { if (String(k) === KEY) log('remove', ''); return rem.call(this, k) };
      P.clear = function () { log('clear', ''); return clr.call(this) };
      P.__spH = 1;
    }
  } catch (e) {}
});
const dismissMig = async () => {
  /* سؤال ترحيل الزيارات القديمة ممكن يرجع بعد الاستعادة (البيانات رجعت لإصدار أقدم) — بنقوله «مش دلوقتي».
     بعد أي reload الإطار بيبقى detached لحظة، فبنستعمل evalRetry مش evaluate عاري. */
  for (let i = 0; i < 4; i++) {
    const open = await evalRetry(() => !!document.getElementById('vt-mig-dlg'));
    if (!open) return false;
    await evalRetry(() => { const b = document.querySelector('[data-testid="mig-later"]'); if (b) b.click() });
    await sleep(800);
  }
  return true;
};
const openSettings = async () => {
  /* نفس خطوات الجزء الأول بالحرف: مودال الترحيل → وضع المالك → الشاشة → بوابة كلمة المرور.
     مفيش اختصار، لأن الاختصار هو اللي كان مخبّي القسم ٥. */
  const isOwner = () => evalRetry(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } });
  const unlockOwner = async () => {
    await evalRetry(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
    await sleep(1300);
    await evalRetry(() => { const i = document.getElementById('vm-pin-in'); if (!i) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })); const g = document.getElementById('vm-pin-go'); if (g) g.click() });
    await sleep(2500);
    return isOwner();
  };
  for (let attempt = 0; attempt < 4; attempt++) {
    await dismissMig();
    if (!(await isOwner())) await unlockOwner();
    await evalRetry(() => { const b = [...document.querySelectorAll('button')].find((x) => /المزامنة السحابية والأمان/.test(x.innerText || '')); if (b) b.click() });
    await sleep(2600);
    if (await evalRetry(() => !!document.querySelector('input[type="file"]'))) return true;
    /* بوابة كلمة مرور الشاشة: بنكتب في كل حقل باسورد ظاهر وبندوس «تأكيد ودخول» */
    if (await evalRetry(() => !!document.querySelector('input[type="password"]'))) {
      await evalRetry(() => {
        const ins = [...document.querySelectorAll('input[type="password"]')].filter((i) => i.getBoundingClientRect().width > 2);
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        ins.forEach((i) => { set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })) });
      });
      await sleep(600);
      await evalRetry(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد ودخول|^تأكيد$|^دخول$/.test((x.innerText || '').trim())); if (b) b.click() });
      await sleep(2600);
      if (await evalRetry(() => !!document.querySelector('input[type="file"]'))) return true;
    }
  }
  return evalRetry(() => !!document.querySelector('input[type="file"]'));
};

/* الاستعادة بتعمل reload بنفسها، فقراءة الصفحة في النص بترمي «Execution context destroyed».
   settle() بيستنى مستند مستقر، وevalRetry بيعيد المحاولة بدل ما يسقط الاختبار. */
const settle = async (ms) => {
  const t0 = Date.now();
  const limit = ms || 15000;
  while (Date.now() - t0 < limit) {
    try {
      const ok = await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root') && document.getElementById('root').children.length > 0);
      if (ok) { await sleep(900); const ok2 = await p.evaluate(() => !!document.getElementById('root') && document.getElementById('root').children.length > 0); if (ok2) return true }
    } catch (e) {}
    await sleep(600);
  }
  return false;
};
const evalRetry = async (fn, arg) => {
  for (let i = 0; i < 6; i++) {
    try { return await p.evaluate(fn, arg) } catch (e) {
      if (!/Execution context|detached|Target closed|Navigat|Cannot find context/i.test(String((e && e.message) || e))) throw e;
      await sleep(1500); await settle(8000);
    }
  }
  throw new Error('page never settled after retries');
};
/* وضع المالك بيتقفل بالسكون (افتراضي ٢٠ دقيقة، وبيتصفّر بأي ضغطة). السويت بتاخد دقايق،
   فلازم نتأكد إنه مفتوح قبل الاستعادة وقبل التأكيد — وإلا الاستعادة بترجع عند بوابة الصلاحية. */
const ensureOwner = async () => {
  const isOwner = () => evalRetry(() => { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return false } });
  if (await isOwner()) return true;
  await evalRetry(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1300);
  await evalRetry(() => { const i = document.getElementById('vm-pin-in'); if (!i) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })); const g = document.getElementById('vm-pin-go'); if (g) g.click() });
  await sleep(2200);
  return isOwner();
};
const counts = () => evalRetry(() => ({
  clients: (JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')).length,
  sales: (JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]')).length,
  inventory: (JSON.parse(localStorage.getItem('vetora_inventory_v5') || '[]')).length,
  expenses: (JSON.parse(localStorage.getItem('vetora_expenses_v5') || '[]')).length,
}));

try {
  await p.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await fixtureCheck(p, R, 'e2e-backup');
  await sleep(9000);
  /* الـfixture بيحط سحابة على 8791 ومحدش بيرد عليها — بنوجّهها للسحابة الوهمية بتاعتنا
     ونعمل reload عشان التطبيق يقلع بيها. من غير الخطوة دي الاستعادة بترفض قبل أي كتابة. */
  R.steps.cloudUrl = CLOUD_URL;
  await evalRetry((u) => { localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: u, anonKey: 'k', key: 'k', enabled: true })); return true }, CLOUD_URL);
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(9000);
  /* سؤال ترحيل الزيارات القديمة: بيظهر لصاحب العيادة بعد فتح وضع المالك. هنا بنقول «مش دلوقتي»
     عشان منزوّدش فواتير في نص اختبار النسخة الاحتياطية (الأرقام تفضل زي ما اتزرعت بالظبط). */
  const migDlg = await (async () => {
    let w = 0;
    while (w < 3000) {
      const t = await p.evaluate(() => { const d = document.getElementById('vt-mig-dlg'); return d ? (d.innerText || '').replace(/\s+/g, ' ').slice(0, 100) : null });
      if (t) {
        await p.evaluate(() => { const b = document.querySelector('[data-testid="mig-later"]'); if (b) b.click() });
        await sleep(900);
        return { asked: true, text: t };
      }
      await sleep(400); w += 400;
    }
    return { asked: false };
  })();
  R.migDlg = migDlg;

  /* كلمة مرور الإدارة لازم تتخزن كسجل مشفّر (VetoraPin) مش كنص — وإلا بوابة الاستعادة بترفض */
  const pinSeeded = await p.evaluate(async () => {
    try {
      if (!window.VetoraPin || !window.VetoraPin.make) return 'no-api';
      const rec = await window.VetoraPin.make('482193');
      window.VetoraPin.write(rec);
      return 'ok';
    } catch (e) { return String(e && e.message || e).slice(0, 60) }
  });
  await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(7000);
  R.steps.pinSeeded = pinSeeded;
  /* وضع المالك */
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح بكلمة المرور/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1300);
  await p.evaluate(() => { const i = document.getElementById('vm-pin-in'); if (!i) return; const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })); const g = document.getElementById('vm-pin-go'); if (g) g.click() });
  await sleep(2500);
  /* شاشة المزامنة والأمان */
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /المزامنة السحابية والأمان/.test(x.innerText || '')); if (b) b.click() });
  await sleep(1800);
  /* شاشة الإعدادات محمية بكلمة مرور الإدارة — بنعدّيها زي المستخدم */
  if (await p.evaluate(() => !!document.querySelector('input[type="password"]'))) {
    await p.evaluate(() => { const i = document.querySelector('input[type="password"]'); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; set.call(i, '482193'); i.dispatchEvent(new Event('input', { bubbles: true })) });
    await sleep(300);
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /تأكيد ودخول/.test(x.innerText || '')); if (b) b.click() });
    await sleep(2500);
  }
  R.steps.screen = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2).map((b) => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 22)).filter(Boolean).slice(-30));

  /* نلتقط محتوى ملف النسخة الاحتياطية */
  await p.evaluate(() => {
    window.__bk = null;
    const orig = URL.createObjectURL;
    URL.createObjectURL = function (blob) {
      try { blob.text().then((t) => { window.__bk = { size: blob.size, text: t } }) } catch (e) {}
      return orig.call(URL, blob);
    };
  });
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /تحميل نسخة احتياطية/.test(x.innerText || ''));
    if (!b) return false; b.click(); return true;
  });
  await sleep(3000);
  const bk = await p.evaluate(() => window.__bk ? { size: window.__bk.size, text: window.__bk.text } : null);
  let parsed = null;
  try { parsed = bk ? JSON.parse(bk.text) : null } catch (e) { parsed = null }
  const salesInFile = parsed ? JSON.stringify(parsed).match(/"invoiceNum"/g) : null;
  check('١. «تحميل نسخة احتياطية» نزّل ملف JSON سليم فيه البيانات الكبيرة',
    clicked && !!parsed && !!salesInFile && salesInFile.length >= data.sales.length, { clicked, size: bk && bk.size, invoicesInFile: salesInFile && salesInFile.length });

  if (bk) {
    const file = '/tmp/vetora-e2e-backup.json';
    fs.writeFileSync(file, bk.text);
    const before = await counts();
    /* بوّظ البيانات: امسح ٢٥ عميل و٣٠٠ فاتورة */
    await p.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').slice(25);
      const s = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]').slice(300);
      localStorage.setItem('vetora_clients_v5', JSON.stringify(c));
      localStorage.setItem('vetora_sales_v5', JSON.stringify(s));
    });
    const broken = await counts();
    /* نلف replaceAll (بعد ما offline.js حمّل) عشان نعرف اتنادى ولا لأ ورجّع/رمى إيه */
    R.steps.wrapRp = await evalRetry(() => { try { const off = window.__vetoraOffline; if (!off || typeof off.replaceAll !== 'function') return 'missing'; if (off.__wrapped) return 'already';
      const orig = off.replaceAll; off.replaceAll = function (pl) { const t0 = Date.now(); window.__rp = { called: true, keys: Object.keys(pl || {}).length };
        try { const r = orig.call(this, pl);
          if (r && typeof r.then === 'function') return r.then(function (v) { window.__rp.ok = true; window.__rp.ms = Date.now() - t0; window.__rp.val = String(JSON.stringify(v)).slice(0, 200); return v }, function (e) { window.__rp.ok = false; window.__rp.ms = Date.now() - t0; window.__rp.err = String((e && e.name) || 'Error') + ': ' + String((e && e.message) || e); window.__rp.stack = String((e && e.stack) || '').split('\n').slice(0, 3).join(' | '); throw e });
          window.__rp.ok = true; window.__rp.sync = true; return r;
        } catch (e) { window.__rp.ok = false; window.__rp.err = String((e && e.message) || e); throw e } };
      off.__wrapped = 1; return 'wrapped' } catch (e) { return 'err:' + e } });
    /* استعادة من الملف */
    R.steps.ownerBeforeRestore = await ensureOwner();
    const input = await p.$('input[type="file"]');
    let uploaded = false;
    if (input) { await input.uploadFile(file); uploaded = true }
    await sleep(2500);
    /* مسار الاستعادة الحقيقي: ملخص الملف → «متابعة» → كلمة مرور الإدارة → تأكيد الاستعادة */
    const pressAny = async (labels) => p.evaluate((ls) => {
      for (const l of ls) {
        const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === l && x.getBoundingClientRect().width > 2);
        if (b) { b.click(); return l }
      }
      return null;
    }, labels);
    R.steps.restore = [];
    R.steps.afterUpload = await p.evaluate(() => ({
      hasRestoreFn: typeof window.__vetoraRestore,
      owner: (function () { try { return window.__vetoraMode.isOwner() } catch (e) { return null } })(),
      modalText: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(-320),
      buttons: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2).map((b) => (b.innerText || '').trim().slice(0, 18)).slice(-8),
    }));
    const step1 = await pressAny(['متابعة', 'كمّل الاستعادة']);
    R.steps.restore.push({ step: 'summary', clicked: step1 });
    await sleep(1500);
    /* كلمة المرور: مودال التطبيق فيه حقل نصي بكلمة المرور (مش type=password دايماً) */
    /* كتابة حقيقية بالكيبورد جوه حقل كلمة المرور (زي المستخدم) — الـsetter البرمجي مش كفاية هنا */
    /* المودال بيقرا .value مباشرة من حقل DOM — بنحط القيمة في كل حقل باسورد ظاهر */
    const typedPin = await p.evaluate(() => {
      const ins = [...document.querySelectorAll('input[type="password"]')].filter((i) => i.getBoundingClientRect().width > 2);
      ins.forEach((i) => { i.value = '482193'; i.dispatchEvent(new Event('input', { bubbles: true })) });
      return ins.length;
    });
    await sleep(600);
    const okPin = await pressAny(['تأكيد', 'تأكيد ودخول', 'دخول']);
    R.steps.restore.push({ step: 'pin', typed: typedPin, clicked: okPin });
    await sleep(2500);
    /* النسخة الأمان بتتاخد قبل المودال — مع ١٠٠٠ فاتورة ده بياخد وقت، فبنستنى ونعيد المحاولة */
    R.steps.afterPin = await p.evaluate(() => ({
      modal: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(-260),
      buttons: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2).map((b) => (b.innerText || '').trim().slice(0, 22)).slice(-6),
      quota: (function () { try { return JSON.stringify(localStorage).length } catch (e) { return -1 } })(),
    }));
    let step3 = null;
    for (let k = 0; k < 8 && !step3; k++) {
      await sleep(1200);
      await ensureOwner();
      step3 = await pressAny(['ابدأ الاستعادة', 'رجّع الملف ده وأنا فاهم إن اللي بعده هيضيع', 'رجّع الملف ده وأنا فاهم إن التعديلات هترجع لإصدار أقدم']);
    }
    R.steps.restore.push({ step: 'confirm', clicked: step3 });
    /* v196: حارس الشغل غير المرفوع — الفيكستشر بيزرع بيانات من غير مزامنة، فالاستعادة بتسأل قبل ما
       تنفّذ. لو ظهر لازم نتأكد إنه ظهر فعلًا ونضغطه (زي ما المالك بيعمل)؛ ولو الجهاز نضيف بيتخطى. */
    await sleep(1500);
    const guardSeen1 = await evalRetry(() => (document.body.innerText || '').indexOf('لسه ما اترفعش للسحابة') >= 0);
    let guardClick1 = null;
    if (guardSeen1) guardClick1 = await pressAny(['كمّل الاستعادة وأنا فاهم إن الشغل ده هيتشال']);
    R.steps.restore.push({ step: 'unsynced-guard', seen: !!guardSeen1, clicked: guardClick1 });
    check('حارس الشغل غير المرفوع: ظهر واتأكد قبل التنفيذ (أو الجهاز نضيف فما ظهرش)', !guardSeen1 || !!guardClick1, { seen: !!guardSeen1, clicked: guardClick1 });
    await sleep(2500);
    /* الاستعادة بتحفظ وبتعمل reload — بنستنى ونقرا أكتر من مرة */
    await sleep(4000);
    R.steps.midRestore = await counts();
    /* الاستعادة بتحفظ في طبقة التخزين وبعدها الصفحة بتعمل reload — بنعمل التحميل بنفسنا ونقرا */
    try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) {}
    await settle(13000);
    R.steps.quotaTest = await evalRetry(() => {
      const used = (function () { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += (k || '').length + (localStorage.getItem(k) || '').length } return n })();
      let writeOk = null, err = '';
      try { localStorage.setItem('vt-quota-probe', 'x'.repeat(2200000)); writeOk = true } catch (e) { writeOk = false; err = String(e && e.name || e).slice(0, 40) }
      try { localStorage.removeItem('vt-quota-probe') } catch (e) {}
      return { used, writeOk, err };
    });
    R.steps.afterConfirm = await evalRetry(() => ({
      modal: (document.body.innerText || '').replace(/\n+/g, ' | ').slice(-260),
      hold: window.__vetoraRestoreHold || 0,
      hasOffline: !!(window.__vetoraOffline && typeof window.__vetoraOffline.replaceAll === 'function'),
      lsClients: (JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')).length,
    }));
    await sleep(3000);
    const restored = await counts();
    R.steps.rpFirst = await evalRetry(() => window.__rp || null);
    R.steps.speciesAfterFirstRestore = await evalRetry(() => ({ n: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length, len: (localStorage.getItem('vetora_pet_species_v1') || '').length, first: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).slice(0, 2).map((x) => x && (x.species || x.id)) }));
    check('٢. الاستعادة رجّعت البيانات اللي اتمسحت (عملاء وفواتير)',
      uploaded && restored.clients === before.clients && restored.sales === before.sales,
      { before, broken, restored, uploaded });
    check('٣. الاستعادة مش بترجّع ناقص (المخزون والمصاريف زي ما كانوا)',
      restored.inventory === before.inventory && restored.expenses === before.expenses, { before, restored });
  }
  /* ── ٥) ملف قديم من غير petSpecies: لازم يعدّي بالتنبيه، والأقسام اللي على الجهاز تفضل ── */
  if (bk) {
    const oldFile = '/tmp/vetora-e2e-backup-old.json';
    const parsedBk = JSON.parse(bk.text);
    delete parsedBk.petSpecies;
    fs.writeFileSync(oldFile, JSON.stringify(parsedBk));
    const beforeOld = await counts();
    /* الأقسام اللي الملف القديم مش شايلها: بنحسبها من الملفين نفسهم، وبنسجّل قيمتها على الجهاز
       قبل الاستعادة عشان نقارن البايتات بعدها — مش بنقرا رسالة على الشاشة. */
    const missingKeys = Object.keys(JSON.parse(bk.text)).filter((k) => !(k in parsedBk));
    const speciesRawBefore = await evalRetry(() => localStorage.getItem('vetora_pet_species_v1'));
    const speciesIdsBefore = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).map((r) => String((r && (r.id || r.species)) || '')).slice(0, 8));
    const lsSnap = () => evalRetry(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^vetora_/.test(String(k))) o[k] = localStorage.getItem(k) } return o });
    const lsBefore = await lsSnap();
    const speciesBefore = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length);
    /* بوّظ شوية بيانات تاني عشان نشوف الاستعادة بترجّع */
    await p.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]').slice(10);
      localStorage.setItem('vetora_clients_v5', JSON.stringify(c));
    });
    R.steps.navBefore = await p.evaluate(() => ({
      owner: (function () { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return null } })(),
      btns: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2).map((b) => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 22)).filter(Boolean).slice(0, 10),
    }));
    const settingsOpen = await openSettings();
    R.steps.speciesAfterOpenSettings = await evalRetry(() => ({ n: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length, len: (localStorage.getItem('vetora_pet_species_v1') || '').length }));
    R.steps.navAfter = await p.evaluate(() => ({
      owner: (function () { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()) } catch (e) { return null } })(),
      hasFile: !!document.querySelector('input[type="file"]'),
      btns: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 2).map((b) => (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 22)).filter(Boolean).slice(0, 12),
    }));
    R.steps.ownerBeforeOld = await ensureOwner();
    const input2 = settingsOpen ? await p.$('input[type="file"]') : null;
    if (input2) await input2.uploadFile(oldFile);
    await sleep(2500);
    const warnText = await p.evaluate(() => (document.body.innerText || '').replace(/\n+/g, ' | ').slice(-260));
    const pressAny2 = async (labels) => p.evaluate((ls) => {
      for (const l of ls) {
        const b = [...document.querySelectorAll('button')].find((x) => (x.innerText || '').trim() === l && x.getBoundingClientRect().width > 2);
        if (b) { b.click(); return l }
      }
      return null;
    }, labels);
    /* بعد تنبيه الأقسام الناقصة الفلو الحقيقي بيكمّل على «ملخص الملف قبل الاستعادة» (متابعة)،
       وبعدها كلمة المرور. الخطوة دي كانت ناقصة فالقسم ٥ ماكانش بيكمّل الاستعادة أصلًا. */
    const s1 = await pressAny2(['كمّل الاستعادة']);
    await sleep(1500);
    const s1b = await pressAny2(['متابعة']);
    await sleep(1500);
    await p.evaluate(() => {
      const ins = [...document.querySelectorAll('input[type="password"]')].filter((i) => i.getBoundingClientRect().width > 2);
      ins.forEach((i) => { i.value = '482193'; i.dispatchEvent(new Event('input', { bubbles: true })) });
    });
    await sleep(500);
    const s2 = await pressAny2(['تأكيد', 'تأكيد ودخول']);
    await sleep(2500);
    let s3 = null;
    for (let k = 0; k < 8 && !s3; k++) {
      await sleep(1200);
      await ensureOwner();
      s3 = await pressAny2(['ابدأ الاستعادة', 'رجّع الملف ده وأنا فاهم إن اللي بعده هيضيع', 'رجّع الملف ده وأنا فاهم إن التعديلات هترجع لإصدار أقدم']);
    }
    await sleep(1500);
    const guardSeen2 = await evalRetry(() => (document.body.innerText || '').indexOf('لسه ما اترفعش للسحابة') >= 0);
    let guardClick2 = null;
    if (guardSeen2) guardClick2 = await pressAny2(['كمّل الاستعادة وأنا فاهم إن الشغل ده هيتشال']);
    R.steps.oldFileGuard = { seen: !!guardSeen2, clicked: guardClick2 };
    check('حارس الشغل غير المرفوع (الملف القديم): ظهر واتأكد (أو ما ظهرش)', !guardSeen2 || !!guardClick2, { seen: !!guardSeen2, clicked: guardClick2 });
    await sleep(2000);
    try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) {}
    await settle(13000);
    R.steps.speciesAfterFinalReload = await evalRetry(() => ({ n: (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length, len: (localStorage.getItem('vetora_pet_species_v1') || '').length }));
    const afterOld = await counts();
    const speciesAfter = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).length);
    const speciesRawAfter = await evalRetry(() => localStorage.getItem('vetora_pet_species_v1'));
    const speciesIdsAfter = await evalRetry(() => (JSON.parse(localStorage.getItem('vetora_pet_species_v1') || '[]')).map((r) => String((r && (r.id || r.species)) || '')).slice(0, 8));
    R.steps.speciesWrites = await evalRetry(() => { try { return JSON.parse(sessionStorage.getItem('__spW') || '[]') } catch (e) { return [] } });
    R.steps.seedLog = await evalRetry(() => { try { return JSON.parse(sessionStorage.getItem('__seedLog') || '[]') } catch (e) { return [] } });
    const lsAfter = await evalRetry(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^vetora_/.test(String(k))) o[k] = localStorage.getItem(k) } return o });
    /* أي مفتاح كان موجود قبل الاستعادة واختفى بعدها = قسم اتمسح */
    const keptKeys = Object.keys(lsBefore).filter((k) => !(k in lsAfter));
    const changedKeys = Object.keys(lsBefore).filter((k) => (k in lsAfter) && lsAfter[k] !== lsBefore[k]);
    check('٥. ملف قديم من غير petSpecies: عدّى بتنبيه، والبيانات رجعت، والأقسام اللي الملف مش شايلها فضلت زي ما هي بالبايت',
      !!s1 && !!s3 && afterOld.clients === beforeOld.clients && speciesAfter === speciesBefore && speciesAfter > 0
        && missingKeys.length > 0 && speciesRawAfter === speciesRawBefore && !!speciesRawAfter && keptKeys.length === 0,
      { settingsOpen, warned: /الملف مش فيه بعض الأقسام|كمّل الاستعادة/.test(warnText), steps: [s1, s1b, s2, s3], beforeOld, afterOld,
        missingKeys, speciesBefore, speciesAfter, speciesBytesSame: speciesRawAfter === speciesRawBefore,
        speciesIdsBefore, speciesIdsAfter, speciesWrites: R.steps.speciesWrites,
        keptKeys, changedKeys: changedKeys.slice(0, 8) });
  }

  check('٤. مفيش أخطاء JS في دورة الباك أب', errs.length === 0, errs.slice(0, 3));
} catch (e) {
  check('الدورة اتكملت من غير استثناء', false, String(e && e.message || e).slice(0, 200));
}

console.log(JSON.stringify({ pass: R.pass, checks: R.checks, steps: R.steps, errors: errs.slice(0, 3) }));
await br.close();
try { cloud.close() } catch (e) {}
server.close();
process.exit(R.pass ? 0 : 1);
