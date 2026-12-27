/* شريط المزامنة (مؤشر الرفع) وتراكبه مع الأشرطة اللي فوقه.
 *
 *   المشكلة اللي الملف ده بيقفلها: الشريط كان بياخد رقم ثابت (8px، و84px لو شريط وضع المالك
 *   موجود)، فكان بيركب فوق أي شريط تاني (شريط الجهاز للعرض، إشعار الاستعادة، شريط المزامنة)
 *   أو فوق زر في أعلى الصفحة زي «نهاية اليوم (تقفيل الدرج)». القياس بقى فعلي:
 *   getBoundingClientRect لأعلى عناصر ظاهرة، والشريط ينزل تحت أقصى حد سفلي + 6px.
 *
 *   وكمان: الخطأ لازم يبقى مقروء من غير الكونسول — tooltip فيه «آخر خطأ» و«النسخة»،
 *   والضغط على الشريط بيفتح لوحة فيها التفاصيل.
 *
 *   مفيش شبكة: السحابة مقفولة والـ mock مش مطلوب.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const REPO = process.env.REPO || '/downloads/repo';
const PORT = Number(process.env.PORT || 8794);
const SHOTS = process.env.SHOTS || '/downloads';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent((req.url || '/').split('?')[0]);
  if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const R = { checks: [], pass: true };
const check = (name, ok, detail) => { R.checks.push({ name, ok: !!ok, detail }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });

async function open(w, h) {
  const p = await br.newPage();
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((TODAY) => {
    localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-badge'));
    localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
    localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
    localStorage.setItem('vetora_role_v1', 'owner');
    /* المالك على الجهاز بيكتب كلمة مرور الإدارة — من غيرها الكروت مقفولة (وده المطلوب) */
    localStorage.setItem('vetora_admin_pin_v6', '482193');
    localStorage.setItem('vetora_pin_skip_v1', '1');
    localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة النور', ownerName: 'عصام', phone1: '01111111111', supportPhone: { phone: '201014450201', at: new Date().toISOString() } }));
    localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
    localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
    localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
    localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
    localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'V-1', date: TODAY, total: 200, items: [], paymentMethod: 'كاش', status: 'مكتمل' }]));
    localStorage.setItem('vetora_clients_v5', JSON.stringify([]));
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) { if (String(u).indexOf('/rest/v1/vetora_state') >= 0) this.__fake = true; return open.apply(this, arguments); };
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () { if (!this.__fake) return send.apply(this, arguments); const s = this; setTimeout(function () { Object.defineProperty(s, 'status', { value: 200, configurable: true }); Object.defineProperty(s, 'responseText', { value: '[{"payload":{}}]', configurable: true }); Object.defineProperty(s, 'readyState', { value: 4, configurable: true }); if (typeof s.onload === 'function') s.onload(); }, 100); };
    window.__failState = false;
    const native = window.fetch;
    window.fetch = function (u) {
      if (String(u).indexOf('/rest/v1/vetora_state') >= 0) {
        if (window.__failState) return Promise.reject(new Error('Failed to fetch'));
        return Promise.resolve(new Response(JSON.stringify([{ payload: {} }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return native.apply(this, arguments);
    };
  }, new Date().toISOString().slice(0, 10));
  await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await fixtureCheck(p, R, 'badge-stack');
/* الفيكستشر بيحط الدور owner في التخزين، والكروت بقت بتتفتح بوضع المالك الحقيقي (كلمة المرور) — فالتيست بيدخل كلمة المرور زي المستخدم */
await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} });
await new Promise((r) => setTimeout(r, 600));
  await new Promise((r) => setTimeout(r, 3000));
  return p;
}
const rect = (el) => (el ? { top: +el.top.toFixed(1), bottom: +el.bottom.toFixed(1), left: +el.left.toFixed(1), right: +el.right.toFixed(1), h: +el.height.toFixed(1) } : null);
const read = (p) => p.evaluate(() => {
  const g = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height }; };
  const badge = document.getElementById('vetora-net-badge');
  const end = Array.from(document.querySelectorAll('button')).filter((b) => (b.textContent || '').indexOf('نهاية اليوم (تقفيل الدرج)') >= 0)[0];
  return {
    badge: g(badge), title: badge ? badge.title : null, text: badge ? badge.textContent : null,
    ownerBar: g(document.getElementById('vm-owner-bar')),
    clinicBar: g(document.getElementById('vt-clinic-bar')),
    helpBtn: g(document.getElementById('vt-help-btn')), subsBtn: g(document.getElementById('vt-subs-btn')), supportBtn: g(document.getElementById('vt-support-btn')),
    endDay: g(end), panel: g(document.getElementById('vetora-net-panel')),
    panelText: (document.getElementById('vetora-net-panel') || {}).innerText || null,
    state: (() => { try { return window.__vetoraOffline.state() } catch (e) { return null } })(),
    err: (() => { try { return window.__vetoraOffline.meta().lastError || null } catch (e) { return null } })()
  };
});
const overlaps = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/* ١) لابتوب، شريط وضع المالك ظاهر (مقفول) + حالة خطأ حمراء */
{
  const p = await open(1280, 800);
  await p.evaluate(async () => {
    window.__failState = true;
    try { await fetch('http://127.0.0.1:8791/rest/v1/vetora_state?select=*'); } catch (e) {}
    try { window.__vetoraOffline.setDirty(); window.__vetoraOffline.syncNow('test'); } catch (e) {}
  });
  await new Promise((r) => setTimeout(r, 1200));
  const v = await read(p);
  check('حالة حمراء حقيقية (قراءة فشلت والجهاز أونلاين)', v.state === 'error' && /Failed to fetch/.test(v.err || ''), v.state + ' / ' + v.err);
  check('شريط وضع المالك ظاهر', !!v.ownerBar, JSON.stringify(rect(v.ownerBar)));
  check('الشريط نزل تحت شريط وضع المالك بالقياس', !!v.ownerBar && v.badge.top >= v.ownerBar.bottom + 5, 'badge.top=' + (v.badge && v.badge.top) + ' owner.bottom=' + (v.ownerBar && v.ownerBar.bottom));
  /* الكروت بقت بتتفتح بوضع المالك (كلمة المرور)، فالجهاز المقفول مبقاش فيه زر «نهاية اليوم».
     الفحص الأصلي بيتقاس على صفحة المالك اللي دخل كلمة المرور (تحت). */
  check('الجهاز المقفول: زر «نهاية اليوم» مش ظاهر (الكروت مقفولة)', !v.endDay, 'endDay=' + JSON.stringify(rect(v.endDay)));
  check('tooltip فيه آخر خطأ بالنص', /آخر خطأ: Failed to fetch/.test(v.title || ''), v.title);
  check('tooltip فيه رقم النسخة', /النسخة: v\d+/.test(v.title || ''), v.title);

  /* نفس القياس على جهاز المالك اللي دخل كلمة المرور: الكروت موجودة والشريط مش راكب عليها */
  await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} });
  await new Promise((r) => setTimeout(r, 900));
  const vOwn = await read(p);
  check('المالك بعد كلمة المرور: زر «نهاية اليوم» ظاهر', !!vOwn.endDay, 'endDay=' + JSON.stringify(rect(vOwn.endDay)));
  check('الشريط مش راكب على زر «نهاية اليوم (تقفيل الدرج)»', !!vOwn.endDay && !overlaps(vOwn.badge, vOwn.endDay), 'badge=' + JSON.stringify(rect(vOwn.badge)) + ' endDay=' + JSON.stringify(rect(vOwn.endDay)));
  await p.evaluate(() => { const b = document.getElementById('vetora-net-badge'); b.click(); });
  await new Promise((r) => setTimeout(r, 300));
  const v2 = await read(p);
  check('الضغط على الشريط بيفتح لوحة التفاصيل', !!v2.panel, JSON.stringify(rect(v2.panel)));
  check('اللوحة فيها نص الخطأ كامل', /Failed to fetch/.test(v2.panelText || ''), (v2.panelText || '').slice(0, 120));
  check('اللوحة تحت الشريط مش فوقه', !!v2.panel && v2.panel.top >= v2.badge.bottom, 'panel.top=' + (v2.panel && v2.panel.top) + ' badge.bottom=' + (v2.badge && v2.badge.bottom));
  await p.screenshot({ path: SHOTS + '/badge-locked-panel.png', clip: { x: 0, y: 0, width: 1280, height: 300 } });
  await p.evaluate(() => { const b = document.getElementById('vetora-net-panel'); if (b) b.remove(); });
  await p.screenshot({ path: SHOTS + '/badge-locked.png', clip: { x: 0, y: 0, width: 1280, height: 300 } });
  await p.close();
}

/* ٢) وضع المالك مفتوح: مفيش شريط وضع مالك، والشريط بيرجع لفوق + أزرار الدعم والاشتراكات */
{
  const p = await open(1280, 800);
  /* نفس اللي openOwner2 بيعمله: يشيل شريط «وضع المالك مقفول» الأول وبعدين يفتح.
     (النداء المباشر لـ unlock() لوحده بيسيب الشريط، لأن openOwner2 هو اللي بيشيله.) */
  await p.evaluate(() => { const b = document.getElementById('vm-owner-bar'); if (b) b.remove(); try { window.__vetoraMode.unlock(); } catch (e) {} });
  await new Promise((r) => setTimeout(r, 2200));
  const v = await read(p);
  check('وضع المالك مفتوح (مفيش شريط مقفول)', !v.ownerBar, JSON.stringify(rect(v.ownerBar)));
  const base = v.clinicBar ? v.clinicBar.bottom + 5 : 7;
  /* مش لازم يقف على الأساس بالظبط: لو تحته نص أو زر بينزل أكتر (بحد ٤٨px)، بس عمره ما يطلع فوقه */
  check('الشريط تحت شريط وضع المالك وتحته أي شريط ظاهر، مش فوقه', !!v.badge && v.badge.top >= base && v.badge.top <= base + 52, 'badge.top=' + (v.badge && v.badge.top) + ' base=' + base + ' clinicBar=' + JSON.stringify(rect(v.clinicBar)));
  check('زر «مشكلة؟» على نفس سطر الشريط بالقياس', !!v.helpBtn && Math.abs(v.helpBtn.top - v.badge.top) <= 2, 'help.top=' + (v.helpBtn && v.helpBtn.top) + ' badge.top=' + (v.badge && v.badge.top));
  check('زر «العيادات والاشتراكات» تحت الشريط مش فوقه', !!v.subsBtn && v.subsBtn.top >= v.badge.bottom, 'subs.top=' + (v.subsBtn && v.subsBtn.top) + ' badge.bottom=' + (v.badge && v.badge.bottom));
  check('زر «رقم الدعم» تحت زر الاشتراكات', !!v.supportBtn && !!v.subsBtn && v.supportBtn.top >= v.subsBtn.bottom - 1, 'support.top=' + (v.supportBtn && v.supportBtn.top) + ' subs.bottom=' + (v.subsBtn && v.subsBtn.bottom));
  await p.screenshot({ path: SHOTS + '/badge-owner.png', clip: { x: 0, y: 0, width: 1280, height: 300 } });
  await p.close();
}

/* ٣) شريط أعلى أطول (زي شريط «الجهاز للعرض بس» اللي بيلف سطرين): الشريط يقيس وينزل تحته */
{
  const p = await open(1280, 800);
  /* خط الأساس لازم يتقاس والشريط موجود فعلاً، وإلا المقارنة بتتم على null */
  await p.waitForFunction(() => !!document.getElementById('vetora-net-badge') && !!document.getElementById('vm-owner-bar'), { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 600));
  /* دورة تسخين: بعض الأشرطة بتظهر بعد التحميل بشوية، فخط الأساس بيتاخد بعد ما الدورة تخلص مرة */
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'qa-warm'; d.style.cssText = 'position:fixed;top:0;left:0;right:0;height:130px;z-index:2147482000'; document.body.appendChild(d); });
  await new Promise((r) => setTimeout(r, 500));
  await p.evaluate(() => { const d = document.getElementById('qa-warm'); if (d) d.remove(); });
  await new Promise((r) => setTimeout(r, 800));
  const v0 = await read(p);
  const fake = await p.evaluate(() => {
    const d = document.createElement('div');
    d.id = 'qa-tall-bar';
    d.style.cssText = 'position:fixed;top:0;left:0;right:0;height:130px;background:#4c0519;z-index:2147482000';
    document.body.appendChild(d);
    return true;
  });
  await new Promise((r) => setTimeout(r, 400));
  const v = await read(p);
  check('شريط صناعي ١٣٠px اتحط', fake, '');
  check('الشريط نزل تحت الشريط الأطول (١٣٠ + ٦)', !!v.badge && v.badge.top >= 136, 'badge.top=' + (v.badge && v.badge.top) + ' (قبل: ' + (v0.badge && v0.badge.top) + ')');
  await p.evaluate(() => { const d = document.getElementById('qa-tall-bar'); if (d) d.remove(); });
  await new Promise((r) => setTimeout(r, 400));
  const v2 = await read(p);
  check('أول ما الشريط الأطول يتشال الشريط يرجع مكانه', !!v2.badge && Math.abs(v2.badge.top - (v0.badge && v0.badge.top)) <= 1, 'badge.top=' + (v2.badge && v2.badge.top) + ' v0.top=' + (v0.badge && v0.badge.top) + ' v1.top=' + (v.badge && v.badge.top));
  await p.close();
}

/* ٤) موبايل: شريط وضع المالك بيلف سطرين، والقياس لازم يغطيه */
{
  const p = await open(430, 950);
  const v = await read(p);
  check('موبايل: شريط وضع المالك أطول من سطر', !!v.ownerBar && v.ownerBar.height > 55, JSON.stringify(rect(v.ownerBar)));
  check('موبايل: الشريط تحت شريط وضع المالك', !!v.ownerBar && v.badge.top >= v.ownerBar.bottom + 5, 'badge.top=' + (v.badge && v.badge.top) + ' owner.bottom=' + (v.ownerBar && v.ownerBar.bottom));
  await p.screenshot({ path: SHOTS + '/badge-phone.png', clip: { x: 0, y: 0, width: 430, height: 260 } });
  await p.close();
}

await br.close();
server.close();
console.log(JSON.stringify(R, null, 1));
process.exit(R.pass ? 0 : 1);
