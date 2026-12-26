(function () {
  try {
    /* The first run of a brand-new clinic.
     *
     * A clinic that has never been set up gets one screen instead of the five gated steps: the
     * clinic name, the owner name and one password. Then the real cash in the drawer, which opens
     * the shift, then its first real item. The device is claimed as the clinic device in the same
     * pass, because whoever set the password is standing at it.
     *
     * A clinic that already has a profile and a password never sees any of this: the gate below
     * only arms when there is neither an admin password nor an owner name on the device.
     */
    var LS_PROFILE = 'vetora_clinic_profile_v5';
    var LS_PIN = 'vetora_admin_pin_v6';
    var LS_ROSTER = 'vetora_staff_roster_v1';
    var LS_SIGNED = 'vetora_staff_signed_v1';
    var LS_SHIFT = 'vetora_shift_v5';
    var LS_INV = 'vetora_inventory_v5';

    function rd(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function wr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function day() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

    function hasSetup() {
      var pin = null;
      try { pin = localStorage.getItem(LS_PIN); } catch (e) { pin = null; }
      var hasPin = !!(pin && String(pin).trim() && String(pin).trim() !== 'null');
      var p = rd(LS_PROFILE, null) || {};
      var hasName = !!String(p.ownerName || '').trim();
      return hasPin || hasName;
    }
    if (hasSetup()) return;

    function signedIn() {
      try {
        var s = JSON.parse(localStorage.getItem('vetora_auth_session_v1') || 'null');
        return !!(s && (s.access_token || s.refresh_token));
      } catch (e) { return false; }
    }
    /* no session yet: the sign-in screen owns the device, and the first run waits behind it */
    if (!signedIn()) return;

    var ov = null;
    var state = { clinicName: '', ownerName: '', code: '' };
    try { window.__vetoraFirstRunActive = true; } catch (e) {}
    function push(reason) {
      try {
        window.__vetoraFirstRunPush = true;
        if (window.__vetoraOffline && window.__vetoraOffline.syncNow) window.__vetoraOffline.syncNow(reason);
      } catch (e) {}
      setTimeout(function () { try { window.__vetoraFirstRunPush = false; } catch (e2) {} }, 6000);
    }
    /* the row as it is right now: the app saves its own empty copy seconds after it boots, so this
       has to be read before that, not after */
    var earlyRemote = null;
    try { earlyRemote = remoteState(); } catch (e) {}

    /* a brand-new clinic must not be told its sync failed or that it needs a backup before it has
       sold anything: those notices belong to a clinic that is running */
    function quiet() {
      if (document.getElementById('vt-firstrun-quiet')) return;
      var st = document.createElement('style');
      st.id = 'vt-firstrun-quiet';
      st.textContent = '#vetora-sync-banner,#vetora-net-badge,#vt-backup-note{display:none!important}';
      (document.head || document.documentElement).appendChild(st);
    }
    function unquiet() {
      var st = document.getElementById('vt-firstrun-quiet');
      if (st && st.parentNode) st.parentNode.removeChild(st);
    }
    function box(html, mount) {
      quiet();
      if (ov) { try { ov.remove(); } catch (e) {} }
      ov = document.createElement('div');
      ov.id = 'vt-firstrun';
      ov.setAttribute('dir', 'rtl');
      ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#020814;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;padding:18px;overflow:auto';
      ov.innerHTML = '<div style="max-width:460px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:24px;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)">' + html + '</div>';
      document.body.appendChild(ov);
      try { mount && mount(); } catch (e) {}
    }
    var IN = 'width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;outline:none';
    var BTN = 'width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer';
    var LBL = 'display:block;font-size:12px;color:#94B8E8;margin:12px 0 6px;font-weight:700';

    function head(step) {
      return '<div style="font-size:22px;font-weight:900;text-align:center">Vet<span style="color:#00A3FF">ora</span></div>' +
        '<div style="font-size:11px;color:#5b7ba6;text-align:center;margin-top:4px">خطوة ' + step + ' من ٣</div>';
    }
    function err(id) { return '<div id="' + id + '" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div>'; }

    /* ---------- step 1: the clinic, the owner, one password ---------- */
    function step1() {
      box(head('١') +
        '<h3 style="margin:12px 0 4px;font-size:17px;font-weight:900;text-align:center">إعداد العيادة</h3>' +
        '<p style="margin:0;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">ثلاث خانات وبس، وبعدها تبدأ الشغل.</p>' +
        '<label style="' + LBL + '">اسم العيادة</label>' +
        '<input id="fr-clinic" autocomplete="off" placeholder="مثال: عيادة النور" style="' + IN + '">' +
        '<label style="' + LBL + '">اسم المالك</label>' +
        '<input id="fr-owner" autocomplete="off" placeholder="اسمك" style="' + IN + '">' +
        '<label style="' + LBL + '">كلمة مرور الإدارة</label>' +
        '<input id="fr-pass" type="password" autocomplete="new-password" placeholder="٦ أرقام على الأقل" style="' + IN + '">' +
        err('fr-err') +
        '<button id="fr-go" style="' + BTN + ';margin-top:6px">كمّل</button>' +
        '<div style="font-size:11px;color:#5b7ba6;margin-top:12px;line-height:1.8;text-align:center">كلمة المرور دي بتفتح شاشات المخزن والمبيعات والفلوس على الجهاز ده.</div>',
        function () {
          var c = document.getElementById('fr-clinic'), o = document.getElementById('fr-owner'), p = document.getElementById('fr-pass');
          var e = document.getElementById('fr-err'), go = document.getElementById('fr-go');
          function fail(m) { e.textContent = m; }
          function run() {
            var cn = String(c.value || '').trim(), on = String(o.value || '').trim(), pw = String(p.value || '');
            if (!cn) return fail('اكتب اسم العيادة');
            if (!on) return fail('اكتب اسم المالك');
            /* قاعدة الحفظ نفسها (VetoraPin.make): ٦ أرقام على الأقل. الخانة لازم تقولها قبل
               ما الحفظ يرفض، وإلا المالك يشوف «مش قادر أظبط» وهو مش عارف السبب. */
            if (!/^\d{6,}$/.test(pw.trim())) return fail('كلمة المرور ٦ أرقام على الأقل');
            go.disabled = true; go.textContent = 'بيتظبط…';
            var P = window.VetoraPin;
            if (!P || !P.make) { go.disabled = false; go.textContent = 'كمّل'; return fail('مش قادر أظبط كلمة المرور — أعد تحميل الصفحة'); }
            P.make(pw).then(function (rec) {
              P.write(rec);
              var prof = rd(LS_PROFILE, null) || {};
              prof.branchName = cn;
              prof.ownerName = on;
              /* this clinic has no phone numbers yet: say so, so the header shows nothing instead
                 of another clinic's numbers coming through the built-in default */
              prof.phone1 = '';
              prof.phone2 = '';
              prof.phonesCleared = true;
              wr(LS_PROFILE, prof);
              /* the owner is the first staff member, signed in on this device, with a code he can
                 use later if he signs out */
              state.clinicName = cn; state.ownerName = on;
              state.code = String(Math.floor(1000 + Math.random() * 9000));
              var roster = rd(LS_ROSTER, []);
              roster = Array.isArray(roster) ? roster : [];
              var hasOwner = false;
              for (var i = 0; i < roster.length; i++) { if (roster[i] && String(roster[i].id) === 'st-owner') hasOwner = true; }
              if (!hasOwner) roster.unshift({ id: 'st-owner', name: on, code: state.code });
              wr(LS_ROSTER, roster);
              wr(LS_SIGNED, { id: 'st-owner', name: on, at: new Date().toISOString() });
              /* the device that made the password is the clinic device: no closed loop */
              try { if (window.__vetoraMode && window.__vetoraMode.unlock) window.__vetoraMode.unlock(); } catch (e2) {}
              try { if (window.__vetoraOffline && window.__vetoraOffline.clinicClaim) window.__vetoraOffline.clinicClaim(); } catch (e3) {}
              push('first-run-setup');
              step2();
            }, function (err) {
              go.disabled = false; go.textContent = 'كمّل';
              var m = String((err && err.message) || '');
              if (m.indexOf('pin too short') >= 0) return fail('كلمة المرور ٦ أرقام على الأقل');
              if (m.indexOf('empty pin') >= 0) return fail('اكتب كلمة المرور');
              fail('مش قادر أظبط كلمة المرور — جرّب تاني');
            });
          }
          go.onclick = run;
          p.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') run(); });
          o.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') run(); });
          c.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') run(); });
          try { c.focus(); } catch (e5) {}
        });
    }

    /* ---------- step 2: the real cash in the drawer, which opens the shift ---------- */
    function step2() {
      box(head('٢') +
        '<h3 style="margin:12px 0 4px;font-size:17px;font-weight:900;text-align:center">الكاش اللي في الدرج دلوقتي كام؟</h3>' +
        '<p style="margin:0;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">اكتب الرقم الحقيقي اللي في الدرج دلوقتي. الرقم ده هو رصيد بداية اليوم، والوردية هتفتح عليه.</p>' +
        '<label style="' + LBL + '">الكاش في الدرج (ج.م)</label>' +
        '<input id="fr-cash" inputmode="decimal" autocomplete="off" placeholder="مثال: 500" style="' + IN + ';font-size:22px;font-weight:900">' +
        err('fr-err2') +
        '<button id="fr-go2" style="' + BTN + ';margin-top:6px">افتح الوردية</button>',
        function () {
          var inp = document.getElementById('fr-cash'), e = document.getElementById('fr-err2'), go = document.getElementById('fr-go2');
          function run() {
            var raw = String(inp.value || '').replace(/[^\d.]/g, '');
            if (!raw) { e.textContent = 'اكتب الكاش اللي في الدرج'; return; }
            var n = Number(raw);
            if (!isFinite(n) || n < 0) { e.textContent = 'رقم غير صحيح'; return; }
            var now = new Date();
            wr(LS_SHIFT, {
              isOpen: true, date: day(), openedAt: now.toISOString(), openedAtMs: now.getTime(),
              openingCash: n, openingCashDiff: 0, openingCashReason: '', debtCollectionsCash: 0, refundsCash: 0, history: []
            });
            push('first-run-open');
            step3();
          }
          go.onclick = run;
          inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') run(); });
          try { inp.focus(); } catch (e3) {}
        });
    }

    /* ---------- step 3: one real item, so a first sale can be rung ---------- */
    function step3() {
      box(head('٣') +
        '<h3 style="margin:12px 0 4px;font-size:17px;font-weight:900;text-align:center">ضيف أول صنف عندك</h3>' +
        '<p style="margin:0;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">صنف حقيقي واحد يكفي عشان تعمل أول بيعة. مفيش أصناف جاهزة بتتحمّل.</p>' +
        '<label style="' + LBL + '">اسم الصنف</label>' +
        '<input id="fr-item" autocomplete="off" placeholder="مثال: دراي فود ١ كجم" style="' + IN + '">' +
        '<label style="' + LBL + '">سعر البيع (ج.م)</label>' +
        '<input id="fr-price" inputmode="decimal" autocomplete="off" placeholder="0" style="' + IN + '">' +
        '<label style="' + LBL + '">الكمية</label>' +
        '<input id="fr-qty" inputmode="numeric" autocomplete="off" placeholder="1" style="' + IN + '">' +
        err('fr-err3') +
        '<button id="fr-go3" style="' + BTN + ';margin-top:6px">احفظ وابدأ</button>' +
        '<button id="fr-skip" style="width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font-weight:700;font-size:13px;cursor:pointer">أضيفه بعدين</button>',
        function () {
          var nm = document.getElementById('fr-item'), pr = document.getElementById('fr-price'), qt = document.getElementById('fr-qty');
          var e = document.getElementById('fr-err3'), go = document.getElementById('fr-go3'), skip = document.getElementById('fr-skip');
          function run() {
            var name = String(nm.value || '').trim();
            var price = Number(String(pr.value || '').replace(/[^\d.]/g, ''));
            var qty = Number(String(qt.value || '').replace(/[^\d.]/g, ''));
            if (!name) { e.textContent = 'اكتب اسم الصنف'; return; }
            if (!isFinite(price) || price <= 0) { e.textContent = 'اكتب سعر بيع أكبر من صفر'; return; }
            if (!isFinite(qty) || qty <= 0) { e.textContent = 'اكتب كمية أكبر من صفر'; return; }
            var inv = rd(LS_INV, []);
            inv = Array.isArray(inv) ? inv : [];
            inv.unshift({
              id: 'inv-' + Date.now(), name: name, category: '', supplierName: '',
              packagingType: 'unit', bagWeightKg: 1, unitName: 'قطعة',
              quantity: qty, minStock: 1, buyPrice: 0, sellPrice: price, pricePerKg: 0,
              totalCost: 0, paidAmount: 0, purchaseQty: qty, paymentSource: '', expiryDate: '',
              by: state.ownerName || ''
            });
            wr(LS_INV, inv);
            push('first-run-item');
            done(true);
          }
          go.onclick = run;
          skip.onclick = function () { done(false); };
          try { nm.focus(); } catch (e3) {}
        });
    }

    function done(withItem) {
      box(head('٣') +
        '<h3 style="margin:12px 0 4px;font-size:18px;font-weight:900;text-align:center;color:#4ade80">العيادة جاهزة</h3>' +
        '<p style="margin:0;font-size:12px;color:#94B8E8;line-height:1.9;text-align:center">' +
        'الوردية فتحت على كاش الدرج اللي كتبته' + (withItem ? '، وأول صنف بقى في المخزن' : '، وتقدر تضيف أصنافك من «أقسام المخزن»') + '.</p>' +
        '<div style="margin-top:14px;background:#041129;border:1px solid #1E498A;border-radius:12px;padding:12px;text-align:center">' +
        '<div style="font-size:11px;color:#94B8E8">كود الدخول بتاعك بعد كده</div>' +
        '<div style="font-size:26px;font-weight:900;letter-spacing:.4em;color:#00A3FF">' + state.code + '</div>' +
        '<div style="font-size:10px;color:#5b7ba6;margin-top:4px">اكتبه لو خرجت من الجهاز. تقدر تغيّره من «الأطباء والجرومرز».</div></div>' +
        '<button id="fr-done" style="' + BTN + ';margin-top:14px">ابدأ الشغل</button>',
        function () {
          var b = document.getElementById('fr-done');
          b.onclick = function () {
            push('first-run-done');
            setTimeout(function () { try { window.__vetoraFirstRunActive = false; } catch (e3) {} }, 2500);
            setTimeout(function () { try { location.reload(); } catch (e2) {} }, 900);
          };
        });
    }

    /* A device that just signed in to a clinic that already has a profile must not see any of
       this: the profile arrives with the first sync. So the screen is held (which keeps the staff
       gate down) until that sync lands, then either the setup is there and this step stands aside,
       or it is a genuinely new clinic and the first run starts. */
    function pending() {
      box('<div style="text-align:center;padding:8px 0"><div style="font-size:22px;font-weight:900">Vet<span style="color:#00A3FF">ora</span></div>' +
        '<div style="font-size:13px;color:#94B8E8;margin-top:12px">بنجهّز العيادة…</div></div>');
    }
    /* what the cloud says about this clinic: a clinic that has a profile or any real work in it is
       not a new clinic, whatever this device happens to hold locally */
    function remoteState() {
      var cfg = rd('vetora_cloud_cfg_v5', {}) || {};
      var ws = '';
      try { ws = String(JSON.parse(localStorage.getItem('vetora_workspace_code') || '""') || ''); } catch (e) { ws = ''; }
      /* a device that has never had cloud settings saved holds an empty object here, and the app
         stores the key under anonKey. The built-in defaults are what every other module falls
         back to, so this read uses them too instead of waiting for settings nobody typed. */
      var base = String(cfg.url || '').trim() || 'https://hhklidqfgvkgbnvjojem.supabase.co';
      var key = String(cfg.anonKey || cfg.key || '').trim() || 'sb_publishable_Pf9_-lxqm2prbA0w11JRiQ_daBQT5iS';
      if (!ws) return Promise.resolve(null);
      var tok = '';
      try { var s = JSON.parse(localStorage.getItem('vetora_auth_session_v1') || 'null'); tok = (s && s.access_token) || ''; } catch (e) {}
      var url = base.replace(/\/+$/, '') + '/rest/v1/vetora_state?workspace_id=eq.' + encodeURIComponent(ws) + '&branch_id=eq.main&select=payload';
      /* the app wraps fetch and answers state reads from its own copy; this question is about the
         cloud itself, so it goes out on a plain request the wrapper does not see */
      return new Promise(function (resolve) {
        try {
          var x = new XMLHttpRequest();
          x.open('GET', url, true);
          x.setRequestHeader('apikey', key);
          x.setRequestHeader('Authorization', 'Bearer ' + tok);
          x.setRequestHeader('Accept', 'application/json');
          x.onload = function () { try { resolve(x.status >= 200 && x.status < 300 ? JSON.parse(x.responseText) : null); } catch (e) { resolve(null); } };
          x.onerror = function () { resolve(null); };
          x.ontimeout = function () { resolve(null); };
          x.send();
        } catch (e) { resolve(null); }
      }).then(function (rows) {
        var p = (rows && rows[0] && rows[0].payload) || {};
        var prof = p.clinicProfile || {};
        var activity = (Array.isArray(p.sales) && p.sales.length) || (Array.isArray(p.clients) && p.clients.length) ||
          (Array.isArray(p.inventory) && p.inventory.length) || (Array.isArray(p.auditLogs) && p.auditLogs.length) ||
          !!(p.shift && (p.shift.isOpen || (Array.isArray(p.shift.history) && p.shift.history.length)));
        return { hasProfile: !!String(prof.ownerName || '').trim(), hasActivity: !!activity, keys: Object.keys(p).length };
      }).catch(function () { return null; });
    }
    /* The check never answered. A brand-new clinic must not be dropped back on the plain screen
       as if nothing happened: whoever just signed in would see a clinic with no setup and no
       reason. Say what stopped it, and let them try again. */
    function stuck() {
      box('<div style="text-align:center;padding:6px 0">' +
        '<div style="font-size:22px;font-weight:900">Vet<span style="color:#00A3FF">ora</span></div>' +
        '<h3 style="margin:14px 0 6px;font-size:16px;font-weight:900">مش قادرين نتأكد من بيانات العيادة</h3>' +
        '<p style="margin:0;font-size:12px;color:#94B8E8;line-height:1.9">الجهاز مش قادر يوصل للسحابة دلوقتي. مش هنفتح شاشة الإعداد قبل ما نتأكد إن العيادة دي جديدة — عشان ما نغطّيش على عيادة شغالة. اتأكد من النت وجرّب تاني.</p>' +
        '<button id="fr-retry" style="' + BTN + ';margin-top:14px">حاول تاني</button></div>',
        function () {
          var b = document.getElementById('fr-retry');
          if (!b) return;
          b.onclick = function () { b.disabled = true; b.textContent = 'بحاول…'; pending(); tries = 0; setTimeout(decide, 400); };
        });
    }
    var tries = 0, decided = false;
    function standDown() {
      if (decided) return;
      decided = true;
      try { if (ov) ov.remove(); } catch (e) {}
      ov = null; unquiet();
      try { window.__vetoraFirstRunActive = false; } catch (e2) {}
    }
    function openSetup() {
      if (decided) return;
      decided = true;
      step1();
    }
    /* Nothing here guesses. The setup screen only opens when the clinic is known to be empty: the
       cloud says so, or the first sync finished and this device still holds no profile. A read that
       is slow, refused or partial just means waiting; if it never becomes clear, the screen never
       opens and says why instead of leaving the device looking like a clinic with no setup. */
    function decide() {
      if (decided) return;
      if (hasSetup()) { standDown(); return; }
      if (tries === 0 || tries % 5 === 0) {
        var read = (tries === 0 && earlyRemote) ? Promise.resolve(earlyRemote) : remoteState();
        read.then(function (st) {
          if (decided) return;
          if (st && (st.hasProfile || st.hasActivity)) { standDown(); return; }
          if (st && st.hasProfile === false && st.hasActivity === false) { openSetup(); return; }
        });
      }
      if (tries++ > 24) { stuck(); return; }
      setTimeout(decide, 800);
    }
    function boot() {
      if (!document.body) { setTimeout(boot, 60); return; }
      pending();
      decide();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {}
})();
