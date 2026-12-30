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
  /* الطي بالوقت: بعد ثانيتين من غير لمس المكدّس كله بيتطبق في زرار واحد،
     والزرار بيفضل يقول وضع الجهاز (مالك / عرض فقط) عشان الطي ما يخفيهوش. */
  var FOLD_MS = 2000;
  var folded = false, foldTimer = null, lastTouch = 0;

  function narrow() { try { return window.innerWidth <= NARROW } catch (e) { return false } }

  function shown(el) {
    if (!el || !el.isConnected) return false;
    if (el === toggle) return true;
    if (el.style && String(el.style.display) === 'none') return false;
    if (el.style && String(el.style.visibility) === 'hidden') return false;
    var r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  /* وضع الجهاز اللي لازم يفضل باين حتى وهو مطوي */
  function modeNow() {
    try {
      var owner = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner());
      var viewOnly = !!document.getElementById('ro-on');
      return { owner: owner, viewOnly: viewOnly };
    } catch (e) { return { owner: false, viewOnly: false } }
  }
  function paintToggle() {
    if (!toggle) return;
    var m = modeNow();
    var txt = m.owner ? 'مالك' : m.viewOnly ? 'عرض' : '\u22EF';
    var label = 'أدوات الشاشة — ' + (m.owner ? 'وضع المالك مفعّل' : m.viewOnly ? 'عرض فقط' : 'وضع عادي');
    if (toggle.textContent !== txt) toggle.textContent = txt;
    if (toggle.getAttribute('aria-label') !== label) toggle.setAttribute('aria-label', label);
    if (toggle.title !== label) toggle.title = label;
    var bg = m.owner ? '#123a6b' : m.viewOnly ? '#4a2f10' : '#0b2447';
    var fg = m.owner ? '#93c5fd' : m.viewOnly ? '#fbbf24' : '#7CC7FF';
    toggle.style.background = bg;
    toggle.style.color = fg;
    toggle.style.font = '900 ' + (m.owner || m.viewOnly ? '11px' : '18px') + ' system-ui';
  }
  function scheduleFold() {
    clearTimeout(foldTimer);
    foldTimer = setTimeout(function () {
      /* لو الإصبع لسه على الزرار ما نطبقش */
      if (Date.now() - lastTouch < 500) { scheduleFold(); return }
      if (!items.length) return;
      if (folded) return;
      folded = true; compactOpen = false;
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      reflow();
    }, FOLD_MS);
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
      lastTouch = Date.now();
      folded = !folded;
      compactOpen = !folded;
      b.setAttribute('aria-expanded', folded ? 'false' : 'true');
      reflow();
      scheduleFold();
    };
    /* لمسة على أي حاجة في المكدّس معناها إن المستخدم شغال: بنفرد ونأجل الطي */
    b.addEventListener('pointerdown', function () { lastTouch = Date.now() });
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
    if (!reg.length) { dropToggle(); return live; }
    makeToggle();
    paintToggle();
    var out = [{ el: toggle, order: 0, seq: -1 }];
    var open = narrow() ? compactOpen : !folded;
    for (var i = 0; i < reg.length; i++) {
      if (open) { restore(reg[i].el); out.push(reg[i]); }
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
    if (narrow()) { compactOpen = false; folded = true } else { folded = false }
    if (toggle) toggle.setAttribute('aria-expanded', folded ? 'false' : 'true');
    /* لو بدأ مطوي (الموبايل) بنقيس ارتفاعه وهو مفتوح مرة واحدة قبل أول رسم،
       عشان الحجز يفضل زي ما هو لما يتفتح بعدين — من غير أي قفزة */
    if (folded) { folded = false; reflow(); folded = true; if (toggle) toggle.setAttribute('aria-expanded', 'false') }
    reflow();
    scheduleFold();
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
  var reserveBase = 0;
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
    /* الحجز تحت الفوتر ثابت: بيتقاس والشيبس مفتوحة، ولو طوت لوحدها ما ينقصش،
       عشان الصفحة ما تعملش قفزة لما تفتح وتقفل */
    if (!folded && top > reserveBase) reserveBase = top;
    var reserveTop = Math.max(top, reserveBase, 152 - GAP);
    reserved = reserved.filter(function (r) { return r && r.isConnected; });
    for (var k = 0; k < reserved.length; k++) {
      try { reserved[k].style.marginBottom = (reserveTop + GAP) + 'px'; } catch (e) {}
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
