/* صفحة العميل: بتاخد الكود من اللينك، تسأل الدالة، وتعرض نصيب العميل ده بس.
   - مفيش أي كتابة، مفيش تسجيل دخول، مفيش أي بيانات تانية غير اللي الدالة بترجّعها.
   - كل حاجة بتتعرض كنص (textContent) — مفيش HTML جاي من السيرفر. */
(function () {
  var root = document.getElementById('vt-cp-root');
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function money(v) {
    var n = Number(v || 0);
    return n.toLocaleString('en-US') + ' ج.م';
  }
  function card(title) {
    var c = el('div', 'card');
    if (title) c.appendChild(el('h2', null, title));
    return c;
  }
  function fail(msg) {
    root.innerHTML = '';
    var box = el('div', 'err', msg);
    root.appendChild(box);
  }

  var REASONS = {
    bad_link: 'اللينك مش صحيح — اتأكد إنك فتحته كامل، أو اطلب لينك جديد من العيادة.',
    expired: 'اللينك ده انتهت صلاحيته. اطلب من العيادة لينك جديد.',
    revoked: 'اللينك ده اتلغى لأن العيادة عملت لينك جديد. اطلب اللينك الجديد منها.',
    not_found: 'مش لاقيين البيانات بتاعت اللينك ده. اطلب لينك جديد من العيادة.',
    not_configured: 'الصفحة مش جاهزة دلوقتي. كلّم العيادة.',
    network: 'مفيش اتصال بالإنترنت. جرّب تفتح اللينك تاني.',
  };

  function render(d) {
    root.innerHTML = '';
    var head = el('div', 'card');
    if (d.clinic) head.appendChild(el('div', 'muted', d.clinic));
    head.appendChild(el('h1', null, d.name || 'عميل'));
    if (Number(d.balanceDue || 0) > 0) {
      var due = el('div', 'muted due', 'المتبقي عليك: ' + money(d.balanceDue));
      head.appendChild(due);
    } else {
      head.appendChild(el('div', 'muted money', 'مفيش أي مبلغ متبقي'));
    }
    root.appendChild(head);

    if (d.pets && d.pets.length) {
      var pets = card('حيواناتك');
      d.pets.forEach(function (p) {
        var row = el('div', 'row');
        var left = el('div');
        left.appendChild(el('div', 'name', p.name || '—'));
        if (p.type) left.appendChild(el('div', 'muted', p.type));
        row.appendChild(left);
        if (p.nextVaccineDate) row.appendChild(el('span', 'pill', 'تطعيم: ' + p.nextVaccineDate));
        pets.appendChild(row);
      });
      root.appendChild(pets);
    }

    if (d.visits && d.visits.length) {
      var visits = card('آخر الزيارات');
      d.visits.forEach(function (v) {
        var row = el('div', 'row');
        var left = el('div');
        left.appendChild(el('div', 'name', v.type || 'زيارة'));
        if (v.diagnosis) left.appendChild(el('div', 'muted', v.diagnosis));
        row.appendChild(left);
        row.appendChild(el('span', 'muted', v.date || ''));
        visits.appendChild(row);
      });
      root.appendChild(visits);
    }

    if (d.invoices && d.invoices.length) {
      var inv = card('فواتيرك');
      d.invoices.forEach(function (f) {
        var row = el('div', 'row');
        var left = el('div');
        left.appendChild(el('div', 'name', f.type || 'فاتورة'));
        left.appendChild(el('div', 'muted', f.date || ''));
        row.appendChild(left);
        var right = el('div');
        right.style.textAlign = 'left';
        right.appendChild(el('div', 'num', money(f.cost)));
        right.appendChild(el('div', 'muted', Number(f.remaining || 0) > 0 ? 'متبقي ' + money(f.remaining) : 'مدفوعة'));
        row.appendChild(right);
        inv.appendChild(row);
      });
      root.appendChild(inv);
    }
  }

  function run() {
    var cfg = window.__vetoraClientPage || {};
    var token = '';
    try { token = new URLSearchParams(location.search).get('t') || '' } catch (e) {}
    if (!token) { fail(REASONS.bad_link); return }
    if (!cfg.fn) { fail(REASONS.not_configured); return }
    fetch(cfg.fn + '?t=' + encodeURIComponent(token), { headers: { accept: 'application/json' } })
      .then(function (r) {
        return r.json().then(function (b) { return { ok: r.ok, status: r.status, body: b } });
      })
      .then(function (res) {
        if (res.ok && res.body && res.body.name != null) { render(res.body); return }
        var why = (res.body && res.body.error) || 'bad_link';
        fail(REASONS[why] || REASONS.bad_link);
      })
      .catch(function () { fail(REASONS.network) });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
