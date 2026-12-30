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
  /* فتح واتساب: window.open وبعدين فحص النتيجة. الألفا اللي كانت بتتشال في نفس اللحظة
     كانت بتتلغي في متصفحات بتمنع التنقّل البرمجي (Brave shields مثلاً) وترجع true كدّب. */
  /* بترجّع true لو الفتح رجّع نافذة، 'refused' لو رجّع null (Brave: التاب بيفتح وبترجّع null)،
     و'threw' لو رمى استثناء — الحالة الوحيدة اللي بنقول فيها للمستخدم إن المتصفح رفض. */
  function open(url) {
    try {
      var w = window.open(url, '_blank', 'noopener');
      if (w) { try { w.opener = null } catch (e) {} return true }
      return 'refused';
    } catch (e) { return 'threw' }
  }
  /* fallback ثابت: شريط صغير مش مودال، بيتعرض في كل الأحوال — مش بيدّعي إن المتصفح منع حاجة،
     وبيبقى مفيد لو الفتح اشتغل أو لأ. */
  function showFallback(url, text) {
    try {
      var old = document.getElementById('vt-wa-fallback');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var bar = document.createElement('div');
      bar.id = 'vt-wa-fallback';
      bar.setAttribute('dir', 'rtl');
      bar.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:100005;' +
        'max-width:min(560px,94vw);background:#061838;border:1px solid rgba(37,211,102,.5);border-radius:12px;' +
        'padding:8px 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.45);font:800 12px system-ui';
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.id = 'vt-wa-fallback-link';
      a.style.cssText = 'color:#25D366;text-decoration:none;font:900 12px system-ui';
      a.textContent = 'لو واتساب مش مفتوح، دوس هنا';
      bar.appendChild(a);
      var cp = document.createElement('button');
      cp.type = 'button'; cp.id = 'vt-wa-fallback-copy';
      cp.style.cssText = 'padding:5px 10px;border-radius:9px;border:1px solid #1E498A;background:#0A224A;color:#94B8E8;font:800 11px system-ui;cursor:pointer';
      cp.textContent = 'انسخ الرسالة';
      cp.onclick = function () {
        var done = function () { cp.textContent = 'اتنسخ ✓' };
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(String(text || '')).then(done, done); return }
        } catch (e) {}
        try {
          var ta = document.createElement('textarea'); ta.value = String(text || ''); document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy') } catch (e) {}
          ta.remove(); done();
        } catch (e) {}
      };
      bar.appendChild(cp);
      var x = document.createElement('button');
      x.type = 'button'; x.id = 'vt-wa-fallback-close';
      x.style.cssText = 'padding:5px 8px;border-radius:9px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 11px system-ui;cursor:pointer';
      x.textContent = '×';
      x.onclick = function () { try { bar.remove() } catch (e) {} };
      bar.appendChild(x);
      document.body.appendChild(bar);
      try { setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar) }, 30000) } catch (e) {}
      return true;
    } catch (e) { return false }
  }
  function remind(client, clinic) {
    var c = client || {};
    var ph = c.phone || c.phone1 || '';
    var url = link(ph, remindText(c, clinic));
    if (!url) { say(ph ? 'رقم واتساب العميل مش صالح — صحّحه من ملف العميل' : 'مفيش رقم واتساب للعميل — ضيفه من ملف العميل'); return false }
    var opened = false, threw = false;
    try { opened = open(url) } catch (e) { threw = true }
    showFallback(url, remindText(c, clinic));
    if (threw) say('المتصفح رفض فتح واتساب — اللينك جاهز تحت');
    return true;
  }
  window.__vetoraWa = { norm: norm, link: link, remindText: remindText, remind: remind, say: say, open: open, showFallback: showFallback };
  /* اللي بيتنادى من شاشة العميل في الـbundle */
  window.__vetoraWaRemind = function (client, clinic) { return remind(client, clinic) };
})();
