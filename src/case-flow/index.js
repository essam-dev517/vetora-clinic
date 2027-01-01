/* تسجيل حالة من العميل: البداية العميل، وبعدها النوع (عيادة / زيارة منزلية)، وبعدها إما
   نكمل على سجل موجود من نفس النوع أو نعمل جديد.
   الفلوس زي ما هي: زيارة العيادة بتمشي على الكاشير والدرج، والزيارة المنزلية رسومها في
   vetora_home_visits_v1 برّه الدرج — الموديل ده بيكتب نفس شكل الصف اللي الشاشة القديمة بتكتبه. */
(function () {
  try {
    var PANEL = 'vt-case-flow';
    function rd(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v } catch (e) { return d } }
    function clients() { var a = rd('vetora_clients_v5', []); return Array.isArray(a) ? a : [] }
    function homeVisits() { var a = rd('vetora_home_visits_v1', []); return Array.isArray(a) ? a : [] }
    function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) }
    function hhmm() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) }
    function who() { try { var w = window.__vetoraStaff && window.__vetoraStaff.who(); return String((w && w.name) || '') } catch (e) { return '' } }
    function money(n) { return Number(n || 0).toLocaleString('ar-EG') }
    function el(tag, css, txt) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e }

    var state = { clientId: '', kind: '' };
    var flowOpen = false; /* مطوي افتراضيًا */

    function clinicVisits(c) { return ((c && c.visits) || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) }) }
    function homeFor(c) { return homeVisits().filter(function (h) { return String(h.clientId) === String(c.id) }) }

    function saveHome(row) {
      var list = homeVisits();
      list.unshift(row);
      /* التخزين الأول (عشان البانل يقرا الصف الجديد فورًا)، وبعده حالة التطبيق عشان تتحفظ وتتزامن */
      var stored = false;
      try { localStorage.setItem('vetora_home_visits_v1', JSON.stringify(list)); stored = true } catch (e) {}
      if (typeof window.__vetoraSetHomeVisits === 'function') { try { window.__vetoraSetHomeVisits(function () { return list }) } catch (e) {} }
      return stored;
    }

    /* فورم زيارة منزلية جديدة — نفس حقول الشاشة القديمة ونفس شكل الصف */
    function newHomeForm(box, c, after) {
      box.innerHTML = '';
      var wrap = el('div', 'border:1px solid #1E498A;border-radius:12px;padding:10px;margin-top:8px;display:grid;gap:6px');
      var t = el('div', 'font:800 12px system-ui;color:#CFE3FF', 'زيارة منزلية جديدة — ' + String(c.name || ''));
      wrap.appendChild(t);
      var inp = function (ph, type, val) {
        var i = el('input', 'padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui');
        i.placeholder = ph; i.type = type || 'text'; if (val != null) i.value = val; return i;
      };
      var date = inp('التاريخ', 'date', today());
      var kind = el('select', 'padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui');
      ['كشف منزلي', 'إجراء منزلي'].forEach(function (k) { var o = el('option', '', k); o.value = k; kind.appendChild(o) });
      var pet = el('select', 'padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui');
      var op0 = el('option', '', '— الحيوان —'); op0.value = ''; pet.appendChild(op0);
      /* نفس إشارة الشاشة القديمة: الحيوان المسجّل زيارة منزلية بيتعلّم في القايمة */
      (c.pets || []).forEach(function (p) { var o = el('option', '', String(p.name || '') + (p.place === 'home' ? ' — زيارة منزلية' : '')); o.value = String(p.id || ''); pet.appendChild(o) });
      var fee = inp('القيمة (ج.م)', 'number', '');
      /* الخصم هنا بنفس شكل الكاشير: مبلغ أو نسبة، قروش صحيحة، وما بيبقاش سالب */
      var discVal = inp('خصم (اختياري)', 'number', '');
      discVal.id = 'vt-case-disc-val';
      var discType = el('select', 'padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui');
      discType.id = 'vt-case-disc-type';
      [['amount', 'خصم مبلغ (ج.م)'], ['percentage', 'خصم نسبة (%)']].forEach(function (k) { var o = el('option', '', k[1]); o.value = k[0]; discType.appendChild(o) });
      var discLine = el('div', 'font:800 11px system-ui;color:#94B8E8;min-height:14px', '');
      discLine.id = 'vt-case-disc-line';
      var __caseCents = function () {
        var cents = Math.round((Number(fee.value) || 0) * 100);
        var raw = String(discVal.value || '').trim();
        if (!raw) return { cents: 0, net: cents };
        var num = Number(raw);
        if (!isFinite(num) || num <= 0) return { cents: 0, net: cents };
        var c = discType.value === 'percentage' ? Math.round((cents * Math.min(100, num)) / 100) : Math.round(num * 100);
        c = Math.max(0, Math.min(cents, c));
        return { cents: c, net: cents - c };
      };
      var __casePaint = function () {
        var r = __caseCents();
        discLine.textContent = r.cents > 0 ? ('قبل الخصم ' + money(r.net / 100 + r.cents / 100) + ' · خصم ' + money(r.cents / 100) + ' · الصافي ' + money(r.net / 100) + ' ج.م') : '';
      };
      try { fee.oninput = __casePaint; discVal.oninput = __casePaint; discType.onchange = __casePaint } catch (e) {}
      var method = el('select', 'padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui');
      ['كاش', 'فيزا', 'إنستاباي'].forEach(function (m) { var o = el('option', '', m); o.value = m; method.appendChild(o) });
      var note = inp('ملاحظة', 'text', '');
      var addr = inp('العنوان', 'text', '');
      var err = el('div', 'color:#fb7185;font:800 11px system-ui;min-height:14px', '');
      var save = el('button', 'padding:8px;border-radius:9px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer', 'سجّل الزيارة');
      var cancel = el('button', 'padding:8px;border-radius:9px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer', 'إلغاء');
      [t, date, pet, kind, fee, discVal, discType, discLine, method, addr, note, err, save, cancel].forEach(function (x) { wrap.appendChild(x) });
      box.appendChild(wrap);
      cancel.onclick = function () { after && after() };
      save.onclick = function () {
        var f = Number(fee.value) || 0;
        if (!(f > 0)) { err.textContent = 'اكتب قيمة الزيارة'; return }
        var __dc = __caseCents();
        var petName = '';
        (c.pets || []).forEach(function (p) { if (String(p.id) === String(pet.value)) petName = String(p.name || '') });
        var row = {
          id: 'hv-' + Date.now(), date: String(date.value || today()), clientId: String(c.id || ''), clientName: String(c.name || ''),
          petId: String(pet.value || ''), petName: petName, address: String(addr.value || '').trim(), doctor: '',
          kind: String(kind.value || 'كشف منزلي'), fee: __dc.net / 100,
          ...(__dc.cents > 0 ? { discount: __dc.cents / 100, discountType: discType.value === 'percentage' ? 'percentage' : 'amount', discountValue: Number(discVal.value), totalBeforeDiscount: f } : {}),
          method: String(method.value || 'كاش'), note: String(note.value || '').trim(),
          saleIds: [], status: 'paid', paidAt: new Date().toISOString(), by: who(), place: 'home', fromCaseFlow: true,
        };
        if (!saveHome(row)) { err.textContent = 'مش قدرت أحفظ — جرّب تاني'; return }
        try { window.dispatchEvent(new CustomEvent('vetora-case-saved', { detail: { kind: 'home', id: row.id } })) } catch (e) {}
        after && after();
      };
    }

    function recordRow(opts) {
      var r = el('div', 'border:1px solid #1E498A;border-radius:10px;padding:8px;margin-top:6px;background:#030D21');
      var head = el('div', 'display:flex;justify-content:space-between;gap:8px;font:800 12px system-ui;color:#fff');
      head.appendChild(el('span', '', opts.title));
      head.appendChild(el('span', 'color:#7CC7FF', opts.meta || ''));
      r.appendChild(head);
      if (opts.sub) r.appendChild(el('div', 'font:700 11px system-ui;color:#94B8E8;margin-top:2px', opts.sub));
      /* نفس نقطة تركيب الصور: السجل بيفتح على صوره هو */
      var mount = el('div');
      mount.setAttribute('data-vt-visit', String(opts.id));
      if (opts.kind === 'home') mount.setAttribute('data-vt-kind', 'home');
      r.appendChild(mount);
      return r;
    }

    function render() {
      var host = document.getElementById(PANEL);
      if (!host) return;
      var c = clients().filter(function (x) { return String(x.id) === String(state.clientId) })[0];
      host.innerHTML = '';
      var card = el('div', 'background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:14px;margin-top:12px');
      var head = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:8px');
      head.appendChild(el('div', 'font:900 14px system-ui;color:#fff', 'تسجيل حالة (عيادة / زيارة منزلية)'));
      var tgl = el('button', 'padding:6px 12px;border-radius:10px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 11px system-ui;cursor:pointer', flowOpen ? 'إخفاء' : 'فتح');
      tgl.setAttribute('data-testid', 'case-flow-toggle');
      tgl.onclick = function () { flowOpen = !flowOpen; render() };
      head.appendChild(tgl);
      card.appendChild(head);
      if (!flowOpen) { host.appendChild(card); return }
      card.appendChild(el('div', 'font:700 11px system-ui;color:#94B8E8;margin:4px 0 8px', 'اختار العميل الأول، وبعدها نوع الحالة: عيادة ولا زيارة منزلية.'));

      var sel = el('select', 'width:100%;padding:9px;border-radius:10px;border:1px solid #1E498A;background:#041129;color:#fff;font:800 12px system-ui');
      var o0 = el('option', '', '— اختار عميل —'); o0.value = ''; sel.appendChild(o0);
      clients().forEach(function (x) { var o = el('option', '', String(x.name || '') + (x.phone ? ' — ' + String(x.phone) : '')); o.value = String(x.id); sel.appendChild(o) });
      sel.value = state.clientId;
      sel.onchange = function () { state.clientId = sel.value; state.kind = ''; render() };
      card.appendChild(sel);

      if (c) {
        var kinds = el('div', 'display:flex;gap:8px;margin-top:8px');
        [['clinic', 'عيادة'], ['home', 'زيارة منزلية']].forEach(function (k) {
          var b = el('button', 'flex:1;padding:9px;border-radius:10px;border:1px solid ' + (state.kind === k[0] ? '#0077FF' : '#1E498A') + ';background:' + (state.kind === k[0] ? 'rgba(0,119,255,.25)' : '#0A224A') + ';color:#fff;font:800 12px system-ui;cursor:pointer', k[1]);
          b.setAttribute('data-case-kind', k[0]);
          b.onclick = function () { state.kind = k[0]; render() };
          kinds.appendChild(b);
        });
        card.appendChild(kinds);

        if (state.kind === 'clinic') {
          var list = clinicVisits(c);
          card.appendChild(el('div', 'font:800 12px system-ui;color:#CFE3FF;margin-top:10px', 'زيارات العيادة (' + list.length + ')'));
          if (!list.length) card.appendChild(el('div', 'font:700 11px system-ui;color:#94B8E8;margin-top:4px', 'مفيش زيارات عيادة لهذا العميل — سجّلها من كارت الحيوان زي المعتاد.'));
          list.forEach(function (v) {
            card.appendChild(recordRow({ id: v.id, kind: 'clinic', title: String(v.visitType || 'زيارة'), meta: String(v.date || ''), sub: String(v.diagnosis || '') }));
          });
        }
        if (state.kind === 'home') {
          var hv = homeFor(c);
          card.appendChild(el('div', 'font:800 12px system-ui;color:#CFE3FF;margin-top:10px', 'الزيارات المنزلية (' + hv.length + ')'));
          hv.forEach(function (h) {
            var row = recordRow({ id: h.id, kind: 'home', title: String(h.kind || 'زيارة منزلية') + ' — ' + money(h.fee) + ' ج.م', meta: String(h.date || ''), sub: String(h.petName || '') + (h.method ? ' • ' + h.method : '') + (h.status === 'cancelled' ? ' • ملغاة' : '') });
            if (h.status !== 'cancelled') {
              var acts = el('div', 'display:flex;gap:6px;margin-top:6px');
              var sell = el('button', 'padding:6px 10px;border-radius:8px;border:1px solid #0077FF;background:rgba(0,119,255,.2);color:#66B8FF;font:800 11px system-ui;cursor:pointer', 'بيعة للزيارة');
              sell.setAttribute('data-case-sell', String(h.id));
              sell.onclick = function () {
                /* نفس اللي زرار الشاشة القديمة كان بيعمله: اربط الزيارة وافتح الكاشير */
                try { window.__vetoraSetHvLink({ visitId: h.id, clientId: String(h.clientId || ''), clientName: String(h.clientName || '') }) } catch (e) {}
                try { window.__vetoraGo('pos') } catch (e) {}
              };
              var cancel = el('button', 'padding:6px 10px;border-radius:8px;border:1px solid #7f1d1d;background:rgba(127,29,29,.3);color:#FCA5A5;font:800 11px system-ui;cursor:pointer', 'إلغاء');
              cancel.setAttribute('data-case-cancel', String(h.id));
              cancel.onclick = function () {
                /* زيارة عليها فاتورة ما تتلغيش: الفلوس اتحركت خلاص — لازم مرتجع من المبيعات الأول */
                if ((h.saleIds || []).length) { try { window.alert('الزيارة عليها فواتير — اعمل مرتجع للفاتورة الأول من شاشة المبيعات') } catch (e) {}; return }
                var list = homeVisits().map(function (x) { return String(x.id) === String(h.id) ? Object.assign({}, x, { status: 'cancelled', cancelledAt: new Date().toISOString() }) : x });
                try { localStorage.setItem('vetora_home_visits_v1', JSON.stringify(list)) } catch (e) {}
                if (typeof window.__vetoraSetHomeVisits === 'function') { try { window.__vetoraSetHomeVisits(function () { return list }) } catch (e) {} }
                render();
              };
              acts.appendChild(sell); acts.appendChild(cancel);
              row.appendChild(acts);
            }
            card.appendChild(row);
          });
          var addBtn = el('button', 'margin-top:8px;padding:9px;border-radius:10px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer', 'زيارة جديدة');
          addBtn.setAttribute('data-case-new', 'home');
          var box = el('div');
          addBtn.onclick = function () { newHomeForm(box, c, function () { render() }) };
          card.appendChild(addBtn);
          card.appendChild(box);
        }
      }
      host.appendChild(card);
    }

    function mount() {
      var screen = document.getElementById('vt-client-link-mount');
      if (!screen || !screen.parentElement) return;
      if (document.getElementById(PANEL)) return;
      var host = el('div'); host.id = PANEL;
      screen.parentElement.appendChild(host);
      render();
    }
    var obs = null;
    function watch() {
      if (obs) return;
      try {
        obs = new MutationObserver(function () { mount() });
        obs.observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
      mount();
    }
    window.__vetoraCaseFlow = { render: render, state: state, mount: mount, watch: watch, saveHome: saveHome };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  } catch (e) {}
})();
