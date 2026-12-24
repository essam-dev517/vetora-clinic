/* التوقيع في آخر الصفحة: البرنامج من تطوير محمد عصام إبراهيم.
 *
 * في مسار الصفحة نفسه (مش fixed) — فمبيغطيش أي حاجة ومبياخدش مساحة من الكاشير.
 * ومحجوز له مكان فوق الشيبس وأزرار التصدير عن طريق __vetoraBottom.reserve، فأي شاشة
 * فيها عناصر ثابتة تحت، التوقيع بيفضل ظاهر كامل فوقها لما تنزل لآخر الصفحة.
 * ومش بيطلع في الطباعة (الفواتير والإيصالات) ولا في أي تصدير — شكله في الشاشة بس.
 */
(function () {
  var ID = 'vt-credit-footer';
  var NAME = 'محمد عصام إبراهيم';
  var LINE = 'خريج كلية الحاسبات وعلوم البيانات · جامعة الإسكندرية';

  var CSS = [
    '#' + ID + '{display:block;position:static;box-sizing:border-box;width:100%;',
    'padding:30px 16px 20px;text-align:center;direction:rtl;background:transparent;',
    'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color:#E6F1FF;',
    '-webkit-font-smoothing:antialiased}',
    '#' + ID + ' .vt-credit-rule{width:min(360px,64%);height:1px;margin:0 auto 16px;',
    'background:linear-gradient(90deg,rgba(0,163,255,0),rgba(0,163,255,.55),rgba(0,163,255,0))}',
    /* مفيش letter-spacing على العربي: بيباعد الحروف ويكسر شكل الكلمة */
    '#' + ID + ' .vt-credit-label{font-size:11px;font-weight:800;letter-spacing:0;',
    'color:#6E93C4;margin:0 0 6px}',
    '#' + ID + ' .vt-credit-name{font-size:20px;font-weight:900;line-height:1.5;color:#FFFFFF;',
    'letter-spacing:0;margin:0;text-shadow:0 0 22px rgba(0,163,255,.28)}',
    '#' + ID + ' .vt-credit-line{font-size:12.5px;font-weight:700;line-height:1.9;color:#94B8E8;',
    'margin:6px 0 0}',
    '@media (max-width:480px){#' + ID + '{padding:22px 14px 16px}',
    '#' + ID + ' .vt-credit-name{font-size:18px}',
    '#' + ID + ' .vt-credit-line{font-size:11.5px;line-height:1.8}}',
    '@media print{#' + ID + '{display:none!important}}'
  ].join('');

  function style() {
    if (document.getElementById(ID + '-css')) return;
    var s = document.createElement('style');
    s.id = ID + '-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function render() {
    if (document.getElementById(ID)) return;
    style();
    var f = document.createElement('footer');
    f.id = ID;
    f.setAttribute('dir', 'rtl');
    f.setAttribute('role', 'contentinfo');
    var rule = document.createElement('div');
    rule.className = 'vt-credit-rule';
    var label = document.createElement('div');
    label.className = 'vt-credit-label';
    label.textContent = 'البرنامج من تطوير';
    var name = document.createElement('p');
    name.className = 'vt-credit-name';
    name.textContent = NAME;
    var line = document.createElement('p');
    line.className = 'vt-credit-line';
    line.textContent = LINE;
    f.appendChild(rule); f.appendChild(label); f.appendChild(name); f.appendChild(line);
    /* آخر حاجة في الصفحة: بعد محتوى البرنامج، جوه مسار الصفحة مش عائم فوقه */
    document.body.appendChild(f);
    /* مكانه محجوز فوق أي عنصر ثابت تحت — بالقياس مش برقم */
    try { if (window.__vetoraBottom && window.__vetoraBottom.reserve) window.__vetoraBottom.reserve(f); } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();

  window.__vetoraCreditFooter = { name: NAME, line: LINE, render: render };
})();
