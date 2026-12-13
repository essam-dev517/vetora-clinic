/* staff sign-in on the shared device: whose code is it, and who is working right now.
   the clinic's own staff list is the source on the owner device; a second device reads the
   roster the owner publishes on the shared row, so a code and its revocation travel. */
window.__vetoraStaff = (function () {
  var SIGNED = "vetora_staff_signed_v1";
  var OWN = "vetora_staff_v5";
  var ROSTER = "vetora_staff_roster_v1";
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
  function signed() {
    var v = rd(SIGNED, null);
    return v && v.name ? v : null;
  }
  function setSigned(v) {
    try {
      if (v) localStorage.setItem(SIGNED, JSON.stringify(v));
      else localStorage.removeItem(SIGNED);
    } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent("vetora-staff-changed"));
    } catch (e) {}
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
