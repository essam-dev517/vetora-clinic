/* Vetora type scale.
   The figure is the point of the card: it leads, the Arabic label follows it.
   CSS only, no markup behaviour, no layout change, nothing recoloured.
   Everything here is one screen-load away from being reverted: delete this file
   from index.html and the app is back to the previous sizes. */
(function () {
  try {
    var CSS =
      'body{font-variant-numeric:tabular-nums}' +
      /* a money figure inside a small tile (the drawer tiles, the cash/visa/instapay
         tiles, every KPI in the period report) */
      '.vt-fig{font-size:1.6rem!important;line-height:1.12!important;font-weight:900!important;' +
      'letter-spacing:-.015em;font-variant-numeric:tabular-nums}' +
      /* the hero figure of a card (drawer liquidity, POS invoice total, big KPI cards) */
      /* a figure that sits in a small 3-up grid inside a card (payables: total / paid / left) */
      '.vt-fig-s{font-size:1.25rem!important;line-height:1.2!important;font-weight:900!important;' +
      'letter-spacing:-.01em;font-variant-numeric:tabular-nums}' +
      '.vetora-hi-n{font-size:2rem!important;line-height:1.06!important;font-weight:900!important;' +
      'letter-spacing:-.02em;font-variant-numeric:tabular-nums}' +
      /* its label: smaller than before so the figure wins the eye */
      '.vetora-hi-t{font-size:11px!important;line-height:1.5!important;opacity:.92}';

    function inject() {
      if (document.getElementById('vt-type-scale')) return;
      var s = document.createElement('style');
      s.id = 'vt-type-scale';
      s.textContent = CSS;
      (document.head || document.documentElement).appendChild(s);
    }
    inject();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', inject);
    }
  } catch (e) {}
})();
