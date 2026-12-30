/* built from src/period-lock/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/period-lock/index.js
  (function() {
    var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    function rd(k, d) {
      try {
        var v = JSON.parse(localStorage.getItem(k) || "null");
        return v == null ? d : v;
      } catch (e) {
        return d;
      }
    }
    function n(x) {
      var v = Number(x);
      return isFinite(v) ? v : 0;
    }
    function monthOf(d) {
      return String(d || "").slice(0, 7);
    }
    function nowMonth() {
      var d = /* @__PURE__ */ new Date();
      return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2);
    }
    function label(m) {
      var y = Number(String(m).slice(0, 4)), mo = Number(String(m).slice(5, 7));
      return (MONTHS[mo - 1] || "") + " " + y;
    }
    function figs(m) {
      var sales = rd("vetora_sales_v5", []), mv = rd("vetora_movements_v1", []), ex = rd("vetora_expenses_v5", []), wl = rd("vetora_waste_log_v5", []);
      var f = { sales: 0, cash: 0, visa: 0, invoices: 0, refunds: 0, purchases: 0, expenses: 0, waste: 0, net: 0 };
      for (var i = 0; i < sales.length; i++) {
        var s = sales[i];
        if (!s || monthOf(s.date) !== m) continue;
        f.sales += n(s.total);
        f.invoices++;
        var pays = Array.isArray(s.payments) ? s.payments : [];
        var c = 0, v = 0;
        for (var j = 0; j < pays.length; j++) {
          var pm = String((pays[j] || {}).method || "");
          var am = n((pays[j] || {}).amount);
          if (pm.indexOf("كاش") >= 0) c += am;
          else if (pm.indexOf("فيزا") >= 0 || pm.indexOf("كارت") >= 0 || pm.indexOf("إنستاباي") >= 0) v += am;
          else c += am;
        }
        f.cash += c;
        f.visa += v;
      }
      for (var k = 0; k < mv.length; k++) {
        var r = mv[k];
        if (!r || monthOf(r.date) !== m) continue;
        if (r.type === "refund") f.refunds += n(r.amount);
        else if (r.type === "supplier_payment") f.purchases += n(r.amount);
      }
      for (var e = 0; e < ex.length; e++) {
        var x = ex[e];
        if (!x || monthOf(x.date) !== m) continue;
        f.expenses += n(x.amount || x.total);
      }
      for (var w = 0; w < wl.length; w++) {
        var z = wl[w];
        if (!z || monthOf(z.date) !== m) continue;
        f.waste += n(z.totalLoss || z.cost || z.amount || z.value);
      }
      f.net = f.sales - f.refunds - f.expenses - f.waste;
      return f;
    }
    function money(v) {
      try {
        return Number(v).toLocaleString("ar-EG") + " ج.م";
      } catch (e) {
        return String(v) + " ج.م";
      }
    }
    function row(label2, val, sub) {
      var d = document.createElement("div");
      d.style.cssText = "display:flex;justify-content:space-between;gap:10px;font:800 12px system-ui;padding:3px 0";
      var a = document.createElement("span");
      a.textContent = label2;
      a.style.color = "#94B8E8";
      var b = document.createElement("span");
      b.textContent = val;
      b.style.color = sub || "#E6F1FF";
      d.appendChild(a);
      d.appendChild(b);
      return d;
    }
    function card() {
      var off = window.__vetoraOffline;
      if (!off || !off.locksList) return null;
      var m = nowMonth(), locks = off.locksList() || [], lock = null;
      for (var i = 0; i < locks.length; i++) if (locks[i] && locks[i].month === m) lock = locks[i];
      var cur = figs(m);
      var el = document.createElement("div");
      el.id = "vt-lock-card";
      el.style.cssText = "margin:14px 0;padding:14px 16px;border-radius:14px;background:#07182F;border:1px solid " + (lock ? "#F59E0B" : "#1E498A");
      var h = document.createElement("div");
      h.style.cssText = "font:900 13px system-ui;color:" + (lock ? "#FBBF24" : "#E6F1FF") + ";margin-bottom:8px";
      h.textContent = lock ? "شهر " + label(m) + " مقفول — الأرقام دي اللي اتقفلت يوم " + new Date(lock.at).toLocaleDateString("ar-EG") : "شهر " + label(m) + " مش مقفول لسه";
      el.appendChild(h);
      if (lock) {
        var L = lock.figures || {};
        var keys = [["sales", "المبيعات"], ["cash", "كاش"], ["visa", "فيزا/إنستاباي"], ["refunds", "مرتجعات"], ["purchases", "مدفوع للموردين"], ["expenses", "مصاريف"], ["waste", "هالك"], ["net", "الصافي"]];
        for (var q = 0; q < keys.length; q++) {
          var kk = keys[q][0], lv = n(L[kk]), cv = n(cur[kk]), diff = Math.round((cv - lv) * 100) / 100;
          el.appendChild(row(keys[q][1], money(lv) + (diff ? "  ->  " + money(cv) : ""), diff ? "#FDE68A" : "#E6F1FF"));
          if (diff) el.appendChild(row("  تعديل بعد القفل", (diff > 0 ? "+" : "") + money(diff), diff > 0 ? "#34D399" : "#FB7185"));
        }
        var note = document.createElement("div");
        note.style.cssText = "font:800 11px system-ui;color:#94B8E8;margin-top:8px";
        note.textContent = "الأرقام المقفولة ما بتتغيرش. أي فرق بعد القفل بيظهر هنا كتعديل، ومش بيرجع يكتب الشهر من جديد.";
        el.appendChild(note);
      } else {
        el.appendChild(row("مبيعات الشهر", money(cur.sales)));
        el.appendChild(row("صافي الشهر", money(cur.net)));
        var form = document.createElement("div");
        form.style.cssText = "display:flex;gap:8px;margin-top:10px;align-items:center";
        var pin = document.createElement("input");
        pin.type = "password";
        pin.placeholder = "كلمة مرور الإدارة";
        pin.id = "vt-lock-pin";
        pin.style.cssText = "flex:1;background:#030D21;border:1px solid #1E498A;border-radius:9px;padding:8px;color:#E6F1FF;font:800 12px system-ui";
        var btn = document.createElement("button");
        btn.type = "button";
        btn.id = "vt-lock-btn";
        btn.textContent = "اقفل الشهر";
        btn.style.cssText = "background:#F59E0B;color:#3b2600;border:0;border-radius:9px;padding:8px 14px;font:900 12px system-ui;cursor:pointer";
        btn.onclick = function() {
          var v = String(pin.value || "").trim();
          if (!/^\d{4,}$/.test(v)) {
            btn.textContent = "اكتب كلمة المرور";
            return;
          }
          var rec = null;
          try {
            rec = window.VetoraPin.peek();
          } catch (e) {
          }
          if (!rec) {
            btn.textContent = "مفيش كلمة مرور";
            return;
          }
          window.VetoraPin.verify(rec, v).then(function(ok) {
            if (!ok) {
              btn.textContent = "كلمة المرور غلط";
              return;
            }
            var made = window.__vetoraOffline.lockMonth(m, figs(m), "");
            btn.textContent = made ? "تم القفل" : "مقفول بالفعل";
            setTimeout(paint, 600);
          }, function() {
            btn.textContent = "مش قادر أتحقق";
          });
        };
        form.appendChild(pin);
        form.appendChild(btn);
        el.appendChild(form);
      }
      return el;
    }
    function paint() {
      var off = window.__vetoraOffline;
      if (!off || !off.locksList) return;
      var root = null, all = document.querySelectorAll("div,section,main");
      var TABS = ["إجمالي المبيعات والأرباح", "تقرير الدرج", "سجل الأيام", "تقرير التحاليل"];
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!el.innerText) continue;
        var tx = el.innerText;
        if (tx.length < 400 || tx.length > 4e4) continue;
        var hits = 0;
        for (var j = 0; j < TABS.length; j++) if (tx.indexOf(TABS[j]) >= 0) hits++;
        if (hits < 2) continue;
        if (!root || el.innerText.length < root.innerText.length) root = el;
      }
      var old = document.getElementById("vt-lock-card");
      if (!root) {
        if (old) old.style.display = "none";
        return;
      }
      var fresh = card();
      if (!fresh) return;
      if (old && old.parentNode === root) {
        old.parentNode.replaceChild(fresh, old);
      } else {
        if (old && old.parentNode) old.parentNode.removeChild(old);
        root.insertBefore(fresh, root.firstChild);
      }
    }
    setInterval(paint, 2e3);
    setTimeout(paint, 3e3);
  })();
})();
