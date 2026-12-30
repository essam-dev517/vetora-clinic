/* قوالب الواتساب: نص بيكتبه صاحب العيادة، بمتغيرات بتتبدل وقت الإرسال.
   قواعد ثابتة:
   - الإرسال يدوي دايماً: بنفتح wa.me والرسالة مكتوبة، وهو يدوس إرسال. مفيش إرسال تلقائي ومفيش إرسال جماعي.
   - متغير ناقص = الرسالة تقف وتقول إيه الناقص. ممنوع يوصل للعميل «{اسم_العميل}».
   - الشاشة في وضع المالك بس.
   - مفيش أي حاجة في Supabase: القوالب في تخزين الجهاز، وبتتحفظ كنسخة في ملف العيادة عشان لو الجهاز التاني قرأ الصف. */
(function () {
  var KEY = 'vetora_wa_templates_v1';
  var PROFILE = 'vetora_clinic_profile_v5';

  var VARS = ['اسم_العميل', 'اسم_الحيوان', 'التاريخ', 'اسم_العيادة', 'الجرعة', 'نوع_التطعيم', 'رقم_الفاتورة'];

  /* أربعة قوالب افتراضية بعربي مصري طبيعي — صاحب العيادة يعدّلهم من الشاشة */
  var DEFAULTS = [
    {
      id: 'vaccine',
      title: 'تطعيم',
      text: 'أهلاً {اسم_العميل}،\nبنفكّرك بموعد تطعيم {اسم_الحيوان} يوم {التاريخ} في {اسم_العيادة}.\nلو الميعاد مش مناسب، رد على الرسالة دي ونجرّبه في يوم تاني.',
    },
    {
      id: 'dose',
      title: 'جرعة',
      text: 'أهلاً {اسم_العميل}،\nفاكرينك بجرعة {اسم_الحيوان} ({الجرعة}) يوم {التاريخ}.\nلو محتاج تأجّل، رد علينا ونظبطها معاك.',
    },
    {
      id: 'followup',
      title: 'متابعة',
      text: 'أهلاً {اسم_العميل}،\nعامل إيه؟ بنطمن على {اسم_الحيوان} بعد الزيارة الأخيرة.\nلو فيه أي حاجة مقلقاك، رد على الرسالة دي أو عدّي علينا في {اسم_العيادة}.',
    },
    {
      id: 'absent',
      title: 'عميل غايب',
      text: 'أهلاً {اسم_العميل}،\nوحشتنا في {اسم_العيادة} — بقالنا فترة ما شفناش {اسم_الحيوان}.\nلو حابب نطمن عليه، رد علينا ونحدد ميعاد.',
    },
  ];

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

  function defaults() {
    return DEFAULTS.map(function (t) {
      return { id: t.id, title: t.title, text: t.text };
    });
  }

  /* القوالب: النسخة المحلية، ولو مش موجودة نشوف نسخة ملف العيادة، وإلا الافتراضي */
  function read() {
    var own = rd(KEY, null);
    if (Array.isArray(own) && own.length) return own;
    var p = rd(PROFILE, null) || {};
    var fromProfile = p.waTemplates;
    if (Array.isArray(fromProfile) && fromProfile.length) return fromProfile;
    return defaults();
  }

  function save(list) {
    var clean = (Array.isArray(list) ? list : []).map(function (t) {
      return {
        id: String((t && t.id) || ''),
        title: String((t && t.title) || ''),
        text: String((t && t.text) || ''),
      };
    }).filter(function (t) { return t.id });
    if (!clean.length) return false;
    var ok = wr(KEY, clean);
    /* نسخة في ملف العيادة عشان تروح مع الصف للجهاز التاني */
    try {
      var p = rd(PROFILE, null) || {};
      p.waTemplates = clean;
      wr(PROFILE, p);
    } catch (e) {}
    return ok;
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    try {
      var p = rd(PROFILE, null) || {};
      if (p.waTemplates) { delete p.waTemplates; wr(PROFILE, p) }
    } catch (e) {}
    return defaults();
  }

  function clinicName() {
    var p = rd(PROFILE, null) || {};
    return String(p.branchName || p.name || '').trim();
  }

  function petsOf(client) {
    var c = client || {};
    var pets = Array.isArray(c.pets) ? c.pets : [];
    return pets.map(function (x) { return String((x && x.name) || '').trim() }).filter(Boolean);
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  /* قيم المتغيرات من بيانات العميل + اللي بيتحدد وقت الإرسال (جرعة، تطعيم، تاريخ) */
  function values(client, extra) {
    var c = client || {};
    var x = extra || {};
    var pets = petsOf(c);
    return {
      'اسم_العميل': String(c.name || '').trim(),
      'اسم_الحيوان': pets.join(' و ') || String(x.pet || '').trim(),
      'التاريخ': String(x.date || '').trim() || today(),
      'اسم_العيادة': String(x.clinic || '').trim() || clinicName(),
      'الجرعة': String(x.dose || '').trim(),
      'نوع_التطعيم': String(x.vaccine || '').trim(),
      'رقم_الفاتورة': String(x.invoice || '').trim(),
    };
  }

  /* بيرجّع النص النهائي، أو قائمة المتغيرات الناقصة — مش بيرجّع نص فيه أقواس */
  function render(text, map) {
    var src = String(text == null ? '' : text);
    var missing = [];
    var out = src.replace(/\{([^}]+)\}/g, function (all, name) {
      var k = String(name).trim();
      var v = map && map[k];
      if (v == null || String(v).trim() === '') {
        if (missing.indexOf(k) < 0) missing.push(k);
        return '';
      }
      return String(v).trim();
    });
    if (missing.length) return { ok: false, missing: missing, text: null };
    out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { ok: true, missing: [], text: out };
  }

  function template(type) {
    var list = read();
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(type)) return list[i];
    return null;
  }

  function say(msg) {
    try {
      if (window.__vetoraWa && window.__vetoraWa.say) return window.__vetoraWa.say(msg);
    } catch (e) {}
    return false;
  }

  /* إرسال يدوي: بنجهّز النص وبنفتح wa.me. مفيش فتح لو فيه متغير ناقص أو الرقم مش صالح. */
  function send(type, client, extra) {
    var t = template(type);
    if (!t) return { ok: false, why: 'القالب مش موجود' };
    var r = render(t.text, values(client, extra));
    if (!r.ok) {
      say('الرسالة مش هتتبعت — ناقص: ' + r.missing.join('، '));
      return { ok: false, why: 'missing', missing: r.missing };
    }
    var c = client || {};
    var phone = c.phone || c.phone1 || '';
    var url = null;
    try {
      url = window.__vetoraWa && window.__vetoraWa.link ? window.__vetoraWa.link(phone, r.text) : null;
    } catch (e) {
      url = null;
    }
    if (!url) {
      say(phone ? 'رقم واتساب العميل مش صالح — صحّحه من ملف العميل' : 'مفيش رقم واتساب للعميل ده');
      return { ok: false, why: 'phone', text: r.text };
    }
    /* اللينك بيظهر دايمًا تحت كشريط صغير (مش مودال): صح لو الفتح اشتغل وصح لو لأ،
       ومش بيدّعي إن المتصفح منع حاجة لأننا مش قادرين نعرف (Brave بترجّع null والتاب بيفتح). */
    var res = false;
    try {
      if (window.__vetoraWa && window.__vetoraWa.open) res = window.__vetoraWa.open(url);
    } catch (e) { res = 'threw' }
    try {
      if (window.__vetoraWa && window.__vetoraWa.showFallback) window.__vetoraWa.showFallback(url, r.text);
    } catch (e) {}
    if (res === 'threw') say('المتصفح رفض فتح واتساب — اللينك جاهز تحت');
    return { ok: true, text: r.text, url: url, threw: res === 'threw' };
  }

  /* ---------------- اختيار القالب عند الإرسال ----------------
     زرار «تذكير واتساب» في ملف العميل بينده __vetoraWaRemind، وبنغطيه هنا:
     بيفتح اختيار من الأربعة، وبعد ما يختار بنفتح واتساب بالرسالة المتعبّية.
     الاختيار مش تخمين: التذكير القديم سطر واحد ومش بيغطي الحالات. */
  function closePicker() {
    var old = document.getElementById('vt-wa-pick');
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }
  function picker(client) {
    try {
      closePicker();
      var list = read();
      var ov = document.createElement('div');
      ov.id = 'vt-wa-pick';
      ov.setAttribute('dir', 'rtl');
      ov.style.cssText = 'position:fixed;inset:0;z-index:100004;background:rgba(2,8,20,.72);display:flex;align-items:center;justify-content:center;padding:18px';
      var box = document.createElement('div');
      box.style.cssText = 'width:min(460px,94vw);background:#061838;border:1px solid rgba(0,163,255,.45);border-radius:16px;padding:18px;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,.5)';
      box.appendChild(el('div', 'font:900 16px system-ui;margin-bottom:2px', 'ابعت إيه؟'));
      var who = String((client && client.name) || '').trim();
      box.appendChild(el('div', 'font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:12px', who ? 'العميل: ' + who : 'العميل من غير اسم — لازم اسم قبل أي رسالة'));
      list.forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-wa-type', t.id);
        b.textContent = t.title || t.id;
        b.style.cssText = 'display:block;width:100%;margin-bottom:8px;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#0A224A;color:#fff;font:800 13px system-ui;cursor:pointer;text-align:right';
        b.onclick = function () {
          closePicker();
          send(t.id, client, {});
        };
        box.appendChild(b);
      });
      var cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.id = 'vt-wa-pick-cancel';
      cancel.textContent = 'إلغاء';
      cancel.style.cssText = 'display:block;width:100%;margin-top:4px;padding:10px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer';
      cancel.onclick = closePicker;
      box.appendChild(cancel);
      ov.appendChild(box);
      ov.onclick = function (e) { if (e.target === ov) closePicker() };
      document.body.appendChild(ov);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- الشاشة: وضع المالك بس ---------------- */
  var MOUNT = 'vt-wa-tpl-mount';
  function isOwner() {
    try {
      return !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
    } catch (e) {
      return false;
    }
  }
  function staffHeading() {
    var hs = [].slice.call(document.querySelectorAll('h2'));
    for (var i = 0; i < hs.length; i++) if (/الأطباء والجرومرز/.test(hs[i].textContent || '')) return hs[i];
    return null;
  }
  function el(tag, css, text) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }
  function renderCard(host) {
    host.innerHTML = '';
    var box = el('div', 'background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:16px;margin:12px 0;color:#fff;direction:rtl');
    var h = el('div', 'font:900 15px system-ui;margin-bottom:4px', 'قوالب الواتساب');
    var p = el('div', 'font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:10px', 'اكتب الرسالة بمتغيرات زي {اسم_العميل}. الإرسال يدوي دايماً: بنفتح واتساب والرسالة مكتوبة، وانت اللي بتدوس إرسال.');
    box.appendChild(h);
    box.appendChild(p);

    var chips = el('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px');
    VARS.forEach(function (v) {
      var c = el('span', 'font:800 11px system-ui;background:rgba(0,119,255,.16);color:#7FC4FF;border:1px solid rgba(0,163,255,.35);border-radius:8px;padding:4px 8px;cursor:pointer', '{' + v + '}');
      chips.appendChild(c);
    });
    box.appendChild(chips);

    var list = read();
    var boxes = {};
    list.forEach(function (t) {
      var row = el('div', 'margin-bottom:10px');
      row.appendChild(el('div', 'font:800 12px system-ui;color:#CFE3FF;margin-bottom:4px', t.title || t.id));
      var ta = document.createElement('textarea');
      ta.value = t.text || '';
      ta.rows = 3;
      ta.setAttribute('data-tpl', t.id);
      ta.style.cssText = 'width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px/1.8 system-ui;direction:rtl';
      boxes[t.id] = ta;
      row.appendChild(ta);
      box.appendChild(row);
    });

    var bar = el('div', 'display:flex;gap:8px;margin-top:6px');
    var saveBtn = el('button', 'flex:1;padding:10px;border-radius:10px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer', 'حفظ القوالب');
    var resetBtn = el('button', 'padding:10px;border-radius:10px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer', 'رجّع الافتراضي');
    var note = el('div', 'font:800 11px system-ui;color:#34d399;margin-top:8px;min-height:16px', '');
    saveBtn.onclick = function () {
      var out = list.map(function (t) {
        return { id: t.id, title: t.title, text: boxes[t.id] ? boxes[t.id].value : t.text };
      });
      var ok = save(out);
      note.style.color = ok ? '#34d399' : '#fb7185';
      note.textContent = ok ? 'اتحفظت على الجهاز ده' : 'مش قادر أحفظ — مساحة المتصفح مليانة';
    };
    resetBtn.onclick = function () {
      reset();
      renderCard(host);
    };
    bar.appendChild(saveBtn);
    bar.appendChild(resetBtn);
    box.appendChild(bar);
    box.appendChild(note);
    host.appendChild(box);
  }
  /* نسخة ملف العيادة: البرنامج بيكتب ملف العيادة من حالته هو، فممكن يمسح نسختنا.
     بنعيد كتابتها لو اختفت، عشان تروح مع صف الحالة للجهاز التاني. */
  function mirror() {
    try {
      var own = rd(KEY, null);
      if (!Array.isArray(own) || !own.length) return;
      var p = rd(PROFILE, null) || {};
      if (!Array.isArray(p.waTemplates) || p.waTemplates.length !== own.length) {
        p.waTemplates = own;
        wr(PROFILE, p);
      }
    } catch (e) {}
  }
  function tick() {
    try {
      claimRemind();
      mirror();
      var host = document.getElementById(MOUNT);
      var h = staffHeading();
      if (!h || !isOwner()) {
        if (host && host.parentNode) host.parentNode.removeChild(host);
        return;
      }
      if (host && document.documentElement.contains(host)) return;
      var card = (h.closest && h.closest('.vetora-card')) || h.parentElement;
      if (!card || !card.parentElement) return;
      host = document.createElement('div');
      host.id = MOUNT;
      var anchor = document.getElementById('vt-accounts-mount');
      var after = (anchor && anchor.parentNode === card.parentElement) ? anchor.nextSibling : (card.nextSibling || null);
      card.parentElement.insertBefore(host, after);
      renderCard(host);
    } catch (e) {}
  }
  function claimRemind() {
    try { window.__vetoraWaRemind = picker; } catch (e) {}
  }
  function boot() {
    /* الملف بيتحمّل قبل ui/wa-link.js، فبنعيد التغطية بعد ما كل السكربتات تخلص */
    claimRemind();
    tick();
    window.addEventListener('vetora-mode-changed', tick);
    window.addEventListener('storage', tick);
    setInterval(tick, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* زرار ملف العميل: اختيار من القوالب بدل سطر واحد ثابت */
  window.__vetoraWaRemind = function (client) {
    return picker(client);
  };

  window.__vetoraWaTemplates = {
    key: KEY,
    vars: VARS,
    defaults: defaults,
    read: read,
    save: save,
    reset: reset,
    render: render,
    values: values,
    template: template,
    send: send,
    picker: picker,
    closePicker: closePicker,
    tick: tick,
  };
})();
