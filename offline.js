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
  var ARRAYS = ['clients', 'inventory', 'payables', 'sales', 'expenses', 'grooming', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases', 'movements', 'backups'];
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
    clinicProfile: 'vetora_clinic_profile_v5',
    movements: 'vetora_movements_v1',
    backups: 'vetora_backups_v1'
  };
  var WS_KEY = 'vetora_workspace_code';
  var AUTH_KEY = 'vetora_auth_session_v1';
  var CLOUD_KEY = 'vetora_cloud_cfg_v5';
  var DEVICES_KEY = 'vetora_devices_v1';
  var SIGNOUT_KEY = 'vetora_signout_v1';
  var SIGNOUT_ACK = 'vetora_signout_ack_v1';
  var DEV_ADDED = 'vetora_device_added_v1';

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
  // the id is stored JSON-quoted; read it back clean so every load of the app agrees on it
  devId = String(devId).replace(/^"|"$/g, '');
  var PUSH_OWNER = 'vetora-offline-' + devId;

  /* ---------- the devices that have opened this workspace ----------
     A shop needs to see which phones are inside its data and to be able to throw one out
     without touching the phone in the owner's hand. The list lives in the synced row, but it
     is sync plumbing rather than shop data: the app reads it through this layer, and it is
     added to every push here, so nothing the app saves can drop it. */
  function deviceLabel() {
    var ua = '';
    try { ua = String(navigator.userAgent || ''); } catch (e) {}
    if (/iPad/i.test(ua)) return 'آيباد';
    if (/iPhone|iPod/i.test(ua)) return 'آيفون';
    if (/Android/i.test(ua) && /Mobile/i.test(ua)) return 'موبايل أندرويد';
    if (/Android/i.test(ua)) return 'تابلت أندرويد';
    if (/Macintosh/i.test(ua)) return 'ماك';
    if (/Windows/i.test(ua)) return 'كمبيوتر ويندوز';
    if (/Linux/i.test(ua)) return 'كمبيوتر لينكس';
    return 'جهاز';
  }
  function deviceEmail() {
    try {
      var s = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      return (s && s.email) || '';
    } catch (e) { return ''; }
  }
  function devicesGet() {
    var v = readJSON(DEVICES_KEY, []);
    return Array.isArray(v) ? v : [];
  }
  /* the same device seen twice: the newer sighting wins. a device that has been quiet for
     two months drops off, and the list never grows past twelve entries. */
  function devicesUnion() {
    var map = {}, lists = arguments, a, i;
    for (a = 0; a < lists.length; a++) {
      var arr = Array.isArray(lists[a]) ? lists[a] : [];
      for (i = 0; i < arr.length; i++) {
        var d = arr[i];
        if (!d || !d.id) continue;
        var cur = map[d.id];
        if (!cur || String(d.lastSeen || '') > String(cur.lastSeen || '')) map[d.id] = d;
      }
    }
    var out = [], cutoff = Date.now() - 60 * 86400000;
    for (var k in map) {
      var x = map[k], t = Date.parse(String(x.lastSeen || ''));
      if (isFinite(t) && t < cutoff && String(k) !== String(devId)) continue;
      out.push(x);
    }
    out.sort(function (p1, q1) { return String(q1.lastSeen || '').localeCompare(String(p1.lastSeen || '')); });
    if (out.length > 12) {
      var keep = out.slice(0, 12), me = null;
      for (var m = 0; m < out.length; m++) if (String(out[m].id) === String(devId)) me = out[m];
      if (me && keep.indexOf(me) < 0) keep[11] = me;
      out = keep;
    }
    return out;
  }
  function devicesSet(list) {
    var before = JSON.stringify(devicesGet()), after = JSON.stringify(list);
    if (before === after) return false;
    writeJSON(DEVICES_KEY, list);
    try { window.dispatchEvent(new CustomEvent('vetora-devices-updated')); } catch (e) {}
    return true;
  }
  function registerDevice() {
    var now = new Date().toISOString();
    var list = devicesGet(), mine = null, i;
    for (i = 0; i < list.length; i++) if (list[i] && String(list[i].id) === String(devId)) mine = list[i];
    var added = (mine && mine.addedAt) || readRaw(DEV_ADDED) || now;
    try { if (!readRaw(DEV_ADDED)) localStorage.setItem(DEV_ADDED, added); } catch (e) {}
    devicesSet(devicesUnion(list, [{
      id: devId, label: deviceLabel(), email: deviceEmail(), lastSeen: now, addedAt: added
    }]));
  }
  function signoutGet() {
    var v = readJSON(SIGNOUT_KEY, null);
    return (v && v.at) ? v : null;
  }
  /* an older sign-out record can never replace a newer one, whichever device it came from */
  function signoutSet(v) {
    if (!v || !v.at) return false;
    var cur = signoutGet();
    if (cur && String(cur.at) >= String(v.at)) return false;
    writeJSON(SIGNOUT_KEY, v);
    return true;
  }
  /* a sign-out record closes every device except the one that asked for it, and never a
     device that was first opened after the record was written (so a fresh phone is not
     pushed out by something that happened before it existed). */
  function checkSignOut(so) {
    try {
      if (!so || !so.at) return;
      var at = String(so.at);
      if (so.except && String(so.except) === String(devId)) return;
      var ack = readRaw(SIGNOUT_ACK) || '';
      if (ack && ack >= at) return;
      var added = readRaw(DEV_ADDED) || '';
      if (added && added >= at) return;
      try { localStorage.setItem(SIGNOUT_ACK, at); } catch (e) {}
      try {
        localStorage.setItem('vetora_signed_out_notice_v1', JSON.stringify({ at: at, by: String(so.byLabel || '') }));
      } catch (e) {}
      try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('vetora-auth-expired')); } catch (e) {}
    } catch (e) {}
  }
  /* what the cloud row says about devices and sign-outs, taken in and stripped off before the
     app's data is merged, so the app's payload stays exactly the shop's data */
  function absorbMeta(p) {
    var rd = [], rs = null;
    try {
      if (p && typeof p === 'object') {
        rd = Array.isArray(p.devices) ? p.devices : [];
        rs = (p.signout && p.signout.at) ? p.signout : null;
      }
      devicesSet(devicesUnion(devicesGet(), rd));
      if (rs) { signoutSet(rs); checkSignOut(rs); }
    } catch (e) {}
    return { devices: rd, signout: rs };
  }
  function metaState() { return { devices: devicesGet(), signout: signoutGet() }; }
  function withMeta(payload) {
    var p = {};
    try { p = Object.assign({}, payload || {}); } catch (e) { p = payload || {}; }
    var m = metaState();
    p.devices = m.devices;
    p.signout = m.signout;
    return p;
  }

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

  /* when both devices changed the same row, the newer edit wins; a row with no timestamp counts as oldest */
  function rowTs(it) {
    if (!it) return 0;
    var keys = ['updatedAt', 'editedAt', 'updated_at'];
    for (var i = 0; i < keys.length; i++) {
      var raw = it[keys[i]];
      if (raw) { var t = Date.parse(String(raw)); if (isFinite(t)) return t; }
    }
    var m = /-(\d{13})(?:-|$)/.exec(String(it.id || ''));
    if (m) return Number(m[1]);
    if (it.date) { var d = Date.parse(String(it.date) + 'T' + String(it.time || '00:00')); if (isFinite(d)) return d; }
    return 0;
  }

  /* a different workspace code means the local copy belongs to another workspace: never push it into this one */
  function guardWorkspace() {
    var ws = workspaceId();
    if (!meta.ws) { meta.ws = ws; saveMeta(); return false; }
    if (meta.ws !== ws) {
      meta.ws = ws;
      meta.base = { a: {}, o: {}, q: {} };
      delete meta.cache;
      meta.foreign = true;
      meta.dirty = true;
      saveMeta();
      return true;
    }
    return false;
  }

  /* a device that starts empty adopts the cloud copy instead of pushing its emptiness */
  function adoptRemote(p) {
    try {
      if (!p) return;
      cacheSet(p);
      meta.base = baseOf(p);
      meta.dirty = false;
      saveMeta();
      for (var ci = 0; ci < ARRAYS.length; ci++) writeJSON(LS[ARRAYS[ci]], Array.isArray(p[ARRAYS[ci]]) ? p[ARRAYS[ci]] : []);
      for (var oj = 0; oj < OBJS.length; oj++) writeJSON(LS[OBJS[oj]], p[OBJS[oj]] == null ? null : p[OBJS[oj]]);
      // the app already mounted with its own state and does not watch storage, so a device that
      // just adopted the cloud copy would keep showing an empty clinic until someone reloaded.
      // reload once, guarded so it cannot loop.
      try {
        var key = 'vetora_adopt_reload_at';
        var last = Number(sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 20000 && document.body && document.body.innerText.length > 40) {
          sessionStorage.setItem(key, String(Date.now()));
          setTimeout(function () { location.reload(); }, 400);
        }
      } catch (e) {}
    } catch (e) {}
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
        // a device whose copy of this list is empty cannot be trusted to report deletions:
        // an app that mounted before the first pull, or a device whose storage was cleared,
        // would otherwise drop every row the cloud holds. Only a device that still has rows
        // of this list may delete rows from it.
        if (b[rit.id] && !lmap[rit.id] && l.length > 0) continue;          // deleted on this device since base
        if (changed[rit.id]) {
          var lrow = lmap[rit.id], nf = NUM[c];
          var useRemote = rowTs(rit) > rowTs(lrow);
          var pick = Object.assign({}, useRemote ? rit : lrow);
          if (nf && b[rit.id] && b[rit.id] !== hash(rit) && bq[c] && bq[c][rit.id] !== undefined &&
              isFinite(Number(rit[nf])) && isFinite(Number(lrow[nf])) && isFinite(Number(bq[c][rit.id]))) {
            pick[nf] = Math.max(0, Number((Number(rit[nf]) + Number(lrow[nf]) - Number(bq[c][rit.id])).toFixed(2)));
            stats.adjusted++;
          }
          res.push(pick); stats.localKept++; seen[rit.id] = 1; continue;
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
      // last line of defence: an empty result never replaces a populated cloud list
      if (!res.length && r.length) { res = r.slice(); stats.keptRemote = (stats.keptRemote || 0) + 1; }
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

    /* only one shift can be open: the newer opening wins and the clash goes to the audit log */
    try {
      var sv = out.shift, rsh = remote.shift;
      if (sv && rsh && sv.isOpen && rsh.isOpen && Number(sv.openedAtMs || 0) !== Number(rsh.openedAtMs || 0)) {
        var newer = Number(sv.openedAtMs || 0) > Number(rsh.openedAtMs || 0) ? sv : rsh;
        var older = newer === sv ? rsh : sv;
        out.shift = newer;
        stats.shiftClash = 1;
        var al = Array.isArray(out.auditLogs) ? out.auditLogs.slice() : [];
        var nd = new Date();
        al.unshift({
          id: 'aud-shift-clash-' + Date.now(),
          date: nd.getFullYear() + '-' + ('0' + (nd.getMonth() + 1)).slice(-2) + '-' + ('0' + nd.getDate()).slice(-2),
          time: nd.toLocaleTimeString('ar-EG'),
          actionType: 'تعارض وردية',
          target: 'الوردية',
          details: 'اتفتحت ورديتين في نفس الوقت من جهازين — اتعتمدت اللي فتحت أحدث (' + String(newer.staffName || '') + ') واتسابت التانية في سجل التقفيل',
          severity: 'warning'
        });
        out.auditLogs = al;
      }
    } catch (e) {}
    return { payload: out, stats: stats };
  }

  /* the merge base may only list rows this device actually had: a row another device added
   * is not in the local payload, so recording it in the base would make a later save - built
   * from an older in-memory state - look like "deleted here" and drop it from the cloud */
  function baseOfLocal(merged, local) {
    var b = baseOf(merged);
    for (var i = 0; i < ARRAYS.length; i++) {
      var c = ARRAYS[i], keep = {}, l = Array.isArray(local && local[c]) ? local[c] : [];
      for (var j = 0; j < l.length; j++) { var it = l[j]; if (it && it.id != null) keep[it.id] = 1; }
      var a = b.a[c] || {}, q = b.q[c] || {}, na = {}, nq = {};
      for (var id in a) { if (keep[id]) { na[id] = a[id]; if (q[id] !== undefined) nq[id] = q[id]; } }
      b.a[c] = na; b.q[c] = nq;
    }
    return b;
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
    var cols = meta.hasVer === false ? 'payload,updated_at' : 'payload,updated_at,version';
    return '?select=' + cols + '&workspace_id=eq.' + encodeURIComponent(ws) + '&branch_id=eq.' + encodeURIComponent(BRANCH) + '&limit=1';
  }
  async function fetchRemote() {
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var res = await origFetch(tableUrl(wsQuery()), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
    if (!res.ok) {
      // the version column is missing until the SQL migration is run: fall back and remember it
      if (res.status === 400 && meta.hasVer !== false) { meta.hasVer = false; saveMeta(); return fetchRemote(); }
      throw new Error('read ' + res.status);
    }
    var rows = await res.json();
    var row = Array.isArray(rows) ? rows[0] : rows;
    if (row && typeof row.version !== 'undefined' && meta.hasVer !== true) { meta.hasVer = true; saveMeta(); }
    if (row && row.payload) {
      row.__meta = absorbMeta(row.payload);
      var __stripped = {};
      for (var __k in row.payload) if (__k !== 'devices' && __k !== 'signout') __stripped[__k] = row.payload[__k];
      row.payload = __stripped;
    }
    return row || null;
  }
  // the app ignores realtime echoes of its own writes (same updated_by) and, worse, pauses its
  // own saving for a moment when it applies a foreign one, so push under the app's own id
  var appOwner = null;
  async function putRemote(payload, owner, expectVer) {
    payload = withMeta(payload);
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var stamp = new Date().toISOString();
    var who = owner || appOwner || PUSH_OWNER;
    if (meta.hasVer && expectVer !== null && expectVer !== undefined) {
      // write only if the row is still the version this device read; no match means another device won
      var q = '?workspace_id=eq.' + encodeURIComponent(workspaceId()) + '&branch_id=eq.' + encodeURIComponent(BRANCH) + '&version=eq.' + encodeURIComponent(String(expectVer));
      var res = await origFetch(tableUrl(q), {
        method: 'PATCH',
        headers: headers({ Prefer: 'return=representation' }, tok),
        body: JSON.stringify({ payload: payload, updated_at: stamp, updated_by: who, version: Number(expectVer) + 1 })
      });
      if (!res.ok) {
        var t = '';
        try { t = await res.text(); } catch (e) {}
        throw new Error('write ' + res.status + ' ' + t.slice(0, 160));
      }
      var rows = await res.json();
      if (!Array.isArray(rows) || !rows.length) { var err = new Error('conflict'); err.conflict = true; throw err; }
      return rows;
    }
    if (meta.hasVer) {
      // first write for this workspace: create the row at version 0
      var r1 = await origFetch(tableUrl('?on_conflict=workspace_id,branch_id'), {
        method: 'POST',
        headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }, tok),
        body: JSON.stringify({ workspace_id: workspaceId(), branch_id: BRANCH, version: 0, payload: payload, updated_at: stamp, updated_by: who })
      });
      if (!r1.ok) {
        var t1 = '';
        try { t1 = await r1.text(); } catch (e) {}
        throw new Error('write ' + r1.status + ' ' + t1.slice(0, 160));
      }
      return true;
    }
    var res2 = await origFetch(tableUrl('?on_conflict=workspace_id,branch_id'), {
      method: 'POST',
      headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }, tok),
      body: JSON.stringify({ workspace_id: workspaceId(), branch_id: BRANCH, payload: payload, updated_at: stamp, updated_by: who })
    });
    if (!res2.ok) {
      var t2 = '';
      try { t2 = await res2.text(); } catch (e) {}
      throw new Error('write ' + res2.status + ' ' + t2.slice(0, 160));
    }
    return true;
  }

  /* a wipe stamps a new id on the cloud row: any device still holding the pre-wipe copy
     must adopt the wiped state instead of pushing its own rows back */
  function wipeIdOf(p) {
    try {
      var sh = p && p.shift;
      return (sh && typeof sh === 'object' && sh.wipeId) ? String(sh.wipeId) : '';
    } catch (e) { return ''; }
  }
  function adoptWipe(row) {
    var p = (row && row.payload) || {};
    for (var i = 0; i < ARRAYS.length; i++) writeJSON(LS[ARRAYS[i]], Array.isArray(p[ARRAYS[i]]) ? p[ARRAYS[i]] : []);
    for (var j = 0; j < OBJS.length; j++) {
      var v = p[OBJS[j]];
      writeJSON(LS[OBJS[j]], (v && typeof v === 'object' && !Array.isArray(v)) ? v : null);
    }
    meta.base = baseOf(p);
    meta.wipeId = wipeIdOf(p);
    meta.dirty = false;
    saveMeta();
    cacheSet(p);
    setState('live');
    try {
      var key = 'vetora_wipe_seen_' + meta.wipeId;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        setTimeout(function () { try { location.reload(); } catch (e) {} }, 600);
      }
    } catch (e) {}
  }

  /* read, merge, write only against the version we just read; on a clash re-read and merge again */
  async function pushWithRetry(source) {
    var lastErr = null;
    for (var attempt = 0; attempt < 4; attempt++) {
      var row = await fetchRemote();
      var __wid = wipeIdOf(row && row.payload);
      if (__wid && __wid !== meta.wipeId) {
        adoptWipe(row);
        return { payload: row.payload, stats: { adoptedWipe: 1 } };
      }
      // a device that holds nothing must never push over a populated cloud row: adopt the cloud copy
      if (emptyPayload(source) && row && !emptyPayload(row.payload)) {
        adoptRemote(row.payload);
        return { payload: row.payload, stats: { adoptedRemote: 1 } };
      }
      var m = merge(row ? row.payload : null, source, meta.base);
      var merged = m.payload;
      var remoteH = row && row.payload ? hash(row.payload) : null;
      var __rm = (row && row.__meta) || { devices: [], signout: null };
      var __lm = metaState();
      var __metaDiff = hash({ d: __lm.devices, s: __lm.signout }) !== hash({ d: __rm.devices || [], s: __rm.signout || null });
      if (hash(merged) !== remoteH || __metaDiff) {
        var owner = hash(merged) !== hash(source) ? PUSH_OWNER : null;
        try {
          await putRemote(merged, owner, row ? row.version : null);
        } catch (e) {
          if (e && e.conflict) { lastErr = e; continue; }
          throw e;
        }
      }
      // the base has to describe what this device actually sent, not the merged result:
      // a row another device added is not in this device's local state, and recording it in
      // the base would make the next merge read it as "deleted here". It also must not be a
      // fresh read of localStorage: anything the app saved while the write was in flight
      // would then count as already synced and never get pushed.
      meta.base = baseOf(source);
      cacheSet(merged);
      saveMeta();
      return m;
    }
    var err2 = new Error('تعارض في المزامنة — جرّب تاني');
    err2.conflict = true;
    throw lastErr || err2;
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
        live: { t: 'كله متزامن', bg: 'rgba(16,185,129,.16)', bd: 'rgba(16,185,129,.5)', fg: '#6ee7b7', dot: '#10b981' },
        syncing: { t: 'بيزامن — استنى لحظة', bg: 'rgba(59,130,246,.16)', bd: 'rgba(59,130,246,.5)', fg: '#93c5fd', dot: '#3b82f6' },
        offline: { t: 'أوفلاين — فيه حاجة لسه ما اترفعتش', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        pending: { t: 'فيه حاجة لسه ما اترفعتش', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        error: { t: 'فيه حاجة لسه ما اترفعتش — المزامنة فيها مشكلة', bg: 'rgba(244,63,94,.16)', bd: 'rgba(244,63,94,.5)', fg: '#fda4af', dot: '#f43f5e' },
        idle: { t: 'لسه بيبدأ', bg: 'rgba(148,163,184,.14)', bd: 'rgba(148,163,184,.45)', fg: '#cbd5e1', dot: '#94a3b8' }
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
      if (guardWorkspace()) { meta.dirty = false; saveMeta(); setState('live'); return; }
      var local = localPayload();
      var m = await pushWithRetry(local);
      lastSync = new Date().toISOString();
      meta.lastSync = lastSync;
      meta.dirty = false;
      // our own write moves the stamp too: take the new one straight away, so the watcher
      // never mistakes our own save for another device's
      try {
        var __rr = await fetchRemote();
        if (__rr) meta.stamp = String(__rr.updated_at || '') + '|' + String(__rr.version === undefined || __rr.version === null ? '' : __rr.version);
      } catch (e) {}
      remoteOnlyPending = m.stats.remoteOnly || 0;
      saveMeta();
      setState('live');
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
      // reads go through the same queue as writes: a read that resolved while a sale was
      // being saved used to hand the app a state without that sale, and the next save then
      // pushed that gap to the cloud
      if (method === 'GET') return serial(function () { return handleRead(input, init); });
      if (method === 'POST' || method === 'PATCH' || method === 'PUT') return serial(function () { return handleWrite(input, init); });
      return origFetch(input, init);
    };
  }

  async function handleRead(input, init) {
    // Online: read the server row, but never let it overwrite work done on this
    // device while it was offline - merge first, then hand the app the merged row.
    try {
      if (guardWorkspace()) {
        var r0 = await fetchRemote();
        var p0 = (r0 && r0.payload) || {};
        // new workspace: this device holds nothing for it yet, so the base starts empty
        meta.base = { a: {}, o: {}, q: {} };
        meta.foreign = false;
        saveMeta();
        setState('live');
        return new Response(JSON.stringify({ payload: p0, updated_at: (r0 && r0.updated_at) || new Date().toISOString() }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      var row = await fetchRemote();
      // remember the stamp we just read: the watcher compares against it, so a change
      // that lands between load and its first tick is still caught
      try { meta.stamp = String((row && row.updated_at) || '') + '|' + String(row && row.version === undefined ? '' : row.version); saveMeta(); } catch (e) {}
      var __wid2 = wipeIdOf(row && row.payload);
      if (__wid2 && __wid2 !== meta.wipeId) {
        adoptWipe(row);
        return new Response(JSON.stringify({ payload: (row && row.payload) || {}, updated_at: (row && row.updated_at) || new Date().toISOString() }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      // read the local state after the network round trip, not before: anything saved
      // while the read was in flight has to be part of the merge
      var local = localPayload();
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
      var __rm2 = (row && row.__meta) || { devices: [], signout: null };
      var __lm2 = metaState();
      var __metaDiff2 = hash({ d: __lm2.devices, s: __lm2.signout }) !== hash({ d: __rm2.devices || [], s: __rm2.signout || null });
      var changed = hash(merged) !== (row && row.payload ? hash(row.payload) : hash({})) || __metaDiff2;
      if (merged) {
        cacheSet(merged);
        // the app is handed the merged row and adopts it as its state, so the base has to
        // become the merged state: leaving the old base here makes the app's next save look
        // like a fresh change and counts the other device's sale a second time.
        meta.base = baseOfLocal(merged, local);
        // and local storage has to hold that same state: a row another device added sits in
        // the base now, so if it were missing from local storage the next merge would read
        // it as "deleted on this device" and drop it from the cloud
        if (!emptyPayload(merged)) {
          for (var ci = 0; ci < ARRAYS.length; ci++) {
            writeJSON(LS[ARRAYS[ci]], Array.isArray(merged[ARRAYS[ci]]) ? merged[ARRAYS[ci]] : []);
          }
          for (var oj = 0; oj < OBJS.length; oj++) {
            writeJSON(LS[OBJS[oj]], merged[OBJS[oj]] == null ? null : merged[OBJS[oj]]);
          }
        }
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
    if (guardWorkspace() || meta.foreign) { meta.dirty = true; saveMeta(); return fakeOk(); }
    var baseHasRows = false;
    try { for (var bk in (meta.base && meta.base.a) || {}) { if (Object.keys(meta.base.a[bk] || {}).length) { baseHasRows = true; break; } } } catch (e) {}
    if (emptyPayload(payload) && baseHasRows) {
      // the app saved before it finished loading — never let that empty payload wipe the cloud
      meta.dirty = true; saveMeta(); setState(online() ? 'pending' : 'offline');
      return fakeOk();
    }
    try {
      var m = await pushWithRetry(payload);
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
      /* a restore must not throw away the backups this device already holds: the copy taken
       * just before a restore is the only way back from the wrong file, so the list is a
       * union (this device's newest first, then the file's, then the cloud's), capped at 8 */
      try {
        var bk = [], seenB = {};
        var takeB = function (src) {
          if (!Array.isArray(src)) return;
          for (var bi = 0; bi < src.length; bi++) {
            var bb = src[bi];
            if (bb && bb.id && !seenB[bb.id]) { seenB[bb.id] = 1; bk.push(bb) }
          }
        };
        var curB = [];
        try { curB = JSON.parse(localStorage.getItem(LS['backups']) || '[]') || [] } catch (e) { curB = [] }
        takeB(curB);
        takeB(next.backups);
        takeB(row && row.payload ? row.payload.backups : null);
        while (bk.length > 8) bk.pop();
        next.backups = bk;
      } catch (e) {}
      meta.base = baseOf(row && row.payload ? row.payload : {});
      delete meta.cache;
      meta.dirty = true;
      saveMeta();
      // the on-device audit archive is not part of the synced payload (it would add
      // hundreds of KB to every push), so it rides in the backup file and comes back here
      try {
        if (Array.isArray(payload.auditArchive)) {
          localStorage.setItem('vetora_audit_archive_v1', JSON.stringify(payload.auditArchive));
        }
      } catch (e) {}
      // write locally first: if the push fails the device still shows the restored data
      for (var k = 0; k < ARRAYS.length; k++) writeJSON(LS[ARRAYS[k]], next[ARRAYS[k]]);
      for (var m = 0; m < OBJS.length; m++) writeJSON(LS[OBJS[m]], next[OBJS[m]]);
      try {
        await putRemote(next, PUSH_OWNER, row ? row.version : null);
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

  /* a device that is sitting idle never reads the cloud, so a sign-out would only reach it at
     its next save. This asks for the two small fields only (not the shop data) every 30s. */
  async function pollMeta() {
    if (busy || restoring || !online() || !origFetch) return;
    try {
      var tok = await token();
      if (!tok) return;
      var q = '?select=payload-%3Edevices,payload-%3Esignout&workspace_id=eq.' + encodeURIComponent(workspaceId()) +
        '&branch_id=eq.' + encodeURIComponent(BRANCH) + '&limit=1';
      var res = await origFetch(tableUrl(q), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
      if (!res.ok) return;
      var rows = await res.json();
      var r = Array.isArray(rows) ? rows[0] : rows;
      if (!r) return;
      absorbMeta({ devices: r.devices, signout: r.signout });
    } catch (e) {}
  }
  setInterval(function () { pollMeta(); }, 30000);
  setInterval(function () { registerDevice(); }, 300000);

  /* ---------- triggers ---------- */
  window.addEventListener('online', function () { syncNow('online'); });
  window.addEventListener('offline', function () { setState('offline'); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncNow('visible');
  });
  setInterval(function () { if (meta.dirty || state === 'offline' || state === 'error' || state === 'pending') syncNow('tick'); }, 15000);

  /* ---------- someone else wrote? ---------- */
  /* a clean, open device never used to read the row again, so a phone left on the
   * dashboard kept yesterday's numbers until it was reloaded. This looks at the row's
   * stamp every 20s and, when it moved under us, tells the page. It never writes. */
  var watchBusy = false;
  async function watchRemote() {
    // one at a time: a slow network must never stack these up
    if (watchBusy) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    watchBusy = true;
    try {
      if (!online() || busy || restoring) return;
      var row = await fetchRemote();
      if (!row) return;
      var stamp = String(row.updated_at || '') + '|' + String(row.version === undefined || row.version === null ? '' : row.version);
      if (!meta.stamp) { meta.stamp = stamp; saveMeta(); return; }
      if (stamp !== meta.stamp) {
        meta.stamp = stamp;
        saveMeta();
        try { window.dispatchEvent(new CustomEvent('vetora-remote-change')); } catch (e) {}
      }
    } catch (e) {} finally { watchBusy = false; }
  }
  setInterval(function () { watchRemote(); }, 20000);

  /* a restore is itself an audited action, and it has to be appended to the log that
   * came back from the file. The app's audit state is the pre-restore one (empty after a
   * wipe), so logging through the UI state would replace the restored history with one row. */
  function auditAppend(entry) {
    try {
      var key = LS['auditLogs'];
      var list = [];
      try { list = JSON.parse(localStorage.getItem(key) || '[]') || [] } catch (e) { list = [] }
      if (!Array.isArray(list)) list = [];
      var d = new Date();
      var e2 = (entry && typeof entry === 'object') ? entry : {};
      list.unshift({
        id: 'aud-' + String(e2.idSuffix || 'act') + '-' + d.getTime(),
        date: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2),
        time: d.toLocaleTimeString('ar-EG'),
        actionType: String(e2.actionType || 'عملية'),
        target: String(e2.target || ''),
        details: String(e2.details || ''),
        severity: String(e2.severity || 'info')
      });
      writeJSON(key, list);
      meta.dirty = true;
      saveMeta();
      return list.length;
    } catch (e) { return -1 }
  }
  function auditRestore() {
    return auditAppend({
      idSuffix: 'restore',
      actionType: 'استعادة نسخة احتياطية',
      target: 'قاعدة البيانات',
      details: 'استبدال كامل للبيانات من ملف النسخة الاحتياطية — أي صف مش في الملف اتشال',
      severity: 'warning'
    });
  }

  function boot() {
    setState(online() ? 'idle' : 'offline');
    ui();
    // always pull once on boot: a device whose storage was cleared, or that never synced,
    // must adopt the cloud copy instead of showing an empty app
    registerDevice();
    setTimeout(function () { syncNow('boot'); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__vetoraOffline = {
    version: 5,
    replaceAll: replaceAll,
    auditRestore: auditRestore,
    auditAppend: auditAppend,
    token: token,
    syncNow: syncNow,
    merge: merge,
    baseOf: baseOf,
    hash: hash,
    localPayload: localPayload,
    meta: function () { return meta; },
    state: function () { return state; },
    setDirty: function () { meta.dirty = true; saveMeta(); },
    readRemote: function () { return fetchRemote(); },
    devices: function () {
      var out = [], list = devicesGet(), i;
      for (i = 0; i < list.length; i++) {
        var d = list[i];
        if (!d || !d.id) continue;
        out.push({
          id: d.id, label: d.label || 'جهاز', email: d.email || '',
          lastSeen: d.lastSeen || '', addedAt: d.addedAt || '',
          isMe: String(d.id) === String(devId)
        });
      }
      return out;
    },
    deviceId: function () { return devId; },
    signOutOthers: function () {
      var rec = { at: new Date().toISOString(), by: devId, byLabel: deviceLabel(), except: devId };
      signoutSet(rec);
      registerDevice();
      syncNow('signout');
      return rec;
    }
  };
})();
