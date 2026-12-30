/* Vetora discs: تحاليل بتتشرى كبضاعة (ديسك فيه عدد تحاليل)، وتكلفة التحليل الواحد = سعر الديسك ÷ عدد التحاليل.
   الملف ده بيحسب تكلفة التحاليل اللي بتتعمل على الزيارة، وبترجع للتقارير تخصمها من الربح.
   لو مفيش ديسك مسجّل للنوع ده، التكلفة «غير معروفة» — مش صفر: الصفر هو اللي بيطلّع الربح عالي. */
(function () {
  try {
    var INV = 'vetora_inventory_v5';
    var KINDS = [['xray', 'أشعة'], ['sono', 'سونار'], ['labs', 'تحاليل']];

    function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function inventory() { var v = read(INV, []); return Array.isArray(v) ? v : []; }
    function kindOf(it) { return String((it && it.testKind) || '').trim(); }

    /* سعر التحليل الواحد من الديسك: buyPrice (آخر سعر شراء) ÷ عدد التحاليل في العلبة.
       المتوسط بيتحرك لوحده كل ما سعر الشراء يتحدّث، والجزء من الديسك مالوش حساب خاص:
       أي عدد تحاليل بيتحسب بنفس المعدل. */
    /* سعر الديسك الواحد: buyPrice، وإلا totalCost ÷ الكمية المشتراة (التطبيق بيسقط buyPrice
       لما الصنف يرجع من التخزين من غير شراء مسجّل، فبنرجع لسعر الشراء الكلي). */
    function discPrice(it) {
      var p = Number((it && it.buyPrice) || 0);
      if (p > 0) return p;
      var tot = Number((it && it.totalCost) || 0);
      var q = Number((it && it.purchaseQty) || 0) || Number((it && it.quantity) || 0);
      if (tot > 0 && q > 0) return tot / q;
      return 0;
    }
    function rate(it) {
      var n = Number((it && it.testsPerDisc) || 0), p = discPrice(it);
      if (!(n > 0) || !(p > 0)) return null;
      return p / n;
    }

    /* تكلفة تحاليل الزيارة: كل نوع مختار = تحليل واحد بيتخصم من ديسك النوع ده */
    function visitCost(v, items) {
      var list = items || inventory();
      var out = { cost: 0, known: 0, unknown: 0, unknownKinds: [] };
      var sel = (v && v.services) || {};
      KINDS.forEach(function (t) {
        if (!sel[t[0]]) return;
        var hit = null;
        for (var i = 0; i < list.length; i++) {
          var it = list[i];
          if (!it || kindOf(it) !== t[0]) continue;
          if (rate(it) == null) continue;
          hit = it; break;
        }
        if (hit) { out.cost += rate(hit); out.known++; }
        else { out.unknown++; out.unknownKinds.push(t[1]); }
      });
      out.cost = Number(out.cost.toFixed(2));
      return out;
    }

    window.__vetoraDiscs = { rate: rate, visitCost: visitCost, inventory: inventory, kindOf: kindOf };
  } catch (e) {}
})();
