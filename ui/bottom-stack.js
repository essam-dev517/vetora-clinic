/* built from src/bottom-stack/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/bottom-stack/index.js
  (function() {
    var GAP = 8;
    var EDGE = 14;
    var items = [];
    function shown(el) {
      if (!el || !el.isConnected) return false;
      if (el.style && String(el.style.display) === "none") return false;
      var r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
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
        el.style.bottom = above() + "px";
      } catch (e) {
      }
    }
    var reserved = [];
    function reserve(el) {
      if (!el) return;
      if (reserved.indexOf(el) < 0) reserved.push(el);
      reflow();
    }
    var origReflow = reflow;
    reflow = function() {
      var top = origReflow();
      floaters = floaters.filter(function(f) {
        return f && f.isConnected;
      });
      for (var i = 0; i < floaters.length; i++) {
        try {
          floaters[i].style.bottom = top + GAP + 2 + "px";
        } catch (e) {
        }
      }
      reserved = reserved.filter(function(r) {
        return r && r.isConnected;
      });
      for (var k = 0; k < reserved.length; k++) {
        try {
          reserved[k].style.marginBottom = top + GAP + "px";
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
