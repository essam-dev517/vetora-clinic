/* صاحب الحالة في زيارة العيادة.
   المشكلة: فورم الزيارة بيسأل عن اسم الحيوان ونوع الخدمة، ومفيش فيه أي حقل لاسم صاحب الحالة،
   والزيارة بتتحفظ جوه كارت العميل. فلو الكارت من غير اسم، الزيارة بتتحفظ باسم فاضي.
   الحل هنا من غير أي لوجيك في index.html:
   - بنمسك submit الفورم في مرحلة الـcapture قبل ما التطبيق يحفظ.
   - لو الكارت اللي بيتحفظ عليه من غير اسم، بنوقف الحفظ ونسأل «اسم صاحب الحالة» في نافذة،
     وبنكتب الاسم على الكارت، وبعدها بنكمّل الحفظ بنفس البيانات اللي اتكتبت — مفيش فقد لأي حاجة.
   - الزيارات القديمة اللي اتسجلت من غير اسم ما بتتلمسش، ومفيش اختراع أسماء.
   - ولو فيه كروت من غير اسم، بيظهر شريط في شاشة العيادة يوديه يكتبهم. */
(function () {
  var CLIENTS = 'vetora_clients_v5';
  var VISITS = 'vetora_visits_v1'; // مش مستخدم؛ الزيارات جوه كارت العميل

  function rd(k, d) {
    try {
      var v = JSON.parse(localStorage.getItem(k) || 'null');
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  }
  function wr(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch (e) {
      return false;
    }
  }
  function clients() {
    var v = rd(CLIENTS, []);
    return Array.isArray(v) ? v : [];
  }
  function petsOf(c) {
    return (Array.isArray(c && c.pets) ? c.pets : []).map(function (p) {
      return String((p && p.name) || '').trim();
    }).filter(Boolean);
  }
  /* التطبيق بيكتب قائمة العملاء من حالته هو، فأي كتابة مباشرة مننا ممكن تتمسح.
     بنحتفظ بالاسم اللي اتكتب ونعيد تثبيته لحد ما يثبت في القائمة. */
  var pendingNames = {};
  function applyPending() {
    try {
      var ids = Object.keys(pendingNames);
      if (!ids.length) return;
      var list = clients();
      var changed = false;
      list.forEach(function (c) {
        if (!c || !pendingNames[c.id]) return;
        if (String(c.name || '').trim() === pendingNames[c.id]) { delete pendingNames[c.id]; return }
        if (!String(c.name || '').trim()) { c.name = pendingNames[c.id]; changed = true }
      });
      if (changed) wr(CLIENTS, list);
      /* الفاتورة بتتكتب من حالة التطبيق قبل ما الاسم يوصلها، فبنصلّح اسم صاحب الحالة
         في أي فاتورة اتعملت للكارت ده واسمها فاضي. المبلغ والتاريخ ومفيش أي حاجة تانية بتتلمس. */
      try {
        var SALES = 'vetora_sales_v5';
        var sales = rd(SALES, []);
        if (Array.isArray(sales) && sales.length) {
          var fixed = false;
          sales = sales.map(function (x) {
            if (!x) return x;
            var nm = pendingNames[String(x.clientId || '')];
            if (nm && !String(x.clientName || '').trim()) { fixed = true; return Object.assign({}, x, { clientName: nm }) }
            return x;
          });
          if (fixed) wr(SALES, sales);
        }
      } catch (e) {}
    } catch (e) {}
  }

  function nameless() {
    return clients().filter(function (c) { return c && !String(c.name || '').trim(); });
  }

  /* اسم الحيوان من الفورم: بنقرا الحقل اللي جنبه ليبل «اسم الحيوان» */
  function petFromForm(form) {
    try {
      var labels = [].slice.call(form.querySelectorAll('label'));
      for (var i = 0; i < labels.length; i++) {
        if (!/اسم الحيوان/.test(labels[i].textContent || '')) continue;
        var box = labels[i].parentNode;
        var inp = box && box.querySelector('input,select');
        if (inp && inp.value) return String(inp.value).trim();
      }
    } catch (e) {}
    return '';
  }
  function isVisitForm(form) {
    try {
      var t = form.innerText || '';
      return /اسم الحيوان/.test(t) && /نوع الخدمة|نوع الزيارة|التشخيص/.test(t);
    } catch (e) {
      return false;
    }
  }
  /* الكارت اللي الزيارة بتروح عليه: كارت من غير اسم وليه حيوان بنفس الاسم */
  function targetFor(petName) {
    var list = nameless();
    if (petName) {
      /* اسم الحيوان بيحدد الكارت: لو مش موجود في كارت من غير اسم، يبقى الزيارة مش عليه */
      var hit = list.filter(function (c) { return petsOf(c).indexOf(petName) >= 0; });
      return hit.length === 1 ? hit[0] : null;
    }
    return list.length === 1 ? list[0] : null;
  }

  function say(msg, bad) {
    try {
      var old = document.getElementById('vt-vo-note');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var el = document.createElement('div');
      el.id = 'vt-vo-note';
      el.setAttribute('dir', 'rtl');
      el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100006;' +
        'background:' + (bad ? 'rgba(127,29,29,.97)' : 'rgba(6,24,56,.97)') + ';border:1px solid ' + (bad ? 'rgba(251,113,133,.6)' : 'rgba(0,163,255,.5)') + ';color:#fff;' +
        'border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)';
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(function () { try { if (el.parentNode) el.parentNode.removeChild(el) } catch (e) {} }, 6000);
      return true;
    } catch (e) { return false; }
  }

  /* نافذة الاسم: مطلوبة، وبتتحفظ على الكارت */
  function ask(client, onDone) {
    var old = document.getElementById('vt-vo-ask');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ov = document.createElement('div');
    ov.id = 'vt-vo-ask';
    ov.setAttribute('dir', 'rtl');
    ov.style.cssText = 'position:fixed;inset:0;z-index:100007;background:rgba(2,8,20,.78);display:flex;align-items:center;justify-content:center;padding:18px';
    var box = document.createElement('div');
    box.style.cssText = 'width:min(460px,94vw);background:#061838;border:1px solid rgba(0,163,255,.45);border-radius:16px;padding:18px;color:#fff';
    var h = document.createElement('div');
    h.style.cssText = 'font:900 16px system-ui;margin-bottom:4px';
    h.textContent = 'اسم صاحب الحالة';
    var p = document.createElement('div');
    p.style.cssText = 'font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:10px';
    p.textContent = 'الكارت ده من غير اسم صاحب حالة. اكتبه وهنكمّل حفظ الزيارة زي ما هي — مفيش حاجة اتكتبت هتضيع.';
    var inp = document.createElement('input');
    inp.id = 'vt-vo-name';
    inp.type = 'text';
    inp.placeholder = 'اكتب اسم صاحب الحالة';
    inp.style.cssText = 'width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font:800 14px system-ui;text-align:right';
    var err = document.createElement('div');
    err.id = 'vt-vo-err';
    err.style.cssText = 'font:800 11px system-ui;color:#fb7185;min-height:16px;margin:6px 0';
    var go = document.createElement('button');
    go.id = 'vt-vo-save';
    go.type = 'button';
    go.textContent = 'احفظ الاسم وكمّل';
    go.style.cssText = 'width:100%;padding:12px;border-radius:12px;border:0;background:#0077FF;color:#fff;font:900 13px system-ui;cursor:pointer';
    var cancel = document.createElement('button');
    cancel.id = 'vt-vo-cancel';
    cancel.type = 'button';
    cancel.textContent = 'إلغاء';
    cancel.style.cssText = 'width:100%;margin-top:8px;padding:10px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer';
    function shut() { try { ov.remove() } catch (e) {} }
    go.onclick = function () {
      var nm = String(inp.value || '').trim();
      if (!nm) { err.textContent = 'اكتب اسم صاحب الحالة الأول'; return }
      var list = clients().map(function (c) {
        return String(c && c.id) === String(client.id) ? Object.assign({}, c, { name: nm, nameSetAt: new Date().toISOString() }) : c;
      });
      if (!wr(CLIENTS, list)) { err.textContent = 'مش قادر أحفظ — مساحة المتصفح مليانة'; return }
      pendingNames[String(client.id)] = nm;
      shut();
      say('اتحفظ اسم صاحب الحالة: ' + nm, false);
      try { window.dispatchEvent(new CustomEvent('vetora-visit-owner-saved', { detail: { clientId: client.id, name: nm } })) } catch (e) {}
      if (typeof onDone === 'function') onDone(nm);
    };
    cancel.onclick = shut;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.onclick() } });
    box.appendChild(h);
    box.appendChild(p);
    box.appendChild(inp);
    box.appendChild(err);
    box.appendChild(go);
    box.appendChild(cancel);
    ov.appendChild(box);
    ov.onclick = function (e) { if (e.target === ov) shut() };
    document.body.appendChild(ov);
    setTimeout(function () { try { inp.focus() } catch (e) {} }, 60);
    return true;
  }

  /* اعتراض الحفظ: بنوقف، بنسأل، وبنعيد نفس الـsubmit بعد ما الاسم يتكتب */
  var bypass = false;
  function onCaptureSubmit(ev) {
    if (bypass) { bypass = false; return }
    var form = ev.target;
    if (!form || form.tagName !== 'FORM' || !isVisitForm(form)) return;
    var pet = petFromForm(form);
    var client = targetFor(pet);
    if (!client) return; /* الكارت ليه اسم، أو مش قادر أحدده — منوقفش شغل حقيقي */
    ev.preventDefault();
    ev.stopPropagation();
    ask(client, function () {
      try {
        bypass = true;
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
        else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } catch (e) {}
    });
  }

  /* شريط للكروت القديمة اللي من غير اسم: مكان يكتبه من غير ما يخرج من شغله */
  var BAR = 'vt-vo-bar';
  function tickBar() {
    try {
      var host = document.getElementById(BAR);
      var list = nameless();
      var withVisits = list.filter(function (c) { return (Array.isArray(c.visits) && c.visits.length) || (Array.isArray(c.pets) && c.pets.length) });
      if (!withVisits.length) { if (host) host.remove(); return }
      if (host) { host.setAttribute('data-n', String(withVisits.length)); return }
      var bar = document.createElement('div');
      bar.id = BAR;
      bar.setAttribute('dir', 'rtl');
      bar.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:100003;max-width:min(520px,92vw);background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.6);color:#FDE68A;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;cursor:pointer;box-shadow:0 10px 26px rgba(0,0,0,.45)';
      bar.textContent = 'فيه ' + withVisits.length + ' كارت من غير اسم صاحب حالة — اضغط تكتبه';
      bar.onclick = function () {
        var first = withVisits[0];
        ask(first, function () { try { bar.remove() } catch (e) {} ; tickBar(); });
      };
      document.body.appendChild(bar);
    } catch (e) {}
  }

  function boot() {
    document.addEventListener('submit', onCaptureSubmit, true);
    setInterval(function () { applyPending(); tickBar(); }, 1000);
    applyPending();
    tickBar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__vetoraVisitOwner = {
    nameless: nameless,
    ask: ask,
    targetFor: targetFor,
    petFromForm: petFromForm,
    tickBar: tickBar,
    applyPending: applyPending,
    pendingNames: pendingNames,
  };
})();
