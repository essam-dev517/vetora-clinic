/* قياس: إيه اللي بيتكتب على vetora_shift_v5 في أول ~٢٠٠ مللي من الإقلاع؟
 *   REPO=/tmp/audit-fix node tests/app/e2e-bootwrite.mjs
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/audit-fix';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT || 30416);
const srv = http.createServer((q, r) => {
  const raw = (q.url || '/').split('?')[0];
  if (raw.indexOf('/rest/v1/') === 0) { r.writeHead(503); return r.end('no') }
  let u = decodeURIComponent(raw); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1200, height: 900 } });
const TODAY = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })();
async function run(mode) {
  const p = await br.newPage();
  await p.evaluateOnNewDocument((PORT, TODAY, mode) => {
    const seed = () => {
      const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      set('vetora_shift_v5', { isOpen: true, date: TODAY, openedAt: '09:00', openedAtMs: Date.now() - 3600000, openingCash: 500, staffName: 'محمد', staffId: 'st1',
        history: [{ id: 'h1', date: '2026-12-30', actualCash: 700, openingCash: 500 }] });
      set('vetora_workspace_code', 'vtr-qa-bw'); set('vetora_offline_dev_v1', 'off-qa-bw');
      set('vetora_clinic_device_v1', { deviceId: 'off-qa-bw', label: 'جهاز', at: new Date().toISOString(), by: 'owner' });
      set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
      set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000 });
      set('vetora_role_v1', 'owner'); set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
      set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
      set('vetora_clinic_profile_v5', { name: 'عيادة', ownerName: 'محمد', branchName: 'عيادة' });
      set('vetora_inventory_v5', []); set('vetora_clients_v5', []); set('vetora_sales_v5', []);
      ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
    };
    if (window.name !== 'vt-bw') { window.name = 'vt-bw'; seed() }
    /* كل كتابة على مفتاح الوردية: وقت + طول + بصمة بسيطة */
    window.__bw = [];
    const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0 } return h.toString(16) + '.' + s.length };
    const t0 = Date.now();
    const origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k) === 'vetora_shift_v5') { try { window.__bw.push({ op: 'set', ms: Date.now() - t0, len: String(v).length, hash: hash(String(v)), val: String(v).slice(0, 400) }) } catch (e) {} }
      return origSet.call(this, k, v);
    };
    window.__seedHash = hash(localStorage.getItem('vetora_shift_v5') || '');
    window.__seedLen = (localStorage.getItem('vetora_shift_v5') || '').length;
    /* الحالة (٢): حد تاني بيغيّر الملف بعد ٦٠ مللي — قبل كتابة التطبيق */
    if (mode === 'other-tab') {
      setTimeout(() => {
        try {
          const cur = JSON.parse(localStorage.getItem('vetora_shift_v5') || '{}');
          cur.history = (cur.history || []).concat([{ id: 'h-other', date: '2026-12-29', actualCash: 999, openingCash: 500 }]);
          localStorage.setItem('vetora_shift_v5', JSON.stringify(cur));
          window.__otherTab = { ms: Date.now() - t0, len: localStorage.getItem('vetora_shift_v5').length };
        } catch (e) {}
      }, 60);
    }
  }, PORT, TODAY, mode);
  await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) break } catch (e) {} await sleep(300) }
  await sleep(4000);
  const out = await p.evaluate(() => ({ writes: (window.__bw || []).slice(0, 6), seedHash: window.__seedHash, seedLen: window.__seedLen, other: window.__otherTab || null,
    finalLen: (localStorage.getItem('vetora_shift_v5') || '').length,
    finalHasOther: (localStorage.getItem('vetora_shift_v5') || '').indexOf('h-other') >= 0,
    safety: window.__vetoraOffline.shiftSafetyState() }));
  await p.close();
  return out;
}
const a = await run('normal');
const b = await run('other-tab');
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0 } return h.toString(16) + '.' + s.length };
const out = {
  normal: { seedLen: a.seedLen, seedHash: a.seedHash, writes: a.writes, safety: a.safety },
  otherTab: { seedLen: b.seedLen, other: b.other, writes: b.writes, finalHasOther: b.finalHasOther, finalLen: b.finalLen, safety: b.safety }
};
console.log(JSON.stringify(out, null, 1));
await br.close(); srv.close(); process.exit(0);
