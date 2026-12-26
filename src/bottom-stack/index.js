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

  /* على الموبايل الشيبس كانت بتاخد تلت الشاشة وتغطي المحتوى، فبنتحول لأيقونة واحدة:
     تحت 600px بيتخفي كل حاجة ورا زرار صغير، والزرار بيفتحها ويقفلها. */
  var NARROW = 600;
  var compactOpen = false, toggle = null;

  function narrow() { try { return window.innerWidth <= NARROW } catch (e) { return false } }

  function shown(el) {
    if (!el || !el.isConnected) return false;
    if (el === toggle) return true;
    if (el.style && String(el.style.display) === 'none') return false;
    if (el.style && String(el.style.visibility) === 'hidden') return false;
    var r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  function makeToggle() {
    if (toggle) return toggle;
    var b = document.createElement('button');
    b.id = 'vt-bottom-toggle';
    b.type = 'button';
    b.setAttribute('aria-label', 'أدوات الشاشة');
    b.setAttribute('aria-expanded', 'false');
    b.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:99999;width:44px;height:44px;' +
      'border-radius:50%;border:1px solid #1E498A;background:#0b2447;color:#7CC7FF;' +
      'font:900 18px system-ui;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.4);' +
      'display:flex;align-items:center;justify-content:center;padding:0';
    b.textContent = '\u22EF';
    b.onclick = function () {
      compactOpen = !compactOpen;
      b.setAttribute('aria-expanded', compactOpen ? 'true' : 'false');
      reflow();
    };
    document.body.appendChild(b);
    toggle = b;
    return b;
  }

  /* بيقفل/بيفتح العناصر المسجّلة. visibility مش display: شريط التصدير بيكتب display=flex
     كل ثانية ونص وده بيمسح أي display مهم كنت حاططه. */
  function restore(el) {
    try { el.style.removeProperty('display'); el.style.removeProperty('visibility'); el.style.removeProperty('pointer-events') } catch (e) {}
  }
  function hideIt(el) {
    try { el.style.setProperty('visibility', 'hidden', 'important'); el.style.setProperty('pointer-events', 'none', 'important') } catch (e) {}
  }
  function dropToggle() { if (toggle) { try { toggle.remove() } catch (e) {} toggle = null; } }
  function applyCompact(live) {
    /* المسجّل نفسه، مش اللي ظاهر دلوقتي: العنصر المخفي بـvisibility لازم يفضل معروف
       عشان نقدر نرجّعه لما الأيقونة تتفتح */
    var reg = items.filter(function (it) { return it.el && it.el.isConnected && it.el !== toggle; });
    if (!narrow()) { dropToggle(); compactOpen = false; for (var k = 0; k < reg.length; k++) restore(reg[k].el); return live; }
    if (!reg.length) { dropToggle(); return live; }
    makeToggle();
    var out = [{ el: toggle, order: 0, seq: -1 }];
    for (var i = 0; i < reg.length; i++) {
      if (compactOpen) { restore(reg[i].el); out.push(reg[i]); }
      else hideIt(reg[i].el);
    }
    return out;
  }

  /* measure, then place from the bottom edge upward */
  function reflow() {
    var live = [], i;
    /* an element the app removed is dropped for good: screens rebuild their chips */
    items = items.filter(function (it) { return it.el && it.el.isConnected; });
    for (i = 0; i < items.length; i++) if (shown(items[i].el)) live.push(items[i]);
    live.sort(function (a, b) { return (a.order - b.order) || (a.seq - b.seq); });
    live = applyCompact(live);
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
    try {
      var base0 = above();
      var ft0 = reservedTop();
      if (ft0 !== Infinity) { var need0 = Math.round(window.innerHeight - ft0 + GAP); if (need0 > base0) base0 = need0 }
      el.style.bottom = base0 + 'px';
    } catch (e) {}
  }
  /* an in-content element (the credit footer) reserves room so the fixed stack never hides it:
     its bottom margin follows the measured stack height instead of a guessed number */
  var reserved = [];
  function reserve(el) {
    if (!el) return;
    if (reserved.indexOf(el) < 0) reserved.push(el);
    reflow();
  }

  /* الفوتر (اسم صاحب العيادة) عنصر جوه المحتوى، والتوست عائم: لازم التوست يبقى فوقه كمان،
     مش فوق الشيبس بس. القاعدة هنا مرة واحدة، فكل توست عائم بيستفيد منها. */
  function reservedTop() {
    var t = Infinity;
    for (var k = 0; k < reserved.length; k++) {
      var r = reserved[k];
      if (!r || !r.isConnected) continue;
      var b = r.getBoundingClientRect();
      if (b.height < 1) continue;
      /* بنحسب بس لو الفوتر ظاهر في الشاشة دلوقتي */
      if (b.bottom > 0 && b.top < window.innerHeight && b.top < t) t = b.top;
    }
    return t;
  }
  var origReflow = reflow;
  reflow = function () {
    var top = origReflow();
    var base = top + GAP + 2;
    var ft = reservedTop();
    if (ft !== Infinity) {
      var need = Math.round(window.innerHeight - ft + GAP);
      if (need > base) base = need;
    }
    floaters = floaters.filter(function (f) { return f && f.isConnected; });
    /* أكتر من توست في نفس اللحظة (مزامنة + صلاحية + نسخة احتياطية) بيتكدّسوا فوق بعض
       بدل ما يركبوا على بعض */
    var used = 0;
    for (var i = 0; i < floaters.length; i++) {
      var f = floaters[i];
      try { f.style.bottom = (base + used) + 'px' } catch (e) {}
      var fh = 0;
      try { fh = f.getBoundingClientRect().height } catch (e) {}
      used += (fh || 0) + 8;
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
