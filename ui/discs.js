/* built from src/discs/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/discs/index.js
  (function() {
    try {
      let read2 = function(k, d) {
        try {
          var v = JSON.parse(localStorage.getItem(k) || "null");
          return v == null ? d : v;
        } catch (e) {
          return d;
        }
      }, inventory2 = function() {
        var v = read2(INV, []);
        return Array.isArray(v) ? v : [];
      }, kindOf2 = function(it) {
        return String(it && it.testKind || "").trim();
      }, discPrice2 = function(it) {
        var p = Number(it && it.buyPrice || 0);
        if (p > 0) return p;
        var tot = Number(it && it.totalCost || 0);
        var q = Number(it && it.purchaseQty || 0) || Number(it && it.quantity || 0);
        if (tot > 0 && q > 0) return tot / q;
        return 0;
      }, rate2 = function(it) {
        var n = Number(it && it.testsPerDisc || 0), p = discPrice2(it);
        if (!(n > 0) || !(p > 0)) return null;
        return p / n;
      }, visitCost2 = function(v, items) {
        var list = items || inventory2();
        var out = { cost: 0, known: 0, unknown: 0, unknownKinds: [] };
        var sel = v && v.services || {};
        KINDS.forEach(function(t) {
          if (!sel[t[0]]) return;
          var hit = null;
          for (var i = 0; i < list.length; i++) {
            var it = list[i];
            if (!it || kindOf2(it) !== t[0]) continue;
            if (rate2(it) == null) continue;
            hit = it;
            break;
          }
          if (hit) {
            out.cost += rate2(hit);
            out.known++;
          } else {
            out.unknown++;
            out.unknownKinds.push(t[1]);
          }
        });
        out.cost = Number(out.cost.toFixed(2));
        return out;
      };
      var read = read2, inventory = inventory2, kindOf = kindOf2, discPrice = discPrice2, rate = rate2, visitCost = visitCost2;
      var INV = "vetora_inventory_v5";
      var KINDS = [["xray", "أشعة"], ["sono", "سونار"], ["labs", "تحاليل"]];
      window.__vetoraDiscs = { rate: rate2, visitCost: visitCost2, inventory: inventory2, kindOf: kindOf2 };
    } catch (e) {
    }
  })();
})();
