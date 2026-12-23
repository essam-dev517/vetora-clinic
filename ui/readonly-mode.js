/* built from src/readonly-mode/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/readonly-mode/index.js
  (function() {
    try {
      let toast2 = function(msg) {
        var t = document.createElement("div");
        t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#7f1d1d;color:#fff;padding:12px 18px;border-radius:12px;font:700 13px system-ui;z-index:100000;box-shadow:0 8px 30px rgba(0,0,0,.5)";
        t.textContent = msg;
        try {
          if (window.__vetoraBottom) window.__vetoraBottom.raise(t);
        } catch (e) {
        }
        document.body.appendChild(t);
        setTimeout(function() {
          t.remove();
        }, 2600);
      }, askPin2 = function(cb) {
        var v = window.prompt("ادخل كلمة مرور الإدارة");
        if (v === null) return;
        var rec = pin();
        if (!rec) {
          toast2("مفيش كلمة مرور متظبطة — افتح الإعدادات من النسخة الكاملة");
          return;
        }
        if (!window.VetoraPin || !window.VetoraPin.verify) {
          toast2("مش قادر أتحقق من كلمة المرور");
          return;
        }
        window.VetoraPin.verify(rec, v).then(function(ok) {
          if (ok) cb();
          else toast2("كلمة المرور غلط");
        }, function() {
          toast2("كلمة المرور غلط");
        });
      }, banner2 = function() {
        if (document.getElementById("ro-banner")) return;
        var b = document.createElement("div");
        b.id = "ro-banner";
        b.setAttribute("dir", "rtl");
        b.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99998;background:#7f1d1d;color:#fff;font:800 12px system-ui;text-align:center;padding:7px 10px";
        b.innerHTML = 'وضع العرض فقط — التعديل مقفول على الجهاز ده <button id="ro-off" style="margin-inline-start:10px;background:#fff;color:#7f1d1d;border:0;border-radius:8px;padding:3px 10px;font:800 11px system-ui;cursor:pointer">فتح التعديل</button>';
        document.body.appendChild(b);
        document.getElementById("ro-off").onclick = function() {
          askPin2(function() {
            localStorage.setItem(KEY, "0");
            location.reload();
          });
        };
      }, toggleBtn2 = function() {
        if (document.getElementById("ro-on")) return;
        var b = document.createElement("button");
        b.id = "ro-on";
        b.title = "قفل الجهاز على وضع العرض فقط";
        b.style.cssText = "position:fixed;bottom:14px;left:14px;z-index:99997;background:#0b2447;color:#94B8E8;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 11px system-ui;cursor:pointer;opacity:.85";
        b.textContent = "قفل الجهاز (عرض فقط)";
        b.onclick = function() {
          askPin2(function() {
            localStorage.setItem(KEY, "1");
            location.reload();
          });
        };
        document.body.appendChild(b);
        try {
          if (window.__vetoraBottom) window.__vetoraBottom.add(b, 4);
        } catch (e) {
        }
      }, readOnlyTxt2 = function(txt) {
        for (var i = 0; i < READOK.length; i++) {
          if (txt.indexOf(READOK[i]) >= 0) return true;
        }
        return false;
      }, entryTab2 = function() {
        var t = curTab2();
        for (var i = 0; i < ENTRY.length; i++) {
          if (t.indexOf(ENTRY[i]) >= 0) return true;
        }
        return false;
      }, curTab2 = function() {
        var b = document.querySelector("aside button.vetora-btn-primary,nav button.vetora-btn-primary");
        return b ? (b.innerText || "").trim().split("\n")[0] : "";
      }, tabOK2 = function() {
        var t = curTab2();
        for (var i = 0; i < ALLOWED.length; i++) {
          if (t.indexOf(ALLOWED[i]) >= 0) return true;
        }
        return false;
      }, block2 = function(e) {
        e.preventDefault();
        e.stopPropagation();
        toast2(__lock ? "الجهاز ده للعرض بس — التعديل من جهاز العيادة" : "وضع العرض فقط — التعديل مقفول");
      }, hits2 = function(txt) {
        for (var i = 0; i < PATS.length; i++) {
          if (txt.indexOf(PATS[i]) >= 0) return true;
        }
        return false;
      }, allowTxt2 = function(txt) {
        for (var i = 0; i < ALLOWTXT.length; i++) {
          if (txt.indexOf(ALLOWTXT[i]) >= 0) return true;
        }
        return false;
      };
      var toast = toast2, askPin = askPin2, banner = banner2, toggleBtn = toggleBtn2, readOnlyTxt = readOnlyTxt2, entryTab = entryTab2, curTab = curTab2, tabOK = tabOK2, block = block2, hits = hits2, allowTxt = allowTxt2;
      var KEY = "vetora_readonly_v5";
      var pin = function() {
        try {
          return JSON.parse(localStorage.getItem("vetora_admin_pin_v6") || "null");
        } catch (e) {
          return null;
        }
      };
      var __wc = "";
      try {
        __wc = JSON.parse(localStorage.getItem("vetora_workspace_code") || '""') || "";
      } catch (e) {
        __wc = "";
      }
      var __wk = String(__wc).indexOf("vtrw-") === 0;
      var __fl = localStorage.getItem(KEY);
      var __clinic = true;
      try {
        __clinic = !(window.__vetoraDevice && !window.__vetoraDevice.isClinic());
      } catch (e) {
        __clinic = true;
      }
      var __lock = !__clinic;
      var on = __lock ? true : __wk ? __fl !== "0" : __fl === "1";
      var PATS = ["تعديل", "حذف", "مرتجع", "مسح", "تقفيل", "اعتماد", "سداد", "تحصيل", "هالك", "مصروف", "المزامنة", "ربط الكود", "استعادة", "تحميل نسخة", "كلمة مرور", "تغيير"];
      var READOK = ["طباعة", "تصدير", "تحميل", "بحث", "تحديث", "عرض", "PDF", "Excel", "نسخ", "تسجيل خروج", "خروج", "رجوع", "إغلاق", "قفل الصفحة"];
      var ENTRY = ["الكاشير", "العيادة والعملاء", "الجرومينج والاستقبال"];
      var ALLOWED = ["الكاشير", "العيادة والعملاء", "الجرومينج والاستقبال", "المبيعات والتقارير"];
      var ALLOWTXT = ["فتح وردية", "فتح الوردية", "تأكيد ودخول", "تأكيد فتح الوردية"];
      document.addEventListener("click", function(e) {
        if (!on) return;
        var el = e.target.closest("button,a,[role=button],label");
        if (!el) return;
        if (el.closest("#ro-banner")) return;
        if (el.closest("#vt-clinic-bar")) return;
        if (el.closest("aside,nav")) return;
        var txt = ((el.innerText || el.textContent || "") + "").trim();
        if (allowTxt2(txt)) return;
        if (hits2(txt)) {
          block2(e);
          return;
        }
        if (__lock) {
          if (readOnlyTxt2(txt)) return;
          if (entryTab2()) {
            block2(e);
            return;
          }
          if (!txt && el.querySelector("svg")) {
            block2(e);
            return;
          }
          return;
        }
        if (!tabOK2()) {
          block2(e);
          return;
        }
        if (!txt && el.querySelector("svg")) {
          block2(e);
          return;
        }
      }, true);
      document.addEventListener("submit", function(e) {
        if (!on) return;
        if (__lock) {
          block2(e);
          return;
        }
        var s = e.submitter;
        if (s) {
          var t = ((s.innerText || s.textContent || "") + "").trim();
          if (allowTxt2(t)) return;
          if (hits2(t)) {
            block2(e);
            return;
          }
          if (!tabOK2()) {
            block2(e);
            return;
          }
          return;
        }
        var f = e.target;
        var b = f ? f.querySelector("button[type=submit]") : null;
        var bt = b ? ((b.innerText || b.textContent || "") + "").trim() : "";
        if (hits2(bt)) {
          block2(e);
          return;
        }
        if (!tabOK2()) {
          block2(e);
        }
      }, true);
      try {
        window.__vetoraReadonly = !!on;
      } catch (e) {
      }
      if (on && !__lock) {
        document.addEventListener("DOMContentLoaded", banner2);
        if (document.readyState !== "loading") banner2();
      } else {
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", toggleBtn2);
        else toggleBtn2();
      }
    } catch (e) {
    }
  })();
})();
