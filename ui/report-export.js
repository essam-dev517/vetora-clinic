/* built from src/report-export/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/report-export/index.js
  (function() {
    var TABS = ["إجمالي المبيعات والأرباح", "تقرير الدرج", "سجل الأيام", "تقرير التحاليل"];
    function findRoot() {
      var best = null, all = document.querySelectorAll("div,section,main");
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!el.innerText) continue;
        var tx = el.innerText;
        if (tx.length < 400 || tx.length > 4e4) continue;
        var hits = 0;
        for (var j = 0; j < TABS.length; j++) if (tx.indexOf(TABS[j]) >= 0) hits++;
        if (hits < 2) continue;
        if (!best || el.innerText.length < best.innerText.length) best = el;
      }
      return best;
    }
    function lines(root) {
      var out = [], nodes = root.querySelectorAll("*");
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n.children && n.children.length) continue;
        if (n.tagName === "BUTTON" || n.tagName === "INPUT" || n.tagName === "SELECT" || n.tagName === "TEXTAREA") continue;
        var t = (n.textContent || "").replace(/\s+/g, " ").trim();
        if (!t) continue;
        var r = n.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        out.push({ t, y: Math.round((r.top + r.height / 2) / 14), x: Math.round(r.left) });
      }
      out.sort(function(a, b) {
        return a.y - b.y || a.x - b.x;
      });
      var res = [], cur = null, cy = null;
      for (var k = 0; k < out.length; k++) {
        var o = out[k];
        if (cy === null || o.y !== cy) {
          cur = [];
          res.push(cur);
          cy = o.y;
        }
        cur.push(o.t);
      }
      return res;
    }
    function esc(t) {
      return '"' + String(t).replace(/"/g, '""') + '"';
    }
    function stamp() {
      var d = /* @__PURE__ */ new Date();
      function p(n) {
        return ("0" + n).slice(-2);
      }
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes());
    }
    function build() {
      var root = findRoot();
      if (!root) return null;
      var rows = lines(root);
      var head = ["فيتورا — تقرير", "تاريخ التصدير: " + (/* @__PURE__ */ new Date()).toLocaleString("ar-EG")];
      var csv = "\uFEFF" + head.map(esc).join("\r\n") + "\r\n" + rows.map(function(r) {
        return r.map(esc).join(",");
      }).join("\r\n");
      var html = '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تقرير فيتورا</title><style>body{font-family:system-ui,Segoe UI,Tahoma,sans-serif;padding:18px;color:#111}h1{font-size:18px;margin:0 0 4px}.meta{font-size:11px;color:#555;margin-bottom:12px}table{width:100%;border-collapse:collapse;font-size:12px}td{border:1px solid #ccc;padding:5px 7px;vertical-align:top}tr:nth-child(even) td{background:#f6f8fb}@media print{@page{size:A4;margin:12mm}}</style></head><body><h1>تقرير فيتورا</h1><div class="meta">' + (/* @__PURE__ */ new Date()).toLocaleString("ar-EG") + "</div><table>" + rows.map(function(r) {
        return "<tr>" + r.map(function(c) {
          return "<td>" + String(c).replace(/[<>&]/g, function(m) {
            return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[m];
          }) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</table></body></html>";
      return { rows, csv, html, root };
    }
    window.__vtReportExport = function() {
      var b = build();
      return b ? { csv: b.csv, html: b.html, lines: b.rows.length } : null;
    };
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
    function showDoc(html) {
      var w = window.open("", "_blank");
      if (!w) {
        return false;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
      setTimeout(function() {
        try {
          w.focus();
          w.print();
        } catch (e) {
        }
      }, 400);
      return true;
    }
    function toast(msg) {
      var t = document.getElementById("vt-exp-toast");
      if (!t) {
        t = document.createElement("div");
        t.id = "vt-exp-toast";
        t.style.cssText = "position:fixed;bottom:70px;left:16px;z-index:10001;background:#0B2545;color:#E6F1FF;border:1px solid #1E498A;border-radius:10px;padding:8px 12px;font:800 12px system-ui";
        document.body.appendChild(t);
      }
      t.textContent = msg;
      t.style.display = "block";
      setTimeout(function() {
        try {
          t.style.display = "none";
        } catch (e) {
        }
      }, 2600);
    }
    var bar = null;
    function paint() {
      var root = findRoot();
      if (!root) {
        if (bar) bar.style.display = "none";
        return;
      }
      if (!bar) {
        let mk2 = function(label, id, fn) {
          var b = document.createElement("button");
          b.id = id;
          b.type = "button";
          b.textContent = label;
          b.style.cssText = "background:#0077FF;color:#fff;border:0;border-radius:9px;padding:8px 12px;font:800 12px system-ui;cursor:pointer";
          b.onclick = fn;
          bar.appendChild(b);
          return b;
        };
        var mk = mk2;
        bar = document.createElement("div");
        bar.id = "vt-export-bar";
        bar.style.cssText = "position:fixed;bottom:16px;left:16px;z-index:10000;display:flex;gap:8px;background:#0B2545;border:1px solid #1E498A;border-radius:12px;padding:8px;box-shadow:0 6px 18px rgba(0,0,0,.35)";
        mk2("طباعة / PDF", "vt-exp-print", function() {
          var b = build();
          if (!b) return toast("مفيش تقرير ظاهر");
          if (!showDoc(b.html)) toast("المتصفح منع فتح نافذة الطباعة");
        });
        mk2("Excel (CSV)", "vt-exp-csv", function() {
          var b = build();
          if (!b) return toast("مفيش تقرير ظاهر");
          dl(b.csv, "vetora-report-" + stamp() + ".csv");
          toast("تم تنزيل " + b.rows.length + " سطر");
        });
        mk2("نسخ", "vt-exp-copy", function() {
          var b = build();
          if (!b) return toast("مفيش تقرير ظاهر");
          try {
            navigator.clipboard.writeText(b.csv);
            toast("تم النسخ");
          } catch (e) {
            toast("النسخ مش متاح");
          }
        });
        document.body.appendChild(bar);
      }
      bar.style.display = "flex";
    }
    setInterval(paint, 1500);
    setTimeout(paint, 2500);
  })();
})();
