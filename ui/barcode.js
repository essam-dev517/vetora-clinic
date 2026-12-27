/* built from src/barcode/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/barcode/index.js
  (function() {
    var KEY = "vetora_barcode_v1";
    var PROFILE = "vetora_clinic_profile_v5";
    var INV = "vetora_inventory_v5";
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
    function items() {
      var v = rd(INV, []);
      if (!Array.isArray(v)) return [];
      var out = [];
      v.forEach(function(x) {
        if (!x) return;
        if (Array.isArray(x.items)) {
          x.items.forEach(function(it) {
            if (it && it.id) out.push(Object.assign({}, it, { __cat: String(x.name || "") }));
          });
        } else if (x.id && (x.name || x.productName)) {
          out.push(x);
        }
      });
      return out;
    }
    function nameOf(it) {
      return String(it && (it.name || it.productName) || "").trim();
    }
    function codes() {
      var m = rd(KEY, null);
      if (m && typeof m === "object" && !Array.isArray(m)) return m;
      var p = rd(PROFILE, null) || {};
      if (p.barcodes && typeof p.barcodes === "object") return p.barcodes;
      return {};
    }
    function saveCodes(map) {
      var clean = {};
      Object.keys(map || {}).forEach(function(id) {
        var c = String(map[id] == null ? "" : map[id]).replace(/[^0-9A-Za-z\-]/g, "").trim();
        if (c) clean[String(id)] = c;
      });
      var ok = wr(KEY, clean);
      try {
        var p = rd(PROFILE, null) || {};
        p.barcodes = clean;
        wr(PROFILE, p);
      } catch (e) {
      }
      return ok;
    }
    function setCode(itemId, code, map) {
      var m = Object.assign({}, map || codes());
      var c = String(code == null ? "" : code).replace(/[^0-9A-Za-z\-]/g, "").trim();
      if (!c) {
        delete m[String(itemId)];
        saveCodes(m);
        return { ok: true, cleared: true };
      }
      var clash = Object.keys(m).filter(function(id) {
        return String(id) !== String(itemId) && m[id] === c;
      })[0];
      if (clash) {
        var other = items().filter(function(x) {
          return String(x.id) === String(clash);
        })[0];
        return { ok: false, why: "duplicate", other: nameOf(other) || clash };
      }
      m[String(itemId)] = c;
      saveCodes(m);
      return { ok: true, code: c };
    }
    function byCode(code) {
      var c = String(code == null ? "" : code).trim();
      if (!c) return null;
      var m = codes();
      var id = Object.keys(m).filter(function(k) {
        return String(m[k]) === c;
      })[0];
      if (!id) return null;
      return items().filter(function(x) {
        return String(x.id) === String(id);
      })[0] || null;
    }
    function say(msg, bad) {
      try {
        var old = document.getElementById("vt-bc-note");
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var el2 = document.createElement("div");
        el2.id = "vt-bc-note";
        el2.setAttribute("dir", "rtl");
        el2.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100006;background:" + (bad ? "rgba(127,29,29,.97)" : "rgba(6,24,56,.97)") + ";border:1px solid " + (bad ? "rgba(251,113,133,.6)" : "rgba(0,163,255,.5)") + ";color:#fff;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)";
        el2.textContent = msg;
        document.body.appendChild(el2);
        setTimeout(function() {
          try {
            if (el2.parentNode) el2.parentNode.removeChild(el2);
          } catch (e) {
          }
        }, 6e3);
        return true;
      } catch (e) {
        return false;
      }
    }
    var buf = "";
    var lastMs = 0;
    var SCAN_GAP = 45;
    function searchInput() {
      var ins = [].slice.call(document.querySelectorAll("input"));
      for (var i = 0; i < ins.length; i++) {
        if (/بحث عن منتج|بحث عن صنف/.test(ins[i].placeholder || "") && ins[i].getBoundingClientRect().width > 2) return ins[i];
      }
      return null;
    }
    function setSearch(el2, text) {
      try {
        var set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        set.call(el2, text);
        el2.dispatchEvent(new Event("input", { bubbles: true }));
        el2.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      } catch (e) {
        return false;
      }
    }
    function clickItem(name) {
      var els = [].slice.call(document.querySelectorAll("button,[role=button]"));
      var hit = els.filter(function(x) {
        var t = (x.textContent || "").trim();
        var r = x.getBoundingClientRect();
        return t && t.indexOf(name) >= 0 && r.width > 2 && r.height > 2 && !x.disabled;
      });
      hit.sort(function(a, b) {
        return (a.textContent || "").length - (b.textContent || "").length;
      });
      if (hit[0]) {
        hit[0].click();
        return true;
      }
      return false;
    }
    function handleScan(code) {
      var it = byCode(code);
      if (!it) {
        say("الكود " + code + " مش متسجل على أي صنف — سجّله من «أكواد الباركود»", true);
        return { ok: false, why: "unknown", code };
      }
      var el2 = searchInput();
      var name = nameOf(it);
      if (el2) setSearch(el2, name);
      var clicked = false;
      if (name) {
        var tries = 0;
        var timer = setInterval(function() {
          tries++;
          if (clickItem(name) || tries >= 6) clearInterval(timer);
        }, 120);
      }
      say("باركود: " + name, false);
      return { ok: true, name, searched: !!el2 };
    }
    function onKey(ev) {
      try {
        if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
        var t = ev.target;
        if (t && /textarea/i.test(t.tagName || "")) return;
        if (ev.key === "Enter") {
          var code = String(buf || "").trim();
          buf = "";
          lastMs = 0;
          if (code.length >= 4 && /^[0-9A-Za-z\-]+$/.test(code)) {
            var r = handleScan(code);
            if (r.ok) {
              ev.preventDefault();
              ev.stopPropagation();
            }
          }
          return;
        }
        if (ev.key && ev.key.length === 1) {
          var now = Date.now();
          if (now - lastMs > SCAN_GAP) buf = "";
          buf += ev.key;
          lastMs = now;
          if (buf.length > 40) buf = buf.slice(-40);
        }
      } catch (e) {
      }
    }
    var MOUNT = "vt-barcode-mount";
    function isOwner() {
      try {
        return !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
      } catch (e) {
        return false;
      }
    }
    function heading() {
      var hs = [].slice.call(document.querySelectorAll("h2,h3"));
      for (var i = 0; i < hs.length; i++) if (/المخزن والجرد/.test(hs[i].textContent || "")) return hs[i];
      return null;
    }
    function el(tag, css, text) {
      var e = document.createElement(tag);
      if (css) e.style.cssText = css;
      if (text != null) e.textContent = text;
      return e;
    }
    function render(host) {
      host.innerHTML = "";
      var box = el("div", "background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:16px;margin:12px 0;color:#fff;direction:rtl");
      box.appendChild(el("div", "font:900 15px system-ui;margin-bottom:4px", "أكواد الباركود"));
      box.appendChild(el("div", "font:700 11px/1.8 system-ui;color:#94B8E8;margin-bottom:10px", "حط كود الباركود جنب الصنف. السكانر في الكاشير بيكتب الكود ويدوس Enter فيفتح الصنف ويتضاف للسلة."));
      var list = items();
      var map = codes();
      var inputs = {};
      if (!list.length) box.appendChild(el("div", "font:800 12px system-ui;color:#fbbf24", "مفيش أصناف في المخزن لسه."));
      list.slice(0, 200).forEach(function(it) {
        var row = el("div", "display:flex;align-items:center;gap:8px;margin-bottom:6px");
        row.appendChild(el("div", "flex:1;font:800 12px system-ui;color:#CFE3FF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", nameOf(it) || it.id));
        var inp = document.createElement("input");
        inp.type = "text";
        inp.value = map[String(it.id)] || "";
        inp.placeholder = "الكود";
        inp.setAttribute("data-bc-item", String(it.id));
        inp.style.cssText = "width:150px;padding:8px;border-radius:10px;border:1px solid #1E498A;background:#041129;color:#fff;font:800 12px system-ui;direction:ltr;text-align:center";
        inputs[String(it.id)] = inp;
        row.appendChild(inp);
        box.appendChild(row);
      });
      var bar = el("div", "display:flex;gap:8px;margin-top:8px");
      var save = el("button", "flex:1;padding:10px;border-radius:10px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer", "حفظ الأكواد");
      var note = el("div", "font:800 11px system-ui;color:#34d399;margin-top:8px;min-height:16px", "");
      save.onclick = function() {
        var cur = Object.assign({}, codes());
        var bad = null;
        Object.keys(inputs).forEach(function(id) {
          if (bad) return;
          var want = String(inputs[id].value || "").trim();
          var now = String(cur[id] || "");
          if (want === now) return;
          var r = setCode(id, want, cur);
          if (!r.ok) {
            bad = r;
            return;
          }
          if (r.cleared) delete cur[id];
          else cur[id] = r.code;
        });
        if (bad) {
          note.style.color = "#fb7185";
          note.textContent = "الكود ده متسجل على صنف تاني: " + (bad.other || "");
          return;
        }
        note.style.color = "#34d399";
        note.textContent = "اتحفظت الأكواد";
      };
      bar.appendChild(save);
      box.appendChild(bar);
      box.appendChild(note);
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
      document.addEventListener("keydown", onKey, true);
      tick();
      window.addEventListener("vetora-mode-changed", tick);
      setInterval(tick, 1500);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
    window.__vetoraBarcode = {
      key: KEY,
      items,
      codes,
      setCode,
      saveCodes,
      byCode,
      handleScan,
      searchInput,
      tick
    };
  })();
})();
