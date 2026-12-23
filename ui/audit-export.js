/* built from src/audit-export/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/audit-export/index.js
  (function() {
    var KEY = "vetora_audit_log_v5";
    function safeCell(v) {
      var s = String(v == null ? "" : v);
      var t = s.replace(/^[ \t\r]+/, "");
      if (!t) return s;
      if (/^[=+@]/.test(t)) return "'" + s;
      if (t.charAt(0) === "-") {
        if (/^-\d+(\.\d+)?$/.test(t)) return s;
        return "'" + s;
      }
      if (/^[\t\r]/.test(s)) return "'" + s;
      return s;
    }
    function esc(t) {
      return '"' + safeCell(t).replace(/"/g, '""') + '"';
    }
    function stamp() {
      var d = /* @__PURE__ */ new Date();
      function p(n) {
        return ("0" + n).slice(-2);
      }
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes());
    }
    function sevLabel(s) {
      if (s === "danger") return "خطر";
      if (s === "warning") return "تحذير";
      return "عادي";
    }
    function rows(opt) {
      opt = opt || {};
      var arr = [];
      try {
        arr = JSON.parse(localStorage.getItem(KEY) || "[]");
      } catch (e) {
        arr = [];
      }
      if (!Array.isArray(arr)) arr = [];
      arr = arr.filter(function(s) {
        return s && typeof s === "object";
      });
      arr = arr.slice().sort(function(a, b) {
        return Number(b.ts || 0) - Number(a.ts || 0);
      });
      if (String(opt.filter || "all") === "changes") {
        arr = arr.filter(function(s) {
          return s.severity === "warning" || s.severity === "danger";
        });
      }
      return arr;
    }
    function build(opt) {
      var arr = rows(opt);
      var head = ["التاريخ", "الوقت", "نوع الحركة", "الجهة", "التفاصيل", "الخطورة"];
      var out = [head].concat(arr.map(function(s) {
        return [s.date || "", s.time || "", s.actionType || "", s.target || "", s.details || "", sevLabel(s.severity)];
      }));
      var csv = "\uFEFF" + out.map(function(r) {
        return r.map(esc).join(",");
      }).join("\r\n") + "\r\n";
      return { rows: arr.length, csv, name: "vetora-audit-" + stamp() + ".csv" };
    }
    function dl(text, name) {
      var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() {
        URL.revokeObjectURL(a.href);
        try {
          a.parentNode.removeChild(a);
        } catch (e) {
        }
      }, 1500);
    }
    window.__vtAuditExport = function(opt) {
      opt = opt || {};
      var b = build(opt);
      if (opt.download !== false) dl(b.csv, b.name);
      return b;
    };
    window.__vtAuditToast = function(msg) {
      var t = document.getElementById("vt-audit-toast");
      if (!t) {
        t = document.createElement("div");
        t.id = "vt-audit-toast";
        t.style.cssText = "position:fixed;bottom:70px;left:16px;z-index:10001;background:#0B2545;color:#E6F1FF;border:1px solid #1E498A;border-radius:10px;padding:8px 12px;font:800 12px system-ui";
        document.body.appendChild(t);
        try {
          if (window.__vetoraBottom) window.__vetoraBottom.add(t, 2);
        } catch (e) {
        }
      }
      t.textContent = msg;
      t.style.display = "block";
      try {
        if (window.__vetoraBottom) window.__vetoraBottom.reflow();
      } catch (e) {
      }
      setTimeout(function() {
        try {
          t.style.display = "none";
        } catch (e) {
        }
      }, 2600);
    };
  })();
})();
