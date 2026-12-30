/* built from src/bottom-stack/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/bottom-stack/index.js
  (function() {
    var GAP = 8;
    var EDGE = 14;
    var items = [];
    var NARROW = 600;
    var compactOpen = false, toggle = null;
    var FOLD_MS = 2e3;
    var folded = false, foldTimer = null, lastTouch = 0;
    function narrow() {
      try {
        return window.innerWidth <= NARROW;
      } catch (e) {
        return false;
      }
    }
    function shown(el) {
      if (!el || !el.isConnected) return false;
      if (el === toggle) return true;
      if (el.style && String(el.style.display) === "none") return false;
      if (el.style && String(el.style.visibility) === "hidden") return false;
      var r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }
    function modeNow() {
      try {
        var owner = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
        var viewOnly = !!document.getElementById("ro-on");
        return { owner, viewOnly };
      } catch (e) {
        return { owner: false, viewOnly: false };
      }
    }
    function paintToggle() {
      if (!toggle) return;
      var m = modeNow();
      var txt = m.owner ? "مالك" : m.viewOnly ? "عرض" : "⋯";
      var label = "أدوات الشاشة — " + (m.owner ? "وضع المالك مفعّل" : m.viewOnly ? "عرض فقط" : "وضع عادي");
      if (toggle.textContent !== txt) toggle.textContent = txt;
      if (toggle.getAttribute("aria-label") !== label) toggle.setAttribute("aria-label", label);
      if (toggle.title !== label) toggle.title = label;
      var bg = m.owner ? "#123a6b" : m.viewOnly ? "#4a2f10" : "#0b2447";
      var fg = m.owner ? "#93c5fd" : m.viewOnly ? "#fbbf24" : "#7CC7FF";
      toggle.style.background = bg;
      toggle.style.color = fg;
      toggle.style.font = "900 " + (m.owner || m.viewOnly ? "11px" : "18px") + " system-ui";
    }
    function scheduleFold() {
      clearTimeout(foldTimer);
      foldTimer = setTimeout(function() {
        if (Date.now() - lastTouch < 500) {
          scheduleFold();
          return;
        }
        if (!items.length) return;
        if (folded) return;
        folded = true;
        compactOpen = false;
        if (toggle) toggle.setAttribute("aria-expanded", "false");
        reflow();
      }, FOLD_MS);
    }
    function makeToggle() {
      if (toggle) return toggle;
      var b = document.createElement("button");
      b.id = "vt-bottom-toggle";
      b.type = "button";
      b.setAttribute("aria-label", "أدوات الشاشة");
      b.setAttribute("aria-expanded", "false");
      b.style.cssText = "position:fixed;left:14px;bottom:14px;z-index:99999;width:44px;height:44px;border-radius:50%;border:1px solid #1E498A;background:#0b2447;color:#7CC7FF;font:900 18px system-ui;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;padding:0";
      b.textContent = "⋯";
      b.onclick = function() {
        lastTouch = Date.now();
        folded = !folded;
        compactOpen = !folded;
        b.setAttribute("aria-expanded", folded ? "false" : "true");
        reflow();
        scheduleFold();
      };
      b.addEventListener("pointerdown", function() {
        lastTouch = Date.now();
      });
      document.body.appendChild(b);
      toggle = b;
      return b;
    }
    function restore(el) {
      try {
        el.style.removeProperty("display");
        el.style.removeProperty("visibility");
        el.style.removeProperty("pointer-events");
      } catch (e) {
      }
    }
    function hideIt(el) {
      try {
        el.style.setProperty("visibility", "hidden", "important");
        el.style.setProperty("pointer-events", "none", "important");
      } catch (e) {
      }
    }
    function dropToggle() {
      if (toggle) {
        try {
          toggle.remove();
        } catch (e) {
        }
        toggle = null;
      }
    }
    function applyCompact(live) {
      var reg = items.filter(function(it) {
        return it.el && it.el.isConnected && it.el !== toggle;
      });
      if (!reg.length) {
        dropToggle();
        return live;
      }
      makeToggle();
      paintToggle();
      var out = [{ el: toggle, order: 0, seq: -1 }];
      var open = narrow() ? compactOpen : !folded;
      for (var i = 0; i < reg.length; i++) {
        if (open) {
          restore(reg[i].el);
          out.push(reg[i]);
        } else hideIt(reg[i].el);
      }
      return out;
    }
    function reflow() {
      var live = [], i;
      items = items.filter(function(it) {
        return it.el && it.el.isConnected;
      });
      for (i = 0; i < items.length; i++) if (shown(items[i].el)) live.push(items[i]);
      live.sort(function(a, b) {
        return a.order - b.order || a.seq - b.seq;
      });
      live = applyCompact(live);
      var y = EDGE;
      for (i = 0; i < live.length; i++) {
        var el = live[i].el;
        el.style.left = EDGE + "px";
        el.style.bottom = y + "px";
        y += el.getBoundingClientRect().height + GAP;
      }
      return live.length ? y - GAP : EDGE;
    }
    function add(el, order) {
      if (!el) return 0;
      var found = false, i;
      for (i = 0; i < items.length; i++) {
        if (items[i].el === el) {
          items[i].order = Number(order) || 1;
          found = true;
          break;
        }
      }
      if (!found) items.push({ el, order: Number(order) || 1, seq: items.length });
      var top = reflow();
      setTimeout(reflow, 300);
      setTimeout(reflow, 1200);
      if (narrow()) {
        compactOpen = false;
        folded = true;
      } else {
        folded = false;
      }
      if (toggle) toggle.setAttribute("aria-expanded", folded ? "false" : "true");
      if (folded) {
        folded = false;
        reflow();
        folded = true;
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      }
      reflow();
      scheduleFold();
      return top;
    }
    function above() {
      return reflow() + GAP + 2;
    }
    var floaters = [];
    function raise(el) {
      if (!el) return;
      if (floaters.indexOf(el) < 0) floaters.push(el);
      try {
        var base0 = above();
        var ft0 = reservedTop();
        if (ft0 !== Infinity) {
          var need0 = Math.round(window.innerHeight - ft0 + GAP);
          if (need0 > base0) base0 = need0;
        }
        el.style.bottom = base0 + "px";
      } catch (e) {
      }
    }
    var reserved = [];
    var reserveBase = 0;
    function reserve(el) {
      if (!el) return;
      if (reserved.indexOf(el) < 0) reserved.push(el);
      reflow();
    }
    function reservedTop() {
      var t = Infinity;
      for (var k = 0; k < reserved.length; k++) {
        var r = reserved[k];
        if (!r || !r.isConnected) continue;
        var b = r.getBoundingClientRect();
        if (b.height < 1) continue;
        if (b.bottom > 0 && b.top < window.innerHeight && b.top < t) t = b.top;
      }
      return t;
    }
    var origReflow = reflow;
    reflow = function() {
      var top = origReflow();
      var base = top + GAP + 2;
      var ft = reservedTop();
      if (ft !== Infinity) {
        var need = Math.round(window.innerHeight - ft + GAP);
        if (need > base) base = need;
      }
      floaters = floaters.filter(function(f2) {
        return f2 && f2.isConnected;
      });
      var used = 0;
      for (var i = 0; i < floaters.length; i++) {
        var f = floaters[i];
        try {
          f.style.bottom = base + used + "px";
        } catch (e) {
        }
        var fh = 0;
        try {
          fh = f.getBoundingClientRect().height;
        } catch (e) {
        }
        used += (fh || 0) + 8;
      }
      if (!folded && top > reserveBase) reserveBase = top;
      var reserveTop = Math.max(top, reserveBase, 152 - GAP);
      reserved = reserved.filter(function(r) {
        return r && r.isConnected;
      });
      for (var k = 0; k < reserved.length; k++) {
        try {
          reserved[k].style.marginBottom = reserveTop + GAP + "px";
        } catch (e) {
        }
      }
      return top;
    };
    try {
      new MutationObserver(function() {
        var t = document.getElementById("vt-app-toast");
        if (t && floaters.indexOf(t) < 0) raise(t);
      }).observe(document.body, { childList: true });
    } catch (e) {
    }
    window.__vetoraBottom = { add, reflow, above, raise, reserve };
    window.addEventListener("resize", function() {
      reflow();
    });
    setInterval(reflow, 2e3);
  })();
})();
