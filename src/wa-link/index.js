/* رقم واتساب ولينك الرسالة: مكان واحد للتحويل والتحقق، عشان الإيصال والتذكير يستخدموا نفس القاعدة.
   القاعدة: ٠ في الأول و١١ رقم (مصري) → ٢٠ + الباقي، ٠٠ → +، وبعدها لازم ٨–١٥ رقم.
   لو الرقم مش صالح، link بترجع null — واللي بينادي هو اللي بيقول للمستخدم السبب. */
(function () {
  function norm(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    s = s.replace(/[^\d+]/g, '');
    if (s.indexOf('+') > 0) s = s.replace(/\+/g, '');
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    var d = s.replace(/^\+/, '');
    if (!/^\d+$/.test(d)) return null;
    if (/^0\d{10}$/.test(d)) d = '20' + d.slice(1);
    if (!/^\d{8,15}$/.test(d)) return null;
    return d;
  }
  function link(phone, text) {
    var n = norm(phone);
    if (!n) return null;
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(String(text == null ? '' : text));
  }
  /* الرسالة اللي بتفتح في واتساب: نص بسيط، وصاحب العيادة يقدر يعدله قبل ما يبعته */
  function clinicName() {
    try {
      var p = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || '{}') || {};
      return String(p.branchName || p.name || '').trim();
    } catch (e) { return '' }
  }
  function remindText(client, clinic) {
    var c = client || {};
    if (!String(clinic || '').trim()) clinic = clinicName();
    var name = String(c.name || '').trim();
    var pets = Array.isArray(c.pets) ? c.pets.map(function (p) { return String((p && p.name) || '').trim() }).filter(Boolean) : [];
    var who = pets.length ? ' عن ' + pets.join(' و ') : '';
    return 'أهلاً' + (name ? ' ' + name : '') + '،\n' +
      'تذكير من ' + (String(clinic || '').trim() || 'العيادة') + who + ' بموعد المتابعة.\n' +
      'لو محتاج تحدد ميعاد، رد على الرسالة دي.';
  }
  function say(msg) {
    try {
      var old = document.getElementById('vt-wa-note');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var el = document.createElement('div');
      el.id = 'vt-wa-note'; el.setAttribute('dir', 'rtl');
      el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100005;' +
        'background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.65);color:#FDE68A;border-radius:12px;' +
        'padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)';
      el.textContent = msg;
      document.body.appendChild(el);
      try { if (window.__vetoraBottom) window.__vetoraBottom.raise(el) } catch (e) {}
      setTimeout(function () { try { if (el.parentNode) el.parentNode.removeChild(el) } catch (e) {} }, 6000);
      return true;
    } catch (e) { return false }
  }
  function open(url) {
    try {
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      return true;
    } catch (e) { return false }
  }
  /* تذكير واتساب لعميل: بياخد رقمه من ملفه، ولو مش صالح مفيش فتح لواتساب ورسالة بالسبب */
  function remind(client, clinic) {
    var c = client || {};
    var ph = c.phone || c.phone1 || '';
    var url = link(ph, remindText(c, clinic));
    if (!url) { say(ph ? 'رقم واتساب العميل مش صالح — صحّحه من ملف العميل' : 'مفيش رقم واتساب للعميل — ضيفه من ملف العميل'); return false }
    return open(url);
  }
  window.__vetoraWa = { norm: norm, link: link, remindText: remindText, remind: remind, say: say, open: open };
  /* اللي بيتنادى من شاشة العميل في الـbundle */
  window.__vetoraWaRemind = function (client, clinic) { return remind(client, clinic) };
})();
