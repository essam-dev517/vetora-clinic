/* تحذير المزامنة: كان شريط عريض قاعد فوق أول كارت ومش بيختفي.
 * دلوقتي: الشيب الثابت بيقول الحالة بكلمتين، والتحذير بيطلع توست محدود العرض فوق المكدّس،
 * بيختفي لوحده، ومرة واحدة في الجلسة.
 */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const TODAY = todayLocal();

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/tmp/sn-' + Date.now(), args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 950 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  /* سحابة مقصودة تفشل: الحالة اللي التحذير بيظهر فيها */
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:9/nope', key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234', active: true }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة الاختبار', ownerName: 'عصام', phonesCleared: true, phone1: '', phone2: '' }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_sales_v5', JSON.stringify([{ id: 's1', invoiceNum: 'V-1', date: TODAY, total: 100, items: [], status: 'مكتمل' }]));
}, TODAY);

const rects = () => p.evaluate(() => {
  const vis = (el) => { const st = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity) > 0.05 };
  const cards = [...document.querySelectorAll('.vetora-card')].filter(vis);
  const card = cards[0] ? cards[0].getBoundingClientRect() : null;
  const badge = document.getElementById('vetora-net-badge');
  const note = document.getElementById('vt-sync-note');
  const br2 = badge ? badge.getBoundingClientRect() : null;
  const nr = note ? note.getBoundingClientRect() : null;
  const ov = (a, b) => { if (!a || !b) return 0; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return (w > 0 && h > 0) ? Math.round(w * h) : 0 };
  const fixed = [...document.querySelectorAll('body *')].filter((el) => { const st = getComputedStyle(el); return (st.position === 'fixed' || st.position === 'sticky') && vis(el) && el.id !== 'vt-sync-note' })
    .map((el) => { const r = el.getBoundingClientRect(); return { id: el.id || String(el.className || '').slice(0, 24), r: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, w: r.width, txt: (el.innerText || '').slice(0, 30) } });
  const bottomStack = fixed.filter((f) => f.r.top > window.innerHeight * 0.6 && f.w < window.innerWidth * 0.9);
  return {
    vw: window.innerWidth, card: card ? { top: Math.round(card.top), left: Math.round(card.left), right: Math.round(card.right) } : null,
    badge: br2 ? { top: Math.round(br2.top), bottom: Math.round(br2.bottom), w: Math.round(br2.width), txt: (badge.innerText || '').replace(/\n+/g, ' ').slice(0, 40) } : null,
    badgeCardOverlap: card ? ov(br2, card) : null,
    note: nr ? { top: Math.round(nr.top), left: Math.round(nr.left), w: Math.round(nr.width), txt: (note.innerText || '').slice(0, 70) } : null,
    noteCardOverlap: card ? ov(nr, card) : null,
    noteBottomOverlap: bottomStack.reduce((s, f) => s + ov(nr, f.r), 0),
    bottomNames: bottomStack.map((f) => f.id),
  };
});

const waitNote = async (ms) => { for (let i = 0; i < ms / 400; i++) { const r = await rects(); if (r.note) return r; await sleep(400) } return null };

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'sync-note');
await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} });
await new Promise((r) => setTimeout(r, 600));
await p.evaluate(() => window.scrollTo(0, 0));
const seen1280 = await waitNote(20000);
check('the sync warning shows up as a note', !!seen1280, seen1280 && seen1280.note);
if (seen1280) {
  check('1280: the note is narrow, not a full-width bar', seen1280.note.w <= 560, seen1280.note.w);
  check('1280: the note does not sit on the first card', seen1280.noteCardOverlap === 0, seen1280.noteCardOverlap);
  check('1280: the note does not sit on the bottom stack', seen1280.noteBottomOverlap === 0, seen1280.noteBottomOverlap + ' ' + seen1280.bottomNames.join(','));
  check('1280: the standing chip does not sit on the first card', seen1280.badgeCardOverlap === 0, { badge: seen1280.badge, card: seen1280.card, overlap: seen1280.badgeCardOverlap });
  check('the chip says the state in two words, not the whole sentence', !!seen1280.badge && seen1280.badge.txt.length < 30 && seen1280.badge.txt.indexOf('لسه ما اترفعتش') < 0, seen1280.badge && seen1280.badge.txt);
}
/* الفوتر (اسم صاحب العيادة) لازم يفضل مقروء: التوست ياخد مكانه فوقه مش فوقه */
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await sleep(1200);
const atBottom = await p.evaluate(() => {
  const note = document.getElementById('vt-sync-note');
  const foot = document.getElementById('vt-credit-footer');
  const ov = (a, b) => { if (!a || !b) return 0; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return (w > 0 && h > 0) ? Math.round(w * h) : 0 };
  const nr = note ? note.getBoundingClientRect() : null, fr = foot ? foot.getBoundingClientRect() : null;
  return { note: nr ? { top: Math.round(nr.top), bottom: Math.round(nr.bottom) } : null, footer: fr ? { top: Math.round(fr.top), bottom: Math.round(fr.bottom) } : null, overlap: ov(nr, fr) };
});
check('1280 bottom: the note does not sit on the footer signature', atBottom.overlap === 0, atBottom);
await p.screenshot({ path: '/downloads/sync-note-bottom-1280.png' });

const gone = await (async () => { for (let i = 0; i < 40; i++) { const r = await rects(); if (!r.note) return true; await sleep(500) } return false })();
check('the note clears itself without a tap', gone, gone);

await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
const again = await waitNote(9000);
check('it does not come back in the same session', !again, again && again.note);

await p.setViewport({ width: 430, height: 950 });
await p.evaluate(() => { try { sessionStorage.removeItem('vetora_sync_note_shown_v1') } catch (e) {} });
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
/* بعد الريلود وضع المالك بيرجع مقفول (الجلسة في الذاكرة) — المالك بيدخل كلمة المرور تاني زي المستخدم */
await p.evaluate(() => { try { window.__vetoraMode.unlock(); } catch (e) {} window.scrollTo(0, 0); });
await sleep(900);
const seen430 = await waitNote(15000);
check('430: the note shows on the phone too', !!seen430, seen430 && seen430.note);
if (seen430) {
  check('430: the note is narrow', seen430.note.w <= Math.ceil(430 * 0.92) + 1, seen430.note.w);
  check('430: the note does not sit on the first card', seen430.noteCardOverlap === 0, seen430.noteCardOverlap);
  check('430: the note does not sit on the bottom stack', seen430.noteBottomOverlap === 0, seen430.noteBottomOverlap + ' ' + seen430.bottomNames.join(','));
  check('430: the standing chip does not sit on the first card', seen430.badgeCardOverlap === 0, { badge: seen430.badge, card: seen430.card, overlap: seen430.badgeCardOverlap });
}
check('no page errors', errs.length === 0, errs.slice(0, 3));

R.pageErrors = errs.slice(0, 5);
const fs = await import('node:fs');
fs.writeFileSync('/tmp/sync-note.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify({ pass: R.pass, checks: R.checks.map((c) => ({ name: c.name, ok: c.ok, detail: c.detail })) }));
await br.close();
process.exit(R.pass ? 0 : 1);
