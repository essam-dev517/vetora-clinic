/* تسجيل الحالة من العميل: القسم القديم اتشال من القائمة، النوع بيتختار عند العميل،
   وكل نوع بيحتفظ بسجله وفلوسه — والزيارة المنزلية القديمة بتتفتح وتتضاف لها صور. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
check('fixture: case-flow — عميل بحيوان وزيارة عيادة وزيارة منزلية قديمة قبل أي فحص', true, { seeded: ['clients', 'visits', 'homeVisits', 'shift'] });

const ROOT = new URL('../../', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(String(req.url || '/').split('?')[0]);
  if (u.indexOf('/storage/v1/') === 0) { res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"error":"offline"}'); return }
  const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nope'); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + srv.address().port + '/';

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
const d = new Date(), T = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
await p.evaluateOnNewDocument((T) => {
  if (localStorage.getItem('__cf')) return; localStorage.setItem('__cf', '1');
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-case'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: '', anonKey: '', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193'); localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'owner' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 3600e3, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] }));
  localStorage.setItem('vetora_home_visits_v1', JSON.stringify([
    { id: 'hv-old', date: '2026-12-20', clientId: 'c-1', clientName: 'أم يوسف', petId: 'p-1', petName: 'بسبوسة', address: 'شارع ١', doctor: 'د. سارة', kind: 'كشف منزلي', fee: 300, method: 'كاش', saleIds: [], status: 'paid' },
  ]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    { id: 'c-1', name: 'أم يوسف', phone: '01012345678', balanceDue: 150, pets: [{ id: 'p-1', name: 'بسبوسة', type: 'قطة' }],
      visits: [{ id: 'vis-1', date: '2026-12-20', time: '10:00', petId: 'p-1', petName: 'بسبوسة', visitType: 'كشف بيطري', diagnosis: 'التهاب بسيط', serviceCost: 200, paidAmount: 50, remainingAmount: 150 }] },
  ]));
}, T);
await p.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(9500);

/* ١) القسم مش في القائمة */
const nav = await p.evaluate(() => {
  const t = (document.querySelector('aside') || document.querySelector('nav') || document.body).innerText || '';
  return { hasHome: /الزيارات المنزلية/.test(t), text: t.replace(/\n+/g, ' | ').slice(0, 200) };
});
check('«الزيارات المنزلية» مش موجودة في القائمة الجانبية', nav.hasHome === false, nav);

/* ٢) البانل والاختيار */
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} }); await sleep(600);
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() }); await sleep(2500);
await p.evaluate(() => { try { window.__vetoraCaseFlow.mount() } catch (e) {} }); await sleep(500);
/* بانل «تسجيل حالة» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="case-flow-toggle"]'); if (b) b.click() }); await sleep(600);
const panel = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  if (!h) return { host: false };
  const sel = h.querySelector('select');
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  set.call(sel, 'c-1'); sel.dispatchEvent(new Event('change', { bubbles: true }));
  return { host: true, title: (h.innerText || '').slice(0, 40) };
});
check('بانل «تسجيل حالة» ظاهر في شاشة العملاء', panel.host && /تسجيل حالة/.test(panel.title), panel);
await sleep(600);
const kinds = await p.evaluate(() => [...document.querySelectorAll('[data-case-kind]')].map((b) => b.getAttribute('data-case-kind')));
check('بيسأل النوع: عيادة ولا زيارة منزلية', kinds.join(',') === 'clinic,home', kinds);

/* ٣) الزيارة المنزلية القديمة بتتفتح وبتتضاف لها صورة */
await p.evaluate(() => { document.querySelector('[data-case-kind="home"]').click() }); await sleep(800);
const oldHome = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  const mounts = [...h.querySelectorAll('[data-vt-kind="home"]')].map((m) => m.getAttribute('data-vt-visit'));
  return { text: (h.innerText || '').replace(/\n+/g, ' | ').slice(0, 220), mounts, addBtns: h.querySelectorAll('button[data-vt-add]').length };
});
check('الزيارة المنزلية القديمة ظاهرة وبتتحمل صورها', oldHome.mounts.indexOf('hv-old') >= 0 && oldHome.addBtns >= 1, oldHome);

const imgAdd = await p.evaluate(async () => {
  const V = window.__vetoraVisitImages;
  const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1200;
  const cx = cv.getContext('2d'); cx.fillStyle = '#245'; cx.fillRect(0, 0, 1600, 1200);
  for (let i = 0; i < 1200; i++) { cx.fillStyle = 'hsl(' + (i % 360) + ',60%,45%)'; cx.fillRect(Math.random() * 1600, Math.random() * 1200, 16, 16) }
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.95));
  const f = new File([blob], 'old-visit.jpg', { type: 'image/jpeg' });
  const res = await V.add('hv-old', f, 'home');
  await new Promise((r) => setTimeout(r, 800));
  const hv = JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]').filter((x) => x.id === 'hv-old')[0] || {};
  return { res, images: (hv.images || []).length };
});
check('صورة بتتضاف على الزيارة المنزلية القديمة من المسار الجديد', imgAdd.res && imgAdd.res.ok && imgAdd.images === 1, imgAdd);

/* ٤) زيارة منزلية جديدة: نفس شكل الصف، ومن غير أي لمس للدرج */
const shiftBefore = await p.evaluate(() => localStorage.getItem('vetora_shift_v5'));
const created = await p.evaluate(async () => {
  document.querySelector('[data-case-new="home"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const h = document.getElementById('vt-case-flow');
  const ins = [...h.querySelectorAll('input')];
  const fee = ins.find((i) => i.type === 'number');
  const date = ins.find((i) => i.type === 'date');
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(fee, '450'); fee.dispatchEvent(new Event('input', { bubbles: true }));
  if (date) { set.call(date, '2026-12-29'); date.dispatchEvent(new Event('input', { bubbles: true })) }
  const pet = h.querySelector('select:nth-of-type(1)');
  const btn = [...h.querySelectorAll('button')].find((b) => /سجّل الزيارة/.test(b.textContent || ''));
  btn.click();
  await new Promise((r) => setTimeout(r, 900));
  /* البانل مطوي افتراضيًا: لو الحفظ أعاد بناء الصفحة، بنفتحه تاني بضغطة الزرار زي المستخدم */
  const tgl = document.querySelector('[data-testid="case-flow-toggle"]');
  const box = document.getElementById('vt-case-flow');
  if (tgl && box && !box.querySelector('select')) { tgl.click(); await new Promise((r) => setTimeout(r, 800)) }
  const hv = JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]');
  const fresh = hv[0] || {};
  return { count: hv.length, fresh, panel: (document.getElementById('vt-case-flow').innerText || '').replace(/\n+/g, ' | ').slice(0, 400) };
});
check('«زيارة جديدة» بتسجل صف بنفس الشكل (رسوم/طريقة/حالة/place=home)', created.count === 2 && created.fresh.fee === 450 && created.fresh.method === 'كاش' && created.fresh.status === 'paid' && created.fresh.place === 'home' && created.fresh.clientId === 'c-1', created.fresh);
const shiftAfter = await p.evaluate(() => localStorage.getItem('vetora_shift_v5'));
check('تسجيل الزيارة المنزلية مالمسش الدرج ولا الوردية', shiftBefore === shiftAfter, { same: shiftBefore === shiftAfter });
/* الأرقام بتتعرض بالأرقام العربية في الواجهة، فبنقيس على العدد وعلى شكل القيمة */
check('الزيارة الجديدة ظهرت في القائمة بعد الحفظ', /\(2\)/.test(created.panel) && /٤٥٠|450/.test(created.panel), created.panel);

/* ٥) العيادة زي ما هي */
await p.evaluate(() => { document.querySelector('[data-case-kind="clinic"]').click() }); await sleep(800);
const clinic = await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  const mounts = [...h.querySelectorAll('[data-vt-visit]')].map((m) => m.getAttribute('data-vt-visit'));
  return { text: (h.innerText || '').replace(/\n+/g, ' | ').slice(0, 200), mounts };
});
check('نوع «عيادة» بيعرض زيارات العيادة بسجلها وصورها', clinic.mounts.indexOf('vis-1') >= 0, clinic);
check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 3));
await br.close();
try { srv.close() } catch (e) {}
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
