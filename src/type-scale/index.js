/* The type scale: the figure is the point of the card, the Arabic label follows it.
 *
 * Moved from ui/type-scale.js with no change in behaviour. CSS only: no markup, no layout, no
 * colours. Everything here is one file away from being reverted.
 */
const CSS =
  'body{font-variant-numeric:tabular-nums}' +
  /* a money figure inside a small tile (the drawer tiles, the cash/visa/instapay tiles, every
     KPI in the period report) */
  '.vt-fig{font-size:1.6rem!important;line-height:1.12!important;font-weight:900!important;' +
  'letter-spacing:-.015em;font-variant-numeric:tabular-nums}' +
  /* a figure that sits in a small 3-up grid inside a card (payables: total / paid / left) */
  '.vt-fig-s{font-size:1.25rem!important;line-height:1.2!important;font-weight:900!important;' +
  'letter-spacing:-.01em;font-variant-numeric:tabular-nums}' +
  '.vetora-hi-n{font-size:2rem!important;line-height:1.06!important;font-weight:900!important;' +
  'letter-spacing:-.02em;font-variant-numeric:tabular-nums}' +
  /* its label: smaller than the figure so the figure wins the eye */
  '.vetora-hi-t{font-size:11px!important;line-height:1.5!important;opacity:.92}';

export function injectTypeScale() {
  if (document.getElementById('vt-type-scale')) return;
  const s = document.createElement('style');
  s.id = 'vt-type-scale';
  s.textContent = CSS;
  (document.head || document.documentElement).appendChild(s);
}

try {
  injectTypeScale();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectTypeScale);
  }
} catch (e) {}
