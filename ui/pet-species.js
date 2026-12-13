/* ---------- animal species: one synced record per pet, a filter and counts on the pets screen ----------
   The species lives in two places on purpose. `pet.species` is the field on the record, so anything
   that reads the pet sees it; `vetora_pet_species_v1` is a small synced array of {id, species, updatedAt}
   that the app's own screens never rewrite, so a species cannot be lost when the pets list is saved.
   On load the block fills whichever side is missing, so the two cannot drift apart. */
(function () {
  "use strict";
  var KEY = 'vetora_pet_species_v1';
  var CLIENTS = 'vetora_clients_v5';
  var ALL = 'الكل';
  var SPECIES = ['كلاب', 'قطط', 'طيور', 'أرانب', 'غيرها'];
  var filter = ALL;

  function rd(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function wr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function clients() { var a = rd(CLIENTS, []); return Array.isArray(a) ? a : []; }
  function records() { var a = rd(KEY, []); return Array.isArray(a) ? a : []; }
  function recMap() { var m = {}; records().forEach(function (r) { if (r && r.id) m[String(r.id)] = r; }); return m; }

  function defaultSpecies(pet) {
    var t = String((pet && pet.type) || '') + ' ' + String((pet && pet.name) || '');
    if (/كلب|جرو|dog/i.test(t)) return 'كلاب';
    if (/قط|قطة|cat/i.test(t)) return 'قطط';
    if (/طير|طائر|عصفور|بغبغان|بطة|bird/i.test(t)) return 'طيور';
    if (/أرنب|ارنب|rabbit/i.test(t)) return 'أرانب';
    return 'غيرها';
  }

  /* every pet in the clinic, with its owner and its species */
  function pets() {
    var out = [], m = recMap(), cs = clients();
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i]; if (!c || typeof c !== 'object') continue;
      var ps = Array.isArray(c.pets) ? c.pets : [];
      for (var j = 0; j < ps.length; j++) {
        var p = ps[j]; if (!p || !p.name) continue;
        var id = String(p.id || '');
        var sp = (id && m[id] && m[id].species) || (SPECIES.indexOf(String(p.species || '')) >= 0 ? String(p.species) : '') || defaultSpecies(p);
        out.push({ id: id, name: String(p.name), type: String(p.type || ''), species: sp, clientId: String(c.id || ''), client: String(c.name || ''), phone: String(c.phone || '') });
      }
    }
    return out;
  }
  function counts() {
    var c = {}, all = pets();
    c[ALL] = all.length;
    SPECIES.forEach(function (s) { c[s] = 0; });
    all.forEach(function (p) { c[p.species] = (c[p.species] || 0) + 1; });
    return c;
  }

  function syncNow() {
    try {
      var o = window.__vetoraOffline;
      if (!o) return;
      if (o.setDirty) o.setDirty();
      if (o.syncNow) o.syncNow();
    } catch (e) {}
  }

  /* one writer: keeps the array and the pet field in step */
  function setSpecies(petId, species) {
    if (!petId || SPECIES.indexOf(species) < 0) return false;
    var arr = records(), hit = false, at = new Date().toISOString();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && String(arr[i].id) === String(petId)) { arr[i].species = species; arr[i].updatedAt = at; hit = true; }
    }
    if (!hit) arr.push({ id: String(petId), species: species, updatedAt: at });
    wr(KEY, arr);
    var cs = clients(), touched = false;
    for (var j = 0; j < cs.length; j++) {
      var p = cs[j] && Array.isArray(cs[j].pets) ? cs[j].pets : [];
      for (var k = 0; k < p.length; k++) {
        if (p[k] && String(p[k].id || '') === String(petId) && p[k].species !== species) {
          p[k].species = species;
          cs[j].updatedAt = at;
          touched = true;
        }
      }
    }
    if (touched) wr(CLIENTS, cs);
    syncNow();
    paint();
    return true;
  }

  /* fill whichever side is missing so nothing looks broken and the two stay in step */
  function reconcile() {
    var arr = records(), byId = {}, changed = false;
    arr.forEach(function (r) { if (r && r.id) byId[String(r.id)] = r; });
    var cs = clients(), touched = false, at = new Date().toISOString();
    for (var i = 0; i < cs.length; i++) {
      var p = cs[i] && Array.isArray(cs[i].pets) ? cs[i].pets : [];
      for (var j = 0; j < p.length; j++) {
        var pet = p[j]; if (!pet || !pet.name) continue;
        var id = String(pet.id || '');
        if (!id) continue;
        var have = byId[id] && SPECIES.indexOf(String(byId[id].species || '')) >= 0 ? byId[id].species : '';
        var own = SPECIES.indexOf(String(pet.species || '')) >= 0 ? pet.species : '';
        var pick = have || own || defaultSpecies(pet);
        if (!have) { arr.push({ id: id, species: pick, updatedAt: at }); changed = true; }
        if (own !== pick) { pet.species = pick; cs[i].updatedAt = at; touched = true; }
      }
    }
    if (changed) wr(KEY, arr);
    if (touched) wr(CLIENTS, cs);
    return { records: arr.length, touched: touched };
  }

  /* ---------- the screen ---------- */
  function cardName(card) {
    var s = card.querySelector('span.font-extrabold');
    return s ? String(s.textContent || '').trim() : '';
  }
  function gridRoot() {
    var cards = document.querySelectorAll('button.vetora-animal-card');
    return cards.length ? cards[0].parentElement : null;
  }
  function applyFilter() {
    var cards = document.querySelectorAll('button.vetora-animal-card');
    var byName = {};
    pets().forEach(function (p) { (byName[p.name] = byName[p.name] || []).push(p.species); });
    var shown = 0;
    for (var i = 0; i < cards.length; i++) {
      var n = cardName(cards[i]);
      var sp = byName[n] || [];
      var show = filter === ALL || sp.length === 0 || sp.indexOf(filter) >= 0;
      cards[i].style.display = show ? '' : 'none';
      if (show) shown++;
    }
    return shown;
  }
  function chip(label, value, n) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-sp', value);
    b.textContent = label + ' (' + n + ')';
    var on = filter === value;
    b.style.cssText = 'border:1px solid ' + (on ? '#F59E0B' : '#1E498A') + ';background:' + (on ? '#3b2a06' : '#07182F') + ';color:' + (on ? '#FBBF24' : '#94B8E8') + ';border-radius:999px;padding:5px 11px;font:800 11px system-ui;cursor:pointer';
    b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); filter = value; paint(); };
    return b;
  }
  function paint() {
    var root = gridRoot();
    var bar = document.getElementById('vt-species-bar');
    if (!root) { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); return; }
    var c = counts();
    var shown = applyFilter();
    if (bar && !document.body.contains(bar)) { bar = null; }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'vt-species-bar';
      bar.setAttribute('dir', 'rtl');
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px;padding:8px 10px;border-radius:12px;background:#04122A;border:1px solid #12335E';
      root.parentNode.insertBefore(bar, root);
    }
    if (bar.getAttribute('data-sig') === JSON.stringify(c) + filter) return;
    bar.setAttribute('data-sig', JSON.stringify(c) + filter);
    bar.textContent = '';
    var t = document.createElement('span');
    t.textContent = 'النوع:';
    t.style.cssText = 'color:#94B8E8;font:800 11px system-ui;margin-inline-end:2px';
    bar.appendChild(t);
    bar.appendChild(chip(ALL, ALL, c[ALL] || 0));
    SPECIES.forEach(function (s) { bar.appendChild(chip(s, s, c[s] || 0)); });
    if (filter !== ALL) {
      var shownTag = document.createElement('span');
      shownTag.textContent = 'ظاهر ' + shown;
      shownTag.style.cssText = 'color:#5b7ba6;font:800 10px system-ui;margin-inline-start:4px';
      bar.appendChild(shownTag);
    }
  }

  /* the species chip on each animal card opens a small picker */
  function picker(petId, petName, current, anchor) {
    var old = document.getElementById('vt-species-pick');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var box = document.createElement('div');
    box.id = 'vt-species-pick';
    box.setAttribute('dir', 'rtl');
    box.style.cssText = 'position:fixed;z-index:100050;background:#061838;border:1px solid #1E498A;border-radius:14px;padding:12px;min-width:190px;box-shadow:0 12px 40px rgba(0,0,0,.5)';
    var h = document.createElement('div');
    h.textContent = petName || 'نوع الحيوان';
    h.style.cssText = 'color:#E6F1FF;font:900 12px system-ui;margin-bottom:8px';
    box.appendChild(h);
    SPECIES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = s + (s === current ? ' ✓' : '');
      b.style.cssText = 'display:block;width:100%;text-align:start;margin:3px 0;padding:7px 9px;border-radius:9px;border:1px solid ' + (s === current ? '#F59E0B' : '#1E498A') + ';background:#07182F;color:#E6F1FF;font:800 12px system-ui;cursor:pointer';
      b.onclick = function (e) {
        e.preventDefault(); e.stopPropagation();
        setSpecies(petId, s);
        box.remove();
      };
      box.appendChild(b);
    });
    var x = document.createElement('button');
    x.type = 'button'; x.textContent = 'إلغاء';
    x.style.cssText = 'margin-top:6px;width:100%;padding:6px;border-radius:9px;border:0;background:#0B2545;color:#94B8E8;font:800 11px system-ui;cursor:pointer';
    x.onclick = function (e) { e.preventDefault(); e.stopPropagation(); box.remove(); };
    box.appendChild(x);
    document.body.appendChild(box);
    var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    if (r) {
      var top = Math.min(window.innerHeight - box.offsetHeight - 10, r.bottom + 6);
      var left = Math.min(window.innerWidth - box.offsetWidth - 10, Math.max(8, r.left));
      box.style.top = Math.max(8, top) + 'px';
      box.style.left = left + 'px';
    } else { box.style.top = '80px'; box.style.left = '20px'; }
  }

  function tagCards() {
    var cards = document.querySelectorAll('button.vetora-animal-card');
    if (!cards.length) return;
    var byName = {};
    pets().forEach(function (p) { (byName[p.name] = byName[p.name] || []).push(p); });
    Array.prototype.forEach.call(cards, function (card) {
      var list = byName[cardName(card)] || [];
      var tag = card.querySelector('.vt-sp-tag');
      if (!list.length) { if (tag) tag.remove(); return; }
      var p = list[0];
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'vt-sp-tag';
        tag.style.cssText = 'margin-inline-start:6px;padding:2px 7px;border-radius:999px;background:#0B2545;border:1px solid #1E498A;color:#94B8E8;font:800 10px system-ui;cursor:pointer';
        tag.onclick = function (e) {
          e.preventDefault(); e.stopPropagation();
          var nm = cardName(card);
          var t = byName[nm] && byName[nm][0];
          if (t) picker(t.id, t.name, t.species, tag);
        };
        var host = card.querySelector('div.flex.items-center') || card;
        host.appendChild(tag);
      }
      // one chip per card: hide the old free-text type badge next to the name
      var host2 = card.querySelector('div.flex.items-center');
      if (host2) {
        Array.prototype.forEach.call(host2.children, function (el) {
          if (el === tag || !/^SPAN$/i.test(el.tagName)) return;
          if (el.className && String(el.className).indexOf('font-extrabold') >= 0 && el.className.indexOf('vt-sp-tag') < 0 && String(el.className).indexOf('text-sm') >= 0) return;
          if (el.className && String(el.className).indexOf('vt-sp-tag') >= 0) return;
          if (el.style.display !== 'none') el.style.display = 'none';
        });
      }
      if (tag.getAttribute('data-sp') !== p.species) {
        tag.setAttribute('data-sp', p.species);
        tag.textContent = p.species;
      }
    });
  }

  function tick() {
    try { reconcile(); } catch (e) {}
    try { paint(); } catch (e) {}
    try { tagCards(); } catch (e) {}
  }

  window.__vtSpecies = {
    list: pets,
    counts: counts,
    set: setSpecies,
    filter: function (f) { filter = f; paint(); return applyFilter(); },
    getFilter: function () { return filter; },
    reconcile: reconcile
  };

  setInterval(tick, 2000);
  setTimeout(tick, 2500);
  document.addEventListener('click', function (e) {
    var box = document.getElementById('vt-species-pick');
    if (box && !box.contains(e.target) && !(e.target.closest && e.target.closest('.vt-sp-tag'))) box.remove();
  }, true);
})();
