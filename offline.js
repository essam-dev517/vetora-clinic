/* Vetora offline layer v1
 * Keeps the app working when the clinic internet drops:
 *  - the whole state already lives in localStorage, so reads/writes keep working
 *  - this layer queues the cloud save, and merges before pushing so a device that
 *    was offline never overwrites newer data from another device
 *  - shows a small online/offline badge
 */
(function () {
  'use strict';
  if (window.__vetoraOffline) return;

  var TABLE = '/rest/v1/vetora_state';
  var DEFAULT_URL = 'https://hhklidqfgvkgbnvjojem.supabase.co';
  var DEFAULT_KEY = 'sb_publishable_Pf9_-lxqm2prbA0w11JRiQ_daBQT5iS';
  var META_KEY = 'vetora_offline_sync_v1';
  var DEV_KEY = 'vetora_offline_dev_v1';
  var BRANCH = 'main';
  var ARRAYS = ['clients', 'inventory', 'payables', 'sales', 'expenses', 'grooming', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases'];
  var OBJS = ['shift', 'clinicProfile'];
  var LS = {
    clients: 'vetora_clients_v5',
    inventory: 'vetora_inventory_v5',
    payables: 'vetora_payables_v5',
    sales: 'vetora_sales_v5',
    expenses: 'vetora_expenses_v5',
    grooming: 'vetora_grooming_v5',
    shift: 'vetora_shift_v5',
    auditLogs: 'vetora_audit_log_v5',
    wasteLogs: 'vetora_waste_log_v5',
    staffList: 'vetora_staff_v5',
    instapayPurchases: 'vetora_instapay_purchases_v5',
    clinicProfile: 'vetora_clinic_profile_v5'
  };
  var WS_KEY = 'vetora_workspace_code';
  var AUTH_KEY = 'vetora_auth_session_v1';
  var CLOUD_KEY = 'vetora_cloud_cfg_v5';

  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  var restoring = false; // restore in flight: drop app saves so they cannot undo it

  /* ---------- tiny helpers ---------- */
  function readRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function readJSON(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) { var out = []; for (var i = 0; i < v.length; i++) out.push(stable(v[i])); return '[' + out.join(',') + ']'; }
    var ks = Object.keys(v).sort(), parts = [];
    for (var j = 0; j < ks.length; j++) parts.push(JSON.stringify(ks[j]) + ':' + stable(v[ks[j]]));
    return '{' + parts.join(',') + '}';
  }
  function hash(v) {
    var s = typeof v === 'string' ? v : stable(v);
    var x = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x.toString(16) + '.' + s.length;
  }

  var meta = readJSON(META_KEY, null) || {};
  if (!meta.base || typeof meta.base !== 'object') meta.base = { a: {}, o: {} };
  if (!meta.base.a) meta.base.a = {};
  if (!meta.base.o) meta.base.o = {};
  if (!meta.base.q) meta.base.q = {};
  function saveMeta() {
    if (writeJSON(META_KEY, meta)) return;
    // storage full: drop the spare copy of the payload and keep the merge base
    try { delete meta.cache; } catch (e) {}
    writeJSON(META_KEY, meta);
  }
  function cacheSet(payload) {
    var s = '';
    try { s = JSON.stringify(payload); } catch (e) { return; }
    if (s.length > 500000) return; // too big to keep a second copy
    meta.cache = { payload: payload, updated_at: new Date().toISOString() };
  }

  var devId = readRaw(DEV_KEY);
  if (!devId) { devId = 'off-' + Math.random().toString(36).slice(2, 10); writeJSON(DEV_KEY, devId); }
  var PUSH_OWNER = 'vetora-offline-' + devId;

  function authSession() {
    try { var s = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); return (s && s.access_token) ? s : null; } catch (e) { return null; }
  }
  function saveAuth(d) { try { localStorage.setItem(AUTH_KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
  var refreshing = null;
  function refreshToken() {
    if (refreshing) return refreshing;
    var s = authSession();
    if (!s || !s.refresh_token) return Promise.resolve(null);
    var cfg = cloudCfg();
    refreshing = origFetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (res) {
      if (res.ok) return res.json().then(function (d) {
        var ns = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + ((d.expires_in || 3600) * 1000), email: (d.user && d.user.email) || s.email };
        saveAuth(ns);
        try { window.dispatchEvent(new CustomEvent('vetora-auth-refreshed')); } catch (e) {}
        return ns.access_token;
      });
      if (res.status === 400 || res.status === 401) {
        try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('vetora-auth-expired')); } catch (e) {}
        return null;
      }
      return null;
    }).catch(function () { return null; }).then(function (v) { refreshing = null; return v; });
    return refreshing;
  }
  async function token() {
    var s = authSession();
    if (!s) return null;
    if (s.expires_at && Date.now() < s.expires_at - 120000) return s.access_token;
    var t = await refreshToken();
    if (t) return t;
    s = authSession();
    return (s && s.expires_at && Date.now() < s.expires_at) ? s.access_token : null;
  }

  function cloudCfg() {
    var cfg = readJSON(CLOUD_KEY, {}) || {};
    var url = String(cfg.url || '').trim() || DEFAULT_URL;
    var key = String(cfg.anonKey || '').trim() || DEFAULT_KEY;
    return { url: url.replace(/\/+$/, ''), key: key };
  }
  function workspaceId() {
    var m = readJSON(WS_KEY, '');
    if (typeof m !== 'string') m = '';
    return m.replace(/^vtrw-/, 'vtr-').replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  function localPayload() {
    var p = {};
    for (var i = 0; i < ARRAYS.length; i++) {
      var c = ARRAYS[i], v = readJSON(LS[c], null);
      p[c] = Array.isArray(v) ? v : [];
    }
    for (var j = 0; j < OBJS.length; j++) {
      var o = OBJS[j], ov = readJSON(LS[o], null);
      p[o] = (ov && typeof ov === 'object') ? ov : null;
    }
    return p;
  }

  function emptyPayload(p) {
    if (!p) return true;
    for (var i = 0; i < ARRAYS.length; i++) if (Array.isArray(p[ARRAYS[i]]) && p[ARRAYS[i]].length) return false;
    return true;
  }

  /* ---------- merge ---------- */
  // base = what we last knew the server had. Only rows this device actually changed
  // (vs base) are allowed to overwrite the server copy.
  // numbers that move by adding and subtracting (stock left, customer balance): when both devices
  // changed the same row, keep the local row but apply the other device's change on top
  var NUM = { inventory: 'quantity', clients: 'balanceDue' };
  function merge(remote, local, base) {
    remote = remote || {};
    local = local || {};
    var ba = (base && base.a) || {}, bo = (base && base.o) || {}, bq = (base && base.q) || {};
    var out = {}, stats = { remoteOnly: 0, localKept: 0, adjusted: 0 };

    for (var i = 0; i < ARRAYS.length; i++) {
      var c = ARRAYS[i];
      var r = Array.isArray(remote[c]) ? remote[c] : [];
      var l = Array.isArray(local[c]) ? local[c] : [];
      var b = ba[c] || {};
      var lmap = {}, changed = {}, seen = {};
      for (var li = 0; li < l.length; li++) {
        var it = l[li];
        if (it && it.id != null) {
          lmap[it.id] = it;
          if (b[it.id] !== hash(it)) changed[it.id] = 1;
        }
      }
      var res = [];
      for (var ri = 0; ri < r.length; ri++) {
        var rit = r[ri];
        if (!rit || rit.id == null) { res.push(rit); continue; }
        if (b[rit.id] && !lmap[rit.id]) continue;          // deleted on this device since base
        if (changed[rit.id]) {
          var lrow = lmap[rit.id], nf = NUM[c];
          if (nf && b[rit.id] && b[rit.id] !== hash(rit) && bq[c] && bq[c][rit.id] !== undefined &&
              isFinite(Number(rit[nf])) && isFinite(Number(lrow[nf])) && isFinite(Number(bq[c][rit.id]))) {
            lrow = Object.assign({}, lrow);
            lrow[nf] = Math.max(0, Number((Number(rit[nf]) + Number(lrow[nf]) - Number(bq[c][rit.id])).toFixed(2)));
            stats.adjusted++;
          }
          res.push(lrow); stats.localKept++; seen[rit.id] = 1; continue;
        }
        res.push(rit);
        seen[rit.id] = 1;
      }
      for (var k = 0; k < l.length; k++) {
        var lit = l[k];
        if (!lit || lit.id == null) continue;
        if (seen[lit.id]) continue;
        if (changed[lit.id]) { res.push(lit); seen[lit.id] = 1; stats.localKept++; }
      }
      // rows the server has that this device never saw
      var localIds = {};
      for (var q = 0; q < l.length; q++) if (l[q] && l[q].id != null) localIds[l[q].id] = 1;
      for (var w = 0; w < res.length; w++) {
        var x = res[w];
        if (x && x.id != null && !localIds[x.id] && !(ba[c] && ba[c][x.id])) stats.remoteOnly++;
      }
      out[c] = res;
    }

    for (var oi = 0; oi < OBJS.length; oi++) {
      var o = OBJS[oi], lv = local[o], rv = remote[o], bh = bo['#' + o];
      if (lv == null) { out[o] = rv != null ? rv : lv; continue; }
      var lh = hash(lv);
      if (bh === undefined || lh !== bh) {
        out[o] = lv;
        if (o === 'shift' && lv && rv && Array.isArray(lv.history) && Array.isArray(rv.history)) {
          // keep both closing records
          var ids = {}, hist = [];
          for (var a1 = 0; a1 < lv.history.length; a1++) { var e1 = lv.history[a1]; hist.push(e1); if (e1 && e1.id) ids[e1.id] = 1; }
          for (var a2 = 0; a2 < rv.history.length; a2++) { var e2 = rv.history[a2]; if (e2 && e2.id && !ids[e2.id]) { hist.push(e2); ids[e2.id] = 1; } }
          out[o] = Object.assign({}, lv, { history: hist });
        }
      } else {
        out[o] = rv != null ? rv : lv;
      }
    }
    return { payload: out, stats: stats };
  }

  function baseOf(p) {
    var base = { a: {}, o: {}, q: {} };
    for (var i = 0; i < ARRAYS.length; i++) {
      var c = ARRAYS[i], arr = Array.isArray(p && p[c]) ? p[c] : [], m = {}, qm = {};
      for (var j = 0; j < arr.length; j++) { var it = arr[j]; if (it && it.id != null) { m[it.id] = hash(it); if (NUM[c] && isFinite(Number(it[NUM[c]]))) qm[it.id] = Number(it[NUM[c]]); } }
      base.a[c] = m; base.q[c] = qm;
    }
    for (var k = 0; k < OBJS.length; k++) {
      var o = OBJS[k], v = p ? p[o] : null;
      base.o['#' + o] = v == null ? null : hash(v);
    }
    return base;
  }

  /* ---------- network ---------- */
  function headers(extra, tok) {
    var cfg = cloudCfg();
    var h = { apikey: cfg.key, Authorization: 'Bearer ' + (tok || ''), 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  function tableUrl(query) {
    var cfg = cloudCfg();
    return cfg.url + TABLE + (query || '');
  }
  function wsQuery() {
    var ws = workspaceId();
    return '?select=payload,updated_at&workspace_id=eq.' + encodeURIComponent(ws) + '&branch_id=eq.' + encodeURIComponent(BRANCH) + '&limit=1';
  }
  async function fetchRemote() {
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var res = await origFetch(tableUrl(wsQuery()), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
    if (!res.ok) throw new Error('read ' + res.status);
    var rows = await res.json();
    var row = Array.isArray(rows) ? rows[0] : rows;
    return row || null;
  }
  // the app ignores realtime echoes of its own writes (same updated_by) and, worse, pauses its
  // own saving for a moment when it applies a foreign one, so push under the app's own id
  var appOwner = null;
  async function putRemote(payload, owner) {
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var res = await origFetch(tableUrl('?on_conflict=workspace_id,branch_id'), {
      method: 'POST',
      headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }, tok),
      body: JSON.stringify({
        workspace_id: workspaceId(),
        branch_id: BRANCH,
        payload: payload,
        updated_at: new Date().toISOString(),
        updated_by: owner || appOwner || PUSH_OWNER
      })
    });
    if (!res.ok) {
      var t = '';
      try { t = await res.text(); } catch (e) {}
      throw new Error('write ' + res.status + ' ' + t.slice(0, 160));
    }
    return true;
  }

  /* ---------- state / badge ---------- */
  var state = 'idle'; // idle | live | offline | syncing | pending | error
  var lastSync = meta.lastSync || null;
  var lastError = '';
  var remoteOnlyPending = 0;
  var busy = false;

  function fmtTime(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }

  var badgeEl = null, bannerEl = null;
  function ui() {
    try {
      if (!document.body) return;
      if (!badgeEl) {
        badgeEl = document.createElement('div');
        badgeEl.id = 'vetora-net-badge';
        badgeEl.style.cssText = 'position:fixed;z-index:2147483000;top:8px;left:8px;display:flex;align-items:center;gap:6px;' +
          'padding:5px 10px;border-radius:999px;font:700 11px/1.5 Cairo,system-ui,sans-serif;direction:rtl;' +
          'box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:default;user-select:none;border:1px solid transparent;' +
          'transition:background .2s,color .2s;opacity:.92';
        document.body.appendChild(badgeEl);
      }
      var st = (state === 'pending' && navigator.onLine === false) ? 'offline' : state;
      var conf = {
        live: { t: 'متصل بالسحابة', bg: 'rgba(16,185,129,.16)', bd: 'rgba(16,185,129,.5)', fg: '#6ee7b7', dot: '#10b981' },
        syncing: { t: 'بيزامن...', bg: 'rgba(59,130,246,.16)', bd: 'rgba(59,130,246,.5)', fg: '#93c5fd', dot: '#3b82f6' },
        offline: { t: 'أوفلاين — شغال محلياً', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        pending: { t: 'فيه تغييرات مستنية المزامنة', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        error: { t: 'مشكلة في المزامنة', bg: 'rgba(244,63,94,.16)', bd: 'rgba(244,63,94,.5)', fg: '#fda4af', dot: '#f43f5e' },
        idle: { t: 'محلي', bg: 'rgba(148,163,184,.14)', bd: 'rgba(148,163,184,.45)', fg: '#cbd5e1', dot: '#94a3b8' }
      }[st] || null;
      if (!conf) return;
      badgeEl.style.background = conf.bg;
      badgeEl.style.borderColor = conf.bd;
      badgeEl.style.color = conf.fg;
      badgeEl.innerHTML = '<span style="width:7px;height:7px;border-radius:50%;background:' + conf.dot + ';display:inline-block"></span>' +
        '<span>' + conf.t + '</span>' +
        '<span style="opacity:.65;font-weight:600">· ' + fmtTime(lastSync) + '</span>';
      badgeEl.title = 'آخر مزامنة: ' + fmtTime(lastSync) + (lastError ? '\nآخر خطأ: ' + lastError : '');

      if (remoteOnlyPending > 0 && state !== 'offline') {
        if (!bannerEl) {
          bannerEl = document.createElement('div');
          bannerEl.id = 'vetora-sync-banner';
          bannerEl.style.cssText = 'position:fixed;z-index:2147483000;top:10px;left:50%;transform:translateX(-50%);' +
            'display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:14px;direction:rtl;' +
            'font:700 12px/1.5 Cairo,system-ui,sans-serif;background:rgba(5,150,105,.95);color:#ecfdf5;' +
            'box-shadow:0 8px 24px rgba(0,0,0,.45)';
          var btn = document.createElement('button');
          btn.textContent = 'تحديث الصفحة';
          btn.style.cssText = 'background:#ecfdf5;color:#065f46;border:0;border-radius:9px;padding:4px 10px;font:800 12px Cairo,sans-serif;cursor:pointer';
          btn.onclick = function () { location.reload(); };
          bannerEl.appendChild(document.createElement('span')).textContent = 'في بيانات جديدة من جهاز تاني';
          bannerEl.appendChild(btn);
          document.body.appendChild(bannerEl);
        }
      } else if (bannerEl) {
        bannerEl.remove(); bannerEl = null;
      }
    } catch (e) {}
  }
  function setState(s) { state = s; ui(); }
  function online() { return navigator.onLine !== false; }

  /* ---------- sync ---------- */
  // all cloud reads-merge-writes run one at a time, so two saves in quick succession
  // can never land on the server out of order (that could drop the newer one)
  var chain = Promise.resolve();
  function serial(fn) {
    var p = chain.then(fn, fn);
    chain = p.then(function () {}, function () {});
    return p;
  }
  var syncQueued = false;
  function syncNow(reason) {
    if (syncQueued) return Promise.resolve();
    syncQueued = true;
    return serial(function () { syncQueued = false; return syncNowInner(reason); });
  }
  async function syncNowInner(reason) {
    if (busy) return;
    if (restoring) return;
    if (!origFetch) return;
    if (!online()) { meta.dirty = true; saveMeta(); setState('pending'); return; }
    busy = true;
    setState('syncing');
    try {
      var local = localPayload();
      var row = await fetchRemote();
      var m = merge(row ? row.payload : null, local, meta.base);
      var merged = m.payload;
      var mergedH = hash(merged);
      var remoteH = row && row.payload ? hash(row.payload) : null;
      cacheSet(merged);
      if (mergedH !== remoteH) {
        await putRemote(merged, hash(merged) !== hash(local) ? PUSH_OWNER : null);
        lastSync = new Date().toISOString();
        meta.lastSync = lastSync;
        meta.base = baseOf(merged);
        meta.dirty = false;
        remoteOnlyPending = m.stats.remoteOnly || 0;
        saveMeta();
        setState('live');
      } else {
        meta.base = baseOf(merged);
        meta.dirty = false;
        meta.lastSync = lastSync = meta.lastSync || new Date().toISOString();
        remoteOnlyPending = 0;
        saveMeta();
        setState('live');
      }
      lastError = '';
    } catch (e) {
      lastError = String(e && e.message ? e.message : e);
      meta.dirty = true;
      saveMeta();
      setState(online() ? 'error' : 'pending');
    } finally {
      busy = false;
      ui();
    }
  }

  function fakeOk() {
    return new Response(JSON.stringify({}), { status: 201, headers: { 'Content-Type': 'application/json' } });
  }

  /* ---------- fetch interception ---------- */
  function isStateUrl(url) { return typeof url === 'string' && url.indexOf(TABLE) !== -1; }

  if (origFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (!isStateUrl(url)) return origFetch(input, init);
      if (method === 'GET') return handleRead(input, init);
      if (method === 'POST' || method === 'PATCH' || method === 'PUT') return serial(function () { return handleWrite(input, init); });
      return origFetch(input, init);
    };
  }

  async function handleRead(input, init) {
    // Online: read the server row, but never let it overwrite work done on this
    // device while it was offline - merge first, then hand the app the merged row.
    try {
      var local = localPayload();
      var row = await fetchRemote();
      var base = meta.base;
      var localH = hash(local);
      var merged, stats;
      if (emptyPayload(local)) {
        merged = row ? row.payload : null;
        stats = { remoteOnly: 0 };
      } else {
        var m = merge(row ? row.payload : null, local, base);
        merged = m.payload; stats = m.stats;
      }
      var outRow = { payload: merged || {}, updated_at: (row && row.updated_at) || new Date().toISOString() };
      var changed = hash(merged) !== (row && row.payload ? hash(row.payload) : hash({}));
      if (merged) {
        cacheSet(merged);
        if (!changed) meta.base = baseOf(merged);
        saveMeta();
      }
      if (changed) {
        // server is missing something this device has: push it (in the background)
        meta.dirty = true; saveMeta();
        setTimeout(function () { syncNow('read-merge'); }, 1200);
      }
      lastSync = lastSync || (row && row.updated_at) || null;
      setState(changed ? 'syncing' : 'live');
      return new Response(JSON.stringify(outRow), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (e) {
      lastError = String(e && e.message ? e.message : e);
      // Offline: hand the app the state we already have locally so it opens normally.
      var local2 = localPayload();
      var cached = meta.cache && meta.cache.payload;
      var body = !emptyPayload(local2) ? local2 : (cached || null);
      setState(online() ? 'error' : 'offline');
      meta.dirty = true; saveMeta();
      if (!body) return origFetch(input, init);
      return new Response(JSON.stringify({ payload: body, updated_at: (meta.cache && meta.cache.updated_at) || new Date().toISOString() }),
        { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  }

  async function handleWrite(input, init) {
    if (restoring) return fakeOk();
    var payload = null;
    try { var body = init && init.body; if (typeof body === 'string') { var pj = JSON.parse(body); payload = pj.payload; if (pj.updated_by) appOwner = pj.updated_by; } } catch (e) {}
    if (!payload) return origFetch(input, init);
    if (!online()) { meta.dirty = true; saveMeta(); setState('pending'); return fakeOk(); }
    try {
      var row = await fetchRemote();
      var m = merge(row ? row.payload : null, payload, meta.base);
      var merged = m.payload;
      var remoteH = row && row.payload ? hash(row.payload) : null;
      if (hash(merged) !== remoteH) await putRemote(merged, hash(merged) !== hash(payload) ? PUSH_OWNER : null);
      meta.base = baseOf(merged);
      cacheSet(merged);
      meta.dirty = false;
      lastSync = new Date().toISOString();
      meta.lastSync = lastSync;
      remoteOnlyPending = m.stats.remoteOnly || 0;
      lastError = '';
      saveMeta();
      setState('live');
      return fakeOk();
    } catch (e) {
      lastError = String(e && e.message ? e.message : e);
      meta.dirty = true; saveMeta();
      setState(online() ? 'error' : 'pending');
      return fakeOk();
    }
  }

  /* ---------- full replace (backup restore) ---------- */
  // Restoring a backup must end up as EXACTLY the file, not a merge with what the
  // cloud already has. The merge itself is untouched: we only hand it a base that
  // equals the cloud row as it is right now, so every cloud row missing from the
  // backup reads as "deleted here", and then push the file as it is.
  function replaceAll(payload) {
    return serial(async function () {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('ملف النسخة الاحتياطية مش صالح');
      }
      if (!online()) {
        throw new Error('مفيش نت — الاستعادة بتحتاج نت عشان تتمسح البيانات القديمة من السحابة');
      }
      restoring = true;
      setTimeout(function () { restoring = false; }, 20000);
      var next = {};
      for (var i = 0; i < ARRAYS.length; i++) {
        next[ARRAYS[i]] = Array.isArray(payload[ARRAYS[i]]) ? payload[ARRAYS[i]] : [];
      }
      for (var j = 0; j < OBJS.length; j++) {
        var ov = payload[OBJS[j]];
        next[OBJS[j]] = (ov && typeof ov === 'object' && !Array.isArray(ov)) ? ov : null;
      }
      var row = await fetchRemote();
      meta.base = baseOf(row && row.payload ? row.payload : {});
      delete meta.cache;
      meta.dirty = true;
      saveMeta();
      // write locally first: if the push fails the device still shows the restored data
      for (var k = 0; k < ARRAYS.length; k++) writeJSON(LS[ARRAYS[k]], next[ARRAYS[k]]);
      for (var m = 0; m < OBJS.length; m++) writeJSON(LS[OBJS[m]], next[OBJS[m]]);
      try {
        await putRemote(next, PUSH_OWNER);
      } catch (e) {
        restoring = false;
        lastError = 'الاستعادة محلياً بس: ' + String(e && e.message ? e.message : e);
        meta.dirty = true;
        saveMeta();
        setState(online() ? 'error' : 'pending');
        throw new Error('اترجعت على الجهاز ده بس ومش وصلت للسحابة — جرّب تاني لما النت يرجع');
      }
      meta.base = baseOf(next);
      cacheSet(next);
      meta.dirty = false;
      lastSync = new Date().toISOString();
      meta.lastSync = lastSync;
      remoteOnlyPending = 0;
      lastError = '';
      saveMeta();
      setState('live');
      return next;
    });
  }

  /* ---------- triggers ---------- */
  window.addEventListener('online', function () { syncNow('online'); });
  window.addEventListener('offline', function () { setState('offline'); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncNow('visible');
  });
  setInterval(function () { if (meta.dirty || state === 'offline' || state === 'error' || state === 'pending') syncNow('tick'); }, 15000);

  function boot() {
    setState(online() ? 'idle' : 'offline');
    ui();
    setTimeout(function () { if (meta.dirty) syncNow('boot'); }, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__vetoraOffline = {
    version: 5,
    replaceAll: replaceAll,
    token: token,
    syncNow: syncNow,
    merge: merge,
    baseOf: baseOf,
    hash: hash,
    localPayload: localPayload,
    meta: function () { return meta; },
    state: function () { return state; },
    setDirty: function () { meta.dirty = true; saveMeta(); }
  };
})();
