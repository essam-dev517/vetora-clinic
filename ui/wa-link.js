/* built from src/wa-link/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/wa-link/index.js
  (function() {
    function norm(raw) {
      var s = String(raw == null ? "" : raw).trim();
      if (!s) return null;
      s = s.replace(/[^\d+]/g, "");
      if (s.indexOf("+") > 0) s = s.replace(/\+/g, "");
      if (s.indexOf("00") === 0) s = "+" + s.slice(2);
      var d = s.replace(/^\+/, "");
      if (!/^\d+$/.test(d)) return null;
      if (/^0\d{10}$/.test(d)) d = "20" + d.slice(1);
      if (!/^\d{8,15}$/.test(d)) return null;
      return d;
    }
    function link(phone, text) {
      var n = norm(phone);
      if (!n) return null;
      return "https://wa.me/" + n + "?text=" + encodeURIComponent(String(text == null ? "" : text));
    }
    function clinicName() {
      try {
        var p = JSON.parse(localStorage.getItem("vetora_clinic_profile_v5") || "{}") || {};
        return String(p.branchName || p.name || "").trim();
      } catch (e) {
        return "";
      }
    }
    function remindText(client, clinic) {
      var c = client || {};
      if (!String(clinic || "").trim()) clinic = clinicName();
      var name = String(c.name || "").trim();
      var pets = Array.isArray(c.pets) ? c.pets.map(function(p) {
        return String(p && p.name || "").trim();
      }).filter(Boolean) : [];
      var who = pets.length ? " عن " + pets.join(" و ") : "";
      return "أهلاً" + (name ? " " + name : "") + "،\nتذكير من " + (String(clinic || "").trim() || "العيادة") + who + " بموعد المتابعة.\nلو محتاج تحدد ميعاد، رد على الرسالة دي.";
    }
    function say(msg) {
      try {
        var old = document.getElementById("vt-wa-note");
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var el = document.createElement("div");
        el.id = "vt-wa-note";
        el.setAttribute("dir", "rtl");
        el.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100005;background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.65);color:#FDE68A;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)";
        el.textContent = msg;
        document.body.appendChild(el);
        try {
          if (window.__vetoraBottom) window.__vetoraBottom.raise(el);
        } catch (e) {
        }
        setTimeout(function() {
          try {
            if (el.parentNode) el.parentNode.removeChild(el);
          } catch (e) {
          }
        }, 6e3);
        return true;
      } catch (e) {
        return false;
      }
    }
    function open(url) {
      try {
        var w = window.open(url, "_blank", "noopener");
        if (w) {
          try {
            w.opener = null;
          } catch (e) {
          }
          return true;
        }
      } catch (e) {
      }
      return false;
    }
    function showLink(url, text) {
      try {
        var old = document.getElementById("vt-wa-open");
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var ov = document.createElement("div");
        ov.id = "vt-wa-open";
        ov.setAttribute("dir", "rtl");
        ov.style.cssText = "position:fixed;inset:0;z-index:100006;background:rgba(2,8,20,.72);display:flex;align-items:center;justify-content:center;padding:18px";
        var box = document.createElement("div");
        box.style.cssText = "width:min(520px,94vw);background:#061838;border:1px solid rgba(37,211,102,.55);border-radius:16px;padding:18px;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,.5)";
        var h = document.createElement("div");
        h.style.cssText = "font:900 15px system-ui;margin-bottom:6px";
        h.textContent = "الرسالة جاهزة — افتح واتساب من اللينك";
        box.appendChild(h);
        var p1 = document.createElement("div");
        p1.style.cssText = "font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:10px";
        p1.textContent = "المتصفح منع فتح واتساب لوحده — اللينك جاهز، دوس عليه.";
        box.appendChild(p1);
        var a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener";
        a.id = "vt-wa-open-link";
        a.style.cssText = "display:block;padding:12px;border-radius:12px;background:#25D366;color:#04220F;font:900 13px system-ui;text-align:center;text-decoration:none;margin-bottom:8px";
        a.textContent = "افتح واتساب بالرسالة";
        box.appendChild(a);
        var cp = document.createElement("button");
        cp.type = "button";
        cp.id = "vt-wa-open-copy";
        cp.style.cssText = "display:block;width:100%;padding:10px;border-radius:12px;border:1px solid #1E498A;background:#0A224A;color:#94B8E8;font:800 12px system-ui;cursor:pointer;margin-bottom:8px";
        cp.textContent = "انسخ نص الرسالة";
        cp.onclick = function() {
          var done = function() {
            cp.textContent = "اتنسخ ✓";
          };
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(String(text || "")).then(done, done);
              return;
            }
          } catch (e) {
          }
          try {
            var ta = document.createElement("textarea");
            ta.value = String(text || "");
            document.body.appendChild(ta);
            ta.select();
            try {
              document.execCommand("copy");
            } catch (e) {
            }
            ta.remove();
            done();
          } catch (e) {
          }
        };
        box.appendChild(cp);
        var x = document.createElement("button");
        x.type = "button";
        x.style.cssText = "display:block;width:100%;padding:10px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer";
        x.textContent = "إغلاق";
        x.onclick = function() {
          try {
            ov.remove();
          } catch (e) {
          }
        };
        box.appendChild(x);
        ov.appendChild(box);
        ov.onclick = function(e) {
          if (e.target === ov) {
            try {
              ov.remove();
            } catch (e2) {
            }
          }
        };
        document.body.appendChild(ov);
        return true;
      } catch (e) {
        return false;
      }
    }
    function remind(client, clinic) {
      var c = client || {};
      var ph = c.phone || c.phone1 || "";
      var url = link(ph, remindText(c, clinic));
      if (!url) {
        say(ph ? "رقم واتساب العميل مش صالح — صحّحه من ملف العميل" : "مفيش رقم واتساب للعميل — ضيفه من ملف العميل");
        return false;
      }
      if (open(url)) return true;
      showLink(url, remindText(c, clinic));
      return true;
    }
    window.__vetoraWa = { norm, link, remindText, remind, say, open, showLink };
    window.__vetoraWaRemind = function(client, clinic) {
      return remind(client, clinic);
    };
  })();
})();
