/* built from src/clinic-device/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/clinic-device/index.js
  (function() {
    try {
      let dev2 = function() {
        try {
          return window.__vetoraDevice || null;
        } catch (e) {
          return null;
        }
      }, ownerMode2 = function() {
        try {
          return !!(window.__vetoraMode && window.__vetoraMode.isOwner());
        } catch (e) {
          return false;
        }
      }, el2 = function(tag, css, html) {
        var n = document.createElement(tag);
        if (css) n.style.cssText = css;
        if (html != null) n.innerHTML = html;
        return n;
      }, clear2 = function() {
        var b = document.getElementById(ID);
        if (b) {
          try {
            b.remove();
          } catch (e) {
          }
        }
      }, claim2 = function(bar, btn) {
        var ok = false;
        try {
          ok = window.confirm("الجهاز ده هيبقى الجهاز الوحيد اللي بيسجّل بيع ومخزن وعيادة وجرومينج.\nأي جهاز تاني هيبقى للعرض بس — يقدر يقرا ويشوف، ومش هيقدر يحفظ.\n\nتأكيد؟");
        } catch (e) {
          ok = false;
        }
        if (!ok) return;
        var d = dev2();
        var r = d && d.claim ? d.claim() : { ok: false, reason: "unavailable" };
        if (r && r.ok) {
          btn.textContent = "اتحفظ — بيعمل تحديث…";
          setTimeout(function() {
            try {
              location.reload();
            } catch (e) {
            }
          }, 900);
          return;
        }
        var why = r && r.reason === "owner-only" ? "لازم تفتح وضع المالك بكلمة مرور الإدارة الأول" : "مش قادر أحفظ الاختيار — اتأكد إن فيه نت وجرب تاني";
        var msg = bar.querySelector("#vt-clinic-msg");
        if (msg) {
          msg.textContent = why;
          msg.style.color = "#fecdd3";
        }
      }, render2 = function() {
        clear2();
        var d = dev2();
        if (!d || typeof d.isClinic !== "function") return;
        var st = {};
        try {
          st = d.info() || {};
        } catch (e) {
          st = {};
        }
        var mine = !!st.mine;
        var designated = !!st.designated;
        var owner = ownerMode2();
        if (mine && designated) return;
        if (mine && !designated && !owner) return;
        var bar = el2("div", "position:fixed;top:0;left:0;right:0;z-index:2147482000;direction:rtl;background:#4c0519;color:#ffe4e6;border-bottom:1px solid rgba(244,63,94,.5);font:800 12px/1.7 system-ui,-apple-system,sans-serif;padding:7px 12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center");
        bar.id = ID;
        var msg = el2("span", "max-width:900px");
        msg.id = "vt-clinic-msg";
        if (!mine) {
          msg.textContent = "الجهاز ده للعرض بس — مش هينفع تسجّل بيع أو مخزن أو عيادة أو جرومينج من هنا. التعديل من جهاز العيادة" + (st.label ? " (" + st.label + ")" : "") + ".";
          bar.appendChild(msg);
          if (owner) {
            var b1 = el2("button", "background:#ffe4e6;color:#7f1d1d;border:0;border-radius:9px;font:800 11px system-ui;padding:5px 11px;cursor:pointer;white-space:nowrap");
            b1.textContent = "خلي الجهاز ده جهاز العيادة";
            b1.onclick = function() {
              claim2(bar, b1);
            };
            bar.appendChild(b1);
            var hint = el2("span", "color:#fda4af;font-weight:700;font-size:11px");
            hint.textContent = "لو جهاز العيادة اتغير أو بايظ، استخدم الزرار ده هنا.";
            bar.appendChild(hint);
          }
        } else {
          msg.textContent = "مفيش جهاز عيادة متحدد لحد دلوقتي — كل الأجهزة لسه بتقدر تكتب. اختار الجهاز اللي بتسجّل عليه كل حاجة.";
          bar.appendChild(msg);
          var b2 = el2("button", "background:#ffe4e6;color:#7f1d1d;border:0;border-radius:9px;font:800 11px system-ui;padding:5px 11px;cursor:pointer;white-space:nowrap");
          b2.textContent = "خلي الجهاز ده جهاز العيادة";
          b2.onclick = function() {
            claim2(bar, b2);
          };
          bar.appendChild(b2);
        }
        try {
          document.body.appendChild(bar);
        } catch (e) {
        }
      }, boot2 = function() {
        render2();
        ["vetora-clinic-changed", "vetora-mode-changed", "vetora-devices-updated", "vetora-staff-changed"].forEach(function(ev) {
          try {
            window.addEventListener(ev, function() {
              setTimeout(render2, 60);
            });
          } catch (e) {
          }
        });
      };
      var dev = dev2, ownerMode = ownerMode2, el = el2, clear = clear2, claim = claim2, render = render2, boot = boot2;
      var ID = "vt-clinic-bar";
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot2);
      else boot2();
    } catch (e) {
    }
  })();
})();
