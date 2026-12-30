/* built from src/shift-window/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/shift-window/index.js
  (function() {
    try {
      let pad2 = function(n) {
        return ("0" + n).slice(-2);
      }, dayOf2 = function(ms) {
        var d = new Date(Number(ms) || 0);
        return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
      }, dayStart2 = function(day) {
        var p = String(day || "").split("-");
        if (p.length !== 3) return 0;
        var t = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
        return isFinite(t) ? t : 0;
      }, rowTs2 = function(r) {
        if (!r) return NaN;
        var t = Number(r.ts);
        if (isFinite(t) && t > 0) return t;
        var m = /(\d{13})/.exec(String(r.id || ""));
        return m ? Number(m[1]) : NaN;
      }, fromMs2 = function(shift, todayStr) {
        var v = Number(shift && shift.openedAtMs || 0);
        if (v > 0) return v;
        return dayStart2(shift && shift.date || todayStr || "");
      }, inWin2 = function(row, shift, todayStr) {
        if (row && row.shiftId && shift && Number(shift.openedAtMs) > 0) return String(row.shiftId) === String(shift.openedAtMs);
        var from = fromMs2(shift, todayStr), ts = rowTs2(row);
        if (isFinite(ts) && ts > 0) return from > 0 ? ts >= from : true;
        var d = String(row && row.date || "");
        if (d) return d >= String(shift && shift.date || todayStr || "");
        return from > 0;
      }, movements2 = function() {
        try {
          var a = JSON.parse(localStorage.getItem(KEY) || "[]");
          return Array.isArray(a) ? a : [];
        } catch (e) {
          return [];
        }
      }, refunds2 = function(shift, todayStr) {
        var rows = movements2().filter(function(m) {
          return m && m.type === "refund" && inWin2(m, shift, todayStr);
        });
        var cash = 0, total = 0;
        rows.forEach(function(m) {
          var a = Number(m.amount || 0);
          total += a;
          if (String(m.method || "كاش") === "كاش") cash += a;
        });
        var legacy = Number(shift && shift.refundsCash || 0);
        if (!rows.length && legacy > 0) return { cash: legacy, count: 0, total: legacy, list: [] };
        return {
          cash: Number(cash.toFixed(2)),
          count: rows.length,
          total: Number(total.toFixed(2)),
          list: rows.map(function(m) {
            return { num: String(m.refLabel || m.refId || ""), amount: Number(m.amount || 0), method: String(m.method || ""), time: String(m.time || "") };
          })
        };
      };
      var pad = pad2, dayOf = dayOf2, dayStart = dayStart2, rowTs = rowTs2, fromMs = fromMs2, inWin = inWin2, movements = movements2, refunds = refunds2;
      var KEY = "vetora_movements_v1";
      window.__vetoraShiftWin = { dayOf: dayOf2, dayStart: dayStart2, rowTs: rowTs2, fromMs: fromMs2, inWin: inWin2, refunds: refunds2 };
    } catch (e) {
    }
  })();
})();
