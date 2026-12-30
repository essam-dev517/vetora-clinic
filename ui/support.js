/* «قول مشكلة»: العيادة توصّل مشكلتها لعصام من جوه البرنامج.
   الرقم مش مكتوب في الكود — بيتظبط في وضع المالك وبيتخزن في صف صاحب البرنامج (main) بس.
   الرسالة بتفتح واتساب على الرقم ده؛ مفيش تخزين في السحابة ومفيش أي بيانات عميل. */
(function () {
  "use strict";
  var PROFILE_KEY = "vetora_clinic_profile_v5"; /* الرقم جوه ملف العيادة: كائن موجود ومتزامن على main وshared */
  var LOG_KEY = "vetora_support_log_v1";       /* آخر ٥ رسايل، على الجهاز بس، مش بيتزامن */
  var VER = "v118";

  function rd(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v } catch (e) { return d } }
  function wr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch (e) { return false } }
  function phoneRec() { var p = rd(PROFILE_KEY, null); return p && p.supportPhone && p.supportPhone.phone ? p.supportPhone : null }
  function phone() { var r = phoneRec(); return r ? String(r.phone) : "" }
  /* international format: digits only after cleaning, 8–15, and never a local 0 at the front */
  function clean(v) { return String(v || "").replace(/[^0-9]/g, "") }
  function valid(v) { var d = clean(v); return d.length >= 8 && d.length <= 15 && d.charAt(0) !== "0" }
  function fmt(v) {
    var d = clean(v);
    if (!valid(d)) return "";
    return "+" + d;
  }

  var lastErr = "";
  try {
    window.addEventListener("error", function (e) {
      try { lastErr = String(e.message || "").slice(0, 120) + " @" + String(e.filename || "").split("/").pop() + ":" + String(e.lineno || "") } catch (x) {}
    });
    window.addEventListener("unhandledrejection", function (e) {
      try { lastErr = "promise: " + String((e.reason && e.reason.message) || e.reason).slice(0, 120) } catch (x) {}
    });
  } catch (e) {}

  function clinicName() {
    var p = rd("vetora_clinic_profile_v5", null);
    return (p && String(p.branchName || "").trim()) || "عيادة";
  }
  function wsTail() {
    var raw = "";
    try { raw = localStorage.getItem("vetora_workspace_code") || "" } catch (e) {}
    var v = "";
    try { v = JSON.parse(raw) } catch (e) { v = raw }
    v = String(v || "").replace(/^"|"$/g, "");
    return v ? v.slice(-6) : "—";
  }
  function devTail() {
    var v = "";
    try { v = String(localStorage.getItem("vetora_offline_dev_v1") || "").replace(/^"|"$/g, "") } catch (e) {}
    return v ? v.slice(-4) : "—";
  }
  function screenName() {
    try {
      var h = document.querySelector("h1, h2");
      var t = h && String(h.innerText || "").trim();
      if (t) return t.slice(0, 40);
    } catch (e) {}
    return String(document.title || "").slice(0, 40);
  }
  function stamp() {
    var d = new Date();
    var p = function (n) { return ("0" + n).slice(-2) };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function message(text) {
    var lines = [
      "مشكلة من " + clinicName(),
      "الكود: …" + wsTail() + " · النسخة: " + (window.__vetoraVersion || VER) + " · " + stamp(),
      "الجهاز: …" + devTail() + " · الشاشة: " + screenName(),
    ];
    if (lastErr) lines.push("آخر خطأ: " + lastErr);
    lines.push("");
    lines.push(String(text || "").trim());
    return lines.join("\n");
  }
  function logIt(txt) {
    try {
      var a = rd(LOG_KEY, []);
      if (!Array.isArray(a)) a = [];
      a.unshift({ at: new Date().toISOString(), text: txt });
      wr(LOG_KEY, a.slice(0, 5));
    } catch (e) {}
  }

  function push() {
    try {
      var off = window.__vetoraOffline;
      if (off && off.setDirty) off.setDirty();
      if (off && off.syncNow) off.syncNow("support-phone");
    } catch (e) {}
  }
  var ov = null;
  function close() { if (ov) { try { ov.remove() } catch (e) {} ov = null } }
  /* نفس قياس الشريط الأعلى: مفيش رقم ثابت، بنقيس آخر شريط ظاهر فوق ونقعد تحته */
  function baseTop() {
    var b = 8;
    try {
      if (typeof window.__vetoraTopOffset === "function") b = window.__vetoraTopOffset();
      else b = document.getElementById("vm-owner-bar") ? 84 : 8;
    } catch (e) { b = document.getElementById("vm-owner-bar") ? 84 : 8 }
    return b;
  }
  function topPad() { return (baseTop() + 44) + "px" }
  function open() {
    close();
    if (!phoneRec()) { askOwner(); return }
    ov = document.createElement("div");
    ov.id = "vt-support";
    ov.setAttribute("dir", "rtl");
    ov.style.cssText = "position:fixed;inset:0;z-index:99994;background:#020814;overflow:auto;font-family:system-ui,-apple-system,sans-serif;color:#fff;padding:16px 14px 90px";
    ov.style.paddingTop = topPad();
    ov.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">' +
      '<b style="font-size:18px">قول مشكلة</b>' +
      '<button id="vt-sup-x" style="margin-inline-start:auto;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 12px system-ui;cursor:pointer">رجوع</button>' +
      "</div>" +
      '<div style="font-size:11px;color:#94B8E8;line-height:1.9;margin-bottom:10px">اكتب اللي حصل بالعربي العادي. <b>اللي بيتبعت:</b> نص المشكلة · اسم العيادة · نسخة البرنامج · التاريخ والوقت · آخر ٤ حروف من كود الجهاز · الشاشة اللي انت فيها · آخر ٦ حروف من كود المساحة · آخر خطأ لو ظهر.<br><b>متكتبش أسماء عملاء ولا أرقام تليفونات.</b></div>' +
      '<textarea id="vt-sup-txt" rows="6" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font:600 14px/1.8 system-ui;text-align:right;outline:none" placeholder="مثال: لما بضغط طباعة الإيصال مفيش حاجة بتطلع"></textarea>' +
      '<button id="vt-sup-send" style="width:100%;margin-top:12px;background:#25D366;color:#04231A;border:0;border-radius:12px;padding:13px;font:900 15px system-ui;cursor:pointer">ابعت على واتساب</button>' +
      '<div id="vt-sup-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div>' +
      '<div style="font-size:10px;color:#5b7ba6;margin-top:14px;line-height:1.9">الرسالة مش بتتحفظ على السيرفر. آخر ٥ رسايل بتفضل على الجهاز ده بس لو حبيت تبعت تاني.</div>';
    document.body.appendChild(ov);
    ov.querySelector("#vt-sup-x").onclick = close;
    ov.querySelector("#vt-sup-send").onclick = function () {
      var t = String((ov.querySelector("#vt-sup-txt") || {}).value || "").trim();
      var err = ov.querySelector("#vt-sup-err");
      if (t.length < 5) { err.textContent = "اكتب المشكلة الأول (٥ حروف على الأقل)"; return }
      var txt = message(t);
      var url = "https://wa.me/" + phone() + "?text=" + encodeURIComponent(txt);
      logIt(txt);
      try {
        var a = document.createElement("a");
        a.href = url; a.target = "_blank"; a.rel = "noopener";
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {
        try { location.href = url } catch (x) { err.textContent = "مش قادر أفتح واتساب على الجهاز ده"; return }
      }
      close();
    };
    try { ov.querySelector("#vt-sup-txt").focus() } catch (e) {}
  }

  /* رقم الدعم: في وضع المالك بس، وبيتحفظ في صف صاحب البرنامج */
  function askOwner() {
    close();
    ov = document.createElement("div");
    ov.id = "vt-support-phone";
    ov.setAttribute("dir", "rtl");
    ov.style.cssText = "position:fixed;inset:0;z-index:99995;background:rgba(2,8,20,.94);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif";
    var cur = phoneRec();
    ov.innerHTML = '<div style="max-width:420px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:16px;padding:18px;color:#fff">' +
      '<b style="font-size:16px">رقم الدعم</b>' +
      '<div style="font-size:11px;color:#94B8E8;line-height:1.9;margin:8px 0 10px">الرقم اللي رسايل «قول مشكلة» تروح عليه، بصيغة دولية من غير + (مثال 2010…). بيتحفظ جوه بيانات العيادة، فبيوصل لكل أجهزة العيادة عشان الموظف يلاقي الزرار.</div>' +
      '<input id="vt-sup-ph" inputmode="tel" style="width:100%;box-sizing:border-box;padding:11px;border-radius:11px;border:1px solid #1E498A;background:#041129;color:#fff;font:800 15px system-ui;text-align:center;outline:none" value="' + (cur ? String(cur.phone) : "") + '" placeholder="2010…">' +
      '<div id="vt-sup-perr" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px">' +
      '<button id="vt-sup-psave" style="flex:1;background:#0077FF;color:#fff;border:0;border-radius:11px;padding:11px;font:800 13px system-ui;cursor:pointer">حفظ</button>' +
      '<button id="vt-sup-px" style="flex:1;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:11px;padding:11px;font:800 13px system-ui;cursor:pointer">إلغاء</button>' +
      "</div></div>";
    document.body.appendChild(ov);
    ov.querySelector("#vt-sup-px").onclick = close;
    ov.querySelector("#vt-sup-psave").onclick = function () {
      var v = String((ov.querySelector("#vt-sup-ph") || {}).value || "");
      var err = ov.querySelector("#vt-sup-perr");
      if (!valid(v)) { err.textContent = "الرقم مش صح — اكتبه بالكود الدولي من غير + ومن غير 0 في الأول (مثال 2010…)"; return }
      var rec = { phone: clean(v), at: new Date().toISOString() };
      try { if (typeof window.__vetoraSetProfile === "function") window.__vetoraSetProfile({ supportPhone: rec }) } catch (e) {}
      var prof = rd(PROFILE_KEY, null); if (!prof || typeof prof !== "object") prof = {};
      prof.supportPhone = rec;
      if (!wr(PROFILE_KEY, prof)) { err.textContent = "مساحة المتصفح اتملت — مش قادر أحفظ الرقم"; return }
      push();
      close();
      chrome();
    };
    try { ov.querySelector("#vt-sup-ph").focus() } catch (e) {}
  }

  /* الأزرار: «مشكلة؟» لكل اللي شغالين (وبس لو فيه رقم)، و«رقم الدعم» في وضع المالك */
  function mk(id, label, top, left, right, fn) {
    var b = document.createElement("button");
    b.id = id;
    b.setAttribute("dir", "rtl");
    b.textContent = label;
    b.style.cssText = "position:fixed;top:" + top + ";z-index:99996;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 11px system-ui;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)" + (left ? ";left:" + left : "") + (right ? ";right:" + right : "");
    b.onclick = fn;
    try { document.body.appendChild(b) } catch (e) {}
    return b;
  }
  function chrome() {
    var owner = false;
    try { owner = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()) } catch (e) { owner = false }
    var top = baseTop() + "px";
    var help = document.getElementById("vt-help-btn");
    if (phoneRec()) {
      if (!help) mk("vt-help-btn", "مشكلة؟", top, "", "14px", open);
      else help.style.top = top;
    } else if (help) { try { help.remove() } catch (e) {} }
    var ph = document.getElementById("vt-support-btn");
    if (owner) {
      if (!ph) mk("vt-support-btn", "رقم الدعم", (baseTop() + 104) + "px", "14px", "", askOwner);
      else ph.style.top = (baseTop() + 104) + "px";
    } else if (ph) { try { ph.remove() } catch (e) {} }
  }
  function url(text) { return 'https://wa.me/' + phone() + '?text=' + encodeURIComponent(message(text)) }
  window.__vetoraSupport = {
    open: open, phoneForm: askOwner, phone: phone, valid: valid, message: message, url: url,
    setPhone: function (v) {
      if (!valid(v)) return false;
      var rec = { phone: clean(v), at: new Date().toISOString() };
      var ok = true;
      /* الحالة اللي في الشاشة هي اللي بتتحفظ بعدين: نكتب فيها الأول، والتخزين يبقى نسخة */
      try { if (typeof window.__vetoraSetProfile === "function") window.__vetoraSetProfile({ supportPhone: rec }) } catch (e) {}
      var prof = rd(PROFILE_KEY, null); if (!prof || typeof prof !== "object") prof = {};
      prof.supportPhone = rec;
      ok = wr(PROFILE_KEY, prof);
      if (ok) push();
      chrome();
      return ok;
    },
    clearPhone: function () { try { var p = rd(PROFILE_KEY, null); if (p && typeof p === "object") { delete p.supportPhone; wr(PROFILE_KEY, p) } } catch (e) {} chrome(); return true },
    log: function () { return rd(LOG_KEY, []) },
    lastError: function () { return lastErr },
  };
  try { window.addEventListener("vetora-mode-changed", chrome) } catch (e) {}
  try { window.addEventListener("vetora-top-changed", chrome) } catch (e) {}
  try { window.addEventListener("load", function () { setTimeout(chrome, 700) }) } catch (e) {}
  try { if (document.readyState !== "loading") setTimeout(chrome, 900) } catch (e) {}
})();
