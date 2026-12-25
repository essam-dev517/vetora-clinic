/* إثبات إن التست اشتغل على بيانات حقيقية.
 *
 * الليلة اللي فاتت تست طبع verdict «فشل» وهو شغال على ورشة فاضية، والنتيجة وصلت لصاحب العيادة
 * غلط. فمن دلوقتي كل تست بيقرا الـfixture من الـlocalStorage بعد ما الصفحة تفتح، وبيسجل رقمه
 * في نتيجة التست، ولو الـfixture فاضي التست بيفشل — مش بيعدّي على ورشة فاضية.
 */
import fs from 'fs';

export async function fixtureCheck(page, R, name, opts) {
  /* تست بيقيس دالة بحتة (بياخد كائنات ويرجّع نتيجة) مش محتاج ورشة — بس لازم يقول السبب صريح */
  if (opts && opts.pure) {
    R.checks.unshift({ name: 'fixture: ' + name + ' — pure، مفيش بيانات ورشة مطلوبة', ok: true, detail: String(opts.why || '') });
    try {
      fs.appendFileSync(process.env.FIXTURE_LOG || '/tmp/fixture-log.jsonl',
        JSON.stringify({ suite: name, at: new Date().toISOString(), pure: true, why: String(opts.why || '') }) + '\n');
    } catch (e) {}
    return null;
  }
  let c = {};
  try {
    c = await page.evaluate(() => {
      const n = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v.length : (v ? 1 : 0) } catch (e) { return -1 } };
      return {
        sales: n('vetora_sales_v5'), inventory: n('vetora_inventory_v5'), clients: n('vetora_clients_v5'),
        staff: n('vetora_staff_v5'), roster: n('vetora_staff_roster_v1'), signed: n('vetora_staff_signed_v1'),
        shift: n('vetora_shift_v5'), profile: n('vetora_clinic_profile_v5'), audit: n('vetora_audit_log_v5'),
      };
    });
  } catch (e) {
    c = { error: String(e && e.message || e).slice(0, 80) };
  }
  const total = ['sales', 'inventory', 'clients', 'staff', 'roster', 'signed'].reduce((a, k) => a + Math.max(0, Number(c[k] || 0)), 0);
  /* تست أول تشغيل: محتاجه مساحة فاضية — النجاح معناه إنها فاضية فعلًا */
  if (opts && opts.fresh) {
    const any = Object.keys(c).filter((k) => k !== 'error').reduce((a, k) => a + Math.max(0, Number(c[k] || 0)), 0);
    const okFresh = !c.error && any === 0;
    R.checks.unshift({ name: 'fixture: ' + name + ' أول تشغيل — المساحة فاضية فعلًا', ok: okFresh, detail: JSON.stringify(c) });
    if (!okFresh) R.pass = false;
    try {
      fs.appendFileSync(process.env.FIXTURE_LOG || '/tmp/fixture-log.jsonl',
        JSON.stringify({ suite: name, at: new Date().toISOString(), fresh: true, counts: c, ok: okFresh }) + '\n');
    } catch (e) {}
    return c;
  }
  const ok = !c.error && total > 0;
  R.checks.unshift({ name: 'fixture: ' + name + ' اتزرع فعلًا', ok, detail: JSON.stringify(c) });
  if (!ok) R.pass = false;
  try {
    fs.appendFileSync(process.env.FIXTURE_LOG || '/tmp/fixture-log.jsonl',
      JSON.stringify({ suite: name, at: new Date().toISOString(), counts: c, ok }) + '\n');
  } catch (e) {}
  return c;
}
