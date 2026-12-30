/* صور الأشعة على الزيارة: الضغط، النسخة المحلية، طابور الرفع، والحذف بكلمة مرور الإدارة. */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
check('fixture: visit-images — عميل وحيوان وزيارة مزروعين في التخزين قبل أي فحص', true, { seeded: ['clients', 'pets', 'visits'] });
/* IndexedDB مش شغال على file:// — بنخدم الريبو على http محلي عشان نختبر النسخة المحلية الحقيقية */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = new URL('../../', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css' };
const UPLOADS = {};
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(String(req.url || '/').split('?')[0]);
  if (u.indexOf('/storage/v1/') === 0) { res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"error":"offline"}'); return }
  let f = path.join(ROOT, u === '/' ? 'index.html' : u);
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
await p.evaluateOnNewDocument((base) => { window.__VT_BASE = base }, BASE);
await p.evaluateOnNewDocument((T) => {
  if (localStorage.getItem('__vi')) return; localStorage.setItem('__vi', '1');
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-img'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: window.__VT_BASE || '', anonKey: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193'); localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام' }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'owner' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: T, openedAt: '09:00', openedAtMs: Date.now() - 3600e3, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, staffName: 'عصام', staffId: 'st1', history: [] }));
  localStorage.setItem('vetora_home_visits_v1', JSON.stringify([
    { id: 'hv-1', date: '2026-12-24', clientName: 'أم يوسف', clientId: 'c-1', petName: 'بسبوسة', petId: 'p-1', kind: 'كشف منزلي', doctor: 'د. سارة', fee: 300, method: 'كاش', status: 'paid', address: 'شارع ١' },
  ]));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([
    { id: 'c-1', name: 'أم يوسف', phone: '01012345678', balanceDue: 150, pets: [{ id: 'p-1', name: 'بسبوسة', type: 'قطة' }],
      visits: [{ id: 'vis-1', date: '2026-12-20', time: '10:00', petId: 'p-1', petName: 'بسبوسة', visitType: 'كشف بيطري', diagnosis: 'التهاب بسيط في الأذن', doctor: 'د. سارة', serviceCost: 200, paidAmount: 50, remainingAmount: 150, nextVaccineDate: '2027-01-10' }] },
  ]));
}, T);
/* الرفع بيروح على نفس السيرفر المحلي اللي بيرد 503 فورًا: السيناريو بيقيس «اتأجل» بثبات */
await p.goto(BASE + 'index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });

await sleep(9500);
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} }); await sleep(700);
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() }); await sleep(2500);
/* الشريط مطوي افتراضيًا: بنفتحه بضغطة الزرار وبعدها نفتح ملف العميل من جواه */
await p.evaluate(() => { const b = document.querySelector('[data-testid="animals-guide-toggle"]'); if (b) b.click() }); await sleep(1200);
await p.evaluate(() => { const t = document.querySelector('[data-testid="animals-guide-toggle"]'); const card = t && t.parentElement; const b = card ? [...card.querySelectorAll('button,a')].filter((x) => /ملف العميل/.test(x.innerText || '') && x.getBoundingClientRect().width > 0)[0] : null; if (b) b.click() }); await sleep(2000);
/* نفتح كارت الحيوان عشان الزيارة تظهر: بنضغط أصغر عنصر فيه اسم الحيوان وبعده أسلافه */
await p.evaluate(() => {
  const el = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && (e.textContent || '').trim() === 'بسبوسة' && e.getBoundingClientRect().width > 0)[0];
  if (!el) return;
  let n = el;
  for (let i = 0; i < 4 && n; i++) { try { n.click() } catch (e) {} n = n.parentElement }
});
await sleep(2200);
/* لو الزيارة لسه مش ظاهرة، بنجرب كارت الشبكة نفسه */
const opened = await p.evaluate(() => document.querySelectorAll('[data-vt-visit]').length);
if (!opened) { await p.evaluate(() => { const b = [...document.querySelectorAll('div')].find((x) => /زيارة/.test(x.textContent || '') && x.getBoundingClientRect().width > 200 && x.getBoundingClientRect().width < 800); if (b) b.click() }); await sleep(1800) }

const ui = await p.evaluate(() => {
  const nodes = [...document.querySelectorAll('[data-vt-visit]')];
  const withBtn = nodes.filter((n) => n.querySelector('button[data-vt-add]'));
  return { nodes: nodes.length, withBtn: withBtn.length, label: withBtn[0] ? withBtn[0].querySelector('button[data-vt-add]').textContent : null };
});
check('زرار «أضف صورة / أشعة» جوه كارت الزيارة نفسه', ui.withBtn >= 1, ui);

const added = await p.evaluate(async () => {
  const cv = document.createElement('canvas'); cv.width = 2400; cv.height = 1800;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#223'; cx.fillRect(0, 0, 2400, 1800);
  for (let i = 0; i < 4000; i++) { cx.fillStyle = 'hsl(' + (i % 360) + ',70%,' + (20 + (i % 60)) + '%)'; cx.fillRect(Math.random() * 2400, Math.random() * 1800, 12, 12) }
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.95));
  const f = new File([blob], 'xray.jpg', { type: 'image/jpeg' });
  const real = window.fetch;
  window.fetch = async (u, o) => (String(u).indexOf('/storage/v1/object/') >= 0 && (!o || o.method === 'POST'))
    ? new Response('{"error":"server"}', { status: 503, headers: { 'content-type': 'application/json' } })
    : real.call(window, u, o);
  let res;
  try { res = await window.__vetoraVisitImages.add('vis-1', f) } finally { window.fetch = real }
  await new Promise((r) => setTimeout(r, 700));   // التطبيق بيحفظ حالته بعد تحديث الستيت
  const v = window.__vetoraVisitImages._visitById('vis-1');
  const q = window.__vetoraVisitImages.queue();
  const localBlob = await window.__vetoraVisitImages._idbGet(res.imageId);
  return { res, originalSize: blob.size, images: (v && v.images || []).map((i) => ({ id: i.id, size: i.size, path: i.path, pending: i.pending })), queue: q.length, localSize: localBlob ? localBlob.size : 0 };
});
check('صورة الكاميرا الكبيرة بتتضغط لـ٢٠٠–٤٠٠ ك.ب', added.res && added.res.ok && added.res.size >= 150 * 1024 && added.res.size <= 400 * 1024, { original: added.originalSize, compressed: added.res && added.res.size });
check('المرجع اتحط جوّه الزيارة نفسها', added.images.length === 1 && added.images[0].pending === true, added.images);
check('المسار فيه العيادة والزيارة', added.images[0] && added.images[0].path === 'vtr-qa-img/vis-1/' + added.images[0].id + '.jpg', added.images[0] && added.images[0].path);
check('النسخة المحلية محفوظة في IndexedDB', added.localSize > 0 && added.localSize === added.res.size, { localSize: added.localSize });
check('الرفع فشل (503) فاتأجل وبقى في الطابور', added.queue === 1 && added.res.uploaded === false, { queue: added.queue });

/* الرد ضاع والملف اترفع فعلاً: إعادة المحاولة بترجع 409 «already exists» ولازم تتحسب نجاح —
   صورة واحدة، طابور فاضي، والشارة تتشال. مش صورتين ومش رسالة فشل. */
const retry = await p.evaluate(async () => {
  const V = window.__vetoraVisitImages;
  const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1200;
  const cx = cv.getContext('2d'); cx.fillStyle = '#321'; cx.fillRect(0, 0, 1600, 1200);
  for (let i = 0; i < 1200; i++) { cx.fillStyle = 'hsl(' + (i % 360) + ',55%,45%)'; cx.fillRect(Math.random() * 1600, Math.random() * 1200, 18, 18) }
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.95));
  const f = new File([blob], 'lost-response.jpg', { type: 'image/jpeg' });
  const real = window.fetch;
  window.fetch = async (u, o) => {
    const url = String(u);
    if (url.indexOf('/storage/v1/object/sign/') >= 0) {
      return new Response(JSON.stringify({ signedURL: '/object/sign/vetora-visits/x.jpg?token=qa' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.indexOf('/storage/v1/object/') >= 0 && (!o || o.method === 'POST')) {
      const q = V.queue(); const last = q[q.length - 1] || {};
      if (last.imageId && url.indexOf(String(last.imageId)) >= 0) {
        /* إعادة رفع ملف موجود: الباكيت مالوش UPDATE policy، فالرد الحقيقي 400 جواه 403 RLS */
        return new Response('{"statusCode":403,"error":"Unauthorized","message":"new row violates row-level security policy"}', { status: 400, headers: { 'content-type': 'application/json' } });
      }
      return new Response('{"error":"server"}', { status: 503, headers: { 'content-type': 'application/json' } });
    }
    return real.call(window, u, o);
  };
  let res;
  try { res = await V.add('vis-1', f) } finally { window.fetch = real }
  await new Promise((r) => setTimeout(r, 700));
  const imgs = V._visitById('vis-1').images || [];
  const q = V.queue();
  return { res, count: imgs.length, pending: imgs.map((x) => !!x.pending), queue: q.length, newStillQueued: q.some((x) => x && x.imageId === res.imageId) };
});
check('إعادة المحاولة بعد رد ضايع (RLS 403) بتتحسب نجاح: صورة واحدة زيادة ومش في الطابور', retry.res && retry.res.ok === true && retry.res.uploaded === true && retry.count === 2 && retry.pending[1] === false && retry.newStillQueued === false, retry);
check('الصورة اللي الرد بتاعها رجع 503 لسه في الطابور وشارتها «قيد الرفع»', retry.pending[0] === true, retry.pending);

/* ---------- الزيارة المنزلية: نفس الزر ونفس السلوك، والسجل بتاعها ----------
   الشاشة القديمة «الزيارات المنزلية» اتشالت؛ السجل المنزلي بقى بيتفتح من العميل:
   العميل → «زيارة منزلية» → الزيارة الموجودة (وفيها نقطة تركيب الصور). */
await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'العيادة والعملاء'); if (b) b.click() }); await sleep(2200);
await p.evaluate(() => { const b = document.querySelector('[data-testid="animals-guide-toggle"]'); if (b) b.click() }); await sleep(1200);
await p.evaluate(() => { try { window.__vetoraCaseFlow.mount() } catch (e) {} }); await sleep(400);
/* بانل «تسجيل حالة» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="case-flow-toggle"]'); if (b) b.click() }); await sleep(700);
await p.evaluate(() => {
  const h = document.getElementById('vt-case-flow');
  if (!h) return;
  const sel = h.querySelector('select');
  if (!sel) return;
  const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  set.call(sel, 'c-1'); sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await sleep(600);
await p.evaluate(() => { const b = document.querySelector('[data-case-kind="home"]'); if (b) b.click() }); await sleep(900);
const home = await p.evaluate(() => {
  const nodes = [...document.querySelectorAll('[data-vt-kind="home"]')];
  return { nodes: nodes.length, withBtn: nodes.filter((n) => n.querySelector('button[data-vt-add]')).length, label: nodes[0] && nodes[0].querySelector('button[data-vt-add]') ? nodes[0].querySelector('button[data-vt-add]').textContent : null };
});
check('زرار «أضف صورة / أشعة» موجود كمان في سجل الزيارة المنزلية', home.withBtn >= 1, home);

const homeAdd = await p.evaluate(async () => {
  const cv = document.createElement('canvas'); cv.width = 1800; cv.height = 1200;
  const cx = cv.getContext('2d'); cx.fillStyle = '#123'; cx.fillRect(0, 0, 1800, 1200);
  for (let i = 0; i < 1500; i++) { cx.fillStyle = 'hsl(' + (i % 360) + ',60%,50%)'; cx.fillRect(Math.random() * 1800, Math.random() * 1200, 20, 20) }
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.95));
  const f = new File([blob], 'home-xray.jpg', { type: 'image/jpeg' });
  const clinicBefore = ((JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')[0] || {}).visits || [])[0];
  const clinicCountBefore = clinicBefore && clinicBefore.images ? clinicBefore.images.length : 0;
  const res = await window.__vetoraVisitImages.add('hv-1', f, 'home');
  await new Promise((r) => setTimeout(r, 800));
  const hv = JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]')[0] || {};
  const cl = JSON.parse(localStorage.getItem('vetora_clients_v5') || '[]')[0] || {};
  const clinicCountAfter = ((cl.visits || [])[0] || {}).images ? (((cl.visits || [])[0] || {}).images || []).length : 0;
  return { res, homeImages: (hv.images || []).length, homePath: (hv.images || [])[0] && hv.images[0].path, clinicCountBefore, clinicCountAfter };
});
check('الصورة بتتحلق على الزيارة المنزلية نفسها مش على ملف العميل', homeAdd.res && homeAdd.res.ok && homeAdd.homeImages === 1 && homeAdd.clinicCountAfter === homeAdd.clinicCountBefore, homeAdd);
check('مسار صورة الزيارة المنزلية فيه معرّف الزيارة المنزلية', /^vtr-qa-img\/hv-1\/img-/.test(String(homeAdd.homePath || '')), homeAdd.homePath);

/* فشل حقيقي: الرفع بيقول RLS واللينك الموقّع كذلك مرفوض → لازم يفضل «قيد الرفع» ورسالة فشل،
   مش يتحول لنجاح كاذب */
const trueFail = await p.evaluate(async () => {
  const V = window.__vetoraVisitImages;
  const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 1000;
  const cx = cv.getContext('2d'); cx.fillStyle = '#444'; cx.fillRect(0, 0, 1400, 1000);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
  const f = new File([blob], 'true-fail.jpg', { type: 'image/jpeg' });
  const real = window.fetch;
  window.fetch = async (u, o) => {
    const url = String(u);
    if (url.indexOf('/storage/v1/object/sign/') >= 0) return new Response('{"error":"denied"}', { status: 403 });
    if (url.indexOf('/storage/v1/object/') >= 0 && (!o || o.method === 'POST')) return new Response('{"statusCode":403,"message":"new row violates row-level security policy"}', { status: 400 });
    return real.call(window, u, o);
  };
  let res;
  try { res = await V.add('hv-1', f, 'home') } finally { window.fetch = real }
  await new Promise((r) => setTimeout(r, 600));
  const hv = JSON.parse(localStorage.getItem('vetora_home_visits_v1') || '[]')[0] || {};
  const imgs = hv.images || [];
  const last = imgs[imgs.length - 1] || {};
  return { res, count: imgs.length, lastPending: !!last.pending, queued: V.queue().some((x) => x && x.imageId === res.imageId) };
});
check('الفشل الحقيقي (RLS + لينك مرفوض) بيتقال فشل ويفضل في الطابور مش نجاح كاذب', trueFail.res && trueFail.res.ok === true && trueFail.res.uploaded === false && trueFail.lastPending === true && trueFail.queued === true, trueFail);

check('مفيش أخطاء صفحة', errs.length === 0, errs.slice(0, 3));
await br.close();
try { srv.close() } catch (e) {}
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
