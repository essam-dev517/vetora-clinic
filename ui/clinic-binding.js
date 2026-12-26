/* clinic-binding: the device asks the account which clinic it belongs to, instead of
   someone typing a workspace code.
   - one membership  -> bind silently (writes vetora_workspace_code = clinic_id, reload)
   - several         -> chooser
   - none            -> clear message; no create-clinic button (clinics are made by hand)
   Devices that already have a workspace code are untouched: this file returns at once. */
(function () {
  try {
    var CODE_KEY = "vetora_workspace_code";
    var AUTH_KEY = "vetora_auth_session_v1";
    var CFG_KEY = "vetora_cloud_cfg_v5";
    var DEF_URL = "https://hhklidqfgvkgbnvjojem.supabase.co";
    var DEF_KEY = "sb_publishable_Pf9_-lxqm2prbA0w11JRiQ_daBQT5iS";

    function readCode() {
      try {
        var raw = localStorage.getItem(CODE_KEY), c = "";
        try { c = raw ? JSON.parse(raw) : ""; } catch (e) { c = raw || ""; }
        return String(c || "").trim();
      } catch (e) { return ""; }
    }
    if (readCode()) return; /* already bound: nothing to do */

    function cfg() {
      try {
        var c = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
        if (c && c.url && c.key) return c;
      } catch (e) {}
      return { url: DEF_URL, key: DEF_KEY };
    }
    function sess() {
      try {
        var s = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
        return (s && s.access_token) ? s : null;
      } catch (e) { return null; }
    }
    function saveSess(d) {
      try {
        var s = {
          access_token: d.access_token,
          refresh_token: d.refresh_token,
          expires_at: Date.now() + ((d.expires_in || 3600) * 1000),
          email: (d.user && d.user.email) || ""
        };
        localStorage.setItem(AUTH_KEY, JSON.stringify(s));
      } catch (e) {}
    }
    function net() { return window.__vtRealFetch || window.fetch.bind(window); }
    /* الدور بييجي من العضوية نفسها (clinic_members.role) وبيتخزن ككاش للأوفلاين.
       لو الرد مش واضح، بنسيب الدور زي ما هو بدل ما نخمّنه. */
    function keepRole(rows, clinicId) {
      try {
        if (window.__vetoraRoles && window.__vetoraRoles.fromMembership) {
          var r = window.__vetoraRoles.fromMembership(rows, clinicId);
          if (r) window.__vetoraRoles.set(r);
          return r || null;
        }
      } catch (e) {}
      return null;
    }
    function bind(id) {
      try { localStorage.setItem(CODE_KEY, JSON.stringify(String(id))); } catch (e) {}
      try { location.reload(); } catch (e) {}
    }

    /* ---- screen ---- */
    var root = null;
    function screen() {
      if (root) return root;
      var g = document.getElementById("vc-gate"); if (g) g.remove();
      var w = document.getElementById("vt-wscode"); if (w) w.remove();
      var d = document.createElement("div");
      d.id = "vt-bind";
      d.setAttribute("dir", "rtl");
      d.style.cssText = "position:fixed;inset:0;z-index:100001;background:#020814;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;padding:20px";
      d.innerHTML = '<div style="max-width:430px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:26px;text-align:center;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)"><div style="font-size:24px;font-weight:900;margin-bottom:4px">Vet<span style="color:#00A3FF">ora</span></div><div id="vb-body"></div></div>';
      document.body.appendChild(d);
      root = d;
      return d;
    }
    function body(html) { screen(); document.getElementById("vb-body").innerHTML = html; }
    function say(m, c) {
      var el = document.getElementById("vb-err");
      if (el) { el.style.color = c || "#fb7185"; el.textContent = m || ""; }
    }
    var INPUT = 'style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;outline:none;margin-bottom:10px"';
    var BTN = 'style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer"';

    /* ---- sign in (email + password), same endpoints cloud-session uses ---- */
    function signInForm() {
      body('<div style="font-size:13px;color:#94B8E8;line-height:1.7;margin:10px 0 18px">ادخل بإيميل العيادة وكلمة المرور، والجهاز هيربط نفسه بالعيادة لوحده.</div>' +
        '<input id="vb-email" type="email" inputmode="email" autocomplete="username" placeholder="الإيميل" ' + INPUT + '>' +
        '<input id="vb-pass" type="password" autocomplete="current-password" placeholder="كلمة المرور" ' + INPUT + '>' +
        '<div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:2px;line-height:1.5"></div>' +
        '<button id="vb-go" ' + BTN + '>دخول</button>' +
        '<div style="font-size:11px;color:#5b7ba6;margin-top:14px;line-height:1.7">مفيش حساب؟ الحسابات بتتعمل من عند اللي ظبطلك النظام.</div>');
      var em = document.getElementById("vb-email"), pw = document.getElementById("vb-pass"), go = document.getElementById("vb-go");
      var run = function () {
        var e = (em.value || "").trim(), p = pw.value || "";
        if (!e || e.indexOf("@") < 0) { say("اكتب الإيميل صح"); return; }
        if (!p) { say("اكتب كلمة المرور"); return; }
        say(""); go.disabled = true; go.style.opacity = ".6"; go.textContent = "بيدخل...";
        var c = cfg();
        net()(c.url + "/auth/v1/token?grant_type=password", {
          method: "POST",
          headers: { apikey: c.key, "Content-Type": "application/json" },
          body: JSON.stringify({ email: e, password: p })
        }).then(function (r) {
          return r.text().then(function (t) {
            var j = null; try { j = JSON.parse(t); } catch (x) {}
            if (r.ok && j && j.access_token) { saveSess(j); resolve(); return; }
            go.disabled = false; go.style.opacity = "1"; go.textContent = "دخول";
            var m = String((j && (j.error_description || j.msg || j.error)) || "");
            if (/Invalid login credentials/i.test(m)) say("الإيميل أو كلمة المرور غلط");
            else if (/Email not confirmed/i.test(m)) say("الإيميل لسه مااتفعّلش — افتح رسالة التفعيل الأول");
            else if (/rate limit|too many/i.test(m)) say("محاولات كتير، استنى شوية وجرّب تاني");
            else say("مش قادرين ندخلك: " + (m.slice(0, 120) || "خطأ غير معروف"));
          });
        }).catch(function () {
          go.disabled = false; go.style.opacity = "1"; go.textContent = "دخول";
          say("مفيش نت — اتأكد من الاتصال وجرّب تاني");
        });
      };
      go.onclick = run;
      pw.addEventListener("keydown", function (e) { if (e.key === "Enter") run(); });
      em.addEventListener("keydown", function (e) { if (e.key === "Enter") pw.focus(); });
      em.focus();
    }

    /* ---- memberships ---- */
    function resolve() {
      var s = sess();
      if (!s) { signInForm(); return; }
      body('<div style="font-size:13px;color:#94B8E8;line-height:1.7;margin:10px 0 6px">بندوّر على عيادتك…</div><div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px"></div>');
      var c = cfg();
      net()(c.url + "/rest/v1/clinic_members?select=clinic_id,role&order=created_at.asc", {
        headers: { apikey: c.key, Authorization: "Bearer " + s.access_token }
      }).then(function (r) {
        return r.text().then(function (t) {
          var rows = null; try { rows = JSON.parse(t); } catch (x) {}
          if (r.status === 401) { try { localStorage.removeItem(AUTH_KEY); } catch (e) {} signInForm(); return; }
          if (!r.ok || !(rows instanceof Array)) {
            body('<div style="font-size:13px;color:#94B8E8;line-height:1.8;margin:10px 0 16px">مش قادرين نجيب بيانات العيادة دلوقتي.</div><div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px"></div><button id="vb-retry" ' + BTN + '>جرّب تاني</button>');
            document.getElementById("vb-retry").onclick = resolve;
            say("لو المشكلة كمّلت، كلّم اللي ظبطلك النظام");
            return;
          }
          if (rows.length === 0) {
            body('<div style="font-size:14px;color:#fff;line-height:1.9;margin:12px 0 8px">الحساب ده مش مربوط بأي عيادة.</div>' +
              '<div style="font-size:12px;color:#94B8E8;line-height:1.9;margin-bottom:18px">كلّم اللي ظبطلك النظام وهو يربط الحساب بالعيادة، وبعدها ادخل تاني.</div>' +
              '<div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px"></div>' +
              '<button id="vb-other" ' + BTN + '>دخول بحساب تاني</button>');
            document.getElementById("vb-other").onclick = function () {
              try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
              signInForm();
            };
            return;
          }
          if (rows.length === 1) { keepRole(rows, rows[0].clinic_id); bind(rows[0].clinic_id); return; }
          choose(rows);
        });
      }).catch(function () {
        body('<div style="font-size:13px;color:#94B8E8;line-height:1.8;margin:10px 0 16px">مفيش نت — مش قادرين نجيب عياداتك.</div><div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px"></div><button id="vb-retry" ' + BTN + '>جرّب تاني</button>');
        document.getElementById("vb-retry").onclick = resolve;
      });
    }

    function choose(rows) {
      var c = cfg(), s = sess();
      var paint = function (names) {
        var html = '<div style="font-size:13px;color:#94B8E8;line-height:1.7;margin:10px 0 16px">الحساب ده تابع لأكتر من عيادة. اختار العيادة اللي الجهاز ده بيشتغل فيها.</div>';
        for (var i = 0; i < rows.length; i++) {
          var id = rows[i].clinic_id, nm = (names && names[id]) || id;
          html += '<button data-cid="' + String(id).replace(/"/g, "&quot;") + '" style="width:100%;margin-bottom:10px;padding:13px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-weight:800;font-size:14px;cursor:pointer;text-align:center">' + String(nm).replace(/</g, "&lt;") + '</button>';
        }
        html += '<div id="vb-err" style="color:#fb7185;font-size:12px;min-height:18px"></div>';
        body(html);
        var btns = document.querySelectorAll('#vt-bind button[data-cid]');
        for (var k = 0; k < btns.length; k++) {
          btns[k].onclick = function () {
            var cid = this.getAttribute("data-cid");
            keepRole(rows, cid);
            bind(cid);
          };
        }
      };
      paint(null);
      net()(c.url + "/rest/v1/clinics?select=id,name", {
        headers: { apikey: c.key, Authorization: "Bearer " + s.access_token }
      }).then(function (r) { return r.json(); }).then(function (list) {
        var names = {};
        if (list instanceof Array) for (var i = 0; i < list.length; i++) names[list[i].id] = list[i].name;
        paint(names);
      }).catch(function () {});
    }

    function start() {
      if (document.body) resolve();
      else document.addEventListener("DOMContentLoaded", resolve);
    }
    start();
  } catch (e) {}
})();
