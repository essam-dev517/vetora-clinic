/* built from src/expiry-panel/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/expiry-panel/index.js
  (function() {
    var INV = "vetora_inventory_v5", DAYS = "vetora_expiry_days_v1", NOTE = "vetora_expiry_note_v1";
    var MOUNT = "vt-expiry-mount";
    function rd(k, d) {
      try {
        var v = JSON.parse(localStorage.getItem(k) || "null");
        return v == null ? d : v;
      } catch (e) {
        return d;
      }
    }
    function wr(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
      }
    }
    function iso(d) {
      var p = function(n) {
        return ("0" + n).slice(-2);
      };
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
    }
    function daysTo(t) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || ""));
      if (!m) return null;
      var d = new Date(+m[1], +m[2] - 1, +m[3]), n = /* @__PURE__ */ new Date();
      n.setHours(0, 0, 0, 0);
      return Math.round((d - n) / 864e5);
    }
    function money(n) {
      try {
        return Number(n || 0).toLocaleString("ar-EG");
      } catch (e) {
        return String(Math.round(Number(n || 0)));
      }
    }
    function calc() {
      var inv = rd(INV, []), th = Number(rd(DAYS, 30)) || 30;
      var exp = { n: 0, v: 0 }, soon = { n: 0, v: 0 };
      (Array.isArray(inv) ? inv : []).forEach(function(it) {
        if (!it) return;
        var dd = daysTo(it.expiryDate);
        if (dd === null) return;
        var q = Number(it.quantity || 0);
        if (!(q > 0)) return;
        var unit = Number(it.buyPrice || 0) || Number(it.sellPrice || 0) || 0;
        var val = q * unit;
        if (dd < 0) {
          exp.n++;
          exp.v += val;
        } else if (dd <= th) {
          soon.n++;
          soon.v += val;
        }
      });
      return { exp, soon, th };
    }
    function noteOnce(c) {
      try {
        if (!(c.exp.n > 0)) return;
        var today = iso(/* @__PURE__ */ new Date());
        if (rd(NOTE, "") === today) return;
        wr(NOTE, today);
        var el = document.createElement("div");
        el.id = "vt-expiry-note";
        el.setAttribute("dir", "rtl");
        el.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100003;background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.65);color:#FDE68A;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45);cursor:pointer";
        el.textContent = "فيه " + c.exp.n + " صنف منتهي الصلاحية بقيمة " + money(c.exp.v) + " ج.م — شوفهم من لوحة الصلاحية";
        var close = function() {
          try {
            if (el.parentNode) el.parentNode.removeChild(el);
          } catch (e) {
          }
        };
        el.onclick = close;
        document.body.appendChild(el);
        try {
          if (window.__vetoraBottom) window.__vetoraBottom.raise(el);
        } catch (e) {
        }
        setTimeout(close, 12e3);
      } catch (e) {
      }
    }
    function tile(label, n, v, tone) {
      var d = document.createElement("div");
      d.className = "rounded-xl border p-2.5 text-center " + tone;
      d.innerHTML = '<span style="display:block;font:800 10px/1.6 system-ui;opacity:.85"></span><strong style="display:block;font:900 16px/1.3 system-ui"></strong><span style="display:block;font:700 10px/1.6 system-ui;opacity:.85"></span>';
      d.children[0].textContent = label;
      d.children[1].textContent = String(n);
      d.children[2].textContent = money(v) + " ج.م";
      return d;
    }
    function render() {
      var host = document.getElementById(MOUNT);
      if (!host) return;
      var c = calc();
      host.innerHTML = "";
      var box = document.createElement("div");
      box.className = "vetora-card p-3 rounded-2xl";
      box.setAttribute("dir", "rtl");
      var head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px";
      var h = document.createElement("strong");
      h.textContent = "الصلاحية";
      h.style.cssText = "font:900 13px system-ui;color:#E6F1FF";
      var sel = document.createElement("select");
      sel.style.cssText = "background:#030D21;color:#94B8E8;border:1px solid rgba(30,73,138,.6);border-radius:9px;padding:3px 8px;font:800 10.5px system-ui";
      [30, 60, 90].forEach(function(d) {
        var o = document.createElement("option");
        o.value = String(d);
        o.textContent = "تنبيه قبل " + d + " يوم";
        if (d === c.th) o.selected = true;
        sel.appendChild(o);
      });
      sel.onchange = function() {
        wr(DAYS, Number(sel.value));
        render();
      };
      head.appendChild(h);
      head.appendChild(sel);
      box.appendChild(head);
      var grid = document.createElement("div");
      grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";
      var expired = tile("منتهي الصلاحية", c.exp.n, c.exp.v, "bg-rose-500/15 border-rose-500/40 text-rose-200");
      var soon = tile("قرب ينتهي", c.soon.n, c.soon.v, "bg-amber-500/15 border-amber-500/40 text-amber-200");
      expired.onclick = function() {
        jump("expired");
      };
      soon.onclick = function() {
        jump("soon");
      };
      expired.style.cursor = soon.style.cursor = "pointer";
      grid.appendChild(expired);
      grid.appendChild(soon);
      box.appendChild(grid);
      host.appendChild(box);
    }
    function jump(kind) {
      try {
        window.__vetoraExpiryFilter = kind;
      } catch (e) {
      }
      try {
        var btns = [].slice.call(document.querySelectorAll("button,a,[role=button]"));
        var b = btns.filter(function(x) {
          return /المخزن والجرد/.test(x.innerText || "");
        })[0];
        if (b) b.click();
      } catch (e) {
      }
    }
    var lastSig = "";
    function renderIfChanged() {
      var c = calc(), sig = c.th + "|" + c.exp.n + "|" + Math.round(c.exp.v) + "|" + c.soon.n + "|" + Math.round(c.soon.v);
      var host = document.getElementById(MOUNT);
      if (sig === lastSig && host && host.childElementCount > 0) return;
      lastSig = sig;
      render();
    }
    function boot() {
      renderIfChanged();
      window.addEventListener("storage", renderIfChanged);
      window.addEventListener("vetora-expiry-changed", renderIfChanged);
      setInterval(renderIfChanged, 4e3);
      setTimeout(function() {
        noteOnce(calc());
      }, 4e3);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.__vetoraExpiryPanel = { calc, render };
  })();
})();
