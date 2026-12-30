/* صور الأشعة والتحاليل على الزيارة.
   الصورة بتتحفظ في Supabase Storage (باكيت خاص، فولدر لكل عيادة) ومرجعها بيتحط جوّه
   كائن الزيارة نفسه — يعني نفس السجل اللي بيظهر في شاشة العيادة وفي ملف العميل.
   النسخة المحلية بتفضل في IndexedDB، والرفع بيتأجل لو النت قطع وبيتكرر لما يرجع. */
(function () {
  try {
    var BUCKET = 'vetora-visits';
    var DB = 'vetora-visit-images', STORE = 'blobs';
    var QKEY = 'vetora_visit_images_queue_v1';
    var MAX_SIDE = 1600, QUALITY = 0.72, TARGET = 400 * 1024;

    function rd(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v } catch (e) { return d } }
    function cfg() { var c = rd('vetora_cloud_cfg_v5', {}) || {}; return { url: String(c.url || '').replace(/\/+$/, ''), key: String(c.anonKey || '') } }
    function clinic() {
      var w = rd('vetora_workspace_code', '');
      if (typeof w === 'string') { try { var p = JSON.parse(w); if (typeof p === 'string') return p } catch (e) { return w } }
      return String(w || '');
    }
    function token() { var s = rd('vetora_auth_session_v1', null); return s && s.access_token ? String(s.access_token) : '' }
    function who() { try { var w = window.__vetoraStaff && window.__vetoraStaff.signed(); return { id: String((w && w.id) || ''), name: String((w && w.name) || '') } } catch (e) { return { id: '', name: '' } } }

    /* ---------- IndexedDB: النسخة المحلية ---------- */
    /* لو IndexedDB مش متاح (أصل غامق زي file:// أو متصفح قديم) بنحفظ في الذاكرة عشان
       الصورة ما تضيعش في الجلسة دي، وبنبلّغ إن النسخة مش دائمة. على https بيشتغل عادي. */
    var mem = {}, idbOk = true;
    function db() {
      return new Promise(function (res, rej) {
        var r = indexedDB.open(DB, 1);
        r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE) };
        r.onsuccess = function () { res(r.result) };
        r.onerror = function () { rej(r.error) };
      });
    }
    function idbPut(id, blob) { mem[id] = blob; if (!idbOk) return Promise.resolve(true); return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(blob, id); t.oncomplete = function () { res(true) }; t.onerror = function () { rej(t.error) } }) }) }
    function idbGet(id) { if (!idbOk) return Promise.resolve(mem[id] || null); return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(STORE, 'readonly'), q = t.objectStore(STORE).get(id); q.onsuccess = function () { res(q.result || null) }; q.onerror = function () { rej(q.error) } }) }) }
    function idbDel(id) { try { delete mem[id] } catch (e) {} if (!idbOk) return Promise.resolve(true); return db().then(function (d) { return new Promise(function (res) { var t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(id); t.oncomplete = function () { res(true) } }) }) }

    /* ---------- الضغط: كاميرا الموبايل بتنزل ٣–٥ ميجا، بنطلع ٢٠٠–٤٠٠ ك.ب ---------- */
    function loadImage(file) {
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () { res({ im: im, url: url }) };
        im.onerror = function () { try { URL.revokeObjectURL(url) } catch (e) {}; rej(new Error('bad image')) };
        im.src = url;
      });
    }
    function drawTo(im, side, q) {
      return new Promise(function (res) {
        var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
        var scale = Math.min(1, side / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var cx = cv.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch);
        cx.drawImage(im, 0, 0, cw, ch);
        cv.toBlob(function (b) { res(b) }, 'image/jpeg', q);
      });
    }
    async function compress(file) {
      var l = await loadImage(file);
      try {
        var b = await drawTo(l.im, MAX_SIDE, QUALITY);
        if (b && b.size > TARGET) b = await drawTo(l.im, 1280, 0.6);
        if (b && b.size > TARGET) b = await drawTo(l.im, 1024, 0.5);
        return b;
      } finally { try { URL.revokeObjectURL(l.url) } catch (e) {} }
    }

    /* ---------- الرفع ---------- */
    function pathFor(clinicId, visitId, imageId) { return clinicId + '/' + visitId + '/' + imageId + '.jpg' }
    function queue() { var q = rd(QKEY, []); return Array.isArray(q) ? q : [] }
    function saveQueue(q) { try { localStorage.setItem(QKEY, JSON.stringify(q.slice(0, 500))) } catch (e) {} }
    function enqueue(item) { var q = queue(); q.push(item); saveQueue(q) }
    function dequeue(imageId) { saveQueue(queue().filter(function (x) { return x && x.imageId !== imageId })) }

    async function upload(item) {
      var c = cfg(); if (!c.url || !c.key) return { ok: false, why: 'no_config' };
      var tk = token(); if (!tk) return { ok: false, why: 'no_session' };
      var blob = await idbGet(item.imageId);
      if (!blob) { dequeue(item.imageId); return { ok: false, why: 'no_local_copy' } }
      /* مهلة للرفع: طلب معلّق ما يقفلش الطابور ولا يعلّق الزرار */
      var ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var tm = setTimeout(function () { try { ac && ac.abort() } catch (e) {} }, 20000);
      var res;
      try {
        res = await fetch(c.url + '/storage/v1/object/' + BUCKET + '/' + item.path, {
          method: 'POST',
          headers: { apikey: c.key, authorization: 'Bearer ' + tk, 'content-type': 'image/jpeg', 'x-upsert': 'true' },
          body: blob,
          signal: ac ? ac.signal : undefined,
        });
      } catch (e) { clearTimeout(tm); return { ok: false, why: 'network' } }
      clearTimeout(tm);
      var already = false;
      if (!res.ok) {
        var txt = '';
        try { txt = await res.text() } catch (e) {}
        /* الرد ممكن يضيع والملف يكون اترفع فعلاً. الباكيت مالوش سياسة UPDATE، فإعادة الرفع
           بترجع 400/403 «new row violates row-level security policy» أو 409 AlreadyExists —
           وده مش فشل، ده معناه إن الملف موجود بالفعل في نفس المسار.
           الحكم النهائي: بنطلب لينك موقّع لنفس المسار. لو طلع، الصورة موجودة ومرفوعة. */
        var maybe = res.status === 409 || /already exists|duplicate|row-level security|rls|violates/i.test(txt);
        if (!maybe) return { ok: false, why: 'http_' + res.status, detail: txt.slice(0, 120) };
        var probe = await signedUrl(item.path);
        if (!probe) return { ok: false, why: 'conflict_' + res.status, detail: txt.slice(0, 120) };
        already = true;
      }
      dequeue(item.imageId);
      markUploaded(item.visitId, item.imageId, item.kind);
      return { ok: true, already: already };
    }
    async function flush() {
      var q = queue(), done = 0, failed = 0;
      for (var i = 0; i < q.length; i++) {
        try { var r = await upload(q[i]); if (r.ok) done++; else failed++ } catch (e) { failed++ }
      }
      return { done: done, failed: failed, left: queue().length };
    }
    async function signedUrl(path) {
      var c = cfg(); if (!c.url || !c.key) return '';
      var tk = token(); if (!tk) return '';
      try {
        var r = await fetch(c.url + '/storage/v1/object/sign/' + BUCKET + '/' + path, {
          method: 'POST',
          headers: { apikey: c.key, authorization: 'Bearer ' + tk, 'content-type': 'application/json' },
          body: JSON.stringify({ expiresIn: 3600 }),
        });
        if (!r.ok) return '';
        var j = await r.json();
        var s = String((j && (j.signedURL || j.signedUrl)) || '');
        if (!s) return '';
        return s.charAt(0) === '/' ? c.url + '/storage/v1' + s : s;
      } catch (e) { return '' }
    }

    /* ---------- ربط الصورة بالزيارة ---------- */
    function setClients(fn) {
      if (typeof window.__vetoraSetClients === 'function') { try { window.__vetoraSetClients(fn); return true } catch (e) {} }
      /* احتياطي: نكتب في التخزين ونعيد التأكيد كذا مرة عشان التطبيق بيكتب حالته فوقه */
      try {
        var list = rd('vetora_clients_v5', []) || [];
        var next = fn(list);
        localStorage.setItem('vetora_clients_v5', JSON.stringify(next));
        var tries = 0, iv = setInterval(function () {
          tries++;
          try { localStorage.setItem('vetora_clients_v5', JSON.stringify(next)) } catch (e) {}
          if (tries >= 5) clearInterval(iv);
        }, 800);
        return true;
      } catch (e) { return false }
    }
    function withVisit(list, visitId, fn) {
      var out = (list || []).map(function (c) {
        var vs = (c.visits || []).map(function (v) {
          if (String(v.id) !== String(visitId)) return v;
          var cp = Object.assign({}, v);
          cp.images = fn((v.images || []).slice());
          return cp;
        });
        return vs === c.visits ? c : Object.assign({}, c, { visits: vs });
      });
      return out;
    }
    function setHome(fn) {
      if (typeof window.__vetoraSetHomeVisits === 'function') { try { window.__vetoraSetHomeVisits(fn); return true } catch (e) {} }
      try {
        var list = rd('vetora_home_visits_v1', []) || [];
        var next = fn(list);
        localStorage.setItem('vetora_home_visits_v1', JSON.stringify(next));
        var tries = 0, iv = setInterval(function () { tries++; try { localStorage.setItem('vetora_home_visits_v1', JSON.stringify(next)) } catch (e) {}; if (tries >= 5) clearInterval(iv) }, 800);
        return true;
      } catch (e) { return false }
    }
    function withHomeVisit(list, visitId, fn) {
      return (list || []).map(function (x) {
        if (String(x && x.id) !== String(visitId)) return x;
        var cp = Object.assign({}, x);
        cp.images = fn((x.images || []).slice());
        return cp;
      });
    }
    /* بعد ما الصورة توصل: الشارة «قيد الرفع» تتشال من المرجع نفسه */
    function markUploaded(visitId, imageId, kind) {
      var patch = function (arr) {
        return arr.map(function (x) { return String(x && x.id) === String(imageId) ? Object.assign({}, x, { pending: false }) : x });
      };
      if (String(kind || '') === 'home') { setHome(function (list) { return withHomeVisit(list, visitId, patch) }); return }
      setClients(function (list) { return withVisit(list, visitId, patch) });
    }
    function addImageToVisit(visitId, img, kind) {
      if (String(kind || '') === 'home') return setHome(function (list) { return withHomeVisit(list, visitId, function (arr) { arr.push(img); return arr }) });
      return setClients(function (list) { return withVisit(list, visitId, function (arr) { arr.push(img); return arr }) });
    }
    function dropImageFromVisit(visitId, imageId, kind) {
      if (String(kind || '') === 'home') return setHome(function (list) { return withHomeVisit(list, visitId, function (arr) { return arr.filter(function (x) { return x.id !== imageId }) }) });
      return setClients(function (list) { return withVisit(list, visitId, function (arr) { return arr.filter(function (x) { return x.id !== imageId }) }) });
    }

    /* ---------- الإضافة ---------- */
    async function add(visitId, file, kind) {
      if (!visitId || !file) return { ok: false, why: 'bad_args' };
      var cid = clinic(); if (!cid) return { ok: false, why: 'no_clinic' };
      var blob = await compress(file);
      if (!blob) return { ok: false, why: 'compress_failed' };
      var imageId = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      var path = pathFor(cid, visitId, imageId);
      try { await idbPut(imageId, blob) } catch (e) { idbOk = false; mem[imageId] = blob }
      if (!(await idbGet(imageId))) { idbOk = false; mem[imageId] = blob }   /* النسخة المحلية قبل أي حاجة */
      var me = who();
      var img = { id: imageId, path: path, name: String(file.name || 'صورة').slice(0, 80), size: blob.size, at: new Date().toISOString(), by: me.name, pending: true };
      addImageToVisit(visitId, img, kind);
      enqueue({ imageId: imageId, path: path, visitId: visitId, clinicId: cid, kind: String(kind || '') });
      /* الستيت بيوصل للتخزين بعد الرسم، فبنعيد التركيب على مرحلتين */
      setTimeout(function () { remount(visitId, kind) }, 350);
      setTimeout(function () { remount(visitId, kind) }, 1200);
      var r = await flush();
      if (r.done) { try { window.dispatchEvent(new CustomEvent('vetora-visit-image-uploaded', { detail: { imageId: imageId } })) } catch (e) {} }
      return { ok: true, imageId: imageId, size: blob.size, uploaded: r.done > 0, left: r.left };
    }

    /* ---------- الحذف: بكلمة مرور الإدارة ---------- */
    async function remove(visitId, imageId, path, kind) {
      var ok = await new Promise(function (res) {
        try {
          if (window.__vetoraCaps && window.__vetoraCaps.askPin) { window.__vetoraCaps.askPin(function (good) { res(!!good) }); return }
          if (window.VetoraPin && window.VetoraPin.verify) {
            var rec = rd('vetora_admin_pin_v6', null);
            var inp = window.prompt('كلمة مرور الإدارة لحذف الصورة');
            if (!inp || !rec) { res(false); return }
            window.VetoraPin.verify(rec, inp).then(function (g) { res(!!g) }, function () { res(false) });
            return;
          }
          res(false);
        } catch (e) { res(false) }
      });
      if (!ok) return { ok: false, why: 'no_pin' };
      var c = cfg();
      if (c.url && c.key && path) {
        try {
          await fetch(c.url + '/storage/v1/object/' + BUCKET + '/' + path, { method: 'DELETE', headers: { apikey: c.key, authorization: 'Bearer ' + token() } });
        } catch (e) {}
      }
      try { await idbDel(imageId) } catch (e) {}
      dropImageFromVisit(visitId, imageId, kind);
      dequeue(imageId);
      remount(visitId, kind);
      return { ok: true };
    }

    /* ---------- العرض داخل كارت الزيارة ---------- */
    var urlCache = {};
    /* الزيارة نوعين: زيارة عيادة جوّه ملف العميل، أو زيارة منزلية في سجلها المستقل.
       الصورة بتحلق على السجل نفسه في الحالتين. */
    function visitById(visitId, kind) {
      if (String(kind || '') === 'home') {
        var hv = rd('vetora_home_visits_v1', []) || [];
        for (var k = 0; k < hv.length; k++) if (String(hv[k].id) === String(visitId)) return hv[k];
        return null;
      }
      var list = rd('vetora_clients_v5', []) || [];
      for (var i = 0; i < list.length; i++) {
        var vs = list[i].visits || [];
        for (var j = 0; j < vs.length; j++) if (String(vs[j].id) === String(visitId)) return vs[j];
      }
      return null;
    }
    function mount(el) {
      var visitId = el.getAttribute('data-vt-visit');
      var kind = el.getAttribute('data-vt-kind') || '';
      if (!visitId || el.getAttribute('data-vt-ready') === '1') return;
      el.setAttribute('data-vt-ready', '1');
      var v = visitById(visitId, kind) || {};
      var imgs = Array.isArray(v.images) ? v.images : [];
      el.innerHTML = '';
      el.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px';
      imgs.forEach(function (img) {
        var box = document.createElement('div');
        box.style.cssText = 'position:relative;width:52px;height:52px;border-radius:8px;overflow:hidden;border:1px solid #1E498A;background:#041129;cursor:pointer';
        var th = document.createElement('div');
        th.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#7CC7FF;font:800 10px system-ui';
        th.textContent = '…';
        box.appendChild(th);
        if (img.pending) {
          var dot = document.createElement('span');
          dot.style.cssText = 'position:absolute;bottom:0;left:0;right:0;background:rgba(251,191,36,.85);color:#1a1200;font:800 8px system-ui;text-align:center';
          dot.textContent = 'قيد الرفع';
          box.appendChild(dot);
        }
        box.onclick = async function () {
          var u = urlCache[img.path] || (await signedUrl(img.path));
          if (u) { urlCache[img.path] = u; window.open(u, '_blank', 'noopener') }
          else {
            var b = await idbGet(img.id);
            if (b) window.open(URL.createObjectURL(b), '_blank');
          }
        };
        (async function () {
          var u = urlCache[img.path] || (await signedUrl(img.path));
          if (u) { urlCache[img.path] = u; th.style.cssText = 'width:100%;height:100%;background:#061838'; var i2 = document.createElement('img'); i2.src = u; i2.style.cssText = 'width:100%;height:100%;object-fit:cover'; th.textContent = ''; th.appendChild(i2); return }
          var b = await idbGet(img.id);
          if (b) { var i3 = document.createElement('img'); i3.src = URL.createObjectURL(b); i3.style.cssText = 'width:100%;height:100%;object-fit:cover'; th.textContent = ''; th.appendChild(i3) }
        })();
        el.appendChild(box);
      });
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.setAttribute('data-vt-add', visitId);
      addBtn.style.cssText = 'padding:6px 10px;border-radius:8px;border:1px dashed #1E498A;background:#0A224A;color:#7CC7FF;font:800 11px system-ui;cursor:pointer';
      addBtn.textContent = imgs.length ? 'أضف صورة' : 'أضف صورة / أشعة';
      addBtn.onclick = function () {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.setAttribute('capture', 'environment');
        inp.style.display = 'none';
        inp.onchange = async function () {
          var f = inp.files && inp.files[0];
          if (!f) return;
          addBtn.disabled = true; addBtn.textContent = 'بنضغط الصورة…';
          var r = await add(visitId, f, kind);
          addBtn.disabled = false; addBtn.textContent = r.ok ? (r.uploaded ? 'تم الرفع' : 'اتحفظت — هتترفع لما النت يرجع') : 'مش قدرت أضيف الصورة';
          el.setAttribute('data-vt-ready', '0');
          setTimeout(function () { mount(el) }, 900);
        };
        document.body.appendChild(inp);
        inp.click();
      };
      el.appendChild(addBtn);
    }
    /* الكارت بيترسم من React مرة واحدة؛ بعد أي إضافة أو حذف بنعيد تركيبه عشان الثامبنيل يظهر */
    function remount(visitId, kind) {
      try {
        var sel = '[data-vt-visit="' + String(visitId) + '"]' + (String(kind || '') === 'home' ? '[data-vt-kind="home"]' : '');
        var el = document.querySelector(sel);
        if (el) { el.setAttribute('data-vt-ready', '0'); mount(el) }
      } catch (e) {}
    }
    var obs = null;
    function watch() {
      if (obs) return;
      var scan = function () {
        var nodes = document.querySelectorAll('[data-vt-visit]');
        for (var i = 0; i < nodes.length; i++) mount(nodes[i]);
      };
      try {
        obs = new MutationObserver(function () { scan() });
        obs.observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
      scan();
    }
    window.__vetoraVisitImages = {
      add: add, remove: remove, flush: flush, signedUrl: signedUrl, compress: compress,
      pathFor: pathFor, queue: queue, mount: mount, watch: watch,
      _idbGet: idbGet, _visitById: visitById, BUCKET: BUCKET,
    };
    try { window.addEventListener('online', function () { flush() }); setInterval(function () { if (queue().length) flush() }, 60000) } catch (e) {}
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  } catch (e) {}
})();
