/* The bottom-left stack.
 *
 * Every fixed element that sits at the bottom of the screen used to carry its own hardcoded
 * `bottom` value, so two of them could land on top of each other — the device chip sat on the
 * CSV button, and a toast could hide behind both. A number written by hand cannot know how tall
 * the element next to it is.
 *
 * So: whoever owns a bottom-left element registers it here with an order (1 = closest to the
 * bottom edge) and this file measures the real heights and lays them out with a gap. Nothing is
 * measured by eye and no offset is guessed; a resize or a change of text re-measures.
 *
 * Toasts that float in the middle ask `above()` for the y where the stack ends, so they sit over
 * the stack instead of inside it.
 */
(function () {
  var GAP = 8;      /* space between two stacked elements */
  var EDGE = 14;    /* space between the stack and the bottom of the screen */
  var items = [];

  function shown(el) {
    if (!el || !el.isConnected) return false;
    if (el.style && String(el.style.display) === 'none') return false;
    var r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  /* measure, then place from the bottom edge upward */
  function reflow() {
    var live = [], i;
    /* an element the app removed is dropped for good: screens rebuild their chips */
    items = items.filter(function (it) { return it.el && it.el.isConnected; });
    for (i = 0; i < items.length; i++) if (shown(items[i].el)) live.push(items[i]);
    live.sort(function (a, b) { return (a.order - b.order) || (a.seq - b.seq); });
    var y = EDGE;
    for (i = 0; i < live.length; i++) {
      var el = live[i].el;
      el.style.left = EDGE + 'px';
      el.style.bottom = y + 'px';
      y += el.getBoundingClientRect().height + GAP;
    }
    return live.length ? y - GAP : EDGE;
  }

  function add(el, order) {
    if (!el) return 0;
    var found = false, i;
    for (i = 0; i < items.length; i++) {
      if (items[i].el === el) { items[i].order = Number(order) || 1; found = true; break; }
    }
    if (!found) items.push({ el: el, order: Number(order) || 1, seq: items.length });
    var top = reflow();
    /* text can wrap after a font or a value changes: measure again shortly, once */
    setTimeout(reflow, 300);
    setTimeout(reflow, 1200);
    return top;
  }

  /* where a floating element (a toast) may start so it sits above everything stacked */
  function above() {
    return reflow() + GAP + 2;
  }

  /* a toast registers here: it is not part of the stack, it sits above it and is re-placed
     every time the stack moves (the export bar appears and pushes the chips up mid-toast) */
  var floaters = [];
  function raise(el) {
    if (!el) return;
    if (floaters.indexOf(el) < 0) floaters.push(el);
    try { el.style.bottom = above() + 'px'; } catch (e) {}
  }
  /* an in-content element (the credit footer) reserves room so the fixed stack never hides it:
     its bottom margin follows the measured stack height instead of a guessed number */
  var reserved = [];
  function reserve(el) {
    if (!el) return;
    if (reserved.indexOf(el) < 0) reserved.push(el);
    reflow();
  }

  var origReflow = reflow;
  reflow = function () {
    var top = origReflow();
    floaters = floaters.filter(function (f) { return f && f.isConnected; });
    for (var i = 0; i < floaters.length; i++) {
      try { floaters[i].style.bottom = (top + GAP + 2) + 'px'; } catch (e) {}
    }
    reserved = reserved.filter(function (r) { return r && r.isConnected; });
    for (var k = 0; k < reserved.length; k++) {
      try { reserved[k].style.marginBottom = (top + GAP) + 'px'; } catch (e) {}
    }
    return top;
  };

  /* the app's own toast is drawn by the page, not here: watch for it and lift it clear */
  try {
    new MutationObserver(function () {
      var t = document.getElementById('vt-app-toast');
      if (t && floaters.indexOf(t) < 0) raise(t);
    }).observe(document.body, { childList: true });
  } catch (e) {}

  window.__vetoraBottom = { add: add, reflow: reflow, above: above, raise: raise, reserve: reserve };
  window.addEventListener('resize', function () { reflow(); });
  setInterval(reflow, 2000);
})();
