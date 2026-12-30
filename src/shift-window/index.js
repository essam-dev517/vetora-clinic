/* نافذة الوردية وحساب المرتجعات: مصدر واحد بيستخدمه تقفيل لوحة التحكم وتقفيل شاشة البداية
   (gate). نفس الوردية لازم تطلع نفس أرقام المرتجعات مهما كان مين اللي قفلها. */
(function () {
  try {
    var KEY = 'vetora_movements_v1';
    function pad(n) { return ('0' + n).slice(-2) }
    function dayOf(ms) { var d = new Date(Number(ms) || 0); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
    function dayStart(day) {
      var p = String(day || '').split('-');
      if (p.length !== 3) return 0;
      var t = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
      return isFinite(t) ? t : 0;
    }
    function rowTs(r) {
      if (!r) return NaN;
      var t = Number(r.ts);
      if (isFinite(t) && t > 0) return t;
      var m = /(\d{13})/.exec(String(r.id || ''));
      return m ? Number(m[1]) : NaN;
    }
    /* بداية النافذة: openedAtMs، ولو الصف قديم ومفيهوش openedAtMs بنرجع لتاريخ الوردية نفسه
       (بداية اليوم) بدل الصفر — الصفر كان بيخلي كل حركة من أول ما الجهاز اتفتح تتحسب جوّه الوردية. */
    function fromMs(shift, todayStr) {
      var v = Number((shift && shift.openedAtMs) || 0);
      if (v > 0) return v;
      return dayStart((shift && shift.date) || todayStr || '');
    }
    function inWin(row, shift, todayStr) {
      /* نفس فحص __inWin في index.html: لو الحركة متسجّلة على وردية معيّنة، تخص الوردية دي بس */
      if (row && row.shiftId && shift && Number(shift.openedAtMs) > 0) return String(row.shiftId) === String(shift.openedAtMs);
      var from = fromMs(shift, todayStr), ts = rowTs(row);
      if (isFinite(ts) && ts > 0) return from > 0 ? ts >= from : true;
      var d = String((row && row.date) || '');
      if (d) return d >= String((shift && shift.date) || todayStr || '');
      return from > 0;
    }
    function movements() {
      try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : [] } catch (e) { return [] }
    }
    /* المرتجعات = حركات سجل الفلوس من نوع refund جوّه نافذة الوردية، مرة واحدة.
       الكاش هو اللي بيخرج من الدرج؛ العدّ والإجمالي لكل المرتجعات للعرض. */
    function refunds(shift, todayStr) {
      var rows = movements().filter(function (m) { return m && m.type === 'refund' && inWin(m, shift, todayStr) });
      var cash = 0, total = 0;
      rows.forEach(function (m) {
        var a = Number(m.amount || 0);
        total += a;
        if (String(m.method || 'كاش') === 'كاش') cash += a;
      });
      var legacy = Number((shift && shift.refundsCash) || 0);
      /* صف قديم اترحّل قبل ما سجل الفلوس يبدأ: مفيش حركات خالص، فبنحترم الرقم المخزّن */
      if (!rows.length && legacy > 0) return { cash: legacy, count: 0, total: legacy, list: [] };
      return {
        cash: Number(cash.toFixed(2)),
        count: rows.length,
        total: Number(total.toFixed(2)),
        list: rows.map(function (m) {
          return { num: String(m.refLabel || m.refId || ''), amount: Number(m.amount || 0), method: String(m.method || ''), time: String(m.time || '') };
        })
      };
    }
    window.__vetoraShiftWin = { dayOf: dayOf, dayStart: dayStart, rowTs: rowTs, fromMs: fromMs, inWin: inWin, refunds: refunds };
  } catch (e) {}
})();
