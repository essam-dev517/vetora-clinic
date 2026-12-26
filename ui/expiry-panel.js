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
    function tile(id, label, n, v, tone) {
      var d = document.createElement("div");
      d.id = id;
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
      var expired = tile("vt-expiry-tile-expired", "منتهي الصلاحية", c.exp.n, c.exp.v, "bg-rose-500/15 border-rose-500/40 text-rose-200");
      var soon = tile("vt-expiry-tile-soon", "قرب ينتهي", c.soon.n, c.soon.v, "bg-amber-500/15 border-amber-500/40 text-amber-200");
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
    var CATKEY = "vetora_expiry_cat_v1";
    function catsFor(kind) {
      var inv = rd(INV, []), th = Number(rd(DAYS, 30)) || 30, seen = {}, out = [];
      (Array.isArray(inv) ? inv : []).forEach(function(it) {
        if (!it) return;
        var dd = daysTo(it.expiryDate);
        if (dd === null || !(Number(it.quantity || 0) > 0)) return;
        var hit = kind === "expired" ? dd < 0 : dd >= 0 && dd <= th;
        if (!hit) return;
        var c = String(it.category || it.department || "").trim();
        if (!c || seen[c]) return;
        seen[c] = 1;
        out.push(c);
      });
      return out;
    }
    function clickText(re) {
      var els = [].slice.call(document.querySelectorAll("button,a,[role=button],div"));
      var c = els.filter(function(x) {
        var t = (x.innerText || "").trim();
        if (!re.test(t) || t.length > 90) return false;
        var r = x.getBoundingClientRect();
        return r.width > 2 && r.height > 2;
      });
      c.sort(function(a, b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return ra.width * ra.height - rb.width * rb.height;
      });
      for (var i = 0; i < c.length; i++) {
        var btn = c[i].closest ? c[i].closest("button,a,[role=button]") : null;
        var tgt = btn || c[i];
        tgt.click();
        return true;
      }
      return false;
    }
    function clickCard(name) {
      var cards = [].slice.call(document.querySelectorAll("div,button"));
      var hit = cards.filter(function(x) {
        var tx = x.innerText || "";
        if (tx.indexOf("الشركات الموردة") < 0 || tx.indexOf(name) < 0 || tx.length > 200) return false;
        var r = x.getBoundingClientRect();
        return r.width > 2 && r.height > 2;
      });
      if (!hit.length) return false;
      hit.sort(function(a, b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return ra.width * ra.height - rb.width * rb.height;
      });
      var el = hit[0];
      var btn = el.closest ? el.closest("button,[role=button]") : null;
      (btn || el).click();
      return true;
    }
    function jump(kind, idx) {
      var cats = catsFor(kind);
      try {
        window.__vetoraExpiryFilter = kind;
      } catch (e) {
      }
      wr(CATKEY, { kind, cats, i: idx || 0 });
      clickText(/^المخزن والجرد/) || clickText(/^أقسام المخزن والجرد/);
      var tries = 0;
      var step = function() {
        tries++;
        try {
          if (window.__vetoraExpiryApplyFilter) window.__vetoraExpiryApplyFilter();
          var rows = document.querySelectorAll("table tbody tr").length;
          var st = rd(CATKEY, null);
          if (!st) return;
          var want = st.cats[st.i];
          if (!rows && want) clickCard(want);
        } catch (e) {
        }
        if (tries < 14) setTimeout(step, 700);
      };
      setTimeout(step, 900);
    }
    function applyFilter() {
      try {
        var kind = window.__vetoraExpiryFilter;
        var bar = document.getElementById("vt-expiry-filter-bar");
        if (!kind) {
          if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
          return;
        }
        var rows = [].slice.call(document.querySelectorAll("table tbody tr"));
        if (!rows.length) return;
        var shown = 0;
        rows.forEach(function(r) {
          var t = r.innerText || "";
          var hit = kind === "expired" ? /منتهي الصلاحية/.test(t) : /قرب ينتهي/.test(t);
          if (hit) shown++;
          r.style.display = hit ? "" : "none";
        });
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "vt-expiry-filter-bar";
          bar.setAttribute("dir", "rtl");
          bar.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:100004;display:flex;align-items:center;gap:8px;background:rgba(6,24,56,.97);border:1px solid rgba(30,73,138,.7);border-radius:12px;padding:8px 12px;font:800 11px system-ui;color:#cbd5e1;box-shadow:0 10px 26px rgba(0,0,0,.45)";
          var txt = document.createElement("span");
          txt.id = "vt-expiry-filter-txt";
          var nxt = document.createElement("button");
          nxt.id = "vt-expiry-filter-next";
          nxt.textContent = "القسم اللي بعده";
          nxt.style.cssText = "display:none;background:#0A224A;color:#94B8E8;border:1px solid rgba(30,73,138,.7);border-radius:8px;padding:4px 10px;font:800 11px system-ui;cursor:pointer";
          var clr = document.createElement("button");
          clr.textContent = "إلغاء الفلتر";
          clr.style.cssText = "background:#0077FF;color:#fff;border:0;border-radius:8px;padding:4px 10px;font:800 11px system-ui;cursor:pointer";
          clr.onclick = function() {
            try {
              window.__vetoraExpiryFilter = null;
            } catch (e) {
            }
            ;
            applyFilter();
          };
          bar.appendChild(txt);
          bar.appendChild(nxt);
          bar.appendChild(clr);
          document.body.appendChild(bar);
          try {
            if (window.__vetoraBottom) window.__vetoraBottom.raise(bar);
          } catch (e) {
          }
        }
        var lab = document.getElementById("vt-expiry-filter-txt");
        var st = rd(CATKEY, null) || { cats: [], i: 0 };
        var cat = st.cats && st.cats[st.i] ? st.cats[st.i] : "";
        if (lab) lab.textContent = (kind === "expired" ? "بتشوف المنتهي" : "بتشوف اللي قرب ينتهي") + " — " + shown + " صنف" + (cat ? " في قسم " + cat : "") + (st.cats && st.cats.length > 1 ? " (قسم " + (st.i + 1) + " من " + st.cats.length + ")" : "");
        var nxt = document.getElementById("vt-expiry-filter-next");
        if (nxt) {
          var more = !!(st.cats && st.cats.length > 1);
          nxt.style.display = more ? "" : "none";
          nxt.onclick = function() {
            var cur = rd(CATKEY, null);
            if (!cur) return;
            var nx = ((cur.i || 0) + 1) % cur.cats.length;
            jump(cur.kind, nx);
          };
        }
      } catch (e) {
      }
    }
    window.__vetoraExpiryApplyFilter = applyFilter;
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
      setInterval(applyFilter, 1500);
      setTimeout(function() {
        noteOnce(calc());
      }, 4e3);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.__vetoraExpiryPanel = { calc, render };
  })();
})();
