/* Vetora clinic device.
   One device writes; every other device is a reader. The choice lives in the synced row, so a
   device knows on its next sync whether it is the clinic device. This file only explains that
   on screen: a strip that says why this device cannot save, and, in owner mode, the one button
   that makes this device the clinic device (used when the old one is replaced).
   The block itself is not here: offline.js refuses to push from any other device, and
   ui/readonly-mode.js stops the entry screens from taking a click. */
(function () {
  try {
    var ID = 'vt-clinic-bar';

    function dev() { try { return window.__vetoraDevice || null; } catch (e) { return null; } }
    function ownerMode() { try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner()); } catch (e) { return false; } }

    function el(tag, css, html) {
      var n = document.createElement(tag);
      if (css) n.style.cssText = css;
      if (html != null) n.innerHTML = html;
      return n;
    }

    function clear() {
      var b = document.getElementById(ID);
      if (b) { try { b.remove(); } catch (e) {} }
    }

    function claim(bar, btn) {
      var ok = false;
      try { ok = window.confirm('الجهاز ده هيبقى الجهاز الوحيد اللي بيسجّل بيع ومخزن وعيادة وجرومينج.\nأي جهاز تاني هيبقى للعرض بس — يقدر يقرا ويشوف، ومش هيقدر يحفظ.\n\nتأكيد؟'); } catch (e) { ok = false; }
      if (!ok) return;
      var d = dev();
      var r = d && d.claim ? d.claim() : { ok: false, reason: 'unavailable' };
      if (r && r.ok) {
        btn.textContent = 'اتحفظ — بيعمل تحديث…';
        setTimeout(function () { try { location.reload(); } catch (e) {} }, 900);
        return;
      }
      var why = r && r.reason === 'owner-only'
        ? 'لازم تفتح وضع المالك بكلمة مرور الإدارة الأول'
        : 'مش قادر أحفظ الاختيار — اتأكد إن فيه نت وجرب تاني';
      var msg = bar.querySelector('#vt-clinic-msg');
      if (msg) { msg.textContent = why; msg.style.color = '#fecdd3'; }
    }

    function render() {
      clear();
      var d = dev();
      if (!d || typeof d.isClinic !== 'function') return;
      var st = {};
      try { st = d.info() || {}; } catch (e) { st = {}; }
      var mine = !!st.mine;
      var designated = !!st.designated;
      var owner = ownerMode();

      if (mine && designated) return;          /* the clinic device, already chosen: nothing to say */
      if (mine && !designated && !owner) return; /* never chosen, and this device cannot choose yet */

      var bar = el('div', 'position:fixed;top:0;left:0;right:0;z-index:2147482000;direction:rtl;'
        + 'background:#4c0519;color:#ffe4e6;border-bottom:1px solid rgba(244,63,94,.5);'
        + 'font:800 12px/1.7 system-ui,-apple-system,sans-serif;padding:7px 12px;display:flex;'
        + 'align-items:center;gap:10px;flex-wrap:wrap;justify-content:center');
      bar.id = ID;

      var msg = el('span', 'max-width:900px');
      msg.id = 'vt-clinic-msg';

      if (!mine) {
        msg.textContent = 'الجهاز ده للعرض بس — مش هينفع تسجّل بيع أو مخزن أو عيادة أو جرومينج من هنا. '
          + 'التعديل من جهاز العيادة' + (st.label ? ' (' + st.label + ')' : '') + '.';
        bar.appendChild(msg);
        if (owner) {
          var b1 = el('button', 'background:#ffe4e6;color:#7f1d1d;border:0;border-radius:9px;'
            + 'font:800 11px system-ui;padding:5px 11px;cursor:pointer;white-space:nowrap');
          b1.textContent = 'خلي الجهاز ده جهاز العيادة';
          b1.onclick = function () { claim(bar, b1); };
          bar.appendChild(b1);
          var hint = el('span', 'color:#fda4af;font-weight:700;font-size:11px');
          hint.textContent = 'لو جهاز العيادة اتغير أو بايظ، استخدم الزرار ده هنا.';
          bar.appendChild(hint);
        }
      } else {
        msg.textContent = 'مفيش جهاز عيادة متحدد لحد دلوقتي — كل الأجهزة لسه بتقدر تكتب. '
          + 'اختار الجهاز اللي بتسجّل عليه كل حاجة.';
        bar.appendChild(msg);
        var b2 = el('button', 'background:#ffe4e6;color:#7f1d1d;border:0;border-radius:9px;'
          + 'font:800 11px system-ui;padding:5px 11px;cursor:pointer;white-space:nowrap');
        b2.textContent = 'خلي الجهاز ده جهاز العيادة';
        b2.onclick = function () { claim(bar, b2); };
        bar.appendChild(b2);
      }

      try { document.body.appendChild(bar); } catch (e) {}
    }

    function boot() {
      render();
      ['vetora-clinic-changed', 'vetora-mode-changed', 'vetora-devices-updated', 'vetora-staff-changed']
        .forEach(function (ev) { try { window.addEventListener(ev, function () { setTimeout(render, 60); }); } catch (e) {} });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {}
})();
