/* واتساب: قاعدة الرقم في مكان واحد (ui/wa-link.js) + الإيصال والتذكير بيستخدموها.
 * الرقم: ٠+١١ رقم مصري → ٢٠، ٠٠ → +، وبعدها ٨–١٥ رقم. مش صالح = مفيش فتح لواتساب ورسالة بالسبب.
 * الترميز: بنقرا اللينك الناتج نفسه ونفكّه (decodeURIComponent) — مش بنبص على النص بالعين. */
import fs from 'fs'; import http from 'http'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
/* الشاشات بتتنقل بالضغط على الأزرار جوه الصفحة، فالسويت بتحتاج سيرفر (مش file://) */
const REPO = process.env.REPO || '/downloads/repo', PORT = Number(process.env.PORT || 8830);
const TY = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent((q.url || '/').split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': TY[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-wa'));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'VET-1', date: TODAY, total: 250, paid: 250, status: 'مكتمل', clientId: 'c-ok', clientName: 'أحمد علي', items: [{ name: 'شامبو', qty: 1, price: 250 }] }]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    { id: 'c-ok', name: 'أحمد علي', phone: '01012345678', pets: [{ id: 'p1', name: 'بسبس' }] },
    { id: 'c-no', name: 'منى حسن', phone: '', pets: [{ id: 'p2', name: 'لولو' }] },
  ]));
}, todayLocal());
await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'wa-link');
await sleep(9000);

/* ---- ١) قاعدة الرقم ---- */
const cases = await p.evaluate(() => {
  const w = window.__vetoraWa;
  if (!w) return null;
  return {
    local: w.norm('01012345678'),
    plus: w.norm('+201012345678'),
    zeros: w.norm('00201012345678'),
    spaced: w.norm('0101 234 5678'),
    dashed: w.norm('010-1234-5678'),
    short: w.norm('12345'),
    letters: w.norm('abc'),
    empty: w.norm(''),
    long: w.norm('1234567890123456'),
    other: w.norm('+447700900123'),
  };
});
check('the wa module is loaded on the page', !!cases, cases);
check('٠ + ١١ رقم مصري بقت ٢٠ + الباقي', cases && cases.local === '201012345678', cases && cases.local);
check('+ في الأول بتتشال والرقم بيفضل صح', cases && cases.plus === '201012345678', cases && cases.plus);
check('٠٠ في الأول بقت +', cases && cases.zeros === '201012345678', cases && cases.zeros);
check('المسافات والشرطات مش بتكسر الرقم', cases && cases.spaced === '201012345678' && cases.dashed === '201012345678', cases && { spaced: cases.spaced, dashed: cases.dashed });
check('الرقم القصير أو الحروف أو الفاضي بيترفض', cases && cases.short === null && cases.letters === null && cases.empty === null, cases && { short: cases.short, letters: cases.letters, empty: cases.empty });
check('أكتر من ١٥ رقم بيترفض', cases && cases.long === null, cases && cases.long);
check('رقم أجنبي صالح بيفضل زي ما هو', cases && cases.other === '447700900123', cases && cases.other);

/* ---- ٢) الترميز: نفك اللينك ونقارن بالنص الأصلي ---- */
const enc = await p.evaluate(() => {
  const txt = 'فاتورة عيادة الاختبار\nالعميل: أحمد علي\nالإجمالي: 250 ج.م & ضريبة 14% #1';
  const url = window.__vetoraWa.link('01012345678', txt);
  if (!url) return null;
  const m = /^https:\/\/wa\.me\/(\d+)\?text=(.*)$/.exec(url);
  if (!m) return { url, bad: true };
  return { num: m[1], decoded: decodeURIComponent(m[2]), original: txt, rawHasSpace: /\s/.test(m[2]) };
});
check('اللينك فيه رقم العميل الدولي', enc && enc.num === '201012345678', enc && enc.num);
check('النص العربي بيرجع زي ما هو بعد فك الترميز', enc && enc.decoded === enc.original, enc && { same: enc.decoded === enc.original });
check('مفيش مسافات خام في اللينك (مش بيتقطع)', enc && enc.rawHasSpace === false, enc && enc.rawHasSpace);

/* ---- ٣) الإيصال: بيفتح برقم العميل، وبيمنع لو الرقم ناقص ---- */
await p.evaluate(() => {
  window.__opened = [];
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.href) window.__opened.push(this.href); };
  /* الإرسال بقى بيفتح بـ window.open (بعد ما الألفا كانت بتتلغي في متصفحات بتمنع التنقّل)،
     فبنلتقط الرابط من الاتنين: window.open والمتصفح اللي بيرفض (بيرجّع null) */
  window.open = function (u) { if (u) window.__opened.push(String(u)); return { opener: null } };
  window.__restoreClick = click;
});
const withPhone = await p.evaluate(() => {
  const sale = { invoiceNum: 'VET-1', date: '2026-12-26', clientId: 'c-ok', clientName: 'أحمد علي', total: 250, paid: 250, items: [{ name: 'شامبو', qty: 1, price: 250 }] };
  const ok = window.__vetoraReceiptShare(sale, null);
  return { ok, opened: window.__opened.slice(-1)[0] || null };
});
check('الإيصال بيفتح واتساب برقم العميل', withPhone.ok === true && /wa\.me\/201012345678\?text=/.test(String(withPhone.opened)), withPhone.opened && String(withPhone.opened).slice(0, 60));
const noPhone = await p.evaluate(() => {
  window.__opened = [];
  const sale = { invoiceNum: 'VET-2', date: '2026-12-26', clientId: 'c-no', clientName: 'منى حسن', total: 100, paid: 100, items: [{ name: 'علف', qty: 1, price: 100 }] };
  const ok = window.__vetoraReceiptShare(sale, null);
  const note = document.getElementById('vt-wa-note');
  return { ok, opened: window.__opened.length, note: note ? note.innerText : null };
});
check('من غير رقم: مفيش فتح لواتساب', noPhone.ok === false && noPhone.opened === 0, noPhone);
check('من غير رقم: رسالة بتقول السبب', !!noPhone.note && /مفيش رقم واتساب/.test(noPhone.note), noPhone.note);

/* ---- ٤) التذكير من ملف العميل ---- */
/* زرار «تذكير واتساب» بقى بيفتح اختيار من قوالب الواتساب الأول، وبعد الاختيار بيفتح واتساب.
   الفحوص هنا لسه بتقيس نفس الحاجة: الرقم الصحيح، والنص فيه الاسم والحيوان والعيادة، واللي ملوش رقم ما بيفتحش. */
const pickAndChoose = async (client, type) => {
  const opened = await p.evaluate((type) => {
    window.__opened = [];
    const b = document.querySelector('#vt-wa-pick button[data-wa-type="' + type + '"]');
    if (b) { b.click(); return true }
    return false;
  }, type);
  await sleep(400);
  return opened;
};
const remindOk = await p.evaluate(() => {
  window.__opened = [];
  const c = JSON.parse(localStorage.getItem('vetora_clients_v5'))[0];
  const ok = window.__vetoraWaRemind(c);
  return { ok, picker: !!document.getElementById('vt-wa-pick'), c };
});
await pickAndChoose(remindOk.c, 'followup');
const remindUrl = await p.evaluate(() => window.__opened.slice(-1)[0] || null);
const remindM = remindUrl ? /^https:\/\/wa\.me\/(\d+)\?text=(.*)$/.exec(remindUrl) : null;
const remindText = remindM ? decodeURIComponent(remindM[2]) : null;
const remindNum = remindM ? remindM[1] : null;
check('تذكير واتساب بيفتح اختيار القوالب الأول', remindOk.ok === true && remindOk.picker === true, { picker: remindOk.picker });
check('اختيار «متابعة» بيفتح واتساب برقم العميل', remindNum === '201012345678', remindNum);
check('الرسالة فيها اسم العميل واسم الحيوان والعيادة', !!remindText && /أحمد علي/.test(remindText) && /بسبس/.test(remindText) && /عيادة الاختبار/.test(remindText), remindText && remindText.slice(0, 90));
const noClient = await p.evaluate(() => {
  window.__opened = [];
  const c = JSON.parse(localStorage.getItem('vetora_clients_v5'))[1];
  const ok = window.__vetoraWaRemind(c);
  return { ok, picker: !!document.getElementById('vt-wa-pick'), c };
});
await pickAndChoose(noClient.c, 'followup');
const remindNo = await p.evaluate(() => {
  const note = document.getElementById('vt-wa-note');
  return { opened: window.__opened.length, note: note ? note.innerText : null };
});
check('تذكير من غير رقم: مفيش فتح ورسالة بالسبب', noClient.ok === true && remindNo.opened === 0 && !!remindNo.note && /مفيش رقم واتساب/.test(remindNo.note), remindNo);

/* ---- ٥) الشاشات نفسها: الزرار الموجود في الشاشة بيفتح اللينك الصح ---- */
const clickT = (re) => p.evaluate((re) => {
  const b = [...document.querySelectorAll('button')].find((x) => new RegExp(re).test((x.innerText || '').trim()) && x.getBoundingClientRect().width > 0);
  if (!b) return false; b.click(); return true;
}, re);
await p.evaluate(() => { window.__opened = []; });
const owner = await p.evaluate(() => { try { window.__vetoraMode.unlock(); return window.__vetoraMode.isOwner() } catch (e) { return false } });
check('وضع المالك اتفعّل قبل الشاشات', owner === true, owner);
await sleep(800);
const toSales = await clickT('^المبيعات والتقارير');
await sleep(2500);
check('شاشة المبيعات فيها زرار واتساب', toSales === true && (await p.evaluate(() => /واتساب/.test(document.body.innerText || ''))), toSales);
const salesClick = await clickT('^واتساب$');
await sleep(800);
const salesHref = await p.evaluate(() => (window.__opened || []).slice(-1)[0] || null);
check('زرار واتساب في شاشة المبيعات بيفتح برقم العميل', salesClick === true && /^https:\/\/wa\.me\/201012345678\?text=/.test(String(salesHref)), String(salesHref).slice(0, 70));

const toClients = await clickT('^العيادة والعملاء');
await sleep(2000);
await p.waitForFunction(() => !!document.querySelector('[data-testid="animals-guide-toggle"]'), { timeout: 15000 }).catch(() => {});
await p.evaluate(() => { const b = document.querySelector('[data-testid="animals-guide-toggle"]'); if (b) b.click() }); await sleep(1500);
/* الكارت اللي فيه «تذكير واتساب» جوه دليل الحيوانات — بندوّر جوه الشريط نفسه */
const openClient = await p.evaluate(() => {
  const t = document.querySelector('[data-testid="animals-guide-toggle"]');
  const card = t && t.parentElement;
  if (!card) return false;
  const b = [...card.querySelectorAll('button')].filter((x) => /أحمد علي/.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
  if (!b.length) return false; b[0].click(); return true;
});
await sleep(1500);
const remindClick = await clickT('^تذكير واتساب$');
await sleep(800);
const remindHref = await p.evaluate(() => (window.__opened || []).slice(-1)[0] || null);
check('ملف العميل فيه زرار تذكير واتساب وبيفتح برقمه', toClients === true && openClient === true && remindClick === true && /^https:\/\/wa\.me\/201012345678\?text=/.test(String(remindHref)), { toClients, openClient, remindClick, href: String(remindHref).slice(0, 70) });
check('no page errors', errs.length === 0, errs.slice(0, 3));

const fsmod = fs;
fsmod.writeFileSync((process.env.OUT_DIR || '/tmp') + '/wa-link.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, ...(c.ok ? {} : { detail: c.detail }) })) }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
