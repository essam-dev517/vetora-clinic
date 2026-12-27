/* staff sign-in on the shared device: whose code is it, and who is working right now.
   the clinic's own staff list is the source on the owner device; a second device reads the
   roster the owner publishes on the shared row, so a code and its revocation travel. */
window.__vetoraStaff = (function () {
  var SIGNED = "vetora_staff_signed_v1";
  var OWN = "vetora_staff_v5";
  var ROSTER = "vetora_staff_roster_v1";
  var ATT = "vetora_attendance_v1";
  function rd(k, d) {
    try {
      var v = JSON.parse(localStorage.getItem(k) || "null");
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  }
  function rows() {
    var own = rd(OWN, null);
    if (Array.isArray(own) && own.length) return own;
    var r = rd(ROSTER, null);
    return Array.isArray(r) ? r : [];
  }
  function roster() {
    return rows().filter(function (x) {
      return x && x.active !== false && String(x.code || "").length === 4;
    });
  }
  function byCode(code) {
    var c = String(code || "").replace(/[^0-9]/g, "");
    if (c.length !== 4) return null;
    var hit = roster().filter(function (x) {
      return String(x.code || "") === c;
    });
    return hit.length === 1 ? hit[0] : null;
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  /* من سجّل حضوره النهارده ولسه ما سجّلش خروج. ده سجل البرنامج نفسه، فالاسم بيفضل معروف حتى
     لو المتصفح رفض يحفظ التوقيع (مساحة مليانة) أو التوقيع اتشال من غير خروج. */
  /* علامة الخروج الصريح: لو الشخص ضغط «تسجيل خروج» النهارده، سجل الحضور مايرجّعوش تاني
     على نفس الجهاز (ده اللي كان بيخلّي اللي بعده يشتغل باسم اللي قبله). */
  var OUT = "vetora_staff_out_v1";
  function lastOut() {
    var v = rd(OUT, null);
    return v && v.id ? v : null;
  }
  function fromAttendance() {
    var a = rd(ATT, []);
    if (!Array.isArray(a)) return null;
    var t = today();
    for (var i = 0; i < a.length; i++) {
      var r = a[i];
      if (!r || r.outAt) continue;
      if (String(r.day || "") !== t) continue;
      if (!r.staffName || !r.staffId) continue;
      if (String(r.staffId) === "owner") continue;
      var o = lastOut();
      if (o && String(o.id) === String(r.staffId) && Number(r.inMs || 0) <= Number(o.at || 0)) continue;
      return { id: String(r.staffId), name: String(r.staffName), at: String(r.inAt || ""), fromAttendance: true };
    }
    return null;
  }
  var said = false;
  function notice(msg) {
    try {
      if (document.getElementById("vt-staff-notice")) return;
      var t = document.createElement("div");
      t.id = "vt-staff-notice";
      t.setAttribute("dir", "rtl");
      t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#7f1d1d;color:#fff;padding:12px 18px;border-radius:12px;font:700 13px system-ui;z-index:100002;max-width:90vw;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.5)";
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(function () { try { t.remove(); } catch (e) {} }, 8000);
    } catch (e) {}
  }
  function signed() {
    var v = rd(SIGNED, null);
    if (v && v.name) return v;
    var a = fromAttendance();
    if (!a) return null;
    try { localStorage.setItem(SIGNED, JSON.stringify(a)); } catch (e) {}
    if (!said) {
      said = true;
      notice("اسم الموظف جاي من سجل الحضور — التوقيع ما اتحفظش على الجهاز");
    }
    return a;
  }
  function setSigned(v) {
    var ok = true;
    try {
      if (v) {
        try { localStorage.removeItem(OUT); } catch (e) {}
        localStorage.setItem(SIGNED, JSON.stringify(v));
        var back = rd(SIGNED, null);
        ok = !!(back && back.name && String(back.name) === String(v.name));
      } else {
        try {
          var __cur = rd(SIGNED, null);
          localStorage.setItem(OUT, JSON.stringify({ id: __cur && __cur.id ? String(__cur.id) : "", at: Date.now() }));
        } catch (e) {}
        localStorage.removeItem(SIGNED);
      }
    } catch (e) {
      ok = false;
    }
    if (!ok) notice("مساحة المتصفح اتملت — مش قادر أحفظ اسم الموظف. الشغل ماشي، بس الاسم ممكن يتوه بعد التحديث.");
    try {
      window.dispatchEvent(new CustomEvent("vetora-staff-changed"));
    } catch (e) {}
    return ok;
  }
  function who() {
    var s = signed();
    if (s && s.name) return { id: String(s.id || ""), name: String(s.name) };
    return null;
  }
  return {
    key: SIGNED,
    all: rows,
    roster: roster,
    byCode: byCode,
    signed: signed,
    setSigned: setSigned,
    who: who,
  };
})();
