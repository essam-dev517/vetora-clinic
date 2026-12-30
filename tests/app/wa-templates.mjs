/* قوالب الواتساب: أربعة قوالب افتراضية بعربي مصري، متغيرات بتتبدل، ومتغير ناقص بيوقف الرسالة.
   الإرسال يدوي: بنفتح wa.me بس، ومفيش أي إرسال تلقائي ولا جماعي. */
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { checks: [], pass: true };
const check = (n, ok, d) => { R.checks.push({ name: n, ok: !!ok, detail: d }); if (!ok) R.pass = false; };
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 1000 } });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
await p.evaluateOnNewDocument((TODAY) => {
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-wa'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: 'http://127.0.0.1:8791', key: 'qa', enabled: false }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_admin_pin_v6', '482193');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_clinic_profile_v5', JSON.stringify({ branchName: 'عيادة النور', ownerName: 'عصام', phonesCleared: true }));
  localStorage.setItem('vetora_staff_v5', JSON.stringify([{ id: 'st1', name: 'عصام', code: '1234', active: true, access: 'employee' }]));
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'عصام', at: new Date().toISOString() }));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({ isOpen: true, date: TODAY, openedAtMs: Date.now() - 3600e3, openingCash: 500, history: [] }));
  localStorage.setItem('vetora_clients_v5', JSON.stringify([{ id: 'c1', name: 'أم يوسف', phone: '01012345678', pets: [{ id: 'p1', name: 'بسبوسة' }] }]));
  // لو البرنامج فتح واتساب من نفسه من غير ما حد يدوس، نسجّلها
  window.__opened = [];
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try { if (this.href && /wa\.me/.test(this.href)) window.__opened.push(String(this.href)) } catch (e) {}
    return undefined; // بنمنع فتح تاب حقيقي في التيست
  };
  window.__realAnchorClick = realClick;
  /* الفتح بقى بـ window.open (بعد ما الألفا كانت بتتلغي في متصفحات بتمنع التنقّل) */
  window.open = function (u) { try { if (u && /wa\.me/.test(String(u))) window.__opened.push(String(u)) } catch (e) {} return { opener: null } };
}, todayLocal());
await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await fixtureCheck(p, R, 'wa-templates');
await sleep(9000);

/* ١) الافتراضيات: أربعة قوالب، عربي مصري، فيها متغيرات */
const api = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  if (!w) return null;
  const d = w.defaults();
  return {
    count: d.length,
    ids: d.map((t) => t.id),
    titles: d.map((t) => t.title),
    hasVars: d.every((t) => /\{اسم_العميل\}/.test(t.text)),
    egyptian: d.some((t) => /أهلاً/.test(t.text)) && d.some((t) => /وحشتنا/.test(t.text)) && d.some((t) => /بنفكّرك|فاكرينك/.test(t.text)),
    vars: w.vars,
    openedOnLoad: (window.__opened || []).length,
  };
});
check('أربعة قوالب افتراضية: تطعيم/جرعة/متابعة/عميل غايب', api && api.count === 4 && api.ids.join(',') === 'vaccine,dose,followup,absent', api && api.ids);
check('كل قالب فيه {اسم_العميل} واللغة عربي مصري طبيعي', api && api.hasVars && api.egyptian, api && { hasVars: api.hasVars, egyptian: api.egyptian });
check('مفيش أي واتساب اتفتح لوحده وقت التحميل', api && api.openedOnLoad === 0, api && api.openedOnLoad);

/* ٢) الاستبدال: الاسم والتاريخ والعيادة */
const r1 = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  const t = w.template('followup');
  const v = w.template('vaccine');
  const ok = w.render(t.text, w.values({ id: 'c1', name: 'أم يوسف', pets: [{ name: 'بسبوسة' }] }, {}));
  const dated = w.render(v.text, w.values({ id: 'c1', name: 'أم يوسف', pets: [{ name: 'بسبوسة' }] }, {}));
  const miss = w.render(v.text, { 'اسم_العميل': 'أم يوسف', 'اسم_الحيوان': 'بسبوسة', 'اسم_العيادة': 'عيادة النور' });
  return { ok, dated, miss };
});
check('الرسالة النهائية فيها اسم العميل واسم الحيوان واسم العيادة', r1.ok && r1.ok.ok && /أم يوسف/.test(r1.ok.text) && /بسبوسة/.test(r1.ok.text) && /عيادة النور/.test(r1.ok.text), r1.ok && r1.ok.text);
check('التاريخ بيتحط تلقائي لو مش متحدد (تاريخ النهارده)', r1.dated && r1.dated.ok && /\d{4}-\d{2}-\d{2}/.test(r1.dated.text), r1.dated && r1.dated.text);
check('متغير ناقص = الرسالة تقف وبترجّع اسمه، ومفيش نص فيه أقواس', r1.miss && r1.miss.ok === false && r1.miss.text === null && r1.miss.missing.indexOf('التاريخ') >= 0, r1.miss);

/* ٣) الإرسال: متغير ناقص أو رقم مش صالح = مفيش فتح واتساب */
const s1 = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  window.__opened.length = 0;
  const noName = w.send('vaccine', { id: 'c2', name: '', phone: '01012345678', pets: [{ name: 'بسبوسة' }] }, {});
  const noPhone = w.send('vaccine', { id: 'c3', name: 'أم يوسف', phone: '', pets: [{ name: 'بسبوسة' }] }, { date: '2026-12-30' });
  const badPhone = w.send('vaccine', { id: 'c4', name: 'أم يوسف', phone: '123', pets: [{ name: 'بسبوسة' }] }, { date: '2026-12-30' });
  const openedAfterBad = window.__opened.slice();
  const good = w.send('vaccine', { id: 'c1', name: 'أم يوسف', phone: '01012345678', pets: [{ name: 'بسبوسة' }] }, { date: '2026-12-30' });
  return { noName, noPhone, badPhone, openedAfterBad, good, opened: window.__opened.slice() };
});
check('اسم العميل ناقص: الرسالة مش بتتبعت وبنتقول إيه الناقص', s1.noName && s1.noName.ok === false && s1.noName.why === 'missing' && s1.noName.missing.indexOf('اسم_العميل') >= 0, s1.noName);
check('مفيش رقم أو رقم مش صالح: مفيش فتح واتساب', s1.openedAfterBad.length === 0 && s1.noPhone.ok === false && s1.badPhone.ok === false, { opened: s1.openedAfterBad, noPhone: s1.noPhone.why, badPhone: s1.badPhone.why });
check('رسالة كاملة برقم صحيح: بتفتح wa.me بالرقم الدولي والنص متشفّر', s1.good && s1.good.ok === true && /^https:\/\/wa\.me\/201012345678\?text=/.test(String(s1.good.url || '')) && decodeURIComponent(String(s1.good.url || '').split('text=')[1] || '').indexOf('أم يوسف') >= 0, { url: s1.good && s1.good.url, opened: s1.opened });

/* ٣ب) زرار ملف العميل: بيغطي التذكير القديم وبيفتح اختيار من الأربعة */
const pick = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  window.__opened.length = 0;
  const isOurs = typeof window.__vetoraWaRemind === 'function' && String(window.__vetoraWaRemind).indexOf('picker') >= 0;
  const opened = window.__vetoraWaRemind({ id: 'c1', name: 'أم يوسف', phone: '01012345678', pets: [{ name: 'بسبوسة' }] });
  const box = document.getElementById('vt-wa-pick');
  const types = box ? [...box.querySelectorAll('button[data-wa-type]')].map((b) => b.getAttribute('data-wa-type')) : [];
  return { isOurs, opened, hasPicker: !!box, types, sent: window.__opened.slice() };
});
check('زرار ملف العميل بيفتح اختيار من ٤ قوالب (مش رسالة واحدة جاهزة)', pick.isOurs && pick.hasPicker && pick.types.join(',') === 'vaccine,dose,followup,absent', pick);
check('مجرد فتح الاختيار مش بيبعت حاجة', pick.sent.length === 0, pick.sent);

const chose = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  window.__opened.length = 0;
  window.__vetoraWaRemind({ id: 'c1', name: 'أم يوسف', phone: '01012345678', pets: [{ name: 'بسبوسة' }] });
  const b = document.querySelector('#vt-wa-pick button[data-wa-type="vaccine"]');
  if (!b) return { clicked: false };
  b.click();
  return { clicked: true, pickerClosed: !document.getElementById('vt-wa-pick'), opened: window.__opened.slice() };
});
const sentText = chose.opened && chose.opened.length ? decodeURIComponent(String(chose.opened[0]).split('text=')[1] || '') : '';
check('اختيار «تطعيم» بيفتح واتساب بالرسالة المتعبّية ويقفل الاختيار', chose.clicked && chose.pickerClosed && chose.opened.length === 1 && /أم يوسف/.test(sentText) && /بسبوسة/.test(sentText) && /\d{4}-\d{2}-\d{2}/.test(sentText), { chose, sentText: sentText.slice(0, 120) });

const noName = await p.evaluate(() => {
  window.__opened.length = 0;
  window.__vetoraWaRemind({ id: 'c9', name: '', phone: '01012345678', pets: [{ name: 'بسبوسة' }] });
  const b = document.querySelector('#vt-wa-pick button[data-wa-type="vaccine"]');
  if (b) b.click();
  return { opened: window.__opened.slice(), note: (document.getElementById('vt-wa-note') || {}).textContent || '' };
});
check('عميل من غير اسم: الاختيار ما بيفتحش واتساب وبيقول الناقص', noName.opened.length === 0 && /اسم_العميل/.test(noName.note), noName);

/* ٤) الشاشة: وضع المالك بس */
const locked = await p.evaluate(() => {
  try { window.__vetoraMode.lock() } catch (e) {}
  try { window.__vetoraWaTemplates.tick() } catch (e) {}
  return !!document.getElementById('vt-wa-tpl-mount');
});
const goStaff = async () => {
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,a,div')].find((x) => (x.textContent || '').trim() === 'الأطباء والجرومرز'); if (b) b.click() });
  await sleep(1500);
};
await goStaff();
const locked2 = await p.evaluate(() => !!document.getElementById('vt-wa-tpl-mount'));
check('مقفول: كارت القوالب مش موجود', locked === false && locked2 === false, { locked, locked2 });
await p.evaluate(() => { try { window.__vetoraMode.unlock() } catch (e) {} });
await sleep(600);
await goStaff();
await p.evaluate(() => { try { window.__vetoraWaTemplates.tick() } catch (e) {} });
await sleep(600);
const card = await p.evaluate(() => {
  const host = document.getElementById('vt-wa-tpl-mount');
  if (!host) return { host: false };
  const tas = [...host.querySelectorAll('textarea')];
  return { host: true, areas: tas.length, ids: tas.map((t) => t.getAttribute('data-tpl')), txt: (host.innerText || '').slice(0, 80) };
});
check('المالك: كارت القوالب ظاهر وفيه ٤ صناديق نص', card.host && card.areas === 4, card);

/* ٥) الحفظ بيفضل بعد الريلود */
await p.evaluate(() => {
  const host = document.getElementById('vt-wa-tpl-mount');
  const ta = host && host.querySelector('textarea[data-tpl="absent"]');
  if (ta) {
    const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    set.call(ta, 'أهلاً {اسم_العميل}، عدّي علينا في {اسم_العيادة} — وحشتنا.');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const b = [...document.querySelectorAll('#vt-wa-tpl-mount button')].find((x) => (x.textContent || '').includes('حفظ القوالب'));
  if (b) b.click();
});
await sleep(800);
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(9000);
const after = await p.evaluate(() => {
  const w = window.__vetoraWaTemplates;
  const t = w.template('absent');
  return { text: t && t.text, profile: (JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}').waTemplates || []).length };
});
check('القالب المعدّل بيفضل بعد الريلود', after.text === 'أهلاً {اسم_العميل}، عدّي علينا في {اسم_العيادة} — وحشتنا.', after);
check('نسخة ملف العيادة (للسحابة) موجودة بعد الحفظ', after.profile === 4, after);

check('no page errors', errs.length === 0, errs.slice(0, 3));
await br.close();
console.log(JSON.stringify(R));
process.exit(R.pass ? 0 : 1);
