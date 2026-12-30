/* built from src/client-link/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/client-link/index.js
  (function() {
    var KEY = "vetora_client_links_v1";
    var PROFILE = "vetora_clinic_profile_v5";
    var SESSION = "vetora_auth_session_v1";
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
        return true;
      } catch (e) {
        return false;
      }
    }
    function links() {
      var m = rd(KEY, null);
      if (m && typeof m === "object" && !Array.isArray(m)) return m;
      var p = rd(PROFILE, null) || {};
      if (p.clientLinks && typeof p.clientLinks === "object") return p.clientLinks;
      return {};
    }
    function saveLinks(m) {
      var ok = wr(KEY, m || {});
      try {
        var p = rd(PROFILE, null) || {};
        p.clientLinks = m || {};
        wr(PROFILE, p);
      } catch (e) {
      }
      try {
        if (window.__vetoraSetProfile) window.__vetoraSetProfile({ clientLinks: m || {} });
      } catch (e) {
      }
      try {
        if (window.__vetoraOffline && window.__vetoraOffline.setDirty) window.__vetoraOffline.setDirty();
      } catch (e) {
      }
      return ok;
    }
    function versionOf(clientId) {
      var v = links()[String(clientId)];
      return String(v == null || v === "" ? "1" : v);
    }
    function bump(clientId) {
      var m = Object.assign({}, links());
      var next = String(Number(versionOf(clientId)) + 1);
      m[String(clientId)] = next;
      saveLinks(m);
      return next;
    }
    function clinicId() {
      try {
        return String(JSON.parse(localStorage.getItem("vetora_workspace_code") || '""') || "").trim();
      } catch (e) {
        return "";
      }
    }
    function token() {
      try {
        var s = rd(SESSION, null) || {};
        return String(s.access_token || "");
      } catch (e) {
        return "";
      }
    }
    function fnUrl() {
      var base = "";
      try {
        var off = window.__vetoraOffline;
        if (off && typeof off.cloud === "function") {
          var c = off.cloud();
          base = String(c && c.url || "");
        }
      } catch (e) {
      }
      if (!base) {
        var cfg = rd("vetora_cloud_cfg_v5", {}) || {};
        base = String(cfg.url || "");
      }
      base = String(base || "").trim().replace(/\/+$/, "");
      if (!base) return "";
      return base + "/functions/v1/client-page";
    }
    function pageUrl(tok) {
      var base = location.origin + location.pathname.replace(/[^/]*$/, "");
      return base + "client.html?t=" + encodeURIComponent(tok);
    }
    function mint(clientId) {
      var fn = fnUrl();
      var jwt = token();
      var cid = clinicId();
      if (!fn) return Promise.resolve({ ok: false, why: "no_cloud" });
      if (!jwt) return Promise.resolve({ ok: false, why: "no_session" });
      if (!cid) return Promise.resolve({ ok: false, why: "no_clinic" });
      return fetch(fn, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + jwt },
        body: JSON.stringify({ action: "mint", clinicId: cid, clientId: String(clientId), version: versionOf(clientId) })
      }).then(function(r) {
        return r.json().then(function(b) {
          return { status: r.status, body: b };
        });
      }).then(function(res) {
        if (res.status === 200 && res.body && res.body.token) return { ok: true, url: pageUrl(res.body.token), token: res.body.token };
        return { ok: false, why: res.body && res.body.error || "http_" + res.status };
      }).catch(function() {
        return { ok: false, why: "network" };
      });
    }
    function say(msg, bad) {
      try {
        var old = document.getElementById("vt-cl-note");
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var el2 = document.createElement("div");
        el2.id = "vt-cl-note";
        el2.setAttribute("dir", "rtl");
        el2.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);width:min(600px,92vw);bottom:24px;z-index:100006;background:" + (bad ? "rgba(127,29,29,.97)" : "rgba(6,24,56,.97)") + ";border:1px solid " + (bad ? "rgba(251,113,133,.6)" : "rgba(0,163,255,.5)") + ";color:#fff;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)";
        el2.textContent = msg;
        document.body.appendChild(el2);
        setTimeout(function() {
          try {
            if (el2.parentNode) el2.parentNode.removeChild(el2);
          } catch (e) {
          }
        }, 7e3);
        return true;
      } catch (e) {
        return false;
      }
    }
    var REASONS = {
      no_cloud: "مفيش رابط سحابة متظبط على الجهاز — اللينك بيتولد من السيرفر.",
      no_session: "الجلسة انتهت. اقفل وافتح البرنامج تاني.",
      no_clinic: "كود العيادة مش موجود على الجهاز ده.",
      not_member: "الحساب ده مش عضو في العيادة، فمش قادر يعمل لينك.",
      bad_session: "الجلسة مش صالحة. سجّل الدخول من جديد.",
      network: "مفيش اتصال بالإنترنت — اللينك محتاج نت لحظة إنشائه.",
      not_configured: "الدالة مش متظبطة على السيرفر (السر ناقص)."
    };
    function copy(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function() {
          return true;
        }).catch(function() {
          return false;
        });
      } catch (e) {
      }
      return Promise.resolve(false);
    }
    var MOUNT = "vt-client-link-mount";
    function isOwner() {
      try {
        return !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
      } catch (e) {
        return false;
      }
    }
    function heading() {
      var hs = [].slice.call(document.querySelectorAll("h2"));
      for (var i = 0; i < hs.length; i++) if (/العيادة والعملاء/.test(hs[i].textContent || "")) return hs[i];
      return null;
    }
    function el(tag, css, text) {
      var e = document.createElement(tag);
      if (css) e.style.cssText = css;
      if (text != null) e.textContent = text;
      return e;
    }
    function clients() {
      var v = rd("vetora_clients_v5", []);
      return Array.isArray(v) ? v : [];
    }
    var panelOpen = false;
    function render(host) {
      host.innerHTML = "";
      var box = el("div", "background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:16px;margin:12px 0;color:#fff;direction:rtl");
      var head = el("div", "display:flex;align-items:center;justify-content:space-between;gap:8px");
      head.appendChild(el("div", "font:900 15px system-ui", "صفحة العميل (لينك خاص)"));
      var tgl = el("button", "padding:6px 12px;border-radius:10px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 11px system-ui;cursor:pointer", panelOpen ? "إخفاء" : "فتح");
      tgl.setAttribute("data-testid", "client-link-toggle");
      tgl.onclick = function() {
        panelOpen = !panelOpen;
        render(host);
      };
      head.appendChild(tgl);
      box.appendChild(head);
      if (!panelOpen) {
        host.appendChild(box);
        return;
      }
      box.appendChild(el("div", "font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:10px", "لينك لكل عميل يشوف بيه حيواناته وفواتيره هو بس. «لينك جديد» بيلغي القديم فوراً. الإرسال يدوي من الواتساب."));
      var list = clients();
      if (!list.length) box.appendChild(el("div", "font:800 12px system-ui;color:#fbbf24", "مفيش عملاء لسه."));
      var out = el("div", "margin-top:8px;font:800 11px system-ui;color:#34d399;min-height:16px;word-break:break-all");
      list.slice(0, 100).forEach(function(c) {
        var row = el("div", "display:flex;align-items:center;gap:8px;margin-bottom:6px");
        row.appendChild(el("div", "flex:1;min-width:0;font:800 12px system-ui;color:#CFE3FF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", String(c.name || c.id)));
        row.appendChild(el("span", "font:800 10px system-ui;color:#94B8E8", "نسخة " + versionOf(c.id)));
        var b = el("button", "padding:8px 12px;border-radius:10px;border:0;background:#0077FF;color:#fff;font:800 11px system-ui;cursor:pointer", "لينك");
        b.setAttribute("data-link-client", String(c.id));
        b.onclick = function() {
          out.style.color = "#94B8E8";
          out.textContent = "بنجهّز اللينك…";
          mint(c.id).then(function(r) {
            if (!r.ok) {
              out.style.color = "#fb7185";
              out.textContent = REASONS[r.why] || "مش قادر أعمل لينك (" + r.why + ")";
              return;
            }
            out.style.color = "#34d399";
            out.textContent = r.url;
            copy(r.url);
            say("اللينك اتنسخ — ابعته للعميل من الواتساب", false);
          });
        };
        row.appendChild(b);
        var nb = el("button", "padding:8px 10px;border-radius:10px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 11px system-ui;cursor:pointer", "لينك جديد");
        nb.setAttribute("data-newlink-client", String(c.id));
        nb.onclick = function() {
          var v = bump(c.id);
          out.style.color = "#34d399";
          out.textContent = "اللينك القديم اتلغى. اعمل «لينك» جديد للعميل (نسخة " + v + ")";
        };
        row.appendChild(nb);
        box.appendChild(row);
      });
      box.appendChild(out);
      host.appendChild(box);
    }
    function tick() {
      try {
        var host = document.getElementById(MOUNT);
        var h = heading();
        if (!h || !isOwner()) {
          if (host && host.parentNode) host.parentNode.removeChild(host);
          return;
        }
        var slot = document.getElementById("vt-client-link-slot");
        if (slot) {
          if (host && host.parentNode === slot) return;
          if (!host) {
            host = document.createElement("div");
            host.id = MOUNT;
          }
          slot.appendChild(host);
          render(host);
          return;
        }
        if (host && document.documentElement.contains(host)) return;
        var card = h.closest && h.closest(".vetora-card") || h.parentElement;
        if (!card || !card.parentElement) return;
        host = document.createElement("div");
        host.id = MOUNT;
        card.parentElement.insertBefore(host, card.nextSibling || null);
        render(host);
      } catch (e) {
      }
    }
    function boot() {
      tick();
      window.addEventListener("vetora-mode-changed", tick);
      setInterval(tick, 1500);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.__vetoraClientLink = {
      key: KEY,
      links,
      versionOf,
      bump,
      mint,
      fnUrl,
      pageUrl,
      clinicId,
      tick
    };
  })();
})();
