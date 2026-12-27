/* built from src/roles/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/roles/index.js
  (function() {
    var KEY = "vetora_role_v1";
    function norm(v) {
      var s = String(v == null ? "" : v).trim().toLowerCase();
      if (s === "owner") return "owner";
      if (s === "doctor" || s === "vet" || s === "vetdoctor") return "doctor";
      if (s === "assistant" || s === "helper") return "assistant";
      return "employee";
    }
    function read() {
      try {
        return norm(localStorage.getItem(KEY));
      } catch (e) {
        return "employee";
      }
    }
    function set(v) {
      var r = norm(v);
      try {
        localStorage.setItem(KEY, r);
        return r;
      } catch (e) {
        return null;
      }
    }
    function fromMembership(rows, clinicId) {
      var list = Array.isArray(rows) ? rows : [];
      var want = String(clinicId || "").trim();
      var mine = list.filter(function(r) {
        return !want || String(r && r.clinic_id || "") === want;
      });
      if (!mine.length) return null;
      var roles = mine.map(function(r) {
        return norm(r && r.role);
      });
      if (roles.indexOf("owner") >= 0) return "owner";
      if (roles.indexOf("doctor") >= 0) return "doctor";
      if (roles.indexOf("assistant") >= 0) return "assistant";
      return "employee";
    }
    function label(role) {
      var r = norm(role == null ? read() : role);
      if (r === "owner") return "جهاز المالك";
      if (r === "doctor") return "جهاز دكتور";
      if (r === "assistant") return "جهاز مساعد";
      return "جهاز موظف";
    }
    function showMoney() {
      try {
        if (window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()) return true;
        return read() === "employee";
      } catch (e) {
        return true;
      }
    }
    window.__vetoraRoles = { key: KEY, norm, read, set, fromMembership, label, showMoney };
  })();
})();
