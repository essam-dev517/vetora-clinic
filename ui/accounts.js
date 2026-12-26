/* built from src/accounts/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/accounts/index.js
  (function() {
    var ROSTER = "vetora_staff_roster_v1", STAFF = "vetora_staff_v5";
    function rd(k, d) {
      try {
        var v = JSON.parse(localStorage.getItem(k) || "null");
        return v == null ? d : v;
      } catch (e) {
        return d;
      }
    }
    function people() {
      var a = rd(ROSTER, null);
      if (!Array.isArray(a) || !a.length) a = rd(STAFF, []);
      return (Array.isArray(a) ? a : []).map(function(p) {
        p = p || {};
        return { id: String(p.id || ""), name: String(p.name || "").trim(), code: String(p.code || ""), active: p.active !== false };
      }).filter(function(p) {
        return p.name;
      });
    }
    function esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"]/g, function(c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
      });
    }
    function render(host) {
      if (!host) return false;
      var list = people();
      host.innerHTML = "";
      var box = document.createElement("div");
      box.className = "vetora-card p-4 rounded-2xl";
      box.setAttribute("dir", "rtl");
      box.id = "vt-accounts";
      var h = document.createElement("div");
      h.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px";
      h.innerHTML = '<strong style="font:900 13px system-ui;color:#E6F1FF">الموظفين والحسابات</strong><span style="font:800 10.5px system-ui;color:#94B8E8">' + list.length + " موظف</span>";
      box.appendChild(h);
      if (!list.length) {
        var e = document.createElement("div");
        e.style.cssText = "font:700 11.5px system-ui;color:#94B8E8;line-height:1.9";
        e.textContent = "مفيش موظفين متسجلين على الجهاز ده لسه.";
        box.appendChild(e);
      } else {
        list.forEach(function(p) {
          var row = document.createElement("div");
          row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid rgba(30,73,138,.35)";
          row.innerHTML = '<span style="font:800 12px system-ui;color:#E6F1FF">' + esc(p.name) + '</span><span style="font:700 10.5px system-ui;color:#94B8E8">' + (p.active ? "شغال" : "موقوف") + " · حساب: مش مربوط</span>";
          box.appendChild(row);
        });
      }
      var note = document.createElement("div");
      note.id = "vt-accounts-note";
      note.style.cssText = "font:700 10.5px system-ui;color:#94B8E8;line-height:1.9;margin-top:10px";
      note.textContent = "إنشاء الحسابات لسه من لوحة الإدارة — الشاشة دي للعرض بس دلوقتي.";
      box.appendChild(note);
      var bar = document.createElement("div");
      bar.style.cssText = "display:flex;gap:8px;margin-top:10px;flex-wrap:wrap";
      ["إنشاء حساب", "إيقاف"].forEach(function(t) {
        var b = document.createElement("button");
        b.type = "button";
        b.disabled = true;
        b.textContent = t;
        b.style.cssText = "padding:6px 12px;border-radius:9px;border:1px solid rgba(30,73,138,.7);background:#0A224A;color:#5D82B5;font:800 11px system-ui;cursor:not-allowed";
        bar.appendChild(b);
      });
      box.appendChild(bar);
      host.appendChild(box);
      return true;
    }
    var MOUNT = "vt-accounts-mount";
    function ownerOnly() {
      try {
        if (window.__vetoraRole && window.__vetoraRole.isEmployee && window.__vetoraRole.isEmployee()) return false;
        return !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
      } catch (e) {
        return false;
      }
    }
    function staffHeading() {
      var hs = [].slice.call(document.querySelectorAll("h2"));
      for (var i = 0; i < hs.length; i++) {
        if (/الأطباء والجرومرز/.test(hs[i].textContent || "")) return hs[i];
      }
      return null;
    }
    function tick() {
      try {
        var host = document.getElementById(MOUNT);
        var h = staffHeading();
        if (!h || !ownerOnly()) {
          if (host && host.parentNode) host.parentNode.removeChild(host);
          return;
        }
        if (host && document.documentElement.contains(host)) return;
        var card = h.closest && h.closest(".vetora-card") || h.parentElement;
        if (!card || !card.parentElement) return;
        host = document.createElement("div");
        host.id = MOUNT;
        card.parentElement.insertBefore(host, card);
        render(host);
      } catch (e) {
      }
    }
    function boot() {
      tick();
      window.addEventListener("vetora-mode-changed", tick);
      window.addEventListener("storage", tick);
      setInterval(tick, 1500);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.__vetoraAccounts = { people, render, tick };
  })();
})();
