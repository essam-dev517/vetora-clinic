/* ضغط الفواتير: نسخة أولًا ومتحققة، وبعدين ضغط بلا فقد، وبعدين إثبات مساواة بالقرش.
 *   REPO=/tmp/fix-shift node tests/app/e2e-sales-compact.mjs
 *   MODE=offline node tests/app/e2e-sales-compact.mjs   (السحابة مرفوضة: الضغط ما يجريش)
 */
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const http = await import('http'); const fs = await import('fs'); const path = await import('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REPO = process.env.REPO || '/tmp/fix-shift';
const MODE = process.env.MODE || 'online';
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false };
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PORT = Number(process.env.PORT || (MODE === 'offline' ? 30404 : 30403));
const store = new Map();
let ONLINE = MODE !== 'offline';
const srv = http.createServer((q, r) => {
  const raw = (q.url || '/').split('?')[0];
  if (raw === '/__online') { ONLINE = true; r.writeHead(200); return r.end('ok') }
  if (raw.indexOf('/rest/v1/vetora_backup') === 0) {
    if (!ONLINE) { r.writeHead(503); return r.end('no') }
    const chunks = [];
    q.on('data', (c) => chunks.push(Buffer.from(c)));
    q.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      r.setHeader('Content-Type', 'application/json');
      if (q.method === 'POST') { try { const row = JSON.parse(body); store.set(row.id, row); return r.end(JSON.stringify([row])) } catch (e) { return r.end('[]') } }
      const id = decodeURIComponent((q.url.split('&id=eq.')[1] || '').split('&')[0]);
      const row = store.get(id);
      return r.end(JSON.stringify(row ? [row] : []));
    });
    return;
  }
  if (raw.indexOf('/rest/v1/') === 0) {
    r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return r.end(JSON.stringify([]));
  }
  if (raw.indexOf('/cloud/') === 0) { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{}') }
  let u = decodeURIComponent(raw); if (u === '/') u = '/index.html';
  const f = path.join(REPO, u);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no') }
  r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const day = (off) => { const d = new Date(Date.now() + (off || 0) * 86400000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const YDAY = day(-1), TODAY = day(0);

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 1100 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY, YDAY, PORT) => {
  const fresh = window.name !== 'vt-salesc';
  window.name = 'vt-salesc';
  if (fresh) {
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    const NAMES = ['دراي فود', 'رطب', 'شامبو', 'قطن', 'مطهر', 'علاج', 'مكملات', 'سرنجة'];
    let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const sales = [];
    for (let i = 0; i < 620; i++) {
      const lines = 1 + Math.floor(rnd() * 3), items = []; let total = 0;
      for (let l = 0; l < lines; l++) {
        const pid = 'p' + (1 + Math.floor(rnd() * 40)), qty = 1 + Math.floor(rnd() * 3);
        const price = [60, 90, 120, 150, 200, 250][Math.floor(rnd() * 6)];
        total += qty * price;
        items.push({ id: 'item-' + (1790000000000 + i * 5 + l), productId: pid, sellMode: 'unit', name: NAMES[Number(pid.slice(1)) % 8] + ' ' + pid,
          department: 'البيت شوب', subCategory: NAMES[Number(pid.slice(1)) % 8], qty, unitLabel: 'علبة', deductKgOrUnits: qty,
          unitCost: Math.round(price * 0.6), price });
      }
      const paid = rnd() > 0.2 ? total : Math.round(total / 2);
      const d = new Date(Date.now() - (620 - i) * 3600 * 1000 * 3);
      sales.push({ id: 'sale-' + (1790000000000 + i * 1000), invoiceNum: 'VET-' + (1000 + i), shiftId: String(1790000000000 + Math.floor(i / 40) * 3600000),
        visitId: '', date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16), clientId: rnd() > 0.3 ? 'c' + (1 + Math.floor(rnd() * 90)) : null,
        clientName: 'عميل ' + (1 + Math.floor(rnd() * 90)), cashierName: 'محمد', cashierId: 'st1', items,
        total, paid, remaining: total - paid, paymentMethod: 'كاش', payments: [{ method: 'كاش', amount: paid }], status: 'مكتمل' });
    }
    set('vetora_sales_v5', sales);
    set('__fix_sales', sales);
    set('vetora_workspace_code', 'vtr-qa-sc');
    set('vetora_offline_dev_v1', 'off-qa-sc');
    set('vetora_clinic_device_v1', { deviceId: 'off-qa-sc', label: 'جهاز العيادة', at: new Date().toISOString(), by: 'owner' });
    set('vetora_cloud_cfg_v5', { url: 'http://127.0.0.1:' + PORT, anonKey: 'k', enabled: true });
    set('vetora_auth_session_v1', { access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' });
    set('vetora_role_v1', 'owner');
    set('vetora_staff_v5', [{ id: 'st1', name: 'محمد', code: '1234', active: true, access: 'owner' }]);
    set('vetora_staff_signed_v1', { id: 'st1', name: 'محمد', at: new Date().toISOString() });
    set('vetora_clinic_profile_v5', { name: 'عيادة الاختبار', ownerName: 'محمد', branchName: 'عيادة الاختبار' });
    set('vetora_shift_v5', { isOpen: true, date: TODAY, openedAt: '09:00', openedAtMs: Date.now() - 3600000, openingCash: 500, history: [] });
    set('vetora_inventory_v5', [{ id: 'p1', name: 'دراي فود p1', category: 'دراي فود', quantity: 10, sellPrice: 100, buyPrice: 60 }]);
    set('vetora_clients_v5', [{ id: 'c1', name: 'عميل 1', phone: '01000000000', visits: [] }]);
    ['vetora_expenses_v5', 'vetora_payables_v5', 'vetora_movements_v1', 'vetora_grooming_v5', 'vetora_audit_log_v5', 'vetora_backups_v1'].forEach((k) => set(k, []));
  }
}, TODAY, YDAY, PORT);

const settle = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { if (await p.evaluate(() => document.readyState === 'complete' && !!document.getElementById('root'))) { await sleep(700); return true } } catch (e) {} await sleep(500) } return false };
const evalRetry = async (fn) => { for (let i = 0; i < 6; i++) { try { return await p.evaluate(fn) } catch (e) { if (!/Execution context|detached|Target closed|Cannot find context/i.test(String((e && e.message) || e))) throw e; await sleep(1200); await settle(6000) } } throw new Error('page never settled') };

await p.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
await settle(20000); await sleep(2000);

/* ١. القياس على الملف الحقيقي */
const rawBefore = await evalRetry(() => (localStorage.getItem('vetora_sales_v5') || '').length);
const audit = await evalRetry(() => window.__vetoraOffline.salesAudit());
check('١. القياس: عدد الفواتير والحجم ومتوسط البايت وأكبر الحقول والمكرر',
  audit.invoices === 620 && audit.KB > 200 && audit.avgBytes > 300 && audit.top.length > 0 && audit.duplicateIds === 0 && audit.derivableKB > 0,
  { invoices: audit.invoices, KB: audit.KB, avg: audit.avgBytes, top: audit.top.slice(0, 4), dup: audit.duplicateIds, derivableKB: audit.derivableKB });

/* ٢. الضغط (السحابة بتقبل أو بترفض حسب الوضع) */
const mig = await evalRetry(() => window.__vetoraOffline.salesMigrate());
const probe = await evalRetry(async () => {
  const raw = localStorage.getItem('vetora_sales_v5') || '';
  const fix = localStorage.getItem('__fix_sales') || '';
  let row = null;
  try { row = await window.__vetoraOffline.backupTable.get('sales-pre-c2') } catch (e) { row = { err: String(e && e.message || e) } }
  const back = row && row.payload && row.payload.salesRaw;
  return { rawLen: raw.length, fixLen: fix.length, sameLen: raw.length === fix.length, rowLen: back ? back.length : null, rowSame: back ? back === fix : null, rowErr: row && row.err };
});
const st = await evalRetry(() => {
  const raw = localStorage.getItem('vetora_sales_v5') || '[]';
  let arr = []; try { arr = JSON.parse(raw) } catch (e) {}
  const compact = !!(Array.isArray(arr) && arr[0] && Array.isArray(arr[0].items) && Array.isArray(arr[0].items[0]));
  const exp = window.__vetoraOffline.expandSales(arr);
  const sums = window.__vetoraOffline.salesSums(exp);
  const fix = JSON.parse(localStorage.getItem('__fix_sales') || '[]');
  const fixSums = window.__vetoraOffline.salesSums(fix);
  const norm = (a) => JSON.stringify(a.map((s) => ({ id: s.id, n: s.invoiceNum, d: s.date, t: s.total, p: s.paid, r: s.remaining, it: s.items.map((i) => [i.id, i.productId, i.name, i.department, i.subCategory, i.qty, i.unitLabel, i.deductKgOrUnits, i.unitCost, i.price]), py: s.payments.map((x) => [x.method, x.amount]) })));
  return { compact, sums, fixSums, same: JSON.stringify(sums) === JSON.stringify(fixSums), identical: norm(exp) === norm(fix),
    bytes: raw.length, shape: window.__vetoraOffline.salesAudit().shape, mig: window.__vetoraOffline.salesAudit().mig,
    dbg: { firstItem: Array.isArray(arr) && arr[0] ? Object.keys(arr[0]).slice(0, 6) : null, itemsIsArray: Array.isArray(arr) && arr[0] ? Array.isArray(arr[0].items) : null, meta: (() => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { shape: m.salesShape, mig: m.salesMig && m.salesMig.state } } catch (e) { return null } })() } };
});

if (MODE === 'offline') {
  /* السحابة مقطوعة: الضغط بيمشي (البوابة محلية)، والنسخة السحابية بتتسجل مؤجلة وتتعاد */
  const pend1 = await evalRetry(() => { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { pending: !!m.cloudBackupPending, state: m.salesMig && m.salesMig.state, cloud: m.salesMig && m.salesMig.cloud, dl: m.salesMig && m.salesMig.downloadRequested } });
  check('٢. والسحابة مقطوعة: الضغط مشي على النسخة المحلية، والسحابة اتسجلت مؤجلة مش مانعة',
    mig.state === 'done' && st.compact === true && pend1.pending === true && pend1.cloud === false,
    { migState: mig.state, compact: st.compact, pending: pend1.pending, cloud: pend1.cloud, cloudWhy: mig.cloudWhy, dl: pend1.dl });
  const retryOff = await evalRetry(() => window.__vetoraOffline.retryCloudBackup());
  check('٢ب. والسحابة لسه مقطوعة: إعادة المحاولة بتفشل بأمان وبتسيب المؤجل مكانه',
    /error|mismatch|no-local/.test(String(retryOff.state)), { retry: retryOff });
  await fetch('http://127.0.0.1:' + PORT + '/__online');
  const retryOn = await evalRetry(() => window.__vetoraOffline.retryCloudBackup());
  const pend2 = await evalRetry(() => { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return { pending: !!m.cloudBackupPending, cloud: m.salesMig && m.salesMig.cloud } });
  check('٢ج. لما السحابة رجعت: الصف اتحفظ واتقرأ بنفس البصمة والمؤجل اتشال',
    retryOn.state === 'ok' && pend2.pending === false && pend2.cloud === true, { retry: retryOn, pend: pend2 });
  check('٣. المساواة بالقرش', st.same === true && st.sums.count === 620, { count: st.sums.count, total: st.sums.total });
  check('٤. كل سطر صنف رجع بنفس كل حقوله', st.identical === true, { identical: st.identical });
  check('٥. الشاشة شغالة', (await evalRetry(() => (document.body.innerText || '').length)) > 40, {});
} else {
  check('٢. الضغط اشتغل بعد نسخة متحققة، والملف على الجهاز بقى مضغوط', mig.state === 'done' && st.compact === true && st.shape === 'c2',
    { state: mig.state, beforeKB: mig.beforeKB, afterKB: mig.afterKB, local: mig.local, cloud: mig.cloud, compact: st.compact, cloudWhy: mig.cloudWhy, probe });
  const pm = (st.mig || {});
  check('٢ب. النسخة موجودة ومتحققة في المكانين (IndexedDB + جدول السحابة)', pm.local === true && pm.cloud === true,
    { local: pm.local, localWhy: pm.localWhy, cloud: pm.cloud, cloudWhy: pm.cloudWhy, probe });
  check('٣. المساواة بالقرش: كل أعمدة الفلوس ومجموع كل فاتورة وعدد الفواتير', st.same === true && st.sums.count === 620,
    { before: st.fixSums && { count: st.fixSums.count, total: st.fixSums.total, paid: st.fixSums.paid, remaining: st.fixSums.remaining, payments: st.fixSums.payments },
      after: { count: st.sums.count, total: st.sums.total, paid: st.sums.paid, remaining: st.sums.remaining, payments: st.sums.payments } });
  check('٣ب. كل سطر صنف رجع بنفس كل حقوله (id/product/qty/price/cost/unit/department/subCategory/deduct) والقراءة زي الأول بالحرف', st.identical === true, { identical: st.identical });
  const again = await evalRetry(() => window.__vetoraOffline.salesMigrate());
  const bytesAfter = await evalRetry(() => (localStorage.getItem('vetora_sales_v5') || '').length);
  check('٤. الهجرة idempotent: تشغيل تاني ما بيعملش حاجة', again.state === 'done' && bytesAfter === st.bytes, { again: again.state, bytes: st.bytes, bytesAfter });
  /* مصفوفة مختلطة: نص فواتير مضغوطة ونص قديم في نفس القائمة — القارئ لازم يفهم الاتنين */
  const mixed = await evalRetry(() => {
    const cur = JSON.parse(localStorage.getItem('vetora_sales_v5') || '[]');
    const fix = JSON.parse(localStorage.getItem('__fix_sales') || '[]');
    const mix = cur.map((c, i) => (i % 2 === 0 ? c : fix[i]));
    localStorage.setItem('vetora_sales_v5', JSON.stringify(mix));
    const exp = window.__vetoraOffline.expandSales(mix);
    const sumsMix = window.__vetoraOffline.salesSums(exp);
    const sumsFix = window.__vetoraOffline.salesSums(fix);
    const allFull = exp.every((s) => Array.isArray(s.items) && s.items.every((it) => it && !Array.isArray(it) && typeof it === 'object' && 'productId' in it && 'price' in it));
    const reCompact = window.__vetoraOffline.compactSalesArr(mix);
    /* بعد الضغط الكل بيبقى مضغوط، والمهم إن فكّه تاني يرجّع نفس الحقول ونفس الأرقام */
    const reExpand = window.__vetoraOffline.expandSales(reCompact);
    const sumsRe = window.__vetoraOffline.salesSums(reExpand);
    const stillMixed = JSON.stringify(sumsRe) === JSON.stringify(sumsFix) && reExpand.every((x) => x.items.every((it) => it && !Array.isArray(it)));
    const dl = (() => { try { const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}'); return m.salesMig && m.salesMig.downloadRequested } catch (e) { return null } })();
    return { allFull, same: JSON.stringify(sumsMix) === JSON.stringify(sumsFix), mixedKept: stillMixed, dl };
  });
  check('٦. مصفوفة مختلطة (مضغوط + قديم) بتتقرأ كاملة وبتضغط من غير ما تخلط', mixed.allFull === true && mixed.same === true && mixed.mixedKept === true, mixed);
  check('٧. ملف الأمان اتطلب قبل الضغط (مش بوّابة)', mixed.dl === true, { downloadRequested: mixed.dl });
  const ui = await evalRetry(() => { const t = document.body.innerText || ''; return { hasRoot: !!document.getElementById('root'), len: t.length, hasShift: /وردية|تقفيل|فاتورة/.test(t) } });
  check('٥. الشاشة شغالة بعد التغيير (مفيش قشرة فاضية)', ui.hasRoot && ui.len > 40, ui);
}
check('٨. مفيش أخطاء JS', errs.length === 0, errs.slice(0, 4));

console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, d: c.ok ? undefined : c.detail })) }));
await br.close(); srv.close();
process.exit(R.pass ? 0 : 1);
