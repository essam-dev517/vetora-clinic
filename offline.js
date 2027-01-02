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
  /* كم تستنى الاستعادة رد السحابة قبل ما تنزل على الجهاز: رقم مقصود، مش مهلة شبكة */
  var RESTORE_WAIT_MS = 15000;
  var BRANCH_SHARED = 'shared';
  var ROLE_KEY = 'vetora_role_v1';
  var SHARED_KEYS = ['clients', 'inventory', 'grooming', 'sales', 'shift', 'clinicProfile', 'staffRoster', 'attendance', 'stockCounts', 'petSpecies'];
  var OWNER_KEYS = ['expenses', 'payables', 'movements', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases', 'backups', 'homeVisits', 'subscriptions'];
  var SALES_WINDOW_DAYS = 30;
  var ARRAYS = ['clients', 'inventory', 'payables', 'sales', 'expenses', 'grooming', 'auditLogs', 'wasteLogs', 'staffList', 'instapayPurchases', 'movements', 'backups', 'staffRoster', 'attendance', 'stockCounts', 'petSpecies', 'homeVisits', 'subscriptions'];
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
    backups: 'vetora_backups_v1',
    staffRoster: 'vetora_staff_roster_v1',
    attendance: 'vetora_attendance_v1',
    subscriptions: 'vetora_subscriptions_v1',
    /* a physical shelf count: its own rows, never a write to inventory.quantity */
    stockCounts: 'vetora_stock_counts_v1',
    petSpecies: 'vetora_pet_species_v1',
    homeVisits: 'vetora_home_visits_v1'
  };
  var WS_KEY = 'vetora_workspace_code';
  var AUTH_KEY = 'vetora_auth_session_v1';
  var CLOUD_KEY = 'vetora_cloud_cfg_v5';
  var DEVICES_KEY = 'vetora_devices_v1';
  var SIGNOUT_KEY = 'vetora_signout_v1';
  var SIGNOUT_ACK = 'vetora_signout_ack_v1';
  var DEV_ADDED = 'vetora_device_added_v1';
  /* one admin PIN for the clinic, kept in the row so a fresh device adopts it instead of
   * minting its own; recovery is a request that ripens after a day and any other device can cancel */
  var PIN_KEY = 'vetora_admin_pin_v6';
  var PIN_RESET_KEY = 'vetora_pin_reset_v1';
  /* the one device allowed to write: the choice travels in the row so every device sees it */
  var CLINIC_KEY = 'vetora_clinic_device_v1';
  var LOCKS_KEY = 'vetora_period_locks_v1';
  var PIN_RESET_WAIT = 24 * 3600000;

  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  var restoring = false; // restore in flight: drop app saves so they cannot undo it

  /* ---------- tiny helpers ---------- */
  function readRaw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function readJSON(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  /* ---------- storage that tells the truth ----------
     A phone at the 5 MB quota used to fail the shift write silently: the gate said «محفوظ على
     الجهاز» and the close was gone on the next boot. Every write now goes through here: if the
     browser throws (quota), run the safe prune once and retry once, and record what happened so
     the diagnostic block can show it instead of guessing. */
  var __pruning = false, __pruneStats = null, __quotaHits = 0;
  function keyChars(k) { var v = ''; try { v = localStorage.getItem(k) || ''; } catch (e) {} return String(k).length + v.length; }
  function storageReport() {
    var total = 0, list = [], i, k, n;
    try {
      for (i = 0; i < localStorage.length; i++) {
        k = localStorage.key(i); if (!k) continue;
        n = keyChars(k); total += n;
        if (String(k).indexOf('vetora') === 0) list.push({ k: k, kb: Math.round(n / 1024) });
      }
    } catch (e) {}
    list.sort(function (a, b) { return b.kb - a.kb; });
    var pLen = 0; try { pLen = JSON.stringify(localPayload()).length; } catch (e) {}
    var bk = [], withBody = 0, bodyKB = 0;
    try { bk = readJSON(LS.backups, []) || []; } catch (e) { bk = []; }
    try {
      for (i = 0; i < bk.length; i++) {
        var e = bk[i];
        if (e && (e.payload || e.periodLocks)) { withBody++; try { bodyKB += JSON.stringify(e.payload || {}).length; } catch (e2) {} }
      }
    } catch (e) {}
    return {
      totalKB: Math.round(total / 1024),
      top: list.slice(0, 6),
      payloadBytes: pLen,
      backups: { count: bk.length, withBody: withBody, bodyKB: Math.round(bodyKB / 1024) },
      quotaHits: __quotaHits,
      lastPrune: __pruneStats
    };
  }
  /* the only two things this may ever shrink: backup bodies that already live in the
     vetora_backup table (an entry with a bytes count is proof it was uploaded), and the oldest
     audit rows past a sane cap. Sales, clients, inventory, expenses, movements, payables and
     every money row are never touched. */
  var AUDIT_KEEP = 2000;  /* نفس سقف التطبيق: ما فوقه بيتأرشف في vetora_audit_archive_v1 */
  function safePrune() {
    if (__pruning) return { freedKB: 0, skipped: true };
    __pruning = true;
    var before = 0, after = 0, pruned = 0, keptBody = 0, auditTrim = 0, cut = {};
    try { before = storageReport().totalKB; } catch (e) {}
    try {
      var bk = readJSON(LS.backups, []);
      if (Array.isArray(bk) && bk.length) {
        var out = [], i, e;
        for (i = 0; i < bk.length; i++) {
          e = bk[i];
          var hasBody = !!(e && typeof e === 'object' && (e.payload || e.periodLocks));
          var uploaded = !!(e && typeof e.bytes === 'number' && e.bytes > 0);
          if (hasBody && uploaded) { out.push({ id: e.id, day: e.day, at: e.at, reason: e.reason, bytes: e.bytes }); pruned++; }
          else { out.push(e); if (hasBody) keptBody++; }
        }
        if (pruned) { try { localStorage.setItem(LS.backups, JSON.stringify(out)); } catch (e3) {} }
      }
    } catch (e) {}
    try {
      var al = readJSON(LS.auditLogs, []);
      if (Array.isArray(al) && al.length > AUDIT_KEEP) {
        var keep = al.slice(0, AUDIT_KEEP), dropped = al.slice(AUDIT_KEEP);
        for (var j = 0; j < dropped.length; j++) {
          var d = dropped[j]; if (!d || !d.deviceId || !Number(d.seq)) continue;
          cut[String(d.deviceId)] = Math.max(cut[String(d.deviceId)] || 0, Number(d.seq));
        }
        auditTrim = dropped.length;
        /* what leaves the live log is archived the same way the app already archives it, never thrown away */
        try {
          var ark = 'vetora_audit_archive_v1', ch = readJSON(ark, []) || [];
          if (Array.isArray(ch)) {
            ch.unshift({ at: new Date().toISOString(), rows: dropped });
            while (ch.length > 20) ch.pop();
            localStorage.setItem(ark, JSON.stringify(ch));
          }
        } catch (e5) {}
        if (!meta.auditTrim || typeof meta.auditTrim !== 'object') meta.auditTrim = {};
        for (var dv in cut) meta.auditTrim[dv] = Math.max(Number(meta.auditTrim[dv] || 0), cut[dv]);
        try { localStorage.setItem(LS.auditLogs, JSON.stringify(keep)); } catch (e4) {}
      }
    } catch (e) {}
    try { after = storageReport().totalKB; } catch (e) {}
    __pruning = false;
    __pruneStats = {
      at: new Date().toISOString(), beforeKB: before, afterKB: after,
      freedKB: Math.max(0, before - after), backupsPruned: pruned,
      backupsKeptWithBody: keptBody, auditTrimmed: auditTrim
    };
    return __pruneStats;
  }
  function safeSet(k, str) {
    try { localStorage.setItem(k, str); try { delete lastWriteFailKeys[String(k)] } catch (eD) {} return true; }
    catch (e) {
      __quotaHits++;
      try { safePrune(); } catch (e2) {}
      try { localStorage.setItem(k, str); try { delete lastWriteFailKeys[String(k)] } catch (eD) {} return true; }
      catch (e3) { return false; }
    }
  }
  function writeJSON(k, v) {
    var str = '';
    try { str = JSON.stringify(v); } catch (e) { return false; }
    return safeSet(k, str);
  }
  /* v197: الكتابة المحلية اللي فشلت ما تسيبش الشاشة تعرض حاجة مش محفوظة. اللي بيستخدم الدالة دي
     لازم يقرا اللي بترجعه ويعمل حاجة في مساره؛ واللي بيتسجل هنا بيبان للمستخدم على طول. */
  /* كل مفتاح فشلت كتابته بيفضل متسجّل لحد ما نفس المفتاح يتحفظ بنجاح — مش أي كتابة تانية */
  var lastWriteFailKeys = {};
  /* أسماء الأقسام بالكلام اللي المستخدم شايفه، مش أسماء مفاتيح التخزين */
  var FAIL_LABEL = {
    clients: 'العملاء', sales: 'المبيعات', inventory: 'المخزن', expenses: 'المصاريف', payables: 'الفلوس اللي علينا',
    movements: 'حركات الخزنة', grooming: 'الجرومينج', auditLogs: 'سجل الرقابة', wasteLogs: 'الهالك',
    instapayPurchases: 'مشتريات إنستاباي', staffList: 'الموظفين', staffRoster: 'الموظفين', petSpecies: 'أنواع الحيوانات',
    homeVisits: 'الزيارات المنزلية', subscriptions: 'الاشتراكات', stockCounts: 'جرد المخزن', shift: 'الوردية', clinicProfile: 'بيانات العيادة'
  };
  var LS_TO_SECTION = {};
  try { for (var __lk in LS) { if (Object.prototype.hasOwnProperty.call(LS, __lk)) LS_TO_SECTION[String(LS[__lk])] = __lk } } catch (e) {}
  function failLabel(k) {
    var s = String(k || '');
    if (FAIL_LABEL[s]) return FAIL_LABEL[s];
    var sec = LS_TO_SECTION[s];
    if (sec && FAIL_LABEL[sec]) return FAIL_LABEL[sec];
    if (s.indexOf('stock_counts') >= 0) return FAIL_LABEL.stockCounts;
    if (s.indexOf('audit') >= 0) return FAIL_LABEL.auditLogs;
    if (s.indexOf('movements') >= 0) return FAIL_LABEL.movements;
    return s;
  }
  function noteWriteFail(keys, where) {
    try {
      __quotaHits++;
      /* كتابة فشلت = كاش السقف ممكن يبقى قديم، فبنعيد القياس في الاستعادة الجاية */
      try { __quotaLimit = 0; if (meta && meta.quotaChars) { delete meta.quotaChars; saveMeta() } } catch (eQ) {}
      try { for (var __fi = 0; __fi < (keys || []).length; __fi++) lastWriteFailKeys[String(keys[__fi])] = Date.now() } catch (eF) {}
      var what = (keys && keys.length) ? keys.map(failLabel).join('، ') : '';
      lastError = 'التخزين رفض يحفظ ' + (what || where || 'البيانات') + ' — اللي على الشاشة مش محفوظ على الجهاز';
      meta.dirty = true;
      try { saveMeta(); } catch (e) {}
      try { setState('error'); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('vetora-storage-error', { detail: { keys: keys || [], where: where || '', msg: lastError } })); } catch (e) {}
    } catch (e) {}
  }
  /* v196: مساحة الجهاز — بتتقاس مرة واحدة بمفتاح مؤقت بيتشال، وبتتكاش في الذاكرة وفي meta */
  var __quotaLimit = 0;
  function storageUsed() {
    var n = 0;
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); n += String(k).length + String(localStorage.getItem(k) || '').length } } catch (e) {}
    return n;
  }
  function quotaLimit() {
    if (__quotaLimit > 0) return __quotaLimit;
    try { if (meta && meta.quotaChars > 0) { __quotaLimit = Number(meta.quotaChars); return __quotaLimit } } catch (e) {}
    var KEY = 'vetora_quota_probe_v1';
    var lo = 0, hi = 0, step = 100000;
    /* سقف مقصود: مفيش جهاز بياخد ٢٠ مليون حرف، ولو أخد يبقى القياس غلط أصلًا */
    var CAP = 20000000;
    try {
      /* نكبر لحد أول رفض */
      for (var i = 0; i < 12; i++) {
        var size = step * Math.pow(2, i);
        if (size > CAP) size = CAP;
        try { localStorage.setItem(KEY, new Array(size + 1).join('x')); lo = size }
        catch (e) { hi = size; break }
        if (size >= CAP) break;
      }
      /* وبعدين ندقّق لآخر ١٠ كيلو */
      if (hi > 0) {
        while (hi - lo > 10000) {
          var mid = Math.floor((lo + hi) / 2);
          try { localStorage.setItem(KEY, new Array(mid + 1).join('x')); lo = mid } catch (e) { hi = mid }
        }
      }
    } catch (e) {
    } finally {
      /* التنضيف في finally: مفتاح كبير على جهاز مليان بيعمل بالظبط الفشل اللي بنحمي منه */
      try { localStorage.removeItem(KEY) } catch (e) {}
    }
    __quotaLimit = (lo > 0 ? lo : 0) + storageUsed();
    if (!(__quotaLimit > 0)) __quotaLimit = 5000000;
    try { meta.quotaChars = __quotaLimit; saveMeta() } catch (e) {}
    return __quotaLimit;
  }
  function kb(n) { return Math.round(Number(n || 0) / 1000) }
  /* الفحص قبل أي كتابة: الجديد + القديم اللي هيتستبدل لازم يدخلوا، لأن الرجوع بيكتب القديم تاني */
  function spaceCheck(next, before) {
    /* setItem بيستبدل القيمة في مكانها، فالقديم بيتحرر في نفس اللحظة اللي الجديد بينزل: الاحتياج
       الحقيقي هو مجموع الزيادات الموجبة (أقسام بقت أكبر)، مش الجديد + القديم. القديم ما بقاش على
       حساب localStorage أصلًا لأن نسخة الأمان بقت في IndexedDB. */
    var extra = 0, needNew = 0, needOld = 0, grew = [];
    function add(key, nv, ov) {
      var n = 0, o = 0;
      try { n = JSON.stringify(nv === undefined ? null : nv).length } catch (e) {}
      try { o = ov === undefined ? JSON.stringify(null).length : JSON.stringify(ov).length } catch (e) {}
      needNew += n; needOld += o;
      if (n > o) { extra += (n - o); grew.push(key + ':+' + Math.round((n - o) / 1000) + 'ك') }
    }
    for (var i = 0; i < ARRAYS.length; i++) add(ARRAYS[i], next[ARRAYS[i]], before ? before[ARRAYS[i]] : undefined);
    for (var j = 0; j < OBJS.length; j++) add(OBJS[j], next[OBJS[j]], before ? before[OBJS[j]] : undefined);
    var MARGIN = 600000;
    var used = storageUsed(), limit = quotaLimit();
    var free = limit - used;
    var need = extra + MARGIN;
    return { ok: need <= free, need: need, extra: extra, free: free, limit: limit, used: used, needNew: needNew, needOld: needOld, margin: MARGIN, grew: grew };
  }
  /* v197: المسار الموحّد لأي كتابة من الشاشة نفسها (مش من offline.js): نجاح = تصفير علامة الفشل،
     فشل = نفس lastError/الحالة/الشريط اللي أي حفظ تاني بيطلعه. بيرجّع true/false. */
  function screenSet(key, val) {
    try { localStorage.setItem(String(key), String(val)); try { delete lastWriteFailKeys[String(key)] } catch (eD) {} return true }
    catch (e) { noteWriteFail([String(key)], 'حفظ الشاشة'); return false }
  }
  /* تحذير قبل قفل الصفحة لو فيه كتابة فشلت وما نجحش بعدها حاجة */
  function installUnloadGuard() {
    try {
      window.addEventListener('beforeunload', function (e) {
        var __pending = 0;
        try { for (var __fk in lastWriteFailKeys) { if (Object.prototype.hasOwnProperty.call(lastWriteFailKeys, __fk)) __pending++ } } catch (e0) {}
        if (!__pending) return;
        var msg = 'فيه حفظ فشل على الجهاز ده وما اتحفظش. لو قفلت الصفحة دلوقتي هتضيع.';
        try { e.preventDefault(); e.returnValue = msg } catch (e2) {}
        return msg;
      });
    } catch (e) {}
  }
  /* بيكتب الأقسام اللي في obj بالترتيب وبيرجّع اللي فشل — عشان كل مسار يقرر بنفسه */
  function writeSections(obj, keys, where) {
    var failed = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (writeJSON(LS[k], obj[k] === undefined ? null : obj[k]) === false) failed.push(k);
    }
    if (failed.length) noteWriteFail(failed, where);
    return failed;
  }

  /* P-03: a row may only be tombstoned if this device really held it live and the removal reached
   * the disk. A copy that comes back short (storage evicted, another tab, a write that failed) is
   * data loss on this device, not a deletion by the user, and tombstoning it deletes the row from
   * every device for 30 days. __liveIds is the id set of each collection as last saved or loaded
   * here; it starts from the disk copy at boot, so a copy that arrived short never reads as a
   * deletion, and it follows every save, so a row created and deleted in the same session does. */
  function idsOf(list) {
    var out = {};
    try { if (Array.isArray(list)) for (var i = 0; i < list.length; i++) { var r = list[i]; if (r && r.id != null) out[String(r.id)] = 1 } } catch (e) {}
    return out;
  }
  function noteLive(p) {
    try {
      if (!__liveIds) return;
      for (var i = 0; i < ARRAYS.length; i++) { var c = ARRAYS[i]; if (p && Array.isArray(p[c])) __liveIds[c] = idsOf(p[c]) }
    } catch (e) {}
  }
  function sameIds(a, b) {
    try {
      var x = {}, y = {}, i, n = 0, m = 0;
      for (i = 0; i < a.length; i++) if (a[i] && a[i].id != null) { x[String(a[i].id)] = 1; n++ }
      for (i = 0; i < b.length; i++) if (b[i] && b[i].id != null) { y[String(b[i].id)] = 1; m++ }
      if (n !== m) return false;
      for (var k in x) if (!y[k]) return false;
      return true;
    } catch (e) { return false; }
  }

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
  /* the copy this device loaded, before any save can shorten it: a delete later in the session
     is measured against this, so a list that arrived short is never read as a deletion (P-03) */
  var __liveIds = null;

  function initLive() {
    if (__liveIds) return;
    __liveIds = {};
    try { var d = localPayload(); for (var i = 0; i < ARRAYS.length; i++) __liveIds[ARRAYS[i]] = idsOf(d[ARRAYS[i]]) } catch (e) {}
  }
  try { initLive(); } catch (e) {}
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
  /* the object values (clinicProfile, shift) this device last knew from the cloud or last wrote.
     A value that still matches them is not something anyone changed here, so it is not published. */
  function seenObjOf(p) {
    var out = {};
    try {
      for (var i = 0; i < OBJS.length; i++) {
        var k = OBJS[i];
        out[k] = p && p[k] != null ? hash(p[k]) : null;
      }
    } catch (e) {}
    return out;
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
  /* ---------- the one clinic device ----------
     One device is the clinic device, and it is the only one that writes. The choice is made on
     a device in owner mode (the admin password), it is stamped into the synced row so every
     device reads the same answer, and a device that is not the clinic device keeps working as a
     reader: it pulls the cloud copy, refuses to push, and says on screen why it cannot save.
     Until a device is designated every device behaves as before, so an install that has never
     made the choice is never locked out by an update. */
  function clinicGet() {
    var v = readJSON(CLINIC_KEY, null);
    return (v && v.deviceId && v.at) ? v : null;
  }
  function clinicSet(rec, force) {
    if (!rec || !rec.deviceId || !rec.at) return false;
    var cur = clinicGet();
    if (!force && cur && String(cur.at) > String(rec.at)) return false;
    return writeJSON(CLINIC_KEY, rec);
  }
  function isClinicDevice() {
    var c = clinicGet();
    return !c || String(c.deviceId) === String(devId);
  }
  function clinicInfo() {
    var c = clinicGet();
    return {
      designated: !!c,
      mine: isClinicDevice(),
      label: c ? String(c.label || 'جهاز تاني') : '',
      at: c ? String(c.at) : '',
      by: c ? String(c.by || '') : ''
    };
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
  function isPinRec(v) {
    return !!v && typeof v === 'object' && typeof v.hash === 'string' && typeof v.salt === 'string';
  }
  function localPin() {
    var v = readJSON(PIN_KEY, null);
    return isPinRec(v) ? v : null;
  }
  function pinStamp(rec) {
    if (!isPinRec(rec)) return null;
    var o = Object.assign({}, rec);
    if (!o.setAt) o.setAt = Date.now();
    return o;
  }
  function locksGet() {
    var v = readJSON(LOCKS_KEY, null);
    return Array.isArray(v) ? v : [];
  }
  function lockMonth(month, figures, by) {
    var m = String(month || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) return null;
    var all = locksGet(), found = null;
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].month === m) found = all[i];
    if (found) return found;
    var rec = { id: 'lock-' + m, month: m, at: new Date().toISOString(), atMs: Date.now(), by: by || '', figures: figures || {} };
    all.push(rec);
    all.sort(function (a, b) { return String(a.month) < String(b.month) ? -1 : 1; });
    writeJSON(LOCKS_KEY, all);
    syncNow('period-lock');
    return rec;
  }

  function pinResetGet() {
    var v = readJSON(PIN_RESET_KEY, null);
    return (v && v.at) ? v : null;
  }
  function pinResetSet(rec) {
    if (!rec || !rec.at) return false;
    var cur = pinResetGet();
    if (cur && String(cur.at) >= String(rec.at)) return false;
    writeJSON(PIN_RESET_KEY, rec);
    try { window.dispatchEvent(new CustomEvent('vetora-pin-reset')); } catch (e) {}
    return true;
  }
  /* the record the app should treat as the clinic PIN right now */
  function absorbMeta(p, isShared) {
    var rd = [], rs = null;
    try {
      if (p && typeof p === 'object') {
        rd = Array.isArray(p.devices) ? p.devices : [];
        rs = (p.signout && p.signout.at) ? p.signout : null;
      }
      devicesSet(devicesUnion(devicesGet(), rd));
      if (rs) { signoutSet(rs); checkSignOut(rs); }
      if (p && typeof p === 'object') {
        if (!isShared && isPinRec(p.pin)) {
          var mine = localPin();
          var mineAt = Number((meta && meta.pinAt) || (mine && mine.setAt) || 0);
          if (!mine || Number(p.pin.setAt || 0) > mineAt) {
            var changed = !!mine && String(mine.hash) !== String(p.pin.hash);
            writeJSON(PIN_KEY, p.pin);
            try { meta.pinAt = Number(p.pin.setAt || Date.now()); saveMeta(); } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('vetora-pin-updated')); } catch (e) {}
            if (changed) {
              try {
                auditAppend({
                  idSuffix: 'pin-remote',
                  actionType: 'تغيير كلمة مرور الإدارة',
                  target: 'إعدادات الأمان',
                  details: 'كلمة مرور الإدارة على السحابة مختلفة عن اللي على الجهاز ده — اتعتمدت اللي على السحابة',
                  severity: 'warning'
                });
              } catch (e) {}
            }
          }
        }
        if (p.pinReset && p.pinReset.at) pinResetSet(p.pinReset);
        if (p.clinic && p.clinic.deviceId && p.clinic.at) {
          var __cPrev = clinicGet();
          var __cNow = clinicSet(p.clinic, false);
          if (__cNow && (!__cPrev || String(__cPrev.deviceId) !== String(p.clinic.deviceId))) {
            try { window.dispatchEvent(new CustomEvent('vetora-clinic-changed')); } catch (e) {}
          }
        }
        if (Array.isArray(p.locks) && p.locks.length) {
          /* a closed month is final: a month that is already locked on this device keeps the
           * figures it was locked with, and only a month this device has never locked is taken
           * from the row. A wipe clears the locks for good, so a lock the row still carries from
           * before the wipe is not taken back */
          var __wipedAt = Number((meta && meta.locksWipedAt) || 0);
          if (__wipedAt) {
            p.locks = p.locks.filter(function (L) { return Number((L && L.atMs) || 0) > __wipedAt; });
            if (!p.locks.length) { writeJSON(LOCKS_KEY, []); }
          }
        }
        if (Array.isArray(p.locks) && p.locks.length) {
          var mineL = locksGet(), byMonth = {}, outL = [];
          for (var li = 0; li < mineL.length; li++) if (mineL[li] && mineL[li].month) byMonth[mineL[li].month] = mineL[li];
          for (var lj = 0; lj < p.locks.length; lj++) {
            var L = p.locks[lj];
            if (!L || !L.month) continue;
            if (!byMonth[L.month]) { byMonth[L.month] = L; }
          }
          for (var lm in byMonth) outL.push(byMonth[lm]);
          outL.sort(function (a, b) { return String(a.month) < String(b.month) ? -1 : 1; });
          writeJSON(LOCKS_KEY, outL);
        }
      }
      var rt = (p && p.tomb && p.tomb.ids) ? p.tomb.ids : null;
      if (rt) {
        if (!meta.tomb || !meta.tomb.ids) meta.tomb = { at: Date.now(), ids: {} };
        var tc, ti;
        for (tc in rt) {
          if (!Array.isArray(rt[tc])) continue;
          if (!Array.isArray(meta.tomb.ids[tc])) meta.tomb.ids[tc] = [];
          for (ti = 0; ti < rt[tc].length; ti++) {
            var tid = String(rt[tc][ti]);
            /* a restore that is still owed to the cloud means this device holds the file's rows:
               importing the deletion the row still carries for those very rows would delete them
               again on the next merge. Only while a restore is owed, and only for rows the file
               actually holds - an ordinary deletion still travels as it always did. */
            if (meta.pendingReplace) {
              var __held = false;
              try {
                var __lp = localPayload() || {}, __arr = Array.isArray(__lp[tc]) ? __lp[tc] : [];
                for (var __hi = 0; __hi < __arr.length; __hi++) {
                  if (__arr[__hi] && String(__arr[__hi].id) === tid) { __held = true; break }
                }
              } catch (eH) { __held = false }
              if (__held) continue;
            }
            if (meta.tomb.ids[tc].indexOf(tid) < 0) meta.tomb.ids[tc].push(tid);
          }
        }
        meta.tomb.at = Math.max(Number(meta.tomb.at || 0), Number((p.tomb && p.tomb.at) || 0));
        try { saveMeta(); } catch (e) {}
      }
    } catch (e) {}
    return { devices: rd, signout: rs, pin: (p && p.pin) || null, pinReset: (p && p.pinReset) || null };
  }
  function metaState() {
    return { devices: devicesGet(), signout: signoutGet(), pin: localPin(), pinReset: pinResetGet(), locks: locksGet() };
  }
  function withMeta(payload, isShared) {
    var p = {};
    try { p = Object.assign({}, payload || {}); } catch (e) { p = payload || {}; }
    var m = metaState();
    p.devices = m.devices;
    p.signout = m.signout;
    /* the admin PIN record stays off the shared row: an employee device reads that row, and a
     * four-digit PIN kept as a hash beside its salt is brute-forceable offline. It travels on the
     * owner row only, so a fresh owner device still adopts it. Deleting the key here also takes
     * a record an older build published back off the row on the next shared write. */
    if (m.pin && !isShared) p.pin = pinStamp(m.pin); else delete p.pin;
    p.pinReset = m.pinReset;
    /* سجل «مين جهاز العيادة» صف المالك بس. كان بيتحط في الصف المشترك كمان، والدالة
     * vetora_restore بترفض أي مفتاح برّه قائمتها للصف المشترك، وبرفضها بترجع المعاملة
     * كلها — يعني استعادة واحدة كانت بتوقف كل حفظ على الجهاز. القارئ الوحيد للمفتاح
     * ده هو adoptRemote() (صف المالك)، وadoptSharedSlice() بينسخ SHARED_KEYS بس. */
    var __cl = clinicGet();
    if (__cl && !isShared) p.clinic = __cl; else delete p.clinic;
    p.locks = m.locks || [];
    /* a deletion for a row this very payload carries is a contradiction: it says the row is gone
     * while sending it. That pair is what re-armed the wipe's deletions over a restored file and
     * emptied the clinic on the next read, so the pushed copy never names a row it holds. Every
     * other deletion travels untouched. */
    if (meta && meta.tomb && meta.tomb.ids) {
      var __ids = {}, __changed = false;
      for (var __c in meta.tomb.ids) {
        if (!Object.prototype.hasOwnProperty.call(meta.tomb.ids, __c) || !Array.isArray(meta.tomb.ids[__c])) continue;
        var __held = {}, __arr = Array.isArray(p[__c]) ? p[__c] : [];
        for (var __i = 0; __i < __arr.length; __i++) if (__arr[__i] && __arr[__i].id != null) __held[String(__arr[__i].id)] = 1;
        /* the contradiction is a row this device still holds and also calls deleted. A row that
         * only the row being pushed still lists (the other row has not taken the deletion yet) is
         * not a contradiction: pruning it here dropped the deletion from this device for good, so
         * the other row kept the row and the next read handed it back (P-03). */
        var __mine = {};
        try { var __lp2 = localPayload(), __larr = Array.isArray(__lp2[__c]) ? __lp2[__c] : []; for (var __mi = 0; __mi < __larr.length; __mi++) if (__larr[__mi] && __larr[__mi].id != null) __mine[String(__larr[__mi].id)] = 1 } catch (eL) {}
        var __keep = [];
        for (var __j = 0; __j < meta.tomb.ids[__c].length; __j++) {
          if (__held[String(meta.tomb.ids[__c][__j])] && __mine[String(meta.tomb.ids[__c][__j])]) { __changed = true; continue }
          __keep.push(meta.tomb.ids[__c][__j]);
        }
        __ids[__c] = __keep;
      }
      p.tomb = { at: Number(meta.tomb.at || 0), ids: __ids };
      if (__changed) { try { meta.tomb.ids = __ids; saveMeta() } catch (eT) {} }
    } else p.tomb = null;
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
    refreshing = netFetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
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
      /* the server did not say the session is dead (a 5xx, a rate limit, a proxy): the session
         is still there but it cannot be renewed. Say so on screen instead of sitting in a red
         badge with no way out; the app keeps retrying on its own. */
      try { window.dispatchEvent(new CustomEvent('vetora-session-stale', { detail: { status: res.status } })); } catch (e) {}
      return null;
    }).catch(function () {
      try { window.dispatchEvent(new CustomEvent('vetora-session-stale', { detail: { status: 0 } })); } catch (e) {}
      return null;
    }).then(function (v) { refreshing = null; return v; });
    return refreshing;
  }
  async function token() {
    var s = authSession();
    if (!s) return null;
    if (s.expires_at && Date.now() < s.expires_at - 120000) return s.access_token;
    var t = await refreshToken();
    if (t) return t;
    s = authSession();
    if (s && s.expires_at && Date.now() < s.expires_at) return s.access_token;
    /* a session that is on the device but cannot be renewed is not the same as no session:
       one needs a fresh sign-in, the other needs the login screen. Say which. */
    if (s) throw new Error('الجلسة خلصت — اضغط «دخول تاني»');
    return null;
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

  /* ---------- stage 2: role and the shared slice ---------- */
  function roleLocal() {
    // an explicit role on this device wins; otherwise an employee workspace code (vtrw-)
    // makes the device an employee, exactly like the app's own screen guard does
    var raw = null;
    try { raw = localStorage.getItem(ROLE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var v = String(raw).replace(/^"|"$/g, '');
      if (v === 'employee') return 'employee';
      if (v === 'owner') return 'owner';
    }
    try {
      var wc = readJSON(WS_KEY, '');
      if (typeof wc === 'string' && wc.indexOf('vtrw-') === 0) return 'employee';
    } catch (e) {}
    return 'owner';
  }
  var syncedRoles = null; // roles map from the shared row: device id -> owner | employee
  function roleAllowedOwner() {
    if (roleLocal() !== 'owner') return false;
    if (meta.roleClaim === 'owner') return true;      // set only from the PIN-gated role switch
    if (!syncedRoles) return true;                    // clinic has no roles map yet: bootstrap
    return syncedRoles[devId] === 'owner';
  }
  /* stock quantity has one authority: the shared row. The owner row keeps the money fields
   * (cost, supplier) per item but never the quantity, and every device takes the number from the
   * shared copy by item id. One number, no delta, nothing to double count. */
  var COST_FIELDS = ['buyPrice', 'cost', 'supplier', 'supplierId', 'supplierName'];
  function stripQty(payload) {
    var out = Object.assign({}, payload || {});
    if (Array.isArray(out.inventory)) {
      out.inventory = out.inventory.map(function (it) {
        if (!it || typeof it !== 'object') return it;
        var o = Object.assign({}, it);
        delete o.quantity;
        return o;
      });
    }
    return out;
  }
  function attachQty(payload, sharedPayload) {
    var out = Object.assign({}, payload || {});
    var sp = sharedPayload || {};
    if (!Array.isArray(sp.inventory) || !Array.isArray(out.inventory)) return out;
    var qmap = {};
    for (var i = 0; i < sp.inventory.length; i++) {
      var it = sp.inventory[i];
      if (it && it.id != null && it.quantity !== undefined) qmap[String(it.id)] = it.quantity;
    }
    out.inventory = out.inventory.map(function (x) {
      if (!x || x.id == null) return x;
      var q = qmap[String(x.id)];
      return q === undefined ? x : Object.assign({}, x, { quantity: q });
    });
    return out;
  }
  function keepCostFields(payload, prevPayload) {
    var out = Object.assign({}, payload || {});
    var prev = {}, pin = (prevPayload && prevPayload.inventory) || [];
    for (var i = 0; i < pin.length; i++) { var it = pin[i]; if (it && it.id != null) prev[String(it.id)] = it; }
    if (!Array.isArray(out.inventory)) return out;
    out.inventory = out.inventory.map(function (x) {
      if (!x || x.id == null) return x;
      var pv = prev[String(x.id)];
      if (!pv) return x;
      var o = Object.assign({}, x);
      for (var f = 0; f < COST_FIELDS.length; f++) { var k = COST_FIELDS[f]; if (o[k] === undefined && pv[k] !== undefined) o[k] = pv[k]; }
      return o;
    });
    return out;
  }
  function pickKeys(p, keys) {
    var o = {};
    if (!p) return o;
    for (var i = 0; i < keys.length; i++) if (p[keys[i]] !== undefined) o[keys[i]] = p[keys[i]];
    return o;
  }
  function stripOwnerFields(it) {
    if (!it || typeof it !== 'object') return it;
    var o = Object.assign({}, it);
    delete o.buyPrice;
    delete o.cost;
    delete o.supplier;
    delete o.supplierId;
    delete o.supplierName;
    return o;
  }
  function salesCutoff() {
    var d = new Date(Date.now() - SALES_WINDOW_DAYS * 86400000);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  /* what an employee device may hold, and what the owner publishes for it */
  /* the shared row carries who works here and their four-digit sign-in code, so a second device
   * can sign a person in and a removed person's code stops working there too. Only the owner's
   * staff list is the source: an employee device keeps whatever roster it received. */
  function rosterRow(x) {
    if (!x || x.id == null) return null;
    return {
      id: String(x.id),
      name: String(x.name || ''),
      role: String(x.role || ''),
      code: String(x.code || ''),
      active: x.active !== false,
      codeSetAt: x.codeSetAt || null,
      updatedAt: x.updatedAt || x.codeSetAt || null
    };
  }
  function sharedCopy(p) {
    p = p || {};
    var o = {};
    for (var i = 0; i < SHARED_KEYS.length; i++) o[SHARED_KEYS[i]] = p[SHARED_KEYS[i]];
    if (Array.isArray(p.staffList) && p.staffList.length) {
      var __rs = p.staffList.map(rosterRow).filter(function (x) { return !!x; });
      o.staffRoster = __rs;
      try { localStorage.setItem(LS.staffRoster, JSON.stringify(__rs)); } catch (e) {}
    }
    if (Array.isArray(o.inventory)) o.inventory = o.inventory.map(stripOwnerFields);
    if (Array.isArray(o.sales)) {
      var cut = salesCutoff();
      o.sales = o.sales.filter(function (x) { return x && String(x.date || '') >= cut; });
    }
    return o;
  }
  function unionRows(a, b) {
    var out = [], seen = {};
    (Array.isArray(a) ? a : []).forEach(function (it) {
      if (it && it.id != null) seen[String(it.id)] = out.length;
      out.push(it);
    });
    (Array.isArray(b) ? b : []).forEach(function (it) {
      if (!it || it.id == null) return;
      var i = seen[String(it.id)];
      if (i === undefined) { seen[String(it.id)] = out.length; out.push(it); return; }
      var cur = out[i];
      if (rowTs(it) > rowTs(cur)) {
        var keep = Object.assign({}, it);
        if (cur && cur.buyPrice !== undefined && keep.buyPrice === undefined) keep.buyPrice = cur.buyPrice;
        out[i] = keep;
      }
    });
    return out;
  }
  /* the owner row must carry what the employee devices wrote, or those sales never reach his screen.
   * Rows are unioned by id and the newer copy (by row timestamp) wins; when neither copy carries a
   * timestamp the owner's copy is kept. KNOWN GAP (open, not shipped as final): an employee's
   * change to a field of an existing row that carries no timestamp - the stock quantity a sale took
   * off - is therefore held back by the owner's older copy. Fixing it needs a quantity base per
   * shared row; the two attempts tried here (three-way merge with baseS, shared-first tie-break)
   * double-counted the quantity delta in QA, so neither is in this build. */
  function foldShared(basePayload, srow) {
    var out = Object.assign({}, basePayload || {});
    if (!srow || !srow.payload) return out;
    var sp = srow.payload;
    for (var i = 0; i < SHARED_KEYS.length; i++) {
      var k = SHARED_KEYS[i];
      if (Array.isArray(sp[k])) out[k] = unionRows(out[k], sp[k]);
      else if (sp[k] && typeof sp[k] === 'object' && !Array.isArray(sp[k]) && !out[k]) out[k] = sp[k];
    }
    try { out = attachQty(out, sp); } catch (e) {}
    /* the day the employee opened, and the record he closed it with, have to show on the owner's
     * row: a shared shift that is open beats a closed local one, and a shared shift that carries
     * more closing records wins because those records are the day's cash reconciliation. The two
     * histories are joined by record id so neither side loses an entry. */
    try {
      var ss = sp.shift, os = out.shift;
      if (ss && typeof ss === 'object') {
        var joinHist = function (a, b) {
          var ids = {}, res = [];
          var take = function (arr) {
            for (var i2 = 0; i2 < (arr || []).length; i2++) {
              var e2 = arr[i2];
              if (!e2) continue;
              var k2 = e2.id != null ? String(e2.id) : (String(e2.date || '') + '|' + String(e2.closedAt || ''));
              if (ids[k2]) continue;
              ids[k2] = 1;
              res.push(e2);
            }
          };
          take(b); take(a);
          return res;
        };
        var shist = Array.isArray(ss.history) ? ss.history : [];
        var ohist = Array.isArray(os && os.history) ? os.history : [];
        var osClosed = closedRecordOf(os), ssClosed = closedRecordOf(ss);
        if (!os) out.shift = ss;
        else if (osClosed || os.isOpen === false) {
          /* a shift this device closed stays closed: no merge may open it again. That holds for a
           * close with its counted cash AND for a close without one (a superseded day, a clash, a
           * sign-out), which used to fall through and let the shared row's open copy win. A
           * genuinely newer opening on the shared row is still taken, so the next shift is not
           * lost. */
          var closedMs = Number((osClosed && osClosed.openedAtMs) || os.openedAtMs || 0);
          if (ss.isOpen && Number(ss.openedAtMs || 0) > closedMs) out.shift = Object.assign({}, ss, { history: joinHist(ohist, shist) });
          else out.shift = Object.assign({}, os, { history: joinHist(ohist, shist) });
        }
        else if (ssClosed && os.isOpen) out.shift = Object.assign({}, ss, { history: joinHist(ohist, shist) });
        else if (shist.length > ohist.length) out.shift = Object.assign({}, ss, { history: joinHist(ohist, shist) });
        else if (ss.isOpen && !os.isOpen) out.shift = Object.assign({}, ss, { history: joinHist(ohist, shist) });
        else if (ss.isOpen && os.isOpen) {
          var newer = Number(ss.openedAtMs || 0) > Number(os.openedAtMs || 0) ? ss : os;
          var older = newer === ss ? os : ss;
          /* both rows usually mirror the same opening; only a real second opening is superseded.
             the day keeps the EARLIEST opening: its window and its opening cash are what the
             morning's sales were rung against, so a second opening cannot push those sales out of
             every counted window and cannot replace the day's opening balance */
          out.shift = sameShift(ss, os)
            ? Object.assign({}, newer, { history: joinHist(ohist, shist) })
            : pruneSelfSuperseded(Object.assign({}, older, { history: supersedeInto(older, newer).history }));
        } else if (shist.length) out.shift = Object.assign({}, os, { history: joinHist(ohist, shist) });
      }
    } catch (e) {}
    return out;
  }


  /* ================= sales shape (v185) =================
     The invoice list is 55% of the whole device store because every line repeats nine fields
     that belong to the product, plus a key name for each. On disk it is stored compact; every
     reader still gets exactly the object it gets today, because ae.load expands it before the
     app sees it. Nothing is dropped: the line keeps its id, product, name, department, category,
     qty, unit, deduction, cost and price, and the payment keeps its method and amount. */
  var SALES_SHAPE = 'c2';
  var LINE_FIELDS = ['id', 'productId', 'name', 'department', 'subCategory', 'qty', 'unitLabel', 'deductKgOrUnits', 'unitCost', 'price'];
  function expandSales(arr) {
    if (!Array.isArray(arr)) return arr;
    var out = [], i, j, s, n;
    for (i = 0; i < arr.length; i++) {
      s = arr[i];
      if (!s || typeof s !== 'object' || !Array.isArray(s.items)) { out.push(s); continue; }
      n = {};
      for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) n[k] = s[k];
      n.items = s.items.map(function (it) {
        if (!Array.isArray(it)) return it;
        var o = {};
        for (var q = 0; q < LINE_FIELDS.length; q++) if (it[q] !== undefined && it[q] !== null) o[LINE_FIELDS[q]] = it[q];
        return o;
      });
      if (Array.isArray(s.payments)) n.payments = s.payments.map(function (py) { return Array.isArray(py) ? { method: py[0], amount: py[1] } : py; });
      out.push(n);
    }
    return out;
  }
  function compactSalesArr(arr) {
    if (!Array.isArray(arr) || meta.salesShape !== SALES_SHAPE) return arr;
    var out = [], i;
    for (i = 0; i < arr.length; i++) {
      var s = arr[i];
      if (!s || typeof s !== 'object' || !Array.isArray(s.items)) { out.push(s); continue; }
      var n = {};
      for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) n[k] = s[k];
      n.items = s.items.map(function (it) {
        if (Array.isArray(it)) return it;
        if (!it || typeof it !== 'object') return it;
        var o = [];
        for (var q = 0; q < LINE_FIELDS.length; q++) { var v = it[LINE_FIELDS[q]]; o.push(v === undefined ? null : v); }
        return o;
      });
      if (Array.isArray(s.payments)) n.payments = s.payments.map(function (py) { return Array.isArray(py) ? py : [py && py.method, py && py.amount]; });
      out.push(n);
    }
    return out;
  }
  /* القياس على الملف الحقيقي: الحجم، أكبر الحقول، المكرر، الـids المكررة، وأي حاجة شكلها اختبار */

  /* ---------- the probe: ما هو بالظبط اللي في المفتاح؟ ----------
     قبل أي ضغط على جهاز فيه النسخة الوحيدة، بنطبع الشكل الحقيقي مش الظن:
     الطول الخام، هل JSON.parse بتنجح، النوع بعد الفك، ومحتوى أول سجل، وهل القيمة نص
     بيفك لمصفوفة (تشفيش مزدوج). وكل مفاتيح vetora_sales* بأحجامها. */
  function salesProbe() {
    var out = { key: LS.sales, rawLen: 0, parseOk: false, parseErr: '', type: 'missing', arrLen: null, firstKeys: null,
      doubleEncoded: false, innerType: '', innerLen: null, allKeys: [], payload: null, pushBytes: 0 };
    var raw = null;
    try { raw = localStorage.getItem(LS.sales); } catch (e) { out.parseErr = String((e && e.message) || e) }
    if (raw == null) { out.type = 'missing'; }
    else {
      out.rawLen = raw.length;
      try {
        var v = JSON.parse(raw);
        out.parseOk = true;
        if (Array.isArray(v)) {
          out.type = 'array'; out.arrLen = v.length;
          out.firstKeys = (v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])) ? Object.keys(v[0]).slice(0, 14) : (Array.isArray(v[0]) ? 'row-is-array' : typeof v[0]);
        } else if (typeof v === 'string') {
          out.type = 'string'; out.doubleEncoded = true;
          try { var v2 = JSON.parse(v); out.innerType = Array.isArray(v2) ? 'array' : typeof v2; if (Array.isArray(v2)) out.innerLen = v2.length; } catch (e2) { out.innerType = 'unparsable' }
        } else if (v && typeof v === 'object') {
          out.type = 'object'; out.firstKeys = Object.keys(v).slice(0, 10);
        } else { out.type = typeof v; }
      } catch (e) { out.parseOk = false; out.parseErr = String((e && e.message) || e); out.type = 'unparsable' }
    }
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || String(k).indexOf('vetora_sales') !== 0) continue;
        out.allKeys.push({ k: k, kb: Math.round((String(k).length + (localStorage.getItem(k) || '').length) / 1024) });
      }
      out.allKeys.sort(function (a, b) { return b.kb - a.kb; });
    } catch (e) {}
    try {
      var p = localPayload();
      var ps = p && p.sales;
      out.payload = { type: Array.isArray(ps) ? 'array' : typeof ps, len: Array.isArray(ps) ? ps.length : null,
        firstIsArray: !!(Array.isArray(ps) && ps[0] && Array.isArray(ps[0].items)) };
      out.pushBytes = JSON.stringify(p).length;
    } catch (e) { out.payload = { err: String((e && e.message) || e) } }
    /* الحكم: هل الشكل مفهوم بما يكفي إننا نضغط؟ */
    out.ok = out.type === 'array' && !out.doubleEncoded && out.arrLen === (out.payload && out.payload.len) && out.arrLen > 0;
    return out;
  }


  /* ---------- الحفر جوّه القيمة: إيه اللي واخد الـ٤ ميجا بالظبط؟ ----------
     لكل سجل: كل حقل وحجمه بالبايت، وأكبر حقل بننزل جوّاه لحد ما نوصل للحاجة الكبيرة.
     وكمان: هل في مفتاح تاني في الجهاز فيه مبيعات حقيقية (يعني ده blob ميت؟). */
  function __bytesOf(v) { try { return JSON.stringify(v === undefined ? null : v).length } catch (e) { return -1 } }
  function __descOf(v) {
    if (Array.isArray(v)) return 'array(' + v.length + ')';
    if (v === null) return 'null';
    if (typeof v === 'object') return 'object(' + Object.keys(v).length + ')';
    if (typeof v === 'string') return 'string(' + v.length + ')';
    return typeof v;
  }
  function __walkRecord(rec, idx) {
    var res = { index: idx, type: Array.isArray(rec) ? 'array' : typeof rec, raw: __bytesOf(rec), fields: [], fieldSum: 0, biggest: null };
    if (!rec || typeof rec !== 'object') return res;
    var keys = Object.keys(rec), i, sum = 0;
    for (i = 0; i < keys.length; i++) {
      var k = keys[i], val = rec[k], b = __bytesOf(val);
      sum += b + String(k).length + 4;
      res.fields.push({ k: k, b: b, t: __descOf(val) });
    }
    res.fields.sort(function (a, b2) { return b2.b - a.b; });
    res.fields = res.fields.slice(0, 40);
    res.fieldSum = sum;
    var top = res.fields[0];
    if (top && top.b > 10240) {
      var path = [top.k], cur = rec[top.k], depth = 0;
      while (depth < 4 && cur && typeof cur === 'object') {
        var ks = Object.keys(cur); if (!ks.length) break;
        var best = ks[0], bb = -1, j, x;
        for (j = 0; j < ks.length; j++) { x = __bytesOf(cur[ks[j]]); if (x > bb) { bb = x; best = ks[j] } }
        path.push(best); cur = cur[best]; depth++;
      }
      res.biggest = { path: path.join('.'), type: __descOf(cur), bytes: __bytesOf(cur), preview: (typeof cur === 'string' ? String(cur).slice(0, 48) : null) };
    }
    return res;
  }
  function salesDeep() {
    var out = { key: LS.sales, rawLen: 0, type: 'missing', innerLen: null, inner: false, records: [], recordRaw: 0, recordFieldSum: 0, otherKeys: [], parseErr: '' };
    var raw = null;
    try { raw = localStorage.getItem(LS.sales); } catch (e) { out.parseErr = String((e && e.message) || e) }
    if (raw == null) return out;
    out.rawLen = raw.length;
    var v = null;
    try { v = JSON.parse(raw) } catch (e) { out.type = 'unparsable'; out.parseErr = String((e && e.message) || e); return out }
    out.type = Array.isArray(v) ? 'array' : (typeof v === 'string' ? 'string' : (v && typeof v === 'object' ? 'object' : typeof v));
    var arr = null;
    if (Array.isArray(v)) arr = v;
    else if (typeof v === 'string') { try { var v2 = JSON.parse(v); if (Array.isArray(v2)) { arr = v2; out.inner = true } } catch (e2) {} }
    if (arr) {
      out.innerLen = arr.length;
      for (var i = 0; i < Math.min(3, arr.length); i++) out.records.push(__walkRecord(arr[i], i));
      if (arr[0]) { out.recordRaw = __bytesOf(arr[0]); out.recordFieldSum = out.records[0] ? out.records[0].fieldSum : 0 }
    } else if (v && typeof v === 'object') {
      out.records.push(__walkRecord(v, 0));
      out.recordRaw = __bytesOf(v);
      out.recordFieldSum = out.records[0] ? out.records[0].fieldSum : 0;
    }
    /* هل في مكان تاني فيه فواتير حقيقية؟ */
    try {
      for (var q = 0; q < localStorage.length; q++) {
        var k2 = localStorage.key(q);
        if (!k2 || k2 === LS.sales) continue;
        var val = localStorage.getItem(k2) || '';
        if (val.length < 20000) continue;
        var pv = null; try { pv = JSON.parse(val) } catch (e3) { continue }
        if (Array.isArray(pv) && pv.length && pv[0] && typeof pv[0] === 'object' && (pv[0].invoiceNum || pv[0].items || pv[0].total !== undefined)) {
          out.otherKeys.push({ k: k2, kb: Math.round(val.length / 1024), count: pv.length });
        }
      }
    } catch (e) {}
    return out;
  }


  /* ---------- الإنقاذ (قراءة بس): لو القيمة مش JSON سليم ----------
     بنقرا النص الخام ونحاول نلقط السجلات الكاملة بمسح عمق الأقواس من أول '['، من غير ما
     نكتب أي حاجة ومن غير أي ضغط. الغرض: نعرف فواتيره جوّه الـblob ولا الـblob كلام ميت. */

  /* ---------- v187: الوردية هي اللي واخدة ٤٤٥٦ كيلو، مش المبيعات ----------
     حفر قراءة بس على vetora_shift_v5: الأنواع والأحجام، ولو الحقل الكبير history بنحسب
     التكرار وحجم ما بعد إزالة المكرر — حساب على الذاكرة، مفيش أي كتابة. */

  /* ================= v188: تصليح الوردية =================
     history كانت بتتحمل جوّه بعضها: كل سجل مقفول شايل نسخة من اللي قبله. النتيجة ملف ٤.٤ ميجا
     كل حفظ بيرمي QuotaExceededError، فالتقفيل ما بيتحفظش والوردية القديمة بترجع.
     التصليح: نفرد الشجرة لقائمة واحدة بكل سجل مميز، ونشيل history من جوّه السجلات.
     مفيش سجل بيتشال، ومفيش رقم بيتغيّر — وقبل أي كتابة لازم تكون فيه نسخة أمان متحققة. */
  var __repair = { state: 'idle' };
  function shiftRepairState() { return __repair; }
  function moneyOfRec(r) {
    var out = {};
    if (!r || typeof r !== 'object') return out;
    for (var k in r) {
      if (!Object.prototype.hasOwnProperty.call(r, k)) continue;
      if (!/cash|total|amount|paid|remaining|diff|sales/i.test(k)) continue;
      var v = r[k];
      if (v === null || typeof v === 'number' || typeof v === 'string') out[k] = v;
    }
    return out;
  }
  async function shiftRepair() {
    var raw = null;
    try { raw = localStorage.getItem(LS.shift) } catch (e) { __repair = { state: 'error', why: String((e && e.message) || e) }; return __repair }
    if (raw == null) { __repair = { state: 'empty' }; return __repair }
    var shift = null;
    try { shift = JSON.parse(raw) } catch (e) { __repair = { state: 'unparsable' }; return __repair }
    if (!shift || typeof shift !== 'object' || Array.isArray(shift)) { __repair = { state: 'not-object' }; return __repair }
    /* ١) البوّابة: نسخة أمان متحققة، وإلا مفيش أي حاجة */
    var hash = fnv1a(raw), bytes = raw.length, safe = null;
    try {
      var back = await idbGet('shift-safety-v187');
      safe = (typeof back === 'string') && back.length === bytes && fnv1a(back) === hash;
    } catch (e) { safe = false }
    if (!safe) { safe = (await shiftSafetyCopy()).state === 'ok'; }
    if (!safe) { __repair = { state: 'no-safe-copy', bytes: bytes }; return __repair }
    /* ٢-٣) فرد الشجرة: كل سجل مميز مرة واحدة، ومن غير history جوّاه */
    var seen = {}, flat = [], before = 0, dup = 0, depthMax = 0, moneyBad = null, nested = 0;
    var keyOf = function (e) {
      if (e && e.id != null && String(e.id) !== '') return 'id:' + String(e.id);
      if (e && (e.date != null || e.closedAt != null || e.actualCash != null)) return 'k:' + String(e.date || '') + '|' + String(e.closedAt || '') + '|' + String(e.actualCash == null ? '' : e.actualCash);
      try { return 'h:' + fnv1a(JSON.stringify(e)) } catch (e2) { return 'h:?' }
    };
    var walk = function (arr, depth) {
      if (!Array.isArray(arr) || depth > 64) return;
      if (depth > depthMax) depthMax = depth;
      for (var i = 0; i < arr.length; i++) {
        var e = arr[i];
        if (!e || typeof e !== 'object') continue;
        before++;
        var kids = Array.isArray(e.history) ? e.history : null;
        if (kids) nested++;
        var k = keyOf(e);
        if (!seen[k]) {
          seen[k] = 1;
          var copy = stripNestedHistory(e);
          var m1 = JSON.stringify(moneyOfRec(e)), m2 = JSON.stringify(moneyOfRec(copy));
          if (m1 !== m2 && !moneyBad) moneyBad = { id: copy.id || null, date: copy.date || null };
          flat.push(copy);
        } else dup++;
        if (kids) walk(kids, depth + 1);
      }
    };
    walk(shift.history, 0);
    if (!before || (nested === 0 && dup === 0)) { __repair = { state: 'flat', records: before }; return __repair }
    if (moneyBad) { __repair = { state: 'aborted-money', at: moneyBad, records: before }; return __repair }
    /* ٤) الأرقام */
    var flatShift = {};
    for (var kk in shift) if (Object.prototype.hasOwnProperty.call(shift, kk)) flatShift[kk] = shift[kk];
    flatShift.history = flat;
    var newRaw = JSON.stringify(flatShift);
    var res = { state: 'idle', before: before, after: flat.length, duplicates: dup, nestedRecords: nested, depthMax: depthMax,
      beforeKB: Math.round(bytes / 1024), afterKB: Math.round(newRaw.length / 1024), safe: true };
    /* ٦) الكتابة في بلوك واحد: نشيل القديم الأول عشان ٤.٤ ميجا تتحرر قبل تخصيص الجديد */
    var wrote = false;
    try { localStorage.removeItem(LS.shift); localStorage.setItem(LS.shift, newRaw); wrote = true } catch (e) { wrote = false }
    var back2 = null;
    try { back2 = JSON.parse(localStorage.getItem(LS.shift) || 'null') } catch (e) { back2 = null }
    var ok = wrote && back2 && Array.isArray(back2.history) && back2.history.length === flat.length;
    if (!ok) {
      /* رجوع فوري من الذاكرة */
      try { localStorage.removeItem(LS.shift); localStorage.setItem(LS.shift, raw); res.restored = true } catch (e) { res.restored = false }
      __repair = Object.assign(res, { state: 'restored' });
      return __repair;
    }
    __repair = Object.assign(res, { state: 'done' });
    try { window.dispatchEvent(new CustomEvent('vetora-shift-repaired', { detail: __repair })) } catch (e) {}
    return __repair;
  }


  /* ================= v189: تدقيق الفلوس (قراءة فقط) =================
     بيقارن النسخة الأصلية المتشققة (shift-safety-v187) بعد فردها في الذاكرة، باللي على الجهاز
     دلوقتي: كام سجل فريد كان، وكام موجود، وكام ناقص، وأي حقل فلوس اختلف. مفيش أي كتابة. */
  var MONEY_FIELDS = ['openingCash', 'actualCash', 'expectedCash', 'salesTotal', 'total', 'paid', 'remaining', 'diff', 'cash', 'debts'];
  function __flatHistory(shiftObj) {
    var seen = {}, flat = [], before = 0, dup = 0, depthMax = 0, nested = 0;
    var keyOf = function (e) {
      if (e && e.id != null && String(e.id) !== '') return 'id:' + String(e.id);
      if (e && (e.date != null || e.closedAt != null || e.actualCash != null)) return 'k:' + String(e.date || '') + '|' + String(e.closedAt || '') + '|' + String(e.actualCash == null ? '' : e.actualCash);
      try { return 'h:' + fnv1a(JSON.stringify(e)) } catch (e2) { return 'h:?' }
    };
    var walk = function (arr, depth) {
      if (!Array.isArray(arr) || depth > 64) return;
      if (depth > depthMax) depthMax = depth;
      for (var i = 0; i < arr.length; i++) {
        var e = arr[i];
        if (!e || typeof e !== 'object') continue;
        before++;
        var kids = Array.isArray(e.history) ? e.history : null;
        if (kids) nested++;
        var k = keyOf(e);
        if (!seen[k]) { seen[k] = 1; flat.push({ key: k, rec: stripNestedHistory(e) }) } else dup++;
        if (kids) walk(kids, depth + 1);
      }
    };
    walk(shiftObj && shiftObj.history, 0);
    return { flat: flat, before: before, dup: dup, depthMax: depthMax, nested: nested, keyOf: keyOf };
  }
  function __moneyOf(rec) {
    var out = {};
    for (var i = 0; i < MONEY_FIELDS.length; i++) {
      var f = MONEY_FIELDS[i];
      if (rec && Object.prototype.hasOwnProperty.call(rec, f)) out[f] = rec[f];
    }
    return out;
  }
  /* مقارنة نصّين: الأصل مقابل اللي على الجهاز — نفس القواعد للنسخة الحالية وللنسخة السابقة */
  function __auditAgainst(origRaw, curShift) {
    var origShift = null;
    try { origShift = JSON.parse(origRaw) } catch (e) { return null }
    var orig = __flatHistory(origShift), cur = __flatHistory(curShift);
    var curByKey = {};
    for (var i = 0; i < cur.flat.length; i++) curByKey[cur.flat[i].key] = cur.flat[i].rec;
    var missing = [], diffs = [];
    for (var j = 0; j < orig.flat.length; j++) {
      var o = orig.flat[j], r = o.rec, now = curByKey[o.key];
      if (!now) { missing.push({ id: r.id != null ? r.id : null, date: r.date || null, openingCash: r.openingCash, actualCash: r.actualCash, expectedCash: r.expectedCash }); continue }
      var mo = __moneyOf(r), mn = __moneyOf(now);
      for (var f in mo) { if (!Object.prototype.hasOwnProperty.call(mo, f)) continue; if (String(mo[f]) !== String(mn[f])) diffs.push({ id: r.id != null ? r.id : null, date: r.date || null, field: f, was: mo[f], now: mn[f] }) }
    }
    var cents = function (v) { return Math.round(Number(v || 0) * 100) };
    var sumOf = function (list) { var t = 0; for (var z = 0; z < list.length; z++) t += cents(list[z].rec.actualCash); return t };
    return { original: orig.flat.length, present: cur.flat.length, missing: missing, diffs: diffs,
      totalBefore: sumOf(orig.flat), totalAfter: sumOf(cur.flat), bytes: origRaw.length };
  }
  var __moneyAudit = { state: 'idle' };
  function shiftMoneyAuditState() { return __moneyAudit; }
  async function shiftMoneyAudit() {
    var res = { state: 'idle', original: 0, present: 0, missing: [], diffs: [], safetyBytes: 0, currentBytes: 0, checkedAt: null };
    var curRaw = null;
    try { curRaw = localStorage.getItem(LS.shift) } catch (e) {}
    if (curRaw == null) { __moneyAudit = { state: 'no-current' }; return __moneyAudit }
    res.currentBytes = curRaw.length;
    var safe = null;
    try { safe = await idbGet('shift-safety-v187') } catch (e) { safe = null }
    if (typeof safe !== 'string' || !safe.length) { __moneyAudit = { state: 'no-safety-copy' }; return __moneyAudit }
    res.safetyBytes = safe.length;
    var origShift = null, curShift = null;
    try { origShift = JSON.parse(safe) } catch (e) { __moneyAudit = { state: 'safety-unparsable' }; return __moneyAudit }
    try { curShift = JSON.parse(curRaw) } catch (e) { __moneyAudit = { state: 'current-unparsable' }; return __moneyAudit }
    var orig = __flatHistory(origShift), cur = __flatHistory(curShift);
    res.original = orig.flat.length;
    res.present = cur.flat.length;
    var curByKey = {};
    for (var i = 0; i < cur.flat.length; i++) curByKey[cur.flat[i].key] = cur.flat[i].rec;
    var missing = [], diffs = [];
    for (var j = 0; j < orig.flat.length; j++) {
      var o = orig.flat[j], r = o.rec, now = curByKey[o.key];
      if (!now) {
        missing.push({ id: r.id != null ? r.id : null, date: r.date || null, openingCash: r.openingCash, actualCash: r.actualCash, expectedCash: r.expectedCash });
        continue;
      }
      var mo = __moneyOf(r), mn = __moneyOf(now);
      for (var f in mo) {
        if (!Object.prototype.hasOwnProperty.call(mo, f)) continue;
        if (String(mo[f]) !== String(mn[f])) diffs.push({ id: r.id != null ? r.id : null, date: r.date || null, field: f, was: mo[f], now: mn[f] });
      }
    }
    res.missing = missing;
    res.diffs = diffs;
    /* النسخة السابقة: بتظهر بس لو المفتاح موجود (أول إقلاع بعد التغيير) */
    try {
      var prevRaw = await idbGet('shift-safety-prev');
      if (typeof prevRaw === 'string' && prevRaw.length) {
        var pa = __auditAgainst(prevRaw, curShift);
        if (pa) res.prev = { original: pa.original, present: pa.present, missing: pa.missing, diffs: pa.diffs, totalBefore: pa.totalBefore, totalAfter: pa.totalAfter, bytes: prevRaw.length };
      }
    } catch (e) {}
    /* ٢) عدّ الفريد + التكرار في الحالي + سلسلة الرصيد + الإجمالي قبل/بعد */
    var keysSeen = {}, dupNow = 0;
    for (var q2 = 0; q2 < cur.flat.length; q2++) {
      var kk2 = cur.flat[q2].key;
      if (keysSeen[kk2]) dupNow++; else keysSeen[kk2] = 1;
    }
    res.duplicatedNow = dupNow;
    var cents = function (v) { return Math.round(Number(v || 0) * 100) };
    var sumOf = function (list) { var t = 0; for (var z = 0; z < list.length; z++) t += cents(list[z].rec.actualCash); return t };
    res.totalBefore = sumOf(orig.flat);
    res.totalAfter = sumOf(cur.flat);
    /* السلسلة: كل وردية تقفل بفعلي، واللي بعدها بتفتح بيه. بنرتب زمنيًا ونقارن. */
    var byTime = orig.flat.slice().sort(function (a, b) {
      var ta = Number(a.rec.openedAtMs || 0) || Date.parse(String(a.rec.date || '') + 'T' + String(a.rec.openedAt || '00:00') + ':00Z') || 0;
      var tb = Number(b.rec.openedAtMs || 0) || Date.parse(String(b.rec.date || '') + 'T' + String(b.rec.openedAt || '00:00') + ':00Z') || 0;
      return ta - tb;
    });
    var breaks = [], explained = [];
    for (var c2 = 0; c2 + 1 < byTime.length; c2++) {
      var a2 = byTime[c2].rec, b2 = byTime[c2 + 1].rec;
      if (a2.actualCash == null || b2.openingCash == null) continue;
      /* المتوقع للفتح اللي بعده = اللي اتقفل ناقص اللي اتسحب من الدرج (صفر لو الحقل مش موجود) */
      var wd = cents(a2.cashWithdrawn);
      var expectOpen = cents(a2.actualCash) - wd;
      if (expectOpen !== cents(b2.openingCash)) {
        breaks.push({ fromId: a2.id != null ? a2.id : null, fromDate: a2.date || null, fromCash: a2.actualCash,
          fromWithdrawn: a2.cashWithdrawn == null ? null : a2.cashWithdrawn, expectedOpening: expectOpen / 100,
          toId: b2.id != null ? b2.id : null, toDate: b2.date || null, toOpening: b2.openingCash });
      } else if (wd > 0) {
        explained.push({ fromId: a2.id != null ? a2.id : null, fromDate: a2.date || null, fromCash: a2.actualCash,
          withdrawn: a2.cashWithdrawn, toId: b2.id != null ? b2.id : null, toDate: b2.date || null, toOpening: b2.openingCash });
      }
    }
    res.chainBreaks = breaks;
    res.chainExplained = explained;
    res.chainChecked = Math.max(0, byTime.length - 1);
    res.checkedAt = new Date().toISOString();
    res.state = 'ok';
    __moneyAudit = res;
    return res;
  }

  function shiftDrill() {
    var out = { rawLen: 0, type: 'missing', top: [], history: null, biggest: null, parseErr: '' };
    var raw = null;
    try { raw = localStorage.getItem(LS.shift); } catch (e) { out.parseErr = String((e && e.message) || e) }
    if (raw == null) return out;
    out.rawLen = raw.length;
    var v = null;
    try { v = JSON.parse(raw) } catch (e) { out.type = 'unparsable'; out.parseErr = String((e && e.message) || e); return out }
    out.type = Array.isArray(v) ? 'array' : (typeof v === 'string' ? 'string' : (v && typeof v === 'object' ? 'object' : typeof v));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    var walk = __walkRecord(v, 0);
    out.top = walk.fields.slice(0, 8);
    out.biggest = walk.biggest;
    var h = v.history;
    if (Array.isArray(h)) {
      var seen = {}, dup = 0, uniq = 0, bytesAll = 0, bytesUniq = 0, i;
      var keyOf = function (e) {
        if (!e || typeof e !== 'object') return 'v:' + String(e);
        if (e.id != null && String(e.id) !== '') return 'id:' + String(e.id);
        return 'k:' + String(e.date || '') + '|' + String(e.closedAt || '') + '|' + String(e.actualCash == null ? '' : e.actualCash);
      };
      var uniqList = [];
      for (i = 0; i < h.length; i++) {
        var b = 0; try { b = JSON.stringify(h[i]).length } catch (e) { b = 0 }
        bytesAll += b + 1;
        var k = keyOf(h[i]);
        if (seen[k]) { dup++; continue; }
        seen[k] = 1; uniq++; bytesUniq += b + 1; uniqList.push(h[i]);
      }
      var nestedArr = 0, nestedObj = 0;
      for (i = 0; i < h.length; i++) {
        var e2 = h[i];
        if (!e2 || typeof e2 !== 'object') continue;
        for (var kk in e2) {
          if (!Object.prototype.hasOwnProperty.call(e2, kk)) continue;
          if (Array.isArray(e2[kk])) nestedArr++;
          else if (e2[kk] && typeof e2[kk] === 'object') nestedObj++;
        }
      }
      var biggestEntry = null, biggestEntryBytes = -1;
      for (i = 0; i < h.length; i++) {
        var bb = 0; try { bb = JSON.stringify(h[i]).length } catch (e) { bb = 0 }
        if (bb > biggestEntryBytes) { biggestEntryBytes = bb; biggestEntry = h[i] }
      }
      var inside = biggestEntry ? __walkRecord(biggestEntry, 0) : null;
      out.history = {
        count: h.length, unique: uniq, duplicates: dup, bytesAll: bytesAll, bytesUniq: bytesUniq,
        kbAll: Math.round(bytesAll / 1024), kbUniq: Math.round(bytesUniq / 1024),
        savedKB: Math.round((bytesAll - bytesUniq) / 1024),
        nestedArrays: nestedArr, nestedObjects: nestedObj,
        biggestEntryKB: Math.round(biggestEntryBytes / 1024),
        biggestEntryField: (inside && inside.fields[0]) ? { k: inside.fields[0].k, kb: Math.round(inside.fields[0].b / 1024), t: inside.fields[0].t } : null,
        biggestEntryDeep: inside ? inside.biggest : null,
        first: h.length ? { id: (h[0] && h[0].id) || null, date: (h[0] && h[0].date) || null } : null,
        last: h.length ? { id: (h[h.length - 1] && h[h.length - 1].id) || null, date: (h[h.length - 1] && h[h.length - 1].date) || null } : null,
        idLike: (function () { var n = 0; for (var j = 0; j < h.length; j++) if (h[j] && h[j].id != null && String(h[j].id) !== '') n++; return n })()
      };
    }
    return out;
  }
  /* نسخة أمان للوردية في IndexedDB: بتتكتب وتتقرأ وتتقارن بايت ببايت. مفيش أي كتابة على localStorage. */
  var __shiftSafety = { state: 'idle' };
  var __shiftSafetyPrev = null;
  async function shiftSafetyCopy() {
    var raw = null, __readAt = Date.now();
    try { raw = localStorage.getItem(LS.shift) } catch (e) { __shiftSafety = { state: 'error', why: String((e && e.message) || e) }; return __shiftSafety }
    if (raw == null) { __shiftSafety = { state: 'empty' }; return __shiftSafety }
    try {
      /* تدوير: النسخة اللي كانت موجودة بتتحفظ في shift-safety-prev قبل ما نكتب الجديدة،
         عشان يفضل عندنا الملف اللي قبل آخر إقلاع كمان. */
      try {
        var prev = await idbGet('shift-safety-v187');
        if (typeof prev === 'string' && prev.length && fnv1a(prev) !== fnv1a(raw)) {
          await idbPut('shift-safety-prev', prev);
          __shiftSafetyPrev = { bytes: prev.length, hash: fnv1a(prev) };
        }
      } catch (e0) {}
      await idbPut('shift-safety-v187', raw);
      var back = await idbGet('shift-safety-v187');
      var same = (typeof back === 'string') && back.length === raw.length && fnv1a(back) === fnv1a(raw);
      __shiftSafety = same ? { state: 'ok', kb: Math.round(raw.length / 1024), bytes: raw.length, at: Date.now(), readAt: __readAt }
        : { state: 'mismatch', kb: Math.round(raw.length / 1024), got: (back && back.length) || 0, at: Date.now() };
    } catch (e) {
      __shiftSafety = { state: 'error', why: String((e && e.message) || e), at: Date.now() };
    }
    return __shiftSafety;
  }
  function shiftSafetyState() { return __shiftSafety; }

  function salesSalvage() {
    var out = { rawLen: 0, parseOk: false, parseErr: '', type: 'missing', arrLen: null, innerType: '', innerLen: null,
      recovered: 0, firstId: null, firstDate: null, lastId: null, lastDate: null, firstAt: null, lastEnd: null,
      tailBytes: null, headGarbage: null, scanMs: 0, sample: [] };
    var raw = null;
    try { raw = localStorage.getItem(LS.sales); } catch (e) { out.parseErr = String((e && e.message) || e) }
    if (raw == null) return out;
    out.rawLen = raw.length;
    var v = null;
    try { v = JSON.parse(raw); out.parseOk = true } catch (e) { out.parseOk = false; out.parseErr = String((e && e.message) || e) }
    if (out.parseOk) {
      out.type = Array.isArray(v) ? 'array' : (typeof v === 'string' ? 'string' : (v && typeof v === 'object' ? 'object' : typeof v));
      if (Array.isArray(v)) out.arrLen = v.length;
      if (typeof v === 'string') {
        try { var v2 = JSON.parse(v); out.innerType = Array.isArray(v2) ? 'array' : typeof v2; if (Array.isArray(v2)) out.innerLen = v2.length } catch (e2) { out.innerType = 'unparsable' }
      }
      return out;                     /* سليم: مفيش داعي نمسح حاجة */
    }
    out.type = 'unparsable';
    /* المسح: عمق الأقواس مع احترام النصوص والهروب */
    var t0 = Date.now(), i, depth = 0, inStr = false, esc = false, start = -1, count = 0, firstStart = -1, lastStart = -1, lastEnd = -1;
    var firstObj = null, lastObj = null;
    var opened = false;
    for (i = 0; i < raw.length; i++) {
      var ch = raw.charAt(i);
      if (inStr) {
        if (esc) { esc = false; continue }
        if (ch === '\\') { esc = true; continue }
        if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '[' && !opened) { opened = true; out.headGarbage = i; continue }
      if (!opened) continue;
      if (ch === '{') {
        if (depth === 0) start = i;
        depth++;
        continue;
      }
      if (ch === '}') {
        depth--;
        if (depth === 0 && start >= 0) {
          count++;
          if (firstStart < 0) { firstStart = start; firstObj = [start, i] }
          lastStart = start; lastEnd = i;
          if (out.sample.length < 3) out.sample.push(i - start);
          start = -1;
        }
        continue;
      }
    }
    out.recovered = count;
    out.firstAt = firstStart >= 0 ? firstStart : null;
    out.lastEnd = lastEnd >= 0 ? lastEnd : null;
    out.tailBytes = lastEnd >= 0 ? (raw.length - lastEnd - 1) : raw.length;
    var pick = function (range) {
      if (!range) return null;
      var piece = raw.slice(range[0], range[1] + 1);
      try { return JSON.parse(piece) } catch (e) { return null }
    };
    var f = pick(firstObj), l = pick([lastStart, lastEnd]);
    var grab = function (o, k) {
      if (o && typeof o === 'object' && o[k] != null) return String(o[k]);
      return null;
    };
    out.firstId = grab(f, 'id'); out.firstDate = grab(f, 'date');
    out.lastId = grab(l, 'id'); out.lastDate = grab(l, 'date');
    if (!out.firstId && firstObj) { var p1 = raw.slice(firstObj[0], firstObj[1] + 1); var m1 = p1.match(/"id"\s*:\s*"([^"]{1,60})"/); if (m1) out.firstId = m1[1] }
    if (!out.lastId && lastStart >= 0) { var p2 = raw.slice(lastStart, lastEnd + 1); var m2 = p2.match(/"id"\s*:\s*"([^"]{1,60})"/); if (m2) out.lastId = m2[1] }
    out.scanMs = Date.now() - t0;
    return out;
  }

  function salesAudit() {
    var arr = readJSON(LS.sales, []) || [];
    if (!Array.isArray(arr)) arr = [];
    var n = arr.length, total = 0, i, j;
    try { total = JSON.stringify(arr).length; } catch (e) {}
    var top = {}, lines = 0, dupId = 0, testLike = 0, dates = {}, nums = {}, seenId = {}, seenNum = {};
    var lineTop = {}, derivable = 0;
    for (i = 0; i < n; i++) {
      var s = arr[i]; if (!s || typeof s !== 'object') continue;
      for (var k in s) {
        if (!Object.prototype.hasOwnProperty.call(s, k) || k === 'items') continue;
        var b = 0; try { b = JSON.stringify(s[k]).length; } catch (e) { b = 0; }
        top[k] = (top[k] || 0) + b + k.length + 4;
      }
      if (s.date) dates[s.date] = 1;
      if (s.id) { if (seenId[s.id]) dupId++; else seenId[s.id] = 1; }
      if (s.invoiceNum) { if (seenNum[s.invoiceNum]) {} else seenNum[s.invoiceNum] = 1; }
      if (/اختبار|تجريب|test/i.test(String(s.clientName || '') + ' ' + String(s.invoiceNum || ''))) testLike++;
      var its = Array.isArray(s.items) ? s.items : [];
      var ib = 0; try { ib = JSON.stringify(its).length; } catch (e) {}
      top['items'] = (top['items'] || 0) + ib;
      for (j = 0; j < its.length; j++) {
        var it = its[j]; if (!it || typeof it !== 'object') continue;
        lines++;
        var keys = Array.isArray(it) ? LINE_FIELDS : Object.keys(it);
        for (var q = 0; q < keys.length; q++) {
          var f = keys[q], v2 = Array.isArray(it) ? it[q] : it[f];
          var bb = 0; try { bb = JSON.stringify(v2 === undefined ? null : v2).length; } catch (e) { bb = 0; }
          lineTop[f] = (lineTop[f] || 0) + bb + (Array.isArray(it) ? 1 : String(f).length + 4);
          if (f === 'department' || f === 'subCategory' || f === 'sellMode' || f === 'unitLabel' || f === 'deductKgOrUnits' || f === 'id') derivable += bb + String(f).length + 4;
        }
      }
    }
    var topArr = [];
    for (var kk in top) topArr.push({ f: kk, kb: Math.round(top[kk] / 1024), pct: total ? +(100 * top[kk] / total).toFixed(1) : 0 });
    topArr.sort(function (a, b) { return b.kb - a.kb; });
    var lineArr = [];
    for (var lf in lineTop) lineArr.push({ f: lf, kb: Math.round(lineTop[lf] / 1024) });
    lineArr.sort(function (a, b) { return b.kb - a.kb; });
    return {
      invoices: n, KB: Math.round(total / 1024), avgBytes: n ? Math.round(total / n) : 0,
      lines: lines, distinctDates: Object.keys(dates).length, duplicateIds: dupId,
      testLike: testLike, top: topArr.slice(0, 8), lineTop: lineArr.slice(0, 8),
      derivableKB: Math.round(derivable / 1024), shape: meta.salesShape || 'old',
      mig: meta.salesMig || null, pendingCloud: meta.cloudBackupPending || null
    };
  }
  /* ---------- the migration: backup first, verified, then compact, then prove it ---------- */
  function idbOpen() {
    return new Promise(function (res, rej) {
      try {
        var rq = indexedDB.open('vetora-archive', 2);
        rq.onupgradeneeded = function () {
          try {
            var db = rq.result;
            if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups');
            if (!db.objectStoreNames.contains('sales')) {
              var st = db.createObjectStore('sales', { keyPath: 'id' });
              st.createIndex('date', 'date');
            }
          } catch (e) {}
        };
        rq.onsuccess = function () { res(rq.result) };
        rq.onerror = function () { rej(rq.error || new Error('idb')) };
      } catch (e) { rej(e) }
    });
  }
  function idbPut(k, v) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('backups', 'readwrite');
        tx.objectStore('backups').put(v, k);
        tx.oncomplete = function () { try { db.close() } catch (e) {} res(true) };
        tx.onerror = function () { rej(tx.error || new Error('idb-put')) };
      });
    });
  }
  function idbGet(k) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('backups', 'readonly'), rq = tx.objectStore('backups').get(k);
        rq.onsuccess = function () { try { db.close() } catch (e) {} res(rq.result) };
        rq.onerror = function () { rej(rq.error || new Error('idb-get')) };
      });
    });
  }
  function salesSums(arr) {
    var t = 0, p = 0, r = 0, pay = 0, per = [];
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i] || {};
      t += Math.round(Number(s.total || 0) * 100);
      p += Math.round(Number(s.paid || 0) * 100);
      r += Math.round(Number(s.remaining || 0) * 100);
      per.push(Math.round(Number(s.total || 0) * 100));
      var ps = Array.isArray(s.payments) ? s.payments : [];
      for (var j = 0; j < ps.length; j++) {
        var a = Array.isArray(ps[j]) ? ps[j][1] : (ps[j] && ps[j].amount);
        pay += Math.round(Number(a || 0) * 100);
      }
    }
    return { count: arr.length, total: t, paid: p, remaining: r, payments: pay, per: per };
  }
  function sameSums(a, b) {
    return a.count === b.count && a.total === b.total && a.paid === b.paid && a.remaining === b.remaining &&
      a.payments === b.payments && JSON.stringify(a.per) === JSON.stringify(b.per);
  }
  /* النسخة السحابية المؤجلة: بتتعاد كل إقلاع لحد ما صف يوصل فعلًا ويتقرأ بنفس البصمة */
  var __cloudRetryBusy = false;
  async function retryCloudBackup() {
    if (__cloudRetryBusy) return { state: 'busy' };
    var p2 = meta.cloudBackupPending;
    if (!p2) return { state: 'none' };
    __cloudRetryBusy = true;
    try {
      var raw = await idbGet('sales-pre-' + SALES_SHAPE);
      if (typeof raw !== 'string' || fnv1a(raw) !== p2.hash) { __cloudRetryBusy = false; return { state: 'no-local-copy' } }
      await bkPut({ id: 'sales-pre-' + SALES_SHAPE, day: (new Date()).toISOString().slice(0, 10), at: new Date().toISOString(), reason: 'قبل ضغط الفواتير', payload: { salesRaw: raw } });
      var got = await bkGet('sales-pre-' + SALES_SHAPE);
      var back = got && got.payload && got.payload.salesRaw;
      if (typeof back === 'string' && fnv1a(back) === p2.hash) {
        delete meta.cloudBackupPending;
        if (meta.salesMig) meta.salesMig.cloud = true;
        saveMeta();
        __cloudRetryBusy = false;
        return { state: 'ok' };
      }
      __cloudRetryBusy = false;
      return { state: 'mismatch' };
    } catch (e) { __cloudRetryBusy = false; return { state: 'error', why: String((e && e.message) || e) } }
  }
  /* ---------- v186: أين تذهب الفواتير القديمة ----------
     الخطة بس: بنحسب إيه اللي هيتنقل ولوين، من غير ما نلمس صف واحد. النقل نفسه محتاج
     القارئ يبقى شايف الأرشيف (تقارير + درج)، وده مش هيتفعّل قبل ما يتراجع. */
  function idbSalesPut(rows) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('sales', 'readwrite'), st = tx.objectStore('sales');
        for (var i = 0; i < rows.length; i++) { try { st.put(rows[i]) } catch (e) {} }
        tx.oncomplete = function () { try { db.close() } catch (e) {} res(rows.length) };
        tx.onerror = function () { rej(tx.error || new Error('idb-sales-put')) };
      });
    });
  }
  function idbSalesCount() {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('sales', 'readonly'), rq = tx.objectStore('sales').count();
        rq.onsuccess = function () { try { db.close() } catch (e) {} res(rq.result) };
        rq.onerror = function () { rej(rq.error || new Error('idb-sales-count')) };
      });
    });
  }
  function salesWindow(days) {
    days = Number(days) || 90;
    var arr = readJSON(LS.sales, []) || [];
    if (!Array.isArray(arr)) arr = [];
    var dates = arr.map(function (s) { return String((s && s.date) || '') }).filter(Boolean).sort();
    var last = dates.length ? dates[dates.length - 1] : '';
    var cut = '';
    try { cut = new Date(new Date(last + 'T00:00:00Z').getTime() - days * 86400000).toISOString().slice(0, 10) } catch (e) { cut = '' }
    var keep = [], move = [], i;
    for (i = 0; i < arr.length; i++) {
      var d = String((arr[i] && arr[i].date) || '');
      if (cut && d && d >= cut) keep.push(arr[i]); else move.push(arr[i]);
    }
    var kb = function (x) { try { return Math.round(JSON.stringify(x).length / 1024) } catch (e) { return 0 } };
    return { days: days, lastDay: last, cut: cut, invoices: arr.length, keep: keep.length, move: move.length,
      keepKB: kb(keep), moveKB: kb(move), totalKB: kb(arr),
      keepSums: salesSums(expandSales(keep)), moveSums: salesSums(expandSales(move)) };
  }
  var __migBusy = false;
  async function salesMigrate() {
    if (__migBusy) return { state: 'busy' };
    var raw = null;
    try { raw = localStorage.getItem(LS.sales) || '[]'; } catch (e) { raw = '[]' }
    var arr = [];
    try { arr = JSON.parse(raw) || [] } catch (e) { arr = [] }
    /* الحارس الأول، وقبل أي حالة سابقة: القياس لازم يفسّر أغلب الطول الخام.
       ٢ كيلو مقابل ٤٤٥٦ كيلو = في حاجة جوّه القيمة مش موجودة في السجلات، فمفيش أي لمس. */
    var measured0 = 0; try { measured0 = JSON.stringify(arr).length } catch (e) { measured0 = 0 }
    if (raw.length > 20480 && Array.isArray(arr) && arr.length && measured0 < raw.length * 0.8) {
      meta.salesMig = { state: 'shape-mismatch', at: new Date().toISOString(), rawLen: raw.length, measuredLen: measured0, invoices: arr.length };
      saveMeta();
      return meta.salesMig;
    }
    if (meta.salesShape === SALES_SHAPE) return { state: 'done' };
    /* السحابة كانت مقطوعة: بنعيد المحاولة كل إقلاع، من غير ما نعمل أي حاجة قبل نسخة متحققة */
    __migBusy = true;
    /* شكل مش مفهوم = مفيش أي لمس. ده اللي منع الضغط يشتغل على شكل مش مقيس. */
    var pr = salesProbe();
    if (!pr.ok) {
      meta.salesMig = { state: 'shape-unknown', at: new Date().toISOString(), probe: { type: pr.type, rawLen: pr.rawLen, arrLen: pr.arrLen, doubleEncoded: pr.doubleEncoded, payloadLen: pr.payload && pr.payload.len, parseOk: pr.parseOk } };
      saveMeta();
      __migBusy = false;
      return meta.salesMig;
    }
    if (!Array.isArray(arr) || !arr.length) { __migBusy = false; return { state: 'empty' } }
    var hash = fnv1a(raw), bytes = raw.length;
    var mark = { state: 'started', at: new Date().toISOString(), bytes: bytes, hash: hash, invoices: arr.length };
    meta.salesMig = mark; saveMeta();
    /* ١) نسخة على الجهاز في IndexedDB، ونتأكد إنها اتقرأت بنفس الحجم ونفس البصمة */
    var localOk = false, localWhy = '';
    try {
      await idbPut('sales-pre-' + SALES_SHAPE, raw);
      var back = await idbGet('sales-pre-' + SALES_SHAPE);
      localOk = (typeof back === 'string') && back.length === bytes && fnv1a(back) === hash;
      if (!localOk) localWhy = 'readback-mismatch';
    } catch (e) { localWhy = String((e && e.message) || e) }
    /* ٢) نسخة في جدول vetora_backup في السحابة، بنفس التحقق */
    var cloudOk = false, cloudWhy = '';
    try {
      var bkId = 'sales-pre-' + SALES_SHAPE;
      await bkPut({ id: bkId, day: (new Date()).toISOString().slice(0, 10), at: new Date().toISOString(), reason: 'قبل ضغط الفواتير', payload: { salesRaw: raw } });
      var got = await bkGet(bkId);
      var backRaw = got && got.payload && got.payload.salesRaw;
      cloudOk = (typeof backRaw === 'string') && backRaw.length === bytes && fnv1a(backRaw) === hash;
      if (!cloudOk) cloudWhy = got ? 'readback-mismatch' : 'readback-missing';
    } catch (e) { cloudWhy = String((e && e.message) || e) }
    mark.local = localOk; mark.localWhy = localWhy; mark.cloud = cloudOk; mark.cloudWhy = cloudWhy;
    if (!localOk) {
      /* البوابة الوحيدة: نسخة الجهاز المتحققة. السحابة مش بتمنع أي حاجة */
      mark.state = 'aborted-local';
      mark.at = new Date().toISOString();
      meta.salesMig = mark; saveMeta();
      __migBusy = false;
      return mark;                       /* مفيش أي تحويل: الملف زي ما هو */
    }
    if (!cloudOk) {
      /* السحابة مؤجلة: بنسجّل إنها ناقصة ونحاول تاني كل إقلاع، من غير ما نوقف الضغط */
      meta.cloudBackupPending = { at: new Date().toISOString(), bytes: bytes, hash: hash, why: cloudWhy };
      saveMeta();
    }
    /* ملف أمان كمان في مجلد التنزيلات: نسخة تانية، مش بوّابة */
    var dlOk = false;
    try {
      var blob = new Blob([JSON.stringify(Object.assign({}, localPayload(), { __backupMeta: { at: new Date().toISOString(), app: 'vetora', reason: 'قبل ضغط الفواتير' } }), null, 2)], { type: 'application/json' });
      var u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = 'Vetora-Backup-' + (new Date()).toISOString().slice(0, 10) + '-pre-compaction.json';
      (document.body || document.documentElement).appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(u) } catch (e) {} }, 5000);
      dlOk = true;
    } catch (e) { dlOk = false; }
    mark.downloadRequested = dlOk;
    /* ٣) الضغط، وبعدين إثبات المساواة على نفس الملف */
    try {
      var before = salesSums(arr);
      meta.salesShape = SALES_SHAPE;
      var compact = compactSalesArr(arr);
      var backFull = expandSales(compact);
      var after = salesSums(backFull);
      if (!sameSums(before, after) || backFull.length !== arr.length) {
        meta.salesShape = 'old';
        meta.salesMig = { state: 'rolledback', at: new Date().toISOString(), why: 'sums-differ', before: before, after: after };
        saveMeta(); __migBusy = false;
        return meta.salesMig;
      }
      var written = safeSet(LS.sales, JSON.stringify(compact));
      var onDisk = null;
      try { onDisk = JSON.parse(localStorage.getItem(LS.sales) || 'null') } catch (e) { onDisk = null }
      var diskSums = salesSums(expandSales(Array.isArray(onDisk) ? onDisk : []));
      if (!written || !sameSums(before, diskSums)) {
        safeSet(LS.sales, raw);           /* رجوع للنسخة الأصلية بالحرف */
        meta.salesShape = 'old';
        meta.salesMig = { state: 'rolledback', at: new Date().toISOString(), why: 'disk-verify-failed' };
        saveMeta(); __migBusy = false;
        return meta.salesMig;
      }
      meta.salesMig = { state: 'done', at: new Date().toISOString(), beforeKB: Math.round(bytes / 1024), afterKB: Math.round(JSON.stringify(compact).length / 1024), invoices: arr.length, sums: before, local: localOk, cloud: cloudOk, cloudWhy: cloudWhy, downloadRequested: dlOk, bytes: bytes, pending: !!meta.cloudBackupPending };
      saveMeta();
      __migBusy = false;
      return meta.salesMig;
    } catch (e) {
      try { safeSet(LS.sales, raw) } catch (e2) {}
      meta.salesShape = 'old';
      meta.salesMig = { state: 'rolledback', at: new Date().toISOString(), why: String((e && e.message) || e) };
      saveMeta(); __migBusy = false;
      return meta.salesMig;
    }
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
    /* who works here, with the four-digit code, is published on the shared row: the owner's
       staff list is the only source, an employee device keeps what it received */
    try {
      if (Array.isArray(p.staffList) && p.staffList.length) {
        var __rs = p.staffList.map(rosterRow).filter(function (x) { return !!x; });
        p.staffRoster = __rs;
        writeJSON(LS.staffRoster, __rs);
      } else if (!Array.isArray(p.staffRoster)) {
        p.staffRoster = [];
      }
    } catch (e) {}
    return p;
  }

  function emptyPayload(p) {
    if (!p) return true;
    for (var i = 0; i < ARRAYS.length; i++) if (Array.isArray(p[ARRAYS[i]]) && p[ARRAYS[i]].length) return false;
    return true;
  }

  /* a row this device listed in its last known state and no longer lists was deleted here.
   * "absent" is only evidence of a deletion on the device that made it, so the ids go into
   * meta.tomb (the map the restore path already uses) and travel with the payload: the other
   * devices then drop those rows instead of pushing them back.
   * A save that drops more than two rows at once is a filtered or partial save, not a delete:
   * it records nothing, and the merge's union puts the rows back. Two rows covers the real
   * case (one invoice, one product) and keeps a stale screen from silently tombstoning a
   * batch: a deletion that fails to reach the other device is visible, a wrong tombstone is not. */
  function recordDeletes(base, source, keys) {
    try {
      if (!base || !base.a || !source) return 0;
      var list = keys || ARRAYS, n = 0;
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!Array.isArray(source[c])) continue;           /* not loaded here: not a deletion */
        /* an empty list is a load that has not finished, not a deletion of everything in it */
        if (!source[c].length) continue;
        var have = {}, rows = source[c], j;
        for (j = 0; j < rows.length; j++) { var r = rows[j]; if (r && r.id != null) have[String(r.id)] = 1; }
        var known = base.a[c] || {}, gone = [], id;
        for (id in known) { if (known[id] && !have[String(id)]) gone.push(String(id)); }
        if (!gone.length || gone.length > 2) continue;
        /* a deletion needs a live copy that lost the row and a save that landed on the disk */
        initLive();
        var __live = __liveIds[c] || {}, __kept = [];
        for (j = 0; j < gone.length; j++) if (__live[gone[j]]) __kept.push(gone[j]);
        gone = __kept;
        if (!gone.length) continue;
        var __disk = readJSON(LS[c], null);
        if (Array.isArray(__disk) && !sameIds(__disk, rows)) continue;
        if (!meta.tomb || !meta.tomb.ids) meta.tomb = { at: Date.now(), ids: {} };
        if (!Array.isArray(meta.tomb.ids[c])) meta.tomb.ids[c] = [];
        for (j = 0; j < gone.length; j++) {
          if (meta.tomb.ids[c].indexOf(gone[j]) < 0) { meta.tomb.ids[c].push(gone[j]); n++; }
        }
        if (n) meta.tomb.at = Date.now();
      }
      if (n) { try { saveMeta(); } catch (e) {} }
      return n;
    } catch (e) { return 0; }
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
      var __missA = writeSections(p, ARRAYS, 'نسخة السحابة');
      var __missB = writeSections(p, OBJS, 'نسخة السحابة');
      /* نسخة السحابة ما نزلتش كاملة: ما نعملش reload ولا نقول إن الجهاز بقى متزامن */
      if (__missA.length || __missB.length) return;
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

  /* a reader takes the stock numbers from the shared row: the owner row never holds them */
  function adoptSharedQty(sp) {
    try {
      if (!sp) return;
      var inv = readJSON(LS.inventory, []);
      if (!Array.isArray(inv) || !inv.length) return;
      var patched = attachQty({ inventory: inv }, sp).inventory;
      writeJSON(LS.inventory, patched);
    } catch (e) {}
  }

  /* a device that may only read the shared row must not write the owner's fields back as empty:
     it takes the shared slice and nothing else */
  function adoptSharedSlice(p) {
    try {
      if (!p) return;
      for (var i = 0; i < SHARED_KEYS.length; i++) {
        var k = SHARED_KEYS[i];
        if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
        writeJSON(LS[k], p[k] == null ? null : p[k]);
      }
      meta.dirty = false;
      saveMeta();
      try { window.dispatchEvent(new CustomEvent('vetora-remote-change')); } catch (e) {}
    } catch (e) {}
  }

  /* ---------- merge ---------- */
  // base = what we last knew the server had. Only rows this device actually changed
  // (vs base) are allowed to overwrite the server copy.
  // numbers that move by adding and subtracting (stock left, customer balance): when both devices
  // changed the same row, keep the local row but apply the other device's change on top
  var NUM = { inventory: 'quantity', clients: 'balanceDue' };
  /* ---------- conflicts between two devices, recorded so they can be shown ----------
   * merge() has always resolved a row both devices changed, silently: one side won and nobody
   * was told. The outcome is not changed here - it is written down, kept on this device only
   * (never in the synced payload), and shown on the audit screen. */
  var CONFLICTS_KEY = 'vetora_conflicts_v1';
  function conflictsRead() {
    try { var a = JSON.parse(localStorage.getItem(CONFLICTS_KEY) || '[]'); return Array.isArray(a) ? a : [] } catch (e) { return [] }
  }
  function conflictsWrite(list) {
    try { writeJSON(CONFLICTS_KEY, list.slice(0, 50)); return true } catch (e) { return false }
  }
  var __conflictBatch = [];
  function rowLabel(c, row) {
    if (!row || typeof row !== 'object') return '';
    var v = row.name || row.drug || row.itemName || row.invoiceNum || row.number || row.title || '';
    return String(v || '').slice(0, 60);
  }
  function diffFields(a, b) {
    var out = [], k;
    var skip = { id: 1, updatedAt: 1, foldedAt: 1, at: 1, atMs: 1, createdAt: 1 };
    for (k in a) {
      if (skip[k]) continue;
      if (!Object.prototype.hasOwnProperty.call(a, k)) continue;
      var va = a[k], vb = b[k];
      if (va && vb && typeof va === 'object' && typeof vb === 'object') { if (hash(va) !== hash(vb)) out.push({ k: k, mine: '[تفاصيل]', theirs: '[تفاصيل]' }); continue; }
      if (String(va === undefined ? '' : va) !== String(vb === undefined ? '' : vb)) out.push({ k: k, mine: va === undefined ? '' : va, theirs: vb === undefined ? '' : vb });
      if (out.length >= 6) break;
    }
    return out;
  }
  function noteConflict(collection, lrow, rrow, resolution) {
    try {
      var fields = diffFields(rrow, lrow);
      if (!fields.length) return;
      /* the same pair is merged more than once per sync: one record per row, not one per pass */
      var sig = collection + '|' + String(rrow && rrow.id) + '|' + hash(fields) + '|' + resolution;
      var prev = conflictsRead();
      var last = prev[0];
      if (last && (last.collection + '|' + last.id + '|' + hash(last.fields || []) + '|' + last.resolution) === sig &&
          Date.now() - Date.parse(String(last.at || 0)) < 300000) return;
      for (var bi = 0; bi < __conflictBatch.length; bi++) {
        var b2 = __conflictBatch[bi];
        if ((b2.collection + '|' + b2.id + '|' + hash(b2.fields || []) + '|' + b2.resolution) === sig) return;
      }
      __conflictBatch.push({
        at: new Date().toISOString(),
        collection: collection,
        id: String(rrow && rrow.id != null ? rrow.id : ''),
        label: rowLabel(collection, lrow) || rowLabel(collection, rrow),
        fields: fields,
        resolution: resolution,
        device: String(devId || '')
      });
    } catch (e) {}
  }
  function flushConflicts() {
    if (!__conflictBatch.length) return 0;
    var n = __conflictBatch.length;
    try {
      var list = conflictsRead();
      list = __conflictBatch.concat(list);
      conflictsWrite(list);
      try {
        auditAppend({
          actionType: 'تعارض في صفوف',
          target: __conflictBatch[0].collection,
          details: 'اتحل ' + n + ' صف اتغيروا في نسختين مختلفتين — التفاصيل في شاشة سجل الرقابة',
          severity: 'warning',
          idSuffix: 'conflict'
        });
      } catch (e2) {}
    } catch (e) {}
    __conflictBatch = [];
    return n;
  }

  function merge(remote, local, base) {
    remote = remote || {};
    local = local || {};
    var ba = (base && base.a) || {}, bo = (base && base.o) || {}, bq = (base && base.q) || {};
    /* a device that has never synced has no base to compare against: its own copy of the objects is
       the built-in default, not something anyone entered. The cloud's copy wins there, or a new
       device would push the default profile (with whatever numbers the build carries) over the
       clinic's real one. A device that has synced keeps the old rule exactly. */
    var __freshBase = !base || (Object.keys(ba).length === 0 && Object.keys(bo).length === 0);
    var out = {}, stats = { remoteOnly: 0, localKept: 0, adjusted: 0 };
    var tomb = (meta && meta.tomb && meta.tomb.ids) || null;
    /* a staged deletion counts as dead from the moment the screen marked it: otherwise the merge
     * unions the row straight back from the cloud, the screen shows it again, and the marker is
     * dropped as "cancelled" before any save could confirm it. */
    function dead(c, id) {
      if (tomb && tomb[c] && tomb[c].indexOf && tomb[c].indexOf(id) >= 0) return true;
      try {
        var pend = meta && meta.tombPending && meta.tombPending[c];
        if (pend && pend[String(id)]) {
          var at = Number(pend[String(id)] || 0);
          /* only while this device's own copy already lost the row: a marker whose removal never
             reached the disk is a cancelled or failed action, and hiding the row would be the
             loss this whole change exists to prevent */
          var diskIds = null;
          try { var d = readJSON(LS[c], null); diskIds = Array.isArray(d) ? idsOf(d) : null } catch (eD) { diskIds = null }
          if (at && Date.now() - at < 600000 && diskIds && !diskIds[String(id)]) return true;
        }
      } catch (e) {}
      return false;
    }
    var seal = (meta && meta.seal && meta.seal.c && (Date.now() - Number(meta.seal.at || 0) < 1800000)) ? meta.seal.c : null;
    function sealedRow(c, id) { return (seal && seal[c] && seal[c][id] !== undefined) ? seal[c][id] : null }

    for (var i = 0; i < ARRAYS.length; i++) {
      var c = ARRAYS[i];
      var r = Array.isArray(remote[c]) ? remote[c] : [];
      var l = Array.isArray(local[c]) ? local[c] : [];
      var b = ba[c] || {};
      var lmap = {}, changed = {}, seen = {};
      for (var li = 0; li < l.length; li++) {
        var it = l[li];
        if (it && it.id != null) {
          if (dead(c, it.id)) continue;
          lmap[it.id] = it;
          if (b[it.id] !== hash(it)) changed[it.id] = 1;
        }
      }
      var res = [];
      for (var ri = 0; ri < r.length; ri++) {
        var rit = r[ri];
        if (!rit || rit.id == null) { res.push(rit); continue; }
        if (dead(c, rit.id)) continue;
        /* a row the cloud has is never dropped because this device's copy does not list it:
         * "absent here" is not evidence of a deletion. An incomplete local list (a failed
         * storage write, an app that saved a filtered array, a device that mounted before the
         * first pull) used to delete the other device's row from the cloud and then from the
         * device that recorded it. Deletions travel only through meta.tomb (dead() above). */
        if (changed[rit.id]) {
          var lrow = lmap[rit.id], nf = NUM[c];
          var __sealHash = sealedRow(c, rit.id);
          if (__sealHash !== null && hash(lrow) !== __sealHash && hash(rit) === __sealHash) {
            /* the file's version of this row is what the clinic is meant to hold now */
            res.push(rit); seen[rit.id] = 1; stats.sealKept = (stats.sealKept || 0) + 1; continue;
          }
          var useRemote = rowTs(rit) > rowTs(lrow);
          var pick = Object.assign({}, useRemote ? rit : lrow);
          if (c === 'clients') {
            /* تعديلين متزامنين على نفس العميل من جهازين: الزيارات والحيوانات بتتدمج بالـ id،
               والفايز بيفضل للنسخة الأحدث — بدل ما صف واحد يمسح زيارة كتبها الجهاز التاني */
            var __unionRows = function (first, second) {
              var out2 = [], seen2 = {}, src2 = [].concat(Array.isArray(first) ? first : [], Array.isArray(second) ? second : []);
              for (var u2 = 0; u2 < src2.length; u2++) {
                var row2 = src2[u2];
                if (!row2 || row2.id == null) { out2.push(row2); continue }
                var key2 = String(row2.id);
                if (seen2[key2]) continue;
                seen2[key2] = 1; out2.push(row2);
              }
              return out2;
            };
            var __firstC = useRemote ? rit : lrow, __secondC = useRemote ? lrow : rit;
            pick.visits = __unionRows(__firstC && __firstC.visits, __secondC && __secondC.visits);
            pick.pets = __unionRows(__firstC && __firstC.pets, __secondC && __secondC.pets);
          }
          var __resolved = useRemote ? 'kept-remote' : 'kept-local';
          if (nf && b[rit.id] && b[rit.id] !== hash(rit) && bq[c] && bq[c][rit.id] !== undefined &&
              isFinite(Number(rit[nf])) && isFinite(Number(lrow[nf])) && isFinite(Number(bq[c][rit.id]))) {
            pick[nf] = Math.max(0, Number((Number(rit[nf]) + Number(lrow[nf]) - Number(bq[c][rit.id])).toFixed(2)));
            stats.adjusted++;
            __resolved = 'added';
          }
          /* both sides changed this row: write down what each said and what was kept */
          noteConflict(c, lrow, rit, __resolved);
          res.push(pick); stats.localKept++; seen[rit.id] = 1; continue;
        }
        res.push(rit);
        seen[rit.id] = 1;
      }
      for (var k = 0; k < l.length; k++) {
        var lit = l[k];
        if (!lit || lit.id == null) continue;
        if (dead(c, lit.id)) continue;
        if (seen[lit.id]) continue;
        /* union, not "only what I changed": a row this device holds and the cloud does not is
         * pushed as it stands, so a row that was never in this device's base is not dropped */
        res.push(lit); seen[lit.id] = 1; stats.localKept++;
      }
      // rows the server has that this device never saw
      var localIds = {};
      for (var q = 0; q < l.length; q++) if (l[q] && l[q].id != null) localIds[l[q].id] = 1;
      for (var w = 0; w < res.length; w++) {
        var x = res[w];
        if (x && x.id != null && !localIds[x.id] && !(ba[c] && ba[c][x.id])) stats.remoteOnly++;
      }
      // last line of defence: an empty result never replaces a populated cloud list,
      // unless every row it holds is tombstoned, which is a deletion and must go through
      if (!res.length && r.length) {
        var keepR = [];
        for (var rr = 0; rr < r.length; rr++) { var rw = r[rr]; if (rw && rw.id != null && dead(c, rw.id)) continue; keepR.push(rw); }
        if (keepR.length) { res = keepR; stats.keptRemote = (stats.keptRemote || 0) + 1; }
      }
      out[c] = res;
    }

    try { flushConflicts(); } catch (e6) {}
    for (var oi = 0; oi < OBJS.length; oi++) {
      var o = OBJS[oi], lv = local[o], rv = remote[o], bh = bo['#' + o];
      if (lv == null) { out[o] = rv != null ? rv : lv; continue; }
      if (__freshBase && rv != null) { out[o] = rv; continue; }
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
    /* closing a shift is final on this device: an open copy of the same shift that comes back
     * from the cloud (the owner row never took the close, or a device still holds it open) may
     * not open it again. Only a genuinely newer opening - a shift opened after this close - wins. */
    try {
      var __ls = __freshBase ? null : local.shift, __os = out.shift;
      if (__ls && __os && __ls.isOpen === false && __os.isOpen === true) {
        var __lms = Number(__ls.openedAtMs || 0), __oms = Number(__os.openedAtMs || 0);
        if (!(__oms > __lms)) {
          var __mh = Array.isArray(__ls.history) ? __ls.history.slice() : [];
          var __seen = {};
          for (var __i = 0; __i < __mh.length; __i++) { var __e = __mh[__i]; if (__e && __e.id != null) __seen[String(__e.id)] = 1; }
          var __rh = Array.isArray(__os.history) ? __os.history : [];
          for (var __j = 0; __j < __rh.length; __j++) { var __r2 = __rh[__j]; if (__r2 && __r2.id != null && !__seen[String(__r2.id)]) { __mh.push(__r2); __seen[String(__r2.id)] = 1; } }
          out.shift = Object.assign({}, __ls, { history: __mh });
        }
      }
    } catch (e7) {}

    /* only one shift can be open: the newer opening wins and the clash goes to the audit log */
    try {
      var sv = out.shift, rsh = remote.shift;
      if (sv && rsh && sv.isOpen && rsh.isOpen && Number(sv.openedAtMs || 0) !== Number(rsh.openedAtMs || 0)) {
        var newer = Number(sv.openedAtMs || 0) > Number(rsh.openedAtMs || 0) ? sv : rsh;
        var older = newer === sv ? rsh : sv;
        /* الوردية بقالها `openedOn` من v113. لو الطرفين شايلينه نعرف نقول نفس الجهاز ولا لأ؛
           لو مش موجود (وردية قديمة) مندّعيش حاجة: النص يبقى محايد. */
        var __onA = String(newer.openedOn || ''), __onB = String(older.openedOn || '');
        var __sameDev = (__onA && __onB) ? (__onA === __onB ? 1 : 0) : -1;
        var __sup = supersedeInto(newer, older);
        out.shift = Object.assign({}, newer, { history: __sup.history });
        if (!__sup.added) return { payload: out, stats: stats };
        stats.shiftClash = 1;
        var al = Array.isArray(out.auditLogs) ? out.auditLogs.slice() : [];
        var nd = new Date();
        al.unshift(auditStamp({
          id: 'aud-shift-clash-' + Date.now(),
          date: nd.getFullYear() + '-' + ('0' + (nd.getMonth() + 1)).slice(-2) + '-' + ('0' + nd.getDate()).slice(-2),
          time: nd.toLocaleTimeString('ar-EG'),
          actionType: 'تعارض وردية',
          target: 'الوردية',
          details: 'فيه وردية مفتوحة والوردية القديمة لسه مفتوحة على السحابة (' + (__sameDev === 1 ? 'نفس الجهاز' : (__sameDev === 0 ? 'جهازين مختلفين' : 'مصدر الوردية القديمة مش مسجل')) + ') — اتعتمدت اللي فتحت أحدث (' + String(newer.staffName || '') + ') واتسابت التانية في سجل التقفيل',
          severity: 'warning'
        }));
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
  /* the version column may be missing on a project that has not run sql/01 yet. When a select
   * with `version` comes back 400 we stop asking for a while, but only for a while: the old
   * flag was one-way, so a device that once saw the 400 wrote unguarded for the rest of its
   * life with no symptom. It now asks again on the next sync after VER_RETRY_MS. */
  var VER_RETRY_MS = 10 * 60 * 1000;
  function wsQuery(branch) {
    var ws = workspaceId();
    var verOff = meta.hasVer === false && (Date.now() - Number(meta.verOffAt || 0)) < VER_RETRY_MS;
    var cols = verOff ? 'payload,updated_at' : 'payload,updated_at,version';
    return '?select=' + cols + '&workspace_id=eq.' + encodeURIComponent(ws) + '&branch_id=eq.' + encodeURIComponent(branch || BRANCH) + '&limit=1';
  }
  async function fetchRemote(branch, opts) {
    branch = branch || BRANCH;
    if (branch !== BRANCH_SHARED && !roleAllowedOwner()) throw new Error('الجهاز ده مش مالك — مش مسموح يقرا بيانات المالك');
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var res = await netFetch(tableUrl(wsQuery(branch)), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' }, opts);
    if (!res.ok) {
      // the version column is missing until the SQL migration is run: fall back and remember it
      if (res.status === 400 && meta.hasVer !== false) { meta.hasVer = false; meta.verOffAt = Date.now(); saveMeta(); return fetchRemote(branch, opts); }
      throw new Error('read ' + res.status);
    }
    var rows = await res.json();
    var row = Array.isArray(rows) ? rows[0] : rows;
    if (row && typeof row.version !== 'undefined' && meta.hasVer !== true) { meta.hasVer = true; meta.verOffAt = 0; saveMeta(); }
    if (row && row.payload) {
      row.__meta = absorbMeta(row.payload, branch === BRANCH_SHARED);
      var __stripped = {};
      for (var __k in row.payload) if (__k !== 'devices' && __k !== 'signout') __stripped[__k] = row.payload[__k];
      row.payload = __stripped;
    }
    return row || null;
  }
  /* v195: نفس مكالمة المزامنة بالحرف (توكن بعد التجديد، نفس الرابط، نفس الهيدرز، بوابة الشبكة)
   * عشان سطر التشخيص يقول الرقم اللي التطبيق هياخده فعلًا، مش رقم لطلب تاني.
   * قراءة واحدة، من غير أي كتابة، ومن غير أي توكن في اللي بيرجع. */
  async function syncProbe(opts) {
    opts = opts || {};
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    function el() { return Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - t0) }
    var out = { ok: false, status: null, ms: 0, name: '', message: '', headerNames: [], session: 'missing', refreshed: false, gate: null, host: '', branch: BRANCH, url: '' };
    try { out.gate = netInfo() } catch (e) {}
    var branch = opts.branch || BRANCH;
    out.branch = branch;
    try { out.host = String(cloudCfg().url || '') } catch (e) {}
    // same refusal the real read makes, and the real answer is "this device is not the owner"
    if (branch !== BRANCH_SHARED && !roleAllowedOwner()) {
      out.session = 'not-owner'; out.name = 'NotOwner'; out.message = 'الجهاز مش مالك'; out.ms = el(); return out;
    }
    var before = null; try { before = authSession() } catch (e) {}
    if (!before) { out.session = 'missing'; out.ms = el(); return out }
    var tok = null;
    try { tok = await token() } catch (e) {
      out.session = 'expired'; out.name = 'SessionExpired'; out.message = String((e && e.message) || e); out.ms = el(); return out;
    }
    if (!tok) { out.session = 'missing'; out.ms = el(); return out }
    try { var after = authSession(); out.refreshed = !!(after && String(after.access_token || '') !== String(before.access_token || '')) } catch (e) {}
    out.session = 'ok';
    var h = headers({ Accept: 'application/json' }, tok);
    out.headerNames = Object.keys(h);
    var url = tableUrl(wsQuery(branch));
    var ctrl = null; try { if (window.AbortController) ctrl = new AbortController() } catch (e) {}
    var ms = Number(opts.timeoutMs) || 8000;
    var timedOut = false;
    var to = setTimeout(function () { timedOut = true; try { if (ctrl) ctrl.abort() } catch (e) {} }, ms);
    try {
      var r = await netFetch(url, { headers: h, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      out.ok = !!r.ok; out.status = r.status; out.ms = el();
    } catch (e) {
      out.ms = el();
      out.name = String((e && e.name) || 'Error');
      out.message = String((e && e.message) || e);
      if (timedOut) { out.name = 'TimeoutError'; out.message = 'مهلة ' + Math.round(ms / 1000) + ' ث' }
    } finally { try { clearTimeout(to) } catch (e) {} }
    try { out.gate = netInfo() } catch (e) {}
    return out;
  }
  // the app ignores realtime echoes of its own writes (same updated_by) and, worse, pauses its
  // own saving for a moment when it applies a foreign one, so push under the app's own id
  var appOwner = null;
  async function putRemote(payload, owner, expectVer, branch, rowMissing) {
    branch = branch || BRANCH;
    payload = withMeta(payload, branch === BRANCH_SHARED);
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var stamp = new Date().toISOString();
    var who = owner || appOwner || PUSH_OWNER;
    if (meta.hasVer && expectVer !== null && expectVer !== undefined) {
      // write only if the row is still the version this device read; no match means another device won
      var q = '?workspace_id=eq.' + encodeURIComponent(workspaceId()) + '&branch_id=eq.' + encodeURIComponent(branch) + '&version=eq.' + encodeURIComponent(String(expectVer));
      var res = await netFetch(tableUrl(q), {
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
    if (rowMissing) {
      // nothing on the server yet: a plain insert. no merge-duplicates, so a device that creates
      // the same row first makes this one fail instead of being overwritten by it
      var ins = { workspace_id: workspaceId(), branch_id: branch, payload: payload, updated_at: stamp, updated_by: who };
      if (meta.hasVer) ins.version = 0;
      var r1 = await netFetch(tableUrl(''), {
        method: 'POST',
        headers: headers({ Prefer: 'return=representation' }, tok),
        body: JSON.stringify(ins)
      });
      if (!r1.ok) {
        var t1 = '';
        try { t1 = await r1.text(); } catch (e) {}
        var e1 = new Error('write ' + r1.status + ' ' + t1.slice(0, 160));
        if (r1.status === 409 || r1.status === 400) e1.conflict = true;
        throw e1;
      }
      try { return await r1.json(); } catch (e2) { return true; }
    }
    /* fail closed. Without the version column there is no compare-and-swap, and an
     * unconditional upsert here is what let one stale write overwrite another device's sale.
     * Refusing the write leaves the row alone and keeps meta.dirty set, so the device retries
     * once fetchRemote has healed the flag instead of silently winning the race. */
    var noGuard = new Error('write blocked: no version to check against');
    noGuard.noGuard = true;
    throw noGuard;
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
    /* A wipe pressed on another device must not erase work this device recorded after it without
     * leaving a trace. Nothing is pushed back (that would undo the wipe); the rows are put in a
     * device snapshot and named in the audit log and in a notice the owner has to see. */
    var __lost = {};
    var __lostTotal = 0;
    try {
      var __mine = localPayload();
      for (var wi = 0; wi < ARRAYS.length; wi++) {
        var wc = ARRAYS[wi];
        var keepW = {};
        var inWipe = Array.isArray(p[wc]) ? p[wc] : [];
        for (var wk = 0; wk < inWipe.length; wk++) { if (inWipe[wk] && inWipe[wk].id != null) keepW[inWipe[wk].id] = 1 }
        var mineW = Array.isArray(__mine[wc]) ? __mine[wc] : [];
        var goneW = [];
        for (var wm = 0; wm < mineW.length; wm++) {
          var wrow = mineW[wm];
          if (wrow && wrow.id != null && !keepW[wrow.id]) goneW.push(wrow);
        }
        if (goneW.length) { __lost[wc] = goneW; __lostTotal += goneW.length }
      }
    } catch (e1) { __lost = {}; __lostTotal = 0 }
    var __wipeKey = wipeIdOf(p);
    /* مين عمل المسح: من v113 المسح بيسجل `by: deviceId` جوه __wipeMeta. لو مش موجود (مسح قديم)
       بنقول «من برّه الجهاز ده» بدل ما نخمّن إنه جهاز تاني. */
    var __wipeByDev = String((p && p.__wipeMeta && p.__wipeMeta.by) || '');
    var __wipeBy = __wipeByDev ? (__wipeByDev === String(devId) ? 1 : 0) : -1;
    if (__lostTotal > 0 && __wipeKey && meta.wipeLostFor === __wipeKey) { __lostTotal = 0 }
    if (__lostTotal > 0) {
      try { meta.wipeLostFor = __wipeKey; } catch (e3) {}
      var __snapId = null;
      try {
        var __d0 = new Date();
        __snapId = 'snap-wipe-' + __d0.getTime();
        /* النسخ بقت في IndexedDB وبيملكها بلوك الاسترجاع؛ بنضيف من خلاله مش بالكتابة المباشرة */
        var __snapApi = window.VetoraSnapshots;
        if (__snapApi && typeof __snapApi.add === 'function') {
          __snapApi.add({
            id: __snapId,
            at: __d0.toISOString(),
            day: __d0.getFullYear() + '-' + ('0' + (__d0.getMonth() + 1)).slice(-2) + '-' + ('0' + __d0.getDate()).slice(-2),
            reason: __wipeBy === 1 ? 'قبل استلام مسح من الجهاز ده' : (__wipeBy === 0 ? 'قبل استلام مسح من جهاز تاني' : 'قبل استلام مسح من برّه الجهاز ده'),
            payload: localPayload()
          });
        } else { __snapId = null }
      } catch (e2) { __snapId = null }
      try {
        writeJSON('vetora_wipe_lost_v1', { at: new Date().toISOString(), counts: __lost, total: __lostTotal, snapId: __snapId });
      } catch (e2) {}
      try {
        auditAppend({
          actionType: __wipeBy === 1 ? 'مسح من الجهاز ده' : (__wipeBy === 0 ? 'مسح من جهاز تاني' : 'مسح من برّه الجهاز ده'),
          target: 'الجهاز ده',
          details: 'المسح شال ' + __lostTotal + ' صف كانوا على الجهاز ده (فواتير: ' + ((__lost.sales || []).length) + ')، ومحفوظين في نسخة على الجهاز',
          severity: 'danger',
          idSuffix: 'wipe-adopt'
        });
      } catch (e2) {}
      try { window.dispatchEvent(new CustomEvent('vetora-wipe-lost', { detail: { total: __lostTotal, counts: __lost, snapId: __snapId, by: __wipeBy } })); } catch (e2) {}
    }
    var __missW = writeSections(p, ARRAYS, 'نسخة المسح');
    var __missW2 = writeSections(p, OBJS, 'نسخة المسح');
    if (__missW.length || __missW2.length) return false;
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

  /* a device whose copy of the day is stale (it was switched to employee and back, or it
   * installed later) must not close a shift another device opened after it: the newer
   * opening wins and the stale closed copy is dropped */
  /* a shift that carries a close record with its counted cash is closed for good */
  function closedRecordOf(shift) {
    if (!shift || shift.isOpen !== false) return null;
    var h = Array.isArray(shift.history) ? shift.history : [];
    for (var i = 0; i < h.length; i++) {
      var e = h[i];
      if (e && e.actualCash !== undefined && e.actualCash !== null) return e;
    }
    return null;
  }
  function sameShift(a, b) {
    if (!a || !b) return false;
    var am = Number(a.openedAtMs || 0), bm = Number(b.openedAtMs || 0);
    if (am > 0 && bm > 0) return am === bm;
    return String(a.openedAt || '') === String(b.openedAt || '') && String(a.date || '') === String(b.date || '');
  }
  /* سجل وردية مقفولة مالوش لازمة يشيل history جوّاه: ده اللي بنى الشجرة المتداخلة
     اللي وصلت ٤.٤ ميجا (كل سجل بيحمل نسخة من اللي قبله، مستوى ورا مستوى). */
  function stripNestedHistory(e) {
    if (!e || typeof e !== 'object' || e.history === undefined) return e;
    var c = {};
    for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k) && k !== 'history') c[k] = e[k];
    return c;
  }
  function unionShiftHistory(a, b) {
    var ids = {}, out = [];
    var take = function (arr) {
      for (var i = 0; i < (arr || []).length; i++) {
        var e = stripNestedHistory(arr[i]);
        if (!e) continue;
        var k = e.id != null ? String(e.id) : String(e.date || '') + '|' + String(e.closedAt || '') + '|' + String(e.actualCash);
        if (ids[k]) continue;
        ids[k] = 1; out.push(e);
      }
    };
    take(b); take(a);
    return out;
  }
  /* a shift that loses the "only one shift is open" race is not thrown away: its opening cash
   * and its window go into the closing log as a record with no counted cash (actualCash null),
   * so the money it held is still accounted for and the log never claims a balance it never saw.
   * closedRecordOf() ignores it on purpose, so it can never be read as a real close. */
  function supersedeInto(winner, loser) {
    var hist = unionShiftHistory(winner && winner.history, loser && loser.history);
    var added = false;
    try {
      if (loser && loser.isOpen) {
        var id = 'shf-superseded-' + String(Number(loser.openedAtMs || 0) || Date.now());
        for (var i = 0; i < hist.length; i++) {
          if (!hist[i]) continue;
          if (String(hist[i].id) === id) return { history: hist, added: false };
          /* that opening already has a record of its own (a real counted close, or an earlier
           * supersede): do not write a second, uncounted one for the same day */
          if (Number(hist[i].openedAtMs || 0) > 0 && Number(hist[i].openedAtMs || 0) === Number(loser.openedAtMs || 0)) return { history: hist, added: false };
        }
        var nd = new Date();
        hist.unshift({
          id: id,
          date: String(loser.date || ''),
          openedAt: String(loser.openedAt || ''),
          openedAtMs: Number(loser.openedAtMs || 0),
          openingCash: Number(loser.openingCash || 0),
          closedAt: ('0' + nd.getHours()).slice(-2) + ':' + ('0' + nd.getMinutes()).slice(-2),
          closedAtMs: nd.getTime(),
          actualCash: null,
          expectedCash: null,
          diff: null,
          superseded: true,
          closedBy: 'clash',
          staffName: String(loser.staffName || '')
        });
        added = true;
      }
    } catch (e) {}
    return { history: hist, added: added };
  }
  /* the opening that won is never written as superseded, and no opening gets two lines */
  function pruneSelfSuperseded(shift) {
    try {
      if (shift && Array.isArray(shift.history)) {
        shift.history = shift.history.filter(function (h) {
          return !(h && h.superseded && Number(h.openedAtMs || 0) === Number(shift.openedAtMs || 0));
        });
      }
    } catch (e) {}
    return shift;
  }
  /* الجهاز هو الكاتب الوحيد (قرار ١٧ ديسمبر): وردية مفتوحة بتاريخ النهاردة على الجهاز
   * ما تتستبدلش أبدًا بوردية أقدم جاية من السحابة — لا في الدمج ولا عند الكتابة ولا بعد
   * فشل دفع. دي قاعدة واحدة في مكان واحد، مش ترقيع لكل مسار. */
  function __dayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function localShiftOpenToday(shift) {
    try { return !!(shift && shift.isOpen && String(shift.date || '') === __dayStr()); } catch (e) { return false; }
  }
  /* بيرجّع {payload, repaired}: repaired معناه إن السحابة كانت متأخرة ولازم تتصحح برفع نسخة الجهاز */
  function enforceLocalShift(merged, fresh) {
    try {
      if (!merged || !fresh) return { payload: merged, repaired: false };
      if (!localShiftOpenToday(fresh)) return { payload: merged, repaired: false };
      var ms = merged.shift;
      if (ms && sameShift(ms, fresh)) return { payload: merged, repaired: false };
      /* فتحة أحدث فعلاً على السحابة (مش نفس الوردية): مش بنلغى — دي وردية تانية أحدث */
      if (ms && Number(ms.openedAtMs || 0) > Number(fresh.openedAtMs || 0)) return { payload: merged, repaired: false };
      merged.shift = Object.assign({}, fresh, { history: unionShiftHistory(fresh.history, ms && ms.history) });
      return { payload: merged, repaired: true };
    } catch (e) { return { payload: merged, repaired: false } }
  }

  function keepOpenShift(merged, rowPayload, localShift) {
    var __note = function (why) {
      try {
        var rs0 = rowPayload && rowPayload.shift, ms0 = merged && merged.shift;
        var pick = function (x) { return x ? { isOpen: x.isOpen, date: x.date, openingCash: x.openingCash, openedAtMs: x.openedAtMs } : null };
        window.__vetoraShiftMerge = { why: why, at: Date.now(), device: pick(localShift), merged: pick(ms0), cloud: pick(rs0) };
      } catch (e) {}
    };
    try {
      var rs = rowPayload && rowPayload.shift;
      var ms = merged && merged.shift;
      if (!rs || !ms) return merged;
      var rClosed = closedRecordOf(rs), mClosed = closedRecordOf(ms);
      /* closed is final: once a shift has a close record with its counted cash, a device that
       * still holds it open may not bring it back. It takes the closed copy and its history. */
      if (rClosed && ms.isOpen && sameShift(rs, ms)) {
        merged.shift = Object.assign({}, rs, { history: unionShiftHistory(rs.history, ms.history) });
        __note('cloud-close-same-shift');
        return merged;
      }
      if (mClosed && rs.isOpen && sameShift(ms, rs)) {
        merged.shift = Object.assign({}, ms, { history: unionShiftHistory(ms.history, rs.history) });
        __note('device-close-same-shift');
        return merged;
      }
      /* the screen saves a new day straight to the row while this layer may still hold the old
       * closed copy as its base: a genuinely newer opening on this device must never be replaced
       * by an older closed shift from the row. A close of the SAME shift still wins, above. */
      var ls = localShift;
      if (ls && ls.isOpen && ms && !ms.isOpen && !sameShift(ls, ms) &&
          Number(ls.openedAtMs || 0) > Number(ms.openedAtMs || 0)) {
        merged.shift = Object.assign({}, ls, { history: unionShiftHistory(ls.history, ms.history) });
        return merged;
      }
      /* a close leaves its record in history, not on the current shift: the shift gate writes the
       * close AND opens the new day in one step, so by the time this merge runs the device's own
       * shift is open again and the close is only a row in history. The same-shift rules above
       * look at the current shift and never see it, so a cloud row still holding yesterday open
       * used to win the "earliest opening" rule below and cancel the new day - the gate then came
       * back on every reload with no error. A close newer than the cloud's opening wins. */
      try {
        var __hist = [];
        if (ms && Array.isArray(ms.history)) __hist = __hist.concat(ms.history);
        if (localShift && Array.isArray(localShift.history)) __hist = __hist.concat(localShift.history);
        var __closedSame = null;
        for (var __hi = 0; __hi < __hist.length; __hi++) {
          var __h = __hist[__hi];
          if (!__h || __h.isOpen !== false) continue;
          if (!sameShift(__h, rs)) continue;
          if (!__closedSame || Number(__h.closedAtMs || 0) > Number(__closedSame.closedAtMs || 0)) __closedSame = __h;
        }
        /* اللي بيكسب هو فتحة الجهاز نفسها (localShift) مش نتيجة الدمج: لو الكتابة للسحابة فشلت،
         * الدمج بيرجّع صف السحابة القديم في ms، وساعتها المقارنة معاه كانت بتخلي السحابة تكسب. */
        var __mine = (localShift && localShift.isOpen) ? localShift : (ms && ms.isOpen ? ms : null);
        if (__closedSame && __mine && Number(__mine.openedAtMs || 0) > Number(rs.openedAtMs || 0)) {
          merged.shift = Object.assign({}, __mine, { history: unionShiftHistory(unionShiftHistory(__mine.history, rs.history), [__closedSame]) });
          __note('device-close-in-history');
          return merged;
        }
      } catch (eCS) {}

      /* both open and not the same opening: the day keeps the EARLIEST opening (its window and
         its opening cash are what the morning's sales were rung against) and the later opening is
         recorded once as superseded with its own id */
      if (rs.isOpen && ms.isOpen && !sameShift(rs, ms)) {
        var __early = Number(rs.openedAtMs || 0) <= Number(ms.openedAtMs || 0) ? rs : ms;
        var __late = __early === rs ? ms : rs;
        merged.shift = Object.assign({}, __early, { history: supersedeInto(__early, __late).history });
        __note(__early === rs ? 'earliest=cloud' : 'earliest=device');
        return merged;
      }
      if (!rs.isOpen || ms.isOpen) return merged;
      var hist = Array.isArray(ms.history) ? ms.history : [];
      for (var i = 0; i < hist.length; i++) {
        var e = hist[i];
        if (!e) continue;
        if (rs.openedAtMs && Number(e.openedAtMs || 0) === Number(rs.openedAtMs)) return merged;
        if (e.openedAt && rs.openedAt && String(e.openedAt) === String(rs.openedAt)) return merged;
      }
      if (Number(rs.openedAtMs || 0) > Number(ms.openedAtMs || 0)) merged.shift = rs;
    } catch (e) {}
    /* the opening that won is never written as superseded, and no opening is written twice */
    try {
      var __w = merged && merged.shift;
      if (__w && Array.isArray(__w.history)) {
        __w.history = __w.history.filter(function (h) {
          return !(h && h.superseded && Number(h.openedAtMs || 0) === Number(__w.openedAtMs || 0));
        });
      }
    } catch (eH) {}
    return merged;
  }

  /* read, merge, write only against the version we just read; on a clash re-read and merge again */
  /* An old client (v47 and older) knows only one row: it writes its sale, and its stock
   * number, into the owner row. The new owner device folds that sale into the shared row
   * and takes the same lines off the shared number, so the sale is never stranded and the
   * stock the employee sees matches. Idempotent: a sale already in the shared list is skipped. */
  async function reconcileOrphanSales(mainPayload) {
    if (roleLocal() === 'employee') return 0;
    var srow = await fetchRemote(BRANCH_SHARED);
    if (!srow || !srow.payload) return 0;
    var sp = srow.payload;
    var seen = {};
    (sp.sales || []).forEach(function (x) { if (x && x.id != null) seen[String(x.id)] = 1; });
    var orphans = (mainPayload && Array.isArray(mainPayload.sales) ? mainPayload.sales : []).filter(function (x) {
      return x && x.id != null && !seen[String(x.id)];
    });
    if (!orphans.length) return 0;
    var next = Object.assign({}, sp);
    next.sales = (sp.sales || []).concat(orphans);
    var inv = (sp.inventory || []).map(function (it) { return Object.assign({}, it); });
    var idx = {};
    inv.forEach(function (it, i) { if (it && it.id != null) idx[String(it.id)] = i; });
    orphans.forEach(function (sale) {
      (sale.items || []).forEach(function (line) {
        if (!line || line.id == null) return;
        var i = idx[String(line.id)];
        if (i === undefined) return;
        var qty = Number(line.qty || 0);
        if (!qty) return;
        inv[i].quantity = Math.max(0, Number(inv[i].quantity || 0) - qty);
      });
    });
    next.inventory = inv;
    var body = pickKeys(next, SHARED_KEYS);
    body.roles = Object.assign({}, (sp.roles || {}), syncedRoles || {});
    await putRemote(body, PUSH_OWNER, srow ? srow.version : null, BRANCH_SHARED, !srow);
    return { count: orphans.length, payload: body };
  }

  /* A sale that reaches the shared row for the first time carries its stock deduction in the same
   * write. Doing it after the sale was published left the row holding the sale and the old number,
   * and the later fold found no orphan, so the deduction was never applied at all (V-08). This
   * works off the row the push is about to write against, so it sees exactly the invoices the row
   * does not have yet. */
  function deductFreshSales(source, row) {
    var out = { payload: source, count: 0, ids: [] };
    try {
      if (!source || !Array.isArray(source.sales)) return out;
      var have = {};
      var rowSales = (row && row.payload && Array.isArray(row.payload.sales)) ? row.payload.sales : [];
      for (var i = 0; i < rowSales.length; i++) { if (rowSales[i] && rowSales[i].id != null) have[String(rowSales[i].id)] = 1 }
      var fresh = [], j;
      for (j = 0; j < source.sales.length; j++) {
        var sl = source.sales[j];
        if (sl && sl.id != null && !have[String(sl.id)] && !sl.foldedAt) fresh.push(sl);
      }
      if (!fresh.length) return out;
      var inv = (Array.isArray(source.inventory) ? source.inventory : []).map(function (x) { return Object.assign({}, x) });
      var idx = {};
      for (j = 0; j < inv.length; j++) { if (inv[j] && inv[j].id != null) idx[String(inv[j].id)] = j }
      for (j = 0; j < fresh.length; j++) {
        var items = Array.isArray(fresh[j].items) ? fresh[j].items : [];
        for (var k = 0; k < items.length; k++) {
          var ln = items[k];
          if (!ln || ln.id == null) continue;
          var at = idx[String(ln.id)];
          if (at === undefined) continue;
          var q = Number(ln.qty || 0);
          if (!q) continue;
          inv[at].quantity = Math.max(0, Number(inv[at].quantity || 0) - q);
        }
      }
      var fa = new Date().toISOString();
      var ids = fresh.map(function (x) { return String(x.id) });
      var payload = Object.assign({}, source);
      payload.inventory = inv;
      payload.sales = source.sales.map(function (x) {
        return (x && ids.indexOf(String(x.id)) >= 0 && !x.foldedAt) ? Object.assign({}, x, { foldedAt: fa }) : x;
      });
      return { payload: payload, count: fresh.length, ids: ids };
    } catch (e) { return out }
  }

  /* A restore writes two rows: the owner row and the shared one. Nothing covers both in one
   * transaction, so what has to be made safe is the second write failing. Left alone, the owner
   * row landed restored while the shared row still carried the wipe's own deletions - and the
   * next device that read the two applied those deletions and pushed them back, so the restore
   * deleted itself from the cloud minutes after the owner made it. A restore is therefore
   * written as one unit: whichever row lands first is put back when the other refuses, the
   * device keeps the file and stays dirty, and the cloud is never left holding half a restore. */
  async function writeSharedRowOfRestore(payload) {
    var lastErr = null;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        var srow = null;
        try { srow = await fetchRemote(BRANCH_SHARED) } catch (e0) { srow = null }
        await putRemote(sharedCopy(payload), PUSH_OWNER, srow ? srow.version : null, BRANCH_SHARED, !srow);
        return true;
      } catch (e1) {
        lastErr = e1;
        if (attempt < 2) { try { await new Promise(function (r) { setTimeout(r, 600) }) } catch (e2) {} }
      }
    }
    throw lastErr || new Error('shared row write failed');
  }

  /* put the owner row back to the copy it had before this restore touched it. A workspace whose
   * row did not exist yet has nothing to put back, and nothing to contradict either: with no row
   * there is no wipe sitting in the shared row to delete what was just written. */
  async function undoRestoreOwnerRow(prevRow, branch) {
    if (!prevRow || !prevRow.payload) return true;
    try {
      var cur = await fetchRemote(branch || BRANCH);
      if (!cur) return false;
      await putRemote(prevRow.payload, PUSH_OWNER, cur.version, branch || BRANCH, false);
      return true;
    } catch (e) { return false }
  }

  /* what the clinic holds, as ids per list: the pushed copy carries the device fields too, so a
   * whole-payload hash cannot answer "is this the same clinic?" */
  function rowIds(p) {
    var out = [];
    for (var ci = 0; ci < ARRAYS.length; ci++) {
      var cc = ARRAYS[ci], arr = Array.isArray(p && p[cc]) ? p[cc] : [], ids = [];
      for (var ii = 0; ii < arr.length; ii++) if (arr[ii] && arr[ii].id != null) ids.push(String(arr[ii].id));
      ids.sort();
      out.push(cc + ':' + ids.join(','));
    }
    return out.join('|');
  }

  /* One restore, both rows, or neither: public.vetora_restore does the two writes inside one
   * transaction (docs/restore-all-or-nothing.md). The two-write path left the owner row restored
   * next to a shared row still carrying the wipe's deletions, and the next device deleted the
   * restore. Every answer here is named, so the caller never has to guess what happened. */
  async function restoreBoth(sent) {
    var tok = await token();
    if (!tok) return { ok: false, kind: 'session' };
    var mainRow = null, sharedRow = null;
    try { mainRow = await fetchRemote(BRANCH) } catch (e0) { mainRow = null }
    try { sharedRow = await fetchRemote(BRANCH_SHARED) } catch (e1) { sharedRow = null }
    var body = JSON.stringify({
      p_workspace: workspaceId(),
      p_main: withMeta(sent, false),
      p_main_ver: Number((mainRow && mainRow.version) || 0),
      p_shared: withMeta(sharedCopy(sent), true),
      p_shared_ver: Number((sharedRow && sharedRow.version) || 0)
    });
    var res = null, netErr = null;
    try {
      res = await netFetch(cloudCfg().url + '/rest/v1/rpc/vetora_restore', {
        method: 'POST', headers: headers({}, tok), body: body, cache: 'no-store'
      });
    } catch (e2) { netErr = e2 }
    if (netErr) return await settleRestore(sent);
    if (res.ok) return { ok: true };
    var code = '';
    try { var j = await res.json(); code = String((j && (j.code || j.message)) || '') } catch (e3) {}
    if (res.status === 404 || /PGRST202/.test(code)) return { ok: false, kind: 'missing' };
    if (res.status === 409 || /40001/.test(code)) return { ok: false, kind: 'moved' };
    if (res.status === 403 || /42501/.test(code)) return { ok: false, kind: 'notOwner' };
    if (res.status === 400 && /22023/.test(code)) return { ok: false, kind: 'boundary' };
    if (res.status >= 500) return await settleRestore(sent);
    return { ok: false, kind: 'other', detail: code.slice(0, 120) };
  }

  /* a call that failed without an answer may still have committed. Read both rows and compare
   * them with what was sent: both match means it landed, neither means it did not, one means the
   * cloud holds half a restore and the person has to hear it in those words. */
  async function settleRestore(sent) {
    try {
      var m = await fetchRemote(BRANCH);
      var s = await fetchRemote(BRANCH_SHARED);
      var wantMain = rowIds(sent), wantShared = rowIds(sharedCopy(sent));
      var mainOk = !!(m && m.payload && rowIds(m.payload) === wantMain);
      var sharedOk = !!(s && s.payload && rowIds(s.payload) === wantShared);
      if (mainOk && sharedOk) return { ok: true, settled: 'both' };
      if (!mainOk && !sharedOk) return { ok: false, kind: 'notSent' };
      return { ok: false, kind: 'half', mainOk: mainOk, sharedOk: sharedOk };
    } catch (e) { return { ok: false, kind: 'unknown' } }
  }

  /* a staged deletion becomes real only when the save it rode on left the row out and the row is
   * gone from the disk as well. Anything else (the screen put it back, the write failed, the state
   * update never ran) drops the marker. Markers older than ten minutes expire: no save confirmed
   * them. */
  function settlePendingDeletes(source) {
    var pend = meta.tombPending;
    if (!pend || typeof pend !== 'object') return 0;
    var n = 0, now = Date.now(), left = {};
    for (var c in pend) {
      if (!Object.prototype.hasOwnProperty.call(pend, c) || !pend[c] || typeof pend[c] !== 'object') continue;
      var rows = Array.isArray(source && source[c]) ? source[c] : null;
      var have = idsOf(rows || {});
      var disk = null;
      try { disk = readJSON(LS[c], null) } catch (eD) { disk = null }
      var diskIds = Array.isArray(disk) ? idsOf(disk) : null;
      var keep = {};
      for (var id in pend[c]) {
        if (!Object.prototype.hasOwnProperty.call(pend[c], id)) continue;
        var at = Number(pend[c][id] || 0);
        if (!rows || have[id]) continue;                         /* still in the payload: cancelled */
        if (diskIds && diskIds[id]) {                            /* the removal never reached the disk */
          if (!at || now - at > 600000) continue;                /* an old one with the row still here: expire */
          keep[id] = at;
          continue;
        }
        /* the row is gone from this device's own copy: the deletion is durable, so it travels
           whenever the device next reaches the cloud, however long it was offline */
        if (!meta.tomb || !meta.tomb.ids) meta.tomb = { at: now, ids: {} };
        if (!Array.isArray(meta.tomb.ids[c])) meta.tomb.ids[c] = [];
        if (meta.tomb.ids[c].indexOf(id) < 0) { meta.tomb.ids[c].push(id); n++ }
        meta.tomb.at = now;
      }
      if (Object.keys(keep).length) left[c] = keep;
    }
    meta.tombPending = left;
    try { saveMeta() } catch (eSM) {}
    return n;
  }

  /* استعادة معلّقة مش مؤكدة من صاحب الجهاز: ما تتنفذش لوحدها. الشغل ده هو اللي بيحط
     * pendingReplace (استعادة من ملف أو مسح)؛ لو الفلاج اتكتب من غير ما حد يأكّد، أو من نسخة
     * قديمة مش شايلة `confirmed`، بنوقف ونسأل بدل ما نستبدل صف السحابة بحاجة محدش طلبها. */
  function unconfirmedReplace() {
    var pr = meta && meta.pendingReplace;
    if (!pr) return false;
    return !(pr.confirmed === true || pr.force === true);
  }
  function refuseUnconfirmed() {
    var msg = 'فيه استعادة معلّقة على الجهاز ده من غير تأكيد — مش هتتنفذ لوحدها. افتح «النسخ الاحتياطي والاستعادة» واختار: كمّلها، أو الغيها.';
    setLastError(msg);
    meta.dirty = true;
    try { saveMeta() } catch (eU) {}
    try { setState('pending') } catch (eU) {}
    try {
      window.dispatchEvent(new CustomEvent('vetora-restore-conflict', {
        detail: { unconfirmed: true, at: (meta.pendingReplace && meta.pendingReplace.at) || null }
      }));
    } catch (eU) {}
    var err = new Error(msg);
    err.restoreConflict = true;
    return err;
  }
  async function pushWithRetry(source, branch, opts) {
    branch = branch || BRANCH;
    var shared = branch === BRANCH_SHARED;
    if (opts && opts.restore && unconfirmedReplace()) throw refuseUnconfirmed();
    if (!meta.baseS) meta.baseS = { a: {}, o: {}, q: {} };
    var base = shared ? meta.baseS : meta.base;
    var __deducted = false;
    /* only a save the app made can carry a deletion. A retry, a timed sync or a shared push sends
       state this device already had, and a list that came back short is data loss, not a delete:
       reading it as one is how a missing local copy used to delete the row everywhere (P-03). */
    /* staged markers meet the save that decides them: one whose row is still in the payload was
       cancelled or rolled back and is dropped; one whose row is gone and whose removal reached the
       disk becomes a tombstone now, with this write. */
    /* a save carries no deletion of its own: only a staged marker (recordDelete) and a restore's
       replacement do. A list that is merely shorter than the last one - a filtered screen, a
       half-loaded view, a copy that came back short - is not evidence that anyone deleted a row. */
    if (opts && opts.del) { try { settlePendingDeletes(source) } catch (eSP) {} }
    var deleted = (opts && opts.restore) ? recordDeletes(base, source, shared ? SHARED_KEYS : ARRAYS) : 0;
    var lastErr = null;
    var healed = false;
    for (var attempt = 0; attempt < 4; attempt++) {
      var row = await fetchRemote(branch);
      if (shared && !__deducted) {
        var __dd = deductFreshSales(source, row);
        if (__dd.count) {
          __deducted = true;
          source = __dd.payload;
          try {
            if (writeJSON(LS['inventory'], source.inventory) === false) noteWriteFail(['inventory'], 'كميات المخزن بعد الحفظ على السحابة');
            var __loc = readJSON(LS['sales'], []) || [];
            var __mk = 0, __fa2 = new Date().toISOString();
            for (var __li = 0; __li < __loc.length; __li++) {
              if (__loc[__li] && __dd.ids.indexOf(String(__loc[__li].id)) >= 0 && !__loc[__li].foldedAt) { __loc[__li].foldedAt = __fa2; __mk++ }
            }
            if (__mk && writeJSON(LS['sales'], __loc) === false) noteWriteFail(['sales'], 'المبيعات بعد الحفظ على السحابة');
          } catch (e5) {}
        }
      }
      if (shared && row && row.payload && row.payload.roles) syncedRoles = row.payload.roles;
      var __wid = wipeIdOf(row && row.payload);
      /* the same rule a read already follows: a restore that has not reached the cloud yet means
       * this device's copy is the truth, so a wipe marker sitting on the row is not news */
      if (!shared && !meta.pendingReplace && __wid && __wid !== meta.wipeId) {
        adoptWipe(row);
        return { payload: row.payload, stats: { adoptedWipe: 1 } };
      }
      // a device that holds nothing must never push over a populated cloud row: adopt the cloud copy
      if (!shared && !deleted && emptyPayload(source) && row && !emptyPayload(row.payload)) {
        adoptRemote(row.payload);
        return { payload: row.payload, stats: { adoptedRemote: 1 } };
      }
      if (!shared && meta.pendingReplace) {
        /* a restore that could not reach the cloud (no connection, or the write failed) is
           owed here: the device's copy is the file, so it goes up as the whole row and nothing
           in the cloud is merged back into it.
           But a whole replace deletes whatever another device recorded after the backup was
           taken, and the person who recorded it would never hear about it. So: if the cloud row
           moved after the restore point, stop and let the owner decide. Nothing is written
           until he confirms, and the device stays pending meanwhile. */
        var __pr = meta.pendingReplace || {};
        var __rowAt = row ? Date.parse(String(row.updated_at || '')) : 0;
        var __rAt = Number(__pr.at || 0);
        var __bAt = Number(__pr.backupAt || 0);
        /* the cloud counts as moved if it changed after the backup was taken. A file that does
           not say when it was made leaves us nothing to compare against, so it always asks:
           guessing "nothing changed" is exactly how work disappears without a word. */
        var __moved = __rowAt && (__bAt ? (__rowAt > __bAt + 2000) : true);
        /* the go-ahead holds while the cloud row is still the one he was looking at. Once a later
           write lands on it - another device's sale, a retry that followed our own undo - the
           question is asked again instead of replacing that work without a word. */
        var __forceOk = !!__pr.force && !!__pr.forceAt && !(__rowAt && __rowAt > Number(__pr.forceAt) + 2000);
        if (row && !__forceOk && __moved) {
          /* remember it on the device: a card that only lives in memory is lost on a reload,
             and the owner would be looking at a device that just says "pending" forever */
          try { __pr.conflict = true; __pr.cloudAt = row.updated_at; __pr.why = __bAt ? 'moved' : 'unknown'; meta.pendingReplace = __pr; } catch (e4) {}
          meta.dirty = true;
          try { saveMeta() } catch (e3) {}
          try { setState('pending') } catch (e3) {}
          lastError = 'الاستعادة مستنية موافقتك: فيه شغل اتسجل على السحابة بعد ما النسخة دي اتاخدت';
          try {
            window.dispatchEvent(new CustomEvent('vetora-restore-conflict', {
              detail: { cloudAt: row.updated_at, restoreAt: __rAt }
            }));
          } catch (e3) {}
          var __cErr = new Error('في بيانات اتسجلت على جهاز تاني بعد النسخة الاحتياطية دي');
          __cErr.restoreConflict = true;
          throw __cErr;
        }
        /* One call writes both rows or neither (docs/restore-all-or-nothing.md). The two writes
         * this replaced could leave the owner row restored while the shared row still carried the
         * wipe's deletions, and the next device that read the two deleted the restore. */
        if (unconfirmedReplace()) throw refuseUnconfirmed();
        var __rb = await restoreBoth(source);
        if (__rb.ok) {
          delete meta.pendingReplace;
          meta.base = baseOf(source);
          cacheSet(source);
          meta.dirty = false;
          try { saveMeta(); } catch (e0) {}
          return { payload: source, stats: { replaced: 1, settled: __rb.settled || 'ok' } };
        }
        /* every other answer is named, and none of them claims the restore landed */
        var __rbMsg = 'الاستعادة محلياً بس: ما وصلتش للسحابة — جرّب المزامنة تاني';
        if (__rb.kind === 'moved') {
          __rbMsg = 'الاستعادة مستنية موافقتك: فيه شغل اتسجل على السحابة بعد ما النسخة دي اتاخدت';
          try {
            if (meta.pendingReplace) { meta.pendingReplace.conflict = true; meta.pendingReplace.why = 'moved' }
          } catch (eM) {}
        } else if (__rb.kind === 'missing') {
          __rbMsg = 'الاستعادة محتاجة تحديث قاعدة البيانات (دالة الاستعادة مش موجودة) — ما اتحفظش حاجة';
        } else if (__rb.kind === 'notOwner') {
          __rbMsg = 'الاستعادة للأونر بس — ما اتحفظش حاجة';
        } else if (__rb.kind === 'boundary') {
          __rbMsg = 'الاستعادة اتوقفت: في حقل من حق المالك في بيانات الصف المشترك — ما اتحفظش حاجة';
        } else if (__rb.kind === 'half') {
          __rbMsg = 'الاستعادة ناقصة: صف المالك على السحابة والصف المشترك لسه متأخر — ما تفتحش العيادة من جهاز تاني لحد ما المزامنة تنجح';
        } else if (__rb.kind === 'session') {
          __rbMsg = 'الاستعادة محلياً بس: مفيش جلسة دخول — جرّب تاني بعد ما تسجّل الدخول';
        } else if (__rb.kind === 'other' && __rb.detail) {
          __rbMsg = 'الاستعادة محلياً بس: ' + __rb.detail;
        }
        meta.dirty = true;
        setLastError(__rbMsg);
        try { saveMeta() } catch (eS3) {}
        try {
          if (__rb.kind === 'moved') {
            window.dispatchEvent(new CustomEvent('vetora-restore-conflict', {
              detail: { cloudAt: row ? row.updated_at : null, restoreAt: __pr.at || null }
            }));
          }
        } catch (eD) {}
        var __rbErr = new Error(__rbMsg);
        if (__rb.kind === 'moved') __rbErr.restoreConflict = true;
        throw __rbErr;
        delete meta.pendingReplace;
        meta.base = baseOf(source);
        cacheSet(source);
        meta.dirty = false;
        try { saveMeta(); } catch (e0) {}
        return { payload: source, stats: { replaced: 1 } };
      }
      var rowP = row ? row.payload : null;
      var srcP = source;
      if (shared) { rowP = stripQty(rowP); srcP = stripQty(source); }
      /* a device that has never synced has not changed any of the objects it carries: what it
         holds is the built-in default, not something a person entered. Where the cloud already has
         a copy, that copy stays and the default is not sent up. A value the cloud does not have
         yet is still sent, so a brand-new clinic's own profile does reach it. */
      /* an object this device did not change is not published: the cloud already has it and the
         copy in hand may just be the build's default. "Changed" is judged on the value itself
         against what this device last knew, not on any timing, so a value that became empty or was
         cleared still counts as a change and still goes up. */
      try {
        if (rowP) {
          var __seen = (shared ? meta.seenObjS : meta.seenObj) || {};
          var __keep = {};
          for (var __ki in srcP) __keep[__ki] = srcP[__ki];
          for (var __oi = 0; __oi < OBJS.length; __oi++) {
            var __ok = OBJS[__oi];
            if (rowP[__ok] == null) continue;                     /* the cloud has none: send it */
            var __prev = __seen[__ok];
            var __cur = __keep[__ok] == null ? null : hash(__keep[__ok]);
            if (__prev === undefined) { delete __keep[__ok]; continue; }  /* never seen here: not a change */
            if (__prev === __cur) delete __keep[__ok];            /* unchanged since we knew it */
            /* a value that is still exactly the build's default was never edited by anyone: the
               app hands its defaults over so this is judged on content, not on timing */
            try {
              var __defs = window.__vetoraObjDefaults || {};
              if (__defs[__ok] && __keep[__ok] != null && hash(__keep[__ok]) === hash(__defs[__ok])) { delete __keep[__ok]; continue; }
            } catch (eD2) {}
          }
          srcP = __keep;
        }
      } catch (e9) {}
      var m = merge(rowP, srcP, base);
      var merged = m.payload;
      if (shared) {
        merged = pickKeys(merged, SHARED_KEYS);
        var nextRoles = Object.assign({}, (row && row.payload && row.payload.roles) || syncedRoles || {});
        nextRoles[devId] = meta.roleClaim === 'owner' || meta.roleClaim === 'employee' ? meta.roleClaim : roleLocal();
        merged.roles = nextRoles;
        syncedRoles = nextRoles;
      } else {
        try { merged = foldShared(merged, await fetchRemote(BRANCH_SHARED)); } catch (e) {}
      }
      /* the request body the app hands us can lag the state on screen: the copy in local
       * storage is what the user is looking at, so it decides which shift is the newer one */
      var localNow = null;
      try { localNow = localPayload(); } catch (e) {}
      merged = keepOpenShift(merged, row ? row.payload : null, (localNow && localNow.shift) || (source && source.shift));
      /* نفس القاعدة على مسار الدفع: الجهاز بيفرض ورديته المفتوحة النهاردة على أي صف قديم */
      try {
        var __enfP = enforceLocalShift(merged, (localNow && localNow.shift) || (source && source.shift));
        merged = __enfP.payload;
      } catch (eEP) {}
      var toWrite = merged;
      if (shared) {
        // the row's number stays unless this device changed it since its last shared sync
        try {
          var bsQ = (meta.baseS && meta.baseS.q && meta.baseS.q.inventory) || {};
          var rQ = {}, rinv = (row && row.payload && row.payload.inventory) || [];
          for (var ri2 = 0; ri2 < rinv.length; ri2++) {
            var r2 = rinv[ri2];
            if (r2 && r2.id != null && r2.quantity !== undefined) rQ[String(r2.id)] = r2.quantity;
          }
          var srcQ = {}, sinv = Array.isArray(source && source.inventory) ? source.inventory : [];
          for (var si2 = 0; si2 < sinv.length; si2++) { var s2 = sinv[si2]; if (s2 && s2.id != null && s2.quantity !== undefined) srcQ[String(s2.id)] = s2.quantity; }
          if (Array.isArray(merged.inventory)) {
            merged.inventory = merged.inventory.map(function (it) {
              if (!it || it.id == null) return it;
              var k2 = String(it.id), mineQ = srcQ[k2], rowQ = rQ[k2];
              if (rowQ === undefined) return Object.assign({}, it, mineQ === undefined ? {} : { quantity: mineQ });
              var __intentQ = (meta.qtyIntent && typeof meta.qtyIntent === 'object') ? meta.qtyIntent : {};
              if (__intentQ[k2] !== undefined && isFinite(Number(__intentQ[k2])) && Number(__intentQ[k2]) !== 0) {
                return Object.assign({}, it, { quantity: Number(Math.max(0, Number(rowQ) + Number(__intentQ[k2])).toFixed(2)) });
              }
              return Object.assign({}, it, { quantity: rowQ });
              var b2 = bsQ[k2];
              /* the quantity is carried as a delta, not a value. Two devices that each sold one
                 of the same item while offline used to leave 9 instead of 8: each wrote its own
                 number and the last writer won. The device's own change since it last synced is
                 the delta, and it is applied to whatever the row holds now. A device that has no
                 base yet contributes nothing, so an unknown base can never double a sale. */
              if (mineQ === undefined) return Object.assign({}, it, { quantity: rowQ });
              if (b2 === undefined) return Object.assign({}, it, { quantity: rowQ });
              var __delta = Number(mineQ) - Number(b2);
              if (!isFinite(__delta) || __delta === 0) return Object.assign({}, it, { quantity: rowQ });
              return Object.assign({}, it, { quantity: Number((Number(rowQ) + __delta).toFixed(2)) });
            });
          }
        } catch (e) {}
        toWrite = merged;
      } else {
        toWrite = keepCostFields(stripQty(merged), row ? row.payload : null);
      }
      var mine = shared ? pickKeys(toWrite, SHARED_KEYS) : toWrite;
      var remoteH = row && row.payload ? hash(shared ? pickKeys(row.payload, SHARED_KEYS) : row.payload) : null;
      var __rm = (row && row.__meta) || { devices: [], signout: null };
      var __lm = metaState();
      var __metaDiff = hash({ d: __lm.devices, s: __lm.signout }) !== hash({ d: __rm.devices || [], s: __rm.signout || null });
      if (hash(mine) !== remoteH || __metaDiff) {
        var owner = hash(merged) !== hash(source) ? PUSH_OWNER : null;
        try {
          await putRemote(toWrite, owner, row ? row.version : null, branch, !row);
        } catch (e) {
          if (e && e.conflict) { lastErr = e; continue; }
          /* the write was refused for lack of a version: ask the server for one again, once per
             sync, and write on the next attempt if the column is there now. hasVer back to true
             means "ask"; a 400 puts it back to false and the write stays refused. */
          if (e && e.noGuard && !healed) { healed = true; meta.hasVer = true; meta.verOffAt = 0; try { saveMeta(); } catch (e3) {} continue; }
          throw e;
        }
      }
      /* the base has to be the state that was actually written, not the device's own copy: basing
         it on the device's number is what made the same delta apply twice */
      var newBase = shared ? baseOfLocal(pickKeys(toWrite, SHARED_KEYS), source) : baseOf(source);
      if (shared) meta.baseS = newBase; else meta.base = newBase;
      try { if (shared) meta.seenObjS = seenObjOf(toWrite); else meta.seenObj = seenObjOf(toWrite); saveMeta(); } catch (eSO) {}
      if (shared) {
        try {
          var __givenP = {};
          var __invG = Array.isArray(toWrite && toWrite.inventory) ? toWrite.inventory : [];
          for (var __gi = 0; __gi < __invG.length; __gi++) {
            var __gg = __invG[__gi];
            if (__gg && __gg.id != null && __gg.quantity !== undefined) __givenP[String(__gg.id)] = Number(__gg.quantity);
          }
          meta.qtyGiven = Object.assign({}, meta.qtyGiven || {}, __givenP);
          meta.qtyIntent = {};
          saveMeta();
        } catch (e23) {}
      }
      if (shared && __deducted) {
        /* the screen still holds the pre-deduction number in memory: reload it from the store
           (which now has the deducted one) instead of letting its next save push 10 back */
        try { window.dispatchEvent(new CustomEvent('vetora-old-sale-folded', { detail: { count: 1, qtyChanged: true } })); } catch (e7) {}
        /* the app is told the numbers moved; it reloads itself when it is idle, and until then the
           store already holds the deducted value so its next save carries the same number */
        try { window.__vetoraQtyMoved = Date.now(); } catch (e7) {}
      }
      if (shared && meta.roleClaim) { delete meta.roleClaim; }
      if (!shared) {
        try {
          var rec = await reconcileOrphanSales(merged);
          if (rec && rec.count) {
            /* the fold wrote the deduction to the shared row: this device's stored numbers have to
               become the folded ones, or the screen keeps its own value in memory and the next
               save pushes it straight back over the deduction (V-08) */
            try {
              var fInv = (rec.payload && rec.payload.inventory) || [];
              if (fInv.length && writeJSON(LS['inventory'], fInv) === false) noteWriteFail(['inventory'], 'كميات المخزن بعد الحفظ على السحابة');
              var fIds = rec.ids || [];
              if (fIds.length) {
                var fAt = new Date().toISOString();
                var lsRows = readJSON(LS['sales'], []) || [];
                var mk = 0;
                for (var lx = 0; lx < lsRows.length; lx++) {
                  if (lsRows[lx] && fIds.indexOf(String(lsRows[lx].id)) >= 0 && !lsRows[lx].foldedAt) { lsRows[lx].foldedAt = fAt; mk++ }
                }
                if (mk && writeJSON(LS['sales'], lsRows) === false) noteWriteFail(['sales'], 'المبيعات بعد الحفظ على السحابة');
                if (Array.isArray(merged.sales)) {
                  for (var mx = 0; mx < merged.sales.length; mx++) {
                    if (merged.sales[mx] && fIds.indexOf(String(merged.sales[mx].id)) >= 0) merged.sales[mx].foldedAt = fAt;
                  }
                }
              }
              /* the app is holding the pre-fold numbers in memory: give it a moment and let it
                 reload from the store, which now has the deduction */
              try { window.dispatchEvent(new CustomEvent('vetora-old-sale-folded', { detail: { count: rec.count, qtyChanged: true } })); } catch (e7) {}
              /* نفس حماية تحديث البناء: ممنوع reload وسلة الفاتورة فيها حاجة (بتضيع من الذاكرة) */
              setTimeout(function () { try { if (!meta.dirty && !(posOpen() && !basketEmpty())) location.reload(); } catch (e8) {} }, 2500);
            } catch (e6) {}
            /* the fold landed in the shared row: rebuild this phone's copy from the two rows
             * that now exist, so the owner's own screen shows the folded sale and the new number */
            var mr = null;
            try { mr = await fetchRemote(BRANCH); } catch (e) {}
            var base2 = (mr && mr.payload) ? Object.assign({}, mr.payload) : merged;
            merged = foldShared(base2, { payload: rec.payload });
            try {
              window.dispatchEvent(new CustomEvent('vetora-old-sale-folded', { detail: { count: rec.count } }));
              var idleFor = Date.now() - Number(meta.lastInputMs || 0);
              var focused = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
              if (document.visibilityState !== 'hidden' && !focused && !meta.dirty && idleFor > Number(window.__vetoraIdleMs || 60000)) {
                /* سلة الفاتورة في الذاكرة: رجوع من تاب تاني ما يمسحش اللي بيتكتب */
                if (posOpen() && !basketEmpty()) return;
                setTimeout(function () { try { location.reload(); } catch (e) {} }, 3000);
              }
            } catch (e) {}
          }
        } catch (e) {}
      }
      cacheSet(merged);
      /* a device that pushed a shift the cloud had already closed gets the closed copy back:
       * write it where the app reads it and let the app refresh, so this screen cannot keep
       * showing a day that is already counted and closed. */
      try {
        var msSrc = source && source.shift, mMer = merged && merged.shift;
        if (msSrc && mMer && msSrc.isOpen && !mMer.isOpen && sameShift(msSrc, mMer)) {
          if (writeJSON(LS.shift, mMer) === false) noteWriteFail(['shift'], 'الوردية بعد الحفظ على السحابة');
          saveMeta();
          try { window.dispatchEvent(new CustomEvent('vetora-remote-change')); } catch (e0) {}
        }
      } catch (e1) {}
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
  var lastError = (meta && meta.lastError) ? String(meta.lastError) : '';
  /* a failure that only lives in memory is gone on the next reload, and the device then looks
   * clean while it still owes the cloud a write: keep it in the meta the badge reads at boot */
  function setLastError(msg) {
    /* رسالة «استنى X ثانية» مش نتيجة: ما تكتبش فوق آخر فشل حقيقي */
    if (/backoff/i.test(String(msg || ''))) { netRetryMs = netRetryLeft(); return lastError }
    lastError = String(msg || '');
    try { meta.lastError = lastError || null; saveMeta() } catch (e) {}
    return lastError;
  }
  function clearLastError() {
    if (!lastError && !(meta && meta.lastError)) return;
    lastError = '';
    try { meta.lastError = null; saveMeta() } catch (e) {}
  }
  var remoteOnlyPending = 0;
  var busy = false;

  function fmtTime(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }

  var badgeEl = null, bannerEl = null;
  /* the audit screen says out loud when its own chain does not add up. Detection, not prevention:
     anyone who can change this code can rebuild the chain, so the wording says so. */
  var AUDIT_WHY = { edited: 'سطر اتعدّل', missing: 'سطر اتشال من النص', broken: 'السلسلة مكسورة', tail: 'سطر اتشال من آخر السلسلة', error: 'مش قادر أفحص السجل' };
  function auditBanner() {
    try {
      var host = null, nodes = document.querySelectorAll('h2,h3');
      for (var i = 0; i < nodes.length; i++) {
        if ((nodes[i].textContent || '').indexOf('سجل الرقابة الإدارية') >= 0) { host = nodes[i]; break; }
      }
      var old = document.getElementById('vt-audit-chain');
      if (!host) { if (old) old.remove(); return; }
      var box = (host.closest && host.closest('.space-y-6')) || host.parentNode.parentNode || host.parentNode;
      if (!box) return;
      if (!old) {
        old = document.createElement('div');
        old.id = 'vt-audit-chain';
        old.setAttribute('dir', 'rtl');
        box.insertBefore(old, box.firstChild);
      }
      var v = auditVerify();
      if (v.ok) {
        old.style.cssText = 'margin:0 0 12px;padding:10px 12px;border-radius:12px;border:1px solid #1E498A;background:#0B2545;color:#7CC7FF;font:800 12px/1.7 system-ui';
        old.textContent = 'السجل متسق — كل سلسلة جهاز متطابقة (' + v.count + ' سطر). ده كشف مش منع.';
      } else {
        var p0 = v.problems[0] || {};
        old.style.cssText = 'margin:0 0 12px;padding:10px 12px;border-radius:12px;border:1px solid #b91c1c;background:#3b0d0d;color:#fecaca;font:800 12px/1.7 system-ui';
        old.textContent = 'السجل اتعدّل من برّه التطبيق — ' + (AUDIT_WHY[p0.reason] || 'خلل في السلسلة') + ' عند السطر ' + String(p0.seq || '?') + ' من جهاز ' + String(p0.deviceId || '?') + '. ده كشف مش منع.';
      }
    } catch (e) {}
  }
  /* الشريط (مؤشر الرفع) ما يقعدش فوق أي شريط أو زر فوق: بنقيس آخر حد سفلي ظاهر في الشريط
     الأعلى (وضع المالك، شريط الجهاز للعرض، إشعار الاستعادة، شريط المزامنة، أزرار الدعم
     والاشتراكات) وبننزل تحته. مفيش رقم ثابت: 84px كانت بتعرف وضع المالك لوحده. */
  var APP_VER = 'v118';
  try { window.__vetoraVersion = APP_VER } catch (e0) {}
  function badgeSpan() {
    var w = 320;
    try { if (badgeEl && badgeEl.offsetWidth) w = badgeEl.offsetWidth } catch (e) {}
    return { l: 8, r: 8 + w };
  }
  function topStackBottom(self) {
    var best = 0, vh = (window.innerHeight || 0), cands = [], i, span = badgeSpan();
    try {
      if (document.body && document.body.children) {
        for (i = 0; i < document.body.children.length; i++) cands.push(document.body.children[i]);
      }
      var hs = document.querySelectorAll('header');
      for (i = 0; i < hs.length; i++) cands.push(hs[i]);
    } catch (e1) { return 0 }
    for (i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (!el || el === self || (self && self.contains && self.contains(el))) continue;
      /* أزرارنا إحنا (الدعم والاشتراكات) بتتحرك بالنسبة للشريط، فلو الشريط قاسها هيحصل
         لفّة: الشريط ينزل تحتها، وهي تنزل تحته، وهكذا. القياس للأشرطة الحقيقية بس. */
      if (el.id === 'vt-help-btn' || el.id === 'vt-subs-btn' || el.id === 'vt-support-btn' ||
        el.id === 'vetora-net-panel') continue;
      var st = null;
      try { st = window.getComputedStyle(el) } catch (e2) { continue }
      if (!st || (st.position !== 'fixed' && st.position !== 'sticky')) continue;
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') continue;
      var r = null;
      try { r = el.getBoundingClientRect() } catch (e3) { continue }
      if (!r || r.height <= 0 || r.width <= 0) continue;
      /* مش في الشريط الأعلى، أو طبقة بتغطي الشاشة كلها (مش شريط) */
      if (r.top > 120 || r.height > 220) continue;
      if (r.bottom <= 0 || r.bottom > vh * 0.5) continue;
      /* اللي على اليمين مش فوق الشريط: الشريط في اليسار، وزر «مشكلة؟» في اليمين */
      if (r.right <= span.l || r.left >= span.r) continue;
      if (r.bottom > best) best = r.bottom;
    }
    return best;
  }
  /* الأشرطة الثابتة مش كل الحكاية: الشريط بيقعد فوق عنوان الشاشة أو زر «نهاية اليوم» اللي
     جوه المحتوى. فبعد ما ننزل تحت الأشرطة، بنبص على اللي تحت الشريط فعلاً وننزل لحد ما
     يقف على مساحة فاضية (مش على نص ولا على زر)، وبحد أقصى ٤٨px عشان ما يهربش وسط الصفحة. */
  function blockedAt(y, span) {
    var xs = [span.l + 4, Math.min(span.r - 4, span.l + 160)], k, i, n;
    for (k = 0; k < xs.length; k++) {
      var els = null;
      try { els = document.elementsFromPoint(xs[k], y) } catch (e) { els = null }
      if (!els || !els.length) continue;
      for (i = 0; i < els.length; i++) {
        var el = els[i];
        if (!el) continue;
        if (el === badgeEl || (badgeEl && badgeEl.contains(el))) continue;
        if (el === document.body || el === document.documentElement) break;
        var tag = String(el.tagName || '').toUpperCase();
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' ||
          tag === 'TEXTAREA' || tag === 'LABEL' || tag === 'IMG' || tag === 'svg' || tag === 'SVG') return true;
        for (n = 0; n < el.childNodes.length; n++) {
          var c = el.childNodes[n];
          if (c && c.nodeType === 3 && c.nodeValue && String(c.nodeValue).trim().length > 1) return true;
        }
      }
    }
    return false;
  }
  function topOffset() {
    var b = 0;
    try { b = topStackBottom(badgeEl) } catch (e4) { b = 0 }
    var off = Math.round(b > 0 ? b + 6 : 8);
    try {
      var span = badgeSpan(), vh = window.innerHeight || 0;
      var limit = Math.min(Math.round(vh * 0.4), off + 48), y = off;
      while (y <= limit) {
        if (!blockedAt(y, span)) return y;
        y += 4;
      }
    } catch (e7) {}
    return off;
  }
  try { window.__vetoraTopOffset = topOffset } catch (e5) {}
  var lastTopOffset = -1;
  /* التحذير كان شريط عريض قاعد فوق أول كارت ومش بيختفي. بقى توست محدود العرض، فوق المكدّس،
     بيختفي لوحده في ١٢ ثانية، ومرة واحدة في الجلسة — والحالة الثابتة فاضلة في الشيب. */
  var __syncNoteShown = false;
  function syncNote(state, conf) {
    try {
      var id = 'vt-sync-note', SHOWN = 'vetora_sync_note_shown_v1', el = document.getElementById(id);
      if (state === 'live' || state === 'syncing' || state === 'idle') { if (el && el.parentNode) el.parentNode.removeChild(el); return }
      var already = __syncNoteShown;
      try { if (sessionStorage.getItem(SHOWN) === '1') already = true } catch (e) {}
      if (already) { if (el && el.parentNode) el.parentNode.removeChild(el); return }
      if (!el) {
        el = document.createElement('div');
        el.id = id; el.setAttribute('dir', 'rtl');
        el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;' +
          'z-index:100003;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;' +
          'box-shadow:0 10px 26px rgba(0,0,0,.45);cursor:pointer';
        var close = function () {
          __syncNoteShown = true;
          try { sessionStorage.setItem(SHOWN, '1') } catch (e) {}
          try { if (el && el.parentNode) el.parentNode.removeChild(el) } catch (e) {}
        };
        el.onclick = close;
        document.body.appendChild(el);
        try { if (window.__vetoraBottom) window.__vetoraBottom.raise(el) } catch (e) {}
        setTimeout(close, 12000);
      }
      el.style.background = conf.bg;
      el.style.border = '1px solid ' + conf.bd;
      el.style.color = conf.fg;
      el.textContent = conf.t + (state === 'pending' || state === 'offline'
        ? ' — الشيب فوق بيقول الحالة، والتفاصيل بالضغط عليه'
        : ' — اضغط على الشيب اللي فوق للتفاصيل');
    } catch (e) {}
  }
  function badgePlace() {
    try {
      if (!badgeEl) return;
      var off = topOffset();
      badgeEl.style.top = off + 'px';
      panelPlace();
      /* أزرار الدعم والاشتراكات بتقعد بالنسبة لنفس القياس: أول ما الأساس يتغير بنقولهم */
      if (off !== lastTopOffset) {
        lastTopOffset = off;
        try { window.dispatchEvent(new CustomEvent('vetora-top-changed', { detail: { top: off } })) } catch (e6) {}
      }
    } catch (e) {}
  }
  try { window.addEventListener('vetora-mode-changed', function () { setTimeout(badgePlace, 80) }) } catch (e) {}
  try { window.addEventListener('resize', function () { setTimeout(badgePlace, 60) }) } catch (e) {}
  /* body مش موجود وقت تحميل الملف (السكربت في الهيد)، فالمراقبة بتتظبط بعد ما الصفحة تجهز:
     أي شريط أو زر بيتضاف أو بيتشال بيحرّك الشريط من غير ما نستنى مزامنة */
  function watchBars() {
    try {
      if (!document.body || !window.MutationObserver) return;
      new MutationObserver(function () { badgePlace() }).observe(document.body, { childList: true });
      badgePlace();
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchBars);
  else watchBars();

  /* الخطأ لازم يبقى مقروء من غير الكونسول: الضغط على الشريط بيفتح لوحة فيها آخر مزامنة،
     آخر خطأ بالنص الكامل، والنسخة، وزرار نسخ. */
  var panelEl = null;
  function panelClose() {
    try { if (panelEl) panelEl.remove() } catch (e) {}
    panelEl = null;
  }
  function panelPlace() {
    try {
      if (!panelEl || !badgeEl) return;
      var r = badgeEl.getBoundingClientRect();
      panelEl.style.top = Math.round(r.bottom + 6) + 'px';
      panelEl.style.left = '8px';
    } catch (e) {}
  }
  function panelOpen() {
    panelClose();
    var d = document.createElement('div');
    d.id = 'vetora-net-panel';
    d.setAttribute('dir', 'rtl');
    d.style.cssText = 'position:fixed;z-index:100000;left:8px;top:44px;max-width:min(340px,92vw);background:#061838;color:#E6F1FF;' +
      'border:1px solid #1E498A;border-radius:14px;padding:12px 14px;box-shadow:0 12px 34px rgba(0,0,0,.55);' +
      'font:700 12px/1.9 system-ui,sans-serif;text-align:right';
    var h = document.createElement('div');
    h.textContent = 'حالة المزامنة';
    h.style.cssText = 'font:900 13px/1.6 system-ui;margin-bottom:6px;color:#7CC7FF';
    d.appendChild(h);
    function line(k, v, color) {
      var p = document.createElement('div');
      p.style.cssText = 'margin:2px 0;color:' + (color || '#CBD5E1') + ';word-break:break-word';
      var b = document.createElement('b');
      b.textContent = k + ': ';
      b.style.color = '#94B8E8';
      p.appendChild(b);
      p.appendChild(document.createTextNode(String(v == null || v === '' ? '—' : v)));
      d.appendChild(p);
      return p;
    }
    line('آخر مزامنة ناجحة', fmtTime(lastSync));
    line('آخر خطأ', lastError || 'مفيش', lastError ? '#FDA4AF' : '#6EE7B7');
    line('النسخة', APP_VER);
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin-top:10px';
    var cp = document.createElement('button');
    cp.textContent = 'نسخ التفاصيل';
    cp.style.cssText = 'flex:1;background:#0077FF;color:#fff;border:0;border-radius:9px;padding:7px 10px;font:800 11px system-ui;cursor:pointer';
    cp.onclick = function () {
      var txt = 'آخر مزامنة: ' + fmtTime(lastSync) + '\nآخر خطأ: ' + (lastError || 'مفيش') + '\nالنسخة: ' + APP_VER;
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt); } catch (e) {}
      cp.textContent = 'اتنسخ';
    };
    var cl = document.createElement('button');
    cl.textContent = 'إغلاق';
    cl.style.cssText = 'flex:0 0 auto;background:transparent;color:#94B8E8;border:1px solid #1E498A;border-radius:9px;padding:7px 10px;font:800 11px system-ui;cursor:pointer';
    cl.onclick = panelClose;
    row.appendChild(cp);
    row.appendChild(cl);
    d.appendChild(row);
    document.body.appendChild(d);
    panelEl = d;
    panelPlace();
    setTimeout(function () {
      try {
        document.addEventListener('click', function once(ev) {
          if (!panelEl) return;
          if (panelEl.contains(ev.target) || (badgeEl && badgeEl.contains(ev.target))) return;
          document.removeEventListener('click', once);
          panelClose();
        });
      } catch (e) {}
    }, 0);
  }
  function ui() {
    try {
      if (!document.body) return;
      auditBanner();
      if (!badgeEl) {
        badgeEl = document.createElement('div');
        badgeEl.id = 'vetora-net-badge';
        badgeEl.style.cssText = 'position:fixed;z-index:45;top:8px;left:8px;display:flex;align-items:center;gap:5px;' +
          'padding:3px 8px;border-radius:999px;font:700 10.5px/1.3 Cairo,system-ui,sans-serif;direction:rtl;' +
          'max-width:min(46vw,220px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
          'box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:default;user-select:none;border:1px solid transparent;' +
          'transition:background .2s,color .2s;opacity:.92';
        document.body.appendChild(badgeEl);
        badgeEl.style.cursor = 'pointer';
        badgeEl.onclick = function () { try { if (panelEl) panelClose(); else panelOpen() } catch (e) {} };
      }
      /* النشاط الحالي (state) حاجة، وآخر نتيجة حقيقية حاجة تانية: محاولة جديدة ما تمحيش فشل
       * لسه ما اتحلّش — الشارة بتفضل تقول فشل لحد ما طلب ينجح فعلًا. */
      var st = (state === 'pending' && navigator.onLine === false) ? 'offline' : state;
      if (lastError && (st === 'syncing' || st === 'live')) st = 'error';
      var conf = {
        live: { s: 'كله متزامن', t: 'كله متزامن', bg: 'rgba(16,185,129,.16)', bd: 'rgba(16,185,129,.5)', fg: '#6ee7b7', dot: '#10b981' },
        syncing: { s: 'بيزامن', t: 'بيزامن — استنى لحظة', bg: 'rgba(59,130,246,.16)', bd: 'rgba(59,130,246,.5)', fg: '#93c5fd', dot: '#3b82f6' },
        offline: { s: 'أوفلاين', t: 'أوفلاين — فيه حاجة لسه ما اترفعتش', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        pending: { s: 'مش متزامن', t: 'فيه حاجة لسه ما اترفعتش', bg: 'rgba(245,158,11,.16)', bd: 'rgba(245,158,11,.5)', fg: '#fcd34d', dot: '#f59e0b' },
        error: { s: 'المزامنة فيها مشكلة', t: 'فيه حاجة لسه ما اترفعتش — المزامنة فيها مشكلة', bg: 'rgba(244,63,94,.16)', bd: 'rgba(244,63,94,.5)', fg: '#fda4af', dot: '#f43f5e' },
        idle: { s: 'لسه بيبدأ', t: 'لسه بيبدأ', bg: 'rgba(148,163,184,.14)', bd: 'rgba(148,163,184,.45)', fg: '#cbd5e1', dot: '#94a3b8' }
      }[st] || null;
      if (!conf) return;
      badgePlace();
      badgeEl.style.background = conf.bg;
      badgeEl.style.borderColor = conf.bd;
      badgeEl.style.color = conf.fg;
      /* الشيب بيقعد ثابت على الشاشة، فالنص بتاعه قصير: الجملة الكاملة مكانها التوست واللوحة */
      badgeEl.innerHTML = '<span style="width:7px;height:7px;border-radius:50%;background:' + conf.dot + ';display:inline-block"></span>' +
        '<span>' + (conf.s || conf.t) + '</span>' +
        '<span style="opacity:.65;font-weight:600"> · ' + fmtTime(lastSync) + '</span>';
      badgeEl.title = 'آخر مزامنة: ' + fmtTime(lastSync) + '\nآخر خطأ: ' + (lastError || 'مفيش') +
        '\nالنسخة: ' + APP_VER + '\n(اضغط للتفاصيل)';
      if (panelEl) panelOpen();
      syncNote(st, conf);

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
          bannerEl.appendChild(document.createElement('span')).textContent = 'في بيانات على السحابة مش على الجهاز ده';
          bannerEl.appendChild(btn);
          document.body.appendChild(bannerEl);
        }
      } else if (bannerEl) {
        bannerEl.remove(); bannerEl = null;
      }
    } catch (e) {}
  }
  function setState(s) {
    /* stock numbers restored from a file that have not reached the shared row yet mean the device
       is not in sync, whichever path is asking: never paint "live" over that */
    if (s === 'live' && meta && meta.qtyPending) { s = 'pending'; meta.dirty = true }
    state = s; ui();
  }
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
    /* the first-run screen owns the device until it is done: the app behind it still holds its
       built-in defaults in memory, and a save from there would publish them over what the person
       just typed. Only the setup's own writes go out meanwhile. */
    try {
      if (window.__vetoraFirstRunActive && !window.__vetoraFirstRunPush) { meta.dirty = true; saveMeta(); return; }
    } catch (eFR) {}
    if (busy) return;
    if (restoring) return;
    if (!origFetch) return;
    if (!online()) { meta.dirty = true; saveMeta(); setState('pending'); return; }
    /* جهاز في وضع العرض فقط: بيقرا من السحابة ومش بيرفع أي حاجة. جهاز بيتفرج على
       الأرقام مكانش المفروض يقدر يكتب نسخته القديمة فوق نسخة العيادة. */
    var __ro = false;
    try { __ro = !!window.__vetoraReadonly } catch (e) { __ro = false }
    /* a device that is not the clinic device reads and never writes: it must not push a payload,
       so nothing it does can reach the cloud, and it never becomes the source of a merge */
    var __clinicDev = isClinicDevice();
    if (__ro || !__clinicDev) {
      busy = true;
      setState('syncing');
      try {
        /* an employee device may not read the owner row: it reads the shared one instead */
        var __brRo = roleAllowedOwner() ? BRANCH : BRANCH_SHARED;
        var __rowRo = await fetchRemote(__brRo);
        if (__rowRo && __rowRo.payload) {
          if (__brRo === BRANCH_SHARED) adoptSharedSlice(__rowRo.payload);
          else {
            adoptRemote(__rowRo.payload);
            /* the owner row carries no stock quantities on purpose: the number lives on the
               shared row. A device that only reads used to show every quantity empty until it
               folded the shared copy, so it folds it here. */
            try {
              var __sro = await fetchRemote(BRANCH_SHARED);
              if (__sro && __sro.payload) adoptSharedQty(__sro.payload);
            } catch (eQ) {}
          }
        }
        meta.dirty = false; saveMeta();
        lastError = !__clinicDev
          ? ('الجهاز ده للعرض بس — التعديل من جهاز العيادة' + (clinicInfo().label ? ' (' + clinicInfo().label + ')' : ''))
          : '';
        setState('live');
      } catch (eRo) {
        if (isBackoffErr(eRo)) { netRetryMs = netRetryLeft() }
        else {
          lastError = (!__clinicDev ? 'عرض فقط: ' : 'قراءة فقط: ') + String(eRo && eRo.message ? eRo.message : eRo);
          setState('pending');
        }
      } finally { busy = false }
      return;
    }
    busy = true;
    setState('syncing');
    try {
      if (guardWorkspace()) { meta.dirty = false; saveMeta(); setState('live'); return; }
      var local = localPayload();
      var m;
      /* a restore or a wipe is a deliberate replacement: the rows it drops are deletions, and this
         sync is the only push that carries them, so it may record them like a save does */
      var __del = !!meta.pendingReplace;
      var __restore = !!meta.pendingReplace;
      if (roleLocal() === 'employee') {
        m = await pushWithRetry(sharedCopy(local), BRANCH_SHARED, { del: __del, restore: __restore });
      } else {
        m = await pushWithRetry(local, BRANCH, { del: __del, restore: __restore });
        if (!(m && m.stats && (m.stats.adoptedWipe || m.stats.adoptedRemote))) {
          var __sharedFailed = false;
          try {
            var __lp = localPayload();
            if (meta.qtyPending) {
              var __pq = meta.qtyPending, __hit = 0;
              __lp = Object.assign({}, __lp);
              __lp.inventory = (Array.isArray(__lp.inventory) ? __lp.inventory : []).map(function (x) {
                if (x && x.id != null && __pq[String(x.id)] !== undefined) { __hit++; return Object.assign({}, x, { quantity: __pq[String(x.id)] }) }
                return x;
              });
              if (__hit) meta.__qtyApplied = 1;
            }
            await pushWithRetry(sharedCopy(__lp), BRANCH_SHARED, { del: __del, restore: __restore });
            if (meta.__qtyApplied) { delete meta.qtyPending; delete meta.__qtyApplied; saveMeta() }
          } catch (e2) {
            /* a restored stock number that did not land, or a shared push that failed, keeps the
               device dirty: the row stays behind with nothing else to retry it, and the badge must
               not claim everything is in sync while it is not (V-06, V-07) */
            __sharedFailed = true;
            /* backoff مش فشل حقيقي: ما يكتبش فوق رسالة الخطأ اللي الشخص محتاج يشوفها */
            if (isBackoffErr(e2)) { netRetryMs = netRetryLeft() } else {
              setLastError('الصف المشترك: ' + String(e2 && e2.message ? e2.message : e2));
            }
            if (meta.qtyPending) { meta.dirty = true; saveMeta() }
          }
          if (meta.qtyPending) { meta.dirty = true; saveMeta() }
        }
        // keep the owner-only sections on this phone in step with the row it just merged
        // (a device that was switched to employee and back has them only in the cloud)
        try {
          var mp = (m && m.payload) || {};
          for (var oi = 0; oi < OWNER_KEYS.length; oi++) {
            var ok = OWNER_KEYS[oi];
            if (Array.isArray(mp[ok]) && mp[ok].length) writeJSON(LS[ok], mp[ok]);
          }
        } catch (e3) {}
      }
      lastSync = new Date().toISOString();
      meta.lastSync = lastSync;
      meta.dirty = false;
      /* the tombstone outlives the push on purpose: a screen that was open during the
       * restore can still write its old rows afterwards, and only the tombstone stops them
       * from coming back. Ids are unique, so an old id never returns legitimately; the list
       * is pruned by age (30 days) and capped so it cannot grow without bound. */
      try {
        if (meta.seal && Date.now() - Number(meta.seal.at || 0) > 30000) { delete meta.seal }
      } catch (e) {}
      try {
        if (meta.tomb) {
          var __tAge = Date.now() - Number(meta.tomb.at || 0);
          if (__tAge > 2592000000) { delete meta.tomb }
          else {
            var __tTotal = 0, __tk;
            for (__tk in meta.tomb.ids) { if (meta.tomb.ids[__tk]) __tTotal += meta.tomb.ids[__tk].length }
            if (__tTotal > 800) { meta.tomb.at = Date.now(); meta.tomb.ids = {} }
          }
        }
      } catch (e) {}
      // our own write moves the stamp too: take the new one straight away, so the watcher
      // never mistakes our own save for another device's
      try {
        var __rr = await fetchRemote();
        if (__rr) meta.stamp = String(__rr.updated_at || '') + '|' + String(__rr.version === undefined || __rr.version === null ? '' : __rr.version);
      } catch (e) {}
      remoteOnlyPending = m.stats.remoteOnly || 0;
      if (typeof __sharedFailed !== 'undefined' && __sharedFailed) meta.dirty = true;
      saveMeta();
      setState('live');
      if (!(typeof __sharedFailed !== 'undefined' && __sharedFailed)) clearLastError();
    } catch (e) {
      /* «استنى X ثانية وبعدين جرّب» مش فشل: لو كتبناه فوق الخطأ الحقيقي، الرسالة اللي الشخص
       * محتاج يشوفها بتختفي وتظهر بدالها كلمة backoff، والشاشة تفضل تترعش بين حالتين. */
      if (isBackoffErr(e)) {
        netRetryMs = netRetryLeft();
        return;
      }
      netRetryMs = 0;
      setLastError(String(e && e.message ? e.message : e));
      meta.dirty = true;
      saveMeta();
      /* a write held back because it has no version to check against is not a failure the
         owner can act on: the change is saved here and retried, so it reads as pending */
      setState((e && (e.noGuard || e.restoreConflict)) ? 'pending' : (online() ? 'error' : 'pending'));
    } finally {
      busy = false;
      ui();
    }
  }

  function fakeOk() {
    return new Response(JSON.stringify({}), { status: 201, headers: { 'Content-Type': 'application/json' } });
  }
  /* a write that did not reach the cloud must not answer like one that did: the app's own catch
     can only run on a real error, and until now every path answered 201 (V-10) */
  function writeFailed(message) {
    return new Response(JSON.stringify({ message: String(message || 'مش قادر أحفظ على السحابة') }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }


  /* ---------- بوابة الشبكة: طلب واحد في الهواء + مهلة + backoff ----------
   * المشكلة اللي بتتحل هنا: على جهاز فيه إنترنت بيفصل، التطبيق كان بيبعت طلبات سحابة ورا بعضها
   * بفروق مليمترات، وده بيبان للراوتر أو لبروكسي الشبكة كإغراق فبيقطع الاتصال أسرع.
   * القاعدة: (١) مفيش طلبين في الهواء في نفس اللحظة، (٢) بعد أي فشل شبكة بنستنى ٢ ثانية،
   * وبعدها ٥، وبعدها ١٥ (سقف)، وأول نجاح بيصفّر العدّاد، (٣) كل طلب ليه مهلة ٢٠ ثانية
   * عشان الاتصال النص-مفتوح يقول «فشل» بدل ما يعلّق على «مزامنة…» للأبد. */
  var NET_TIMEOUT_MS = 20000;
  var NET_BACKOFF_MS = [2000, 5000, 15000];
  var netFails = 0, netNextAt = 0, netInFlight = false, netCtrl = null, netCtrlIsRead = false;
  function netInfo() {
    return { fails: netFails, waitMs: Math.max(0, netNextAt - Date.now()), retryMs: Math.max(0, netNextAt - Date.now()), inFlight: netInFlight,
      backoff: NET_BACKOFF_MS.slice(0, netFails) };
  }
  function netReset() { netFails = 0; netNextAt = 0; }
  /* استعادة طلبها المالك ما تستناش ورا مزامنة خلفية معلّقة: بنقطع الطلب اللي في الهوا،
     والطابور بيتقدّم، والطلب اللي بعده بيرجع لوحده بالطريقة العادية. */
  function netAbortNow(readsOnly) {
    /* قراءة بس: كتابة في الهوا (بيعة، تقفيل وردية، مخزن) بتخلص بالطريقة العادية — الاستعادة
       تاخد دورها بعدها. قطع كتابة كان بيعمل 503 للتطبيق ويرجّع البيعة في الطابور، ومش عايزين
       الاستعادة تتقاطع مع بيعة بتتسجل. */
    try { if (netCtrl && (!readsOnly || netCtrlIsRead)) netCtrl.abort() } catch (e) {}
  }
  /* الإشارة اللي جاية من اللي طالب الطلب (fetch الخارجي). من غيرها، abort من برّه بيضيع
   * والطلب بيفضل معلّق للأبد — وده اللي كان بيخلي «مزامنة…» ما تخلصش. */
  var netSignal = null;
  var netRetryMs = 0;
  function isBackoffErr(e) { return !!(e && e.name === 'BackoffError') }
  function netRetryLeft() { return Math.max(0, netNextAt - Date.now()) }
  async function netFetch(url, init, opts) {
    if (!origFetch) throw new Error('مفيش fetch');
    /* v197: طلب أولوية (الاستعادة اللي طلبها المالك) ما يستناش ورا طابور المزامنة الخلفي ولا
       ورا backoff اتحسب لمحاولة تانية. القراءة آمنة تتكرر؛ اللي مايتكررش هو الكتابة، ومساره
       لسه في الطابور. من غير ده الاستعادة كانت بتستنى دقايق ورا مزامنة معلّقة. */
    var prio = !!(opts && opts.priority);
    var ext = (init && init.signal) || netSignal || null;
    if (ext && ext.aborted) { var ea = new Error('aborted'); ea.name = 'AbortError'; throw ea }
    var left = netNextAt - Date.now();
    if (left > 0 && !prio) { netRetryMs = left; var eb = new Error('backoff ' + Math.round(left / 1000) + ' ث'); eb.name = 'BackoffError'; throw eb }
    while (netInFlight && !prio) {
      if (ext && ext.aborted) { var eq = new Error('aborted'); eq.name = 'AbortError'; throw eq }
      await new Promise(function (r) { setTimeout(r, 120) });
    }
    netInFlight = true;
    var opt = Object.assign({}, init || {}), ctrl = null, to = null;
    try { if (window.AbortController) { ctrl = new AbortController(); opt.signal = ctrl.signal; netCtrl = ctrl; netCtrlIsRead = (String((init && init.method) || 'GET').toUpperCase() === 'GET') } } catch (e) {}
    /* إشارة اللي طالب الطلب بتوصل لنفس الـcontroller، فـabort من برّه بيقطع الشبكة فعلًا */
    try {
      if (ext && ctrl) ext.addEventListener('abort', function () { try { ctrl.abort() } catch (e) {} }, { once: true });
    } catch (e) {}
    var timedOut = false;
    to = setTimeout(function () { timedOut = true; try { if (ctrl) ctrl.abort() } catch (e) {} }, NET_TIMEOUT_MS);
    try {
      var r = await origFetch(url, opt);
      if (r && r.status >= 500) { netFails = Math.min(netFails + 1, NET_BACKOFF_MS.length); netNextAt = Date.now() + NET_BACKOFF_MS[Math.min(netFails - 1, NET_BACKOFF_MS.length - 1)]; return r }
      netReset();
      return r;
    } catch (err) {
      netFails = Math.min(netFails + 1, NET_BACKOFF_MS.length);
      netNextAt = Date.now() + NET_BACKOFF_MS[Math.min(netFails - 1, NET_BACKOFF_MS.length - 1)];
      /* مهلة = السيرفر ما ردّش: لازم تبان كخطأ حقيقي في الشاشة، مش تفضل «مزامنة…» */
      if (timedOut) {
        try { lastError = 'مهلة ' + Math.round(NET_TIMEOUT_MS / 1000) + ' ثانية: السيرفر ما ردّش خالص'; setState('error') } catch (e2) {}
        var et = new Error('مهلة ' + Math.round(NET_TIMEOUT_MS / 1000) + ' ثانية'); et.name = 'TimeoutError'; throw et;
      }
      throw err;
    } finally {
      clearTimeout(to); netInFlight = false;
      try { if (netCtrl === ctrl) netCtrl = null } catch (e3) {}
    }
  }
  /* ---------- fetch interception ---------- */
  function isStateUrl(url) { return typeof url === 'string' && url.indexOf(TABLE) !== -1; }
  function isCloudUrl(url) {
    if (typeof url !== 'string') return false;
    if (url.indexOf('/rest/v1/') !== -1) return true;
    if (url.indexOf('/auth/v1/') !== -1) return true;
    var base = '';
    try { base = String((cloudCfg() || {}).url || '') } catch (e) {}
    return !!base && url.indexOf(base) === 0;
  }

  if (origFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var sig = (init && init.signal) || null;
      if (!isStateUrl(url)) {
        /* أي رابط سحابة تاني (نسخ احتياطي، rpc، توكن) لازم يعدّي من نفس البوابة، وإلا يبقى
         * مساره بلا مهلة وبلا backoff */
        if (isCloudUrl(url)) return netFetch(input, init);
        return origFetch(input, init);
      }
      // reads go through the same queue as writes: a read that resolved while a sale was
      // being saved used to hand the app a state without that sale, and the next save then
      // pushed that gap to the cloud
      if (method === 'GET') return serial(function () { netSignal = sig; return handleRead(input, init).then(function (r) { netSignal = null; return r }, function (e) { netSignal = null; throw e }) });
      if (method === 'POST' || method === 'PATCH' || method === 'PUT') return serial(function () { netSignal = sig; return handleWrite(input, init).then(function (r) { netSignal = null; return r }, function (e) { netSignal = null; throw e }) });
      return netFetch(input, init);
    };
  }

  async function handleRead(input, init) {
    var __emp = roleLocal() === 'employee';
    var __br = __emp ? BRANCH_SHARED : BRANCH;
    // Online: read the server row, but never let it overwrite work done on this
    // device while it was offline - merge first, then hand the app the merged row.
    try {
      if (guardWorkspace()) {
        var r0 = await fetchRemote(__br);
        var p0 = (r0 && r0.payload) || {};
        // new workspace: this device holds nothing for it yet, so the base starts empty
        meta.base = { a: {}, o: {}, q: {} };
        meta.foreign = false;
        saveMeta();
        setState('live');
        return new Response(JSON.stringify({ payload: __emp ? pickKeys(p0, SHARED_KEYS) : p0, updated_at: (r0 && r0.updated_at) || new Date().toISOString() }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      var row = await fetchRemote(__br);
      // remember the stamp we just read: the watcher compares against it, so a change
      // that lands between load and its first tick is still caught
      try { meta.stamp = String((row && row.updated_at) || '') + '|' + String(row && row.version === undefined ? '' : row.version); saveMeta(); } catch (e) {}
      var __wid2 = wipeIdOf(row && row.payload);
      /* a restore that is still owed to the cloud means this device's copy is the truth: reading
       * a wipe marker off the row and adopting it here emptied a restored clinic before the
       * confirmed replace could even run */
      if (!meta.pendingReplace && __wid2 && __wid2 !== meta.wipeId) {
        adoptWipe(row);
        return new Response(JSON.stringify({ payload: (row && row.payload) || {}, updated_at: (row && row.updated_at) || new Date().toISOString() }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      // read the local state after the network round trip, not before: anything saved
      // while the read was in flight has to be part of the merge
      var local = __emp ? sharedCopy(localPayload()) : localPayload();
      if (!__emp && meta.pendingReplace && local) {
        /* a restore that has not reached the cloud yet: the device's copy is the truth until
           it does, so a read hands it back untouched instead of merging the cloud over it */
        return new Response(JSON.stringify({ payload: local, updated_at: (row && row.updated_at) || new Date().toISOString() }),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (__emp && !meta.baseS) meta.baseS = { a: {}, o: {}, q: {} };
      var base = __emp ? meta.baseS : meta.base;
      try { if (row && row.payload) { if (__emp) meta.seenObjS = seenObjOf(row.payload); else meta.seenObj = seenObjOf(row.payload); saveMeta(); } } catch (eSO2) {}
      var localH = hash(local);
      var merged, stats;
      if (emptyPayload(local)) {
        merged = row ? row.payload : null;
        stats = { remoteOnly: 0 };
      } else {
        var m = merge(row ? row.payload : null, local, base);
        merged = m.payload; stats = m.stats;
      }
      if (!__emp && merged) {
        /* V-09: the employee writes the shared row, so the whole shared slice is folded in on
         * every read - his sale, his clients, his day - not just the quantity. */
        try {
          var __shRow = await fetchRemote(BRANCH_SHARED);
          if (__shRow && __shRow.payload) merged = foldShared(merged, __shRow);
          /* V-05: the quantity this device last saw on the shared row is the base a later sale is
             measured from. Without it the device had no base and its deduction was dropped. */
          try { meta.baseS = baseOf(__shRow && __shRow.payload); saveMeta(); } catch (e3) {}
        } catch (e) {
          try { merged = attachQty(merged, (await fetchRemote(BRANCH_SHARED)).payload); } catch (e2) {}
        }
      }
      /* `local` اتقري في أول القراءة، وقراءة كانت في الطريق وقت التقفيل بترجع بعده: بناخد
       * نسخة طازة من التخزين عشان التقفيل اللي حصل للتو ما يتلغيش بصف السحابة القديم. */
      var __freshLocal = null;
      try { __freshLocal = localPayload(); } catch (eFL) {}
      if (merged) merged = keepOpenShift(merged, row ? row.payload : null, (__freshLocal && __freshLocal.shift) || local);
      /* القاعدة الحاكمة عند نقطة الكتابة الوحيدة: وردية الجهاز المفتوحة النهاردة بتكسب دائمًا.
       * ولو السحابة كانت متأخرة، بنعلّم dirty ونرفع نسخة الجهاز عشان الصف يتصلّح مش يتجاهل. */
      try {
        var __enf = enforceLocalShift(merged, __freshLocal && __freshLocal.shift);
        merged = __enf.payload;
        if (__enf.repaired) {
          try { meta.dirty = true; saveMeta(); } catch (eMD) {}
          try { window.__vetoraShiftRepair = { at: Date.now(), why: 'cloud-behind' }; } catch (eRS) {}
          try { setTimeout(function () { try { syncNow('repair-shift'); } catch (eSN) {} }, 1200); } catch (eST) {}
        }
      } catch (eENF) {}
      var outRow = { payload: __emp ? pickKeys(merged || {}, SHARED_KEYS) : (merged || {}), updated_at: (row && row.updated_at) || new Date().toISOString() };
      var __rm2 = (row && row.__meta) || { devices: [], signout: null };
      var __lm2 = metaState();
      var __metaDiff2 = hash({ d: __lm2.devices, s: __lm2.signout }) !== hash({ d: __rm2.devices || [], s: __rm2.signout || null });
      var changed = hash(merged) !== (row && row.payload ? hash(row.payload) : hash({})) || __metaDiff2;
      if (merged) {
        cacheSet(merged);
        // the app is handed the merged row and adopts it as its state, so the base has to
        // become the merged state: leaving the old base here makes the app's next save look
        // like a fresh change and counts the other device's sale a second time.
        if (__emp) meta.baseS = baseOfLocal(merged, local); else meta.base = baseOfLocal(merged, local);
        try {
          var __givenR = Object.assign({}, meta.qtyGiven || {});
          var __invR2 = Array.isArray(merged.inventory) ? merged.inventory : [];
          for (var __gr = 0; __gr < __invR2.length; __gr++) {
            var __g2 = __invR2[__gr];
            if (__g2 && __g2.id != null && __g2.quantity !== undefined) __givenR[String(__g2.id)] = Number(__g2.quantity);
          }
          meta.qtyGiven = __givenR;
          saveMeta();
        } catch (e24) {}
        // and local storage has to hold that same state: a row another device added sits in
        // the base now, so if it were missing from local storage the next merge would read
        // it as "deleted on this device" and drop it from the cloud
        if (!emptyPayload(merged)) {
          if (__emp) {
            // an employee device stores the shared slice only: the owner sections never land here
            for (var si = 0; si < SHARED_KEYS.length; si++) {
              var sk = SHARED_KEYS[si];
              if (Array.isArray(merged[sk])) writeJSON(LS[sk], merged[sk]);
              else if (merged[sk] !== undefined) writeJSON(LS[sk], merged[sk]);
            }
          } else {
            for (var ci = 0; ci < ARRAYS.length; ci++) {
              writeJSON(LS[ARRAYS[ci]], Array.isArray(merged[ARRAYS[ci]]) ? merged[ARRAYS[ci]] : []);
            }
            for (var oj = 0; oj < OBJS.length; oj++) {
              var __obj = merged[OBJS[oj]] == null ? null : merged[OBJS[oj]];
              /* فتحة أحدث على الجهاز ما تتكتبش فوقها فتحة أقدم جاية من السحابة */
              if (OBJS[oj] === 'shift') {
                try {
                  var __ls2 = JSON.parse(localStorage.getItem(LS.shift) || 'null');
                  if (__ls2 && __ls2.isOpen && __obj && __obj.isOpen && Number(__ls2.openedAtMs || 0) > Number(__obj.openedAtMs || 0)) __obj = __ls2;
                } catch (eL2) {}
              }
              writeJSON(LS[OBJS[oj]], __obj);
            }
          }
          /* these rows are now on this device by the cloud's word, so a later save that drops
             one of them is the user deleting it (P-03) */
          noteLive(merged);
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
      setLastError(String(e && e.message ? e.message : e));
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
    if (restoring) {
      /* a save during the twenty seconds after a restore used to be answered 201 and dropped:
         it was not queued either, so it lived only in this device's storage (V-10) */
      meta.dirty = true; saveMeta();
      return writeFailed('الاستعادة لسه شغالة — الحفظ اتأجل وهيتنفذ بعدها');
    }
    var __empW = roleLocal() === 'employee';
    var payload = null;
    var __intentSeen = null;
    try { var body = init && init.body; if (typeof body === 'string') { var pj = JSON.parse(body); payload = pj.payload; if (pj.updated_by) appOwner = pj.updated_by; } } catch (e) {}
    if (!payload) return origFetch(input, init);
    /* the screen's own save builds a partial payload (it holds what it shows). Anything the device
       has and the payload does not — movements, stock counts, species, subscriptions, the roster —
       is added here, or that write would replace the row without them and clear meta.dirty. */
    try {
      var __full = localPayload();
      for (var __ci = 0; __ci < ARRAYS.length; __ci++) {
        var __ck = ARRAYS[__ci];
        if (!Array.isArray(payload[__ck])) payload[__ck] = Array.isArray(__full[__ck]) ? __full[__ck] : [];
      }
    } catch (eC) {}
    /* what the screen saved against what this device was last handed: only a difference here is a
       change the user made. Everything else the screen holds came from the row itself, and writing
       it back is what kept overwriting a folded sale (V-08). */
    try {
      var __given = meta.qtyGiven || {};
      var __pInv = Array.isArray(payload.inventory) ? payload.inventory : [];
      var __intent = meta.qtyIntent || {};
      for (var __ii = 0; __ii < __pInv.length; __ii++) {
        var __it2 = __pInv[__ii];
        if (!__it2 || __it2.id == null || __it2.quantity === undefined) continue;
        var __ik = String(__it2.id), __now = Number(__it2.quantity);
        if (__given[__ik] !== undefined && Number(__given[__ik]) !== __now) __intent[__ik] = Number((Number(__intent[__ik] || 0) + (__now - Number(__given[__ik]))).toFixed(2));
        __given[__ik] = __now;
      }
      meta.qtyGiven = __given;
      meta.qtyIntent = __intent;
      __intentSeen = __intent;
      saveMeta();
    } catch (e22) {}
    if (!online()) { meta.dirty = true; saveMeta(); setState('pending'); return fakeOk(); }
    if (guardWorkspace() || meta.foreign) { meta.dirty = true; saveMeta(); return fakeOk(); }
    var baseHasRows = false;
    try {
      var __bw = (__empW ? (meta.baseS || {}) : (meta.base || {})).a || {};
      for (var bk in __bw) { if (Object.keys(__bw[bk] || {}).length) { baseHasRows = true; break; } }
    } catch (e) {}
    if (emptyPayload(payload) && baseHasRows) {
      // the app saved before it finished loading — never let that empty payload wipe the cloud
      meta.dirty = true; saveMeta(); setState(online() ? 'pending' : 'offline');
      return fakeOk();
    }
    var __wfAt = lastWriteFailAt;
    try {
      initLive();
      var m = await pushWithRetry(__empW ? sharedCopy(payload) : payload, __empW ? BRANCH_SHARED : BRANCH, { del: true });
      noteLive(payload);
      /* a save changes the shared slice as well: the stock a sale took off, the sale itself, the
         shift, the roster. Only the owner row was pushed here, so an employee's stock edit or a
         new staff code never reached the shared row and nothing retried it. Each row now reports
         its own result, and the device stays dirty until both of them took the write. */
      if (!__empW) {
        var __sharedErr = null;
        try { await pushWithRetry(sharedCopy(localPayload()), BRANCH_SHARED, { del: true }); }
        catch (e2) { __sharedErr = e2; }
        if (__sharedErr) {
          setLastError('الصف المشترك: ' + String(__sharedErr && __sharedErr.message ? __sharedErr.message : __sharedErr));
          meta.dirty = true; saveMeta();
          setState(online() ? 'error' : 'pending');
          return writeFailed(lastError);
        }
      }
      /* a restore's stock numbers can still be waiting to reach the shared row: the device is not
         clean until they land, or the badge says "in sync" while the stock is wrong everywhere */
      /* v197: لو الكتابة المحلية فشلت في نص الحفظ ده، السحابة خدت البيانات والجهاز لأ — ما ينفعش
         نجاوب 201 ونخلي الشاشة تعرض حاجة مش محفوظة. الحالة دي بترجع 503 وبتفضل dirty. */
      if (lastWriteFailAt !== __wfAt) {
        meta.dirty = true; saveMeta();
        setState('error');
        return writeFailed(lastError);
      }
      var __qtyStill = !__empW && !!meta.qtyPending;
      meta.dirty = __qtyStill ? true : false;
      lastSync = new Date().toISOString();
      meta.lastSync = lastSync;
      remoteOnlyPending = m.stats.remoteOnly || 0;
      lastError = __qtyStill ? 'أرقام المخزن المستعادة لسه ما وصلتش للسحابة' : '';
      saveMeta();
      setState(__qtyStill ? 'pending' : 'live');
      return fakeOk();
    } catch (e) {
      setLastError(String(e && e.message ? e.message : e));
      meta.dirty = true; saveMeta();
      setState((e && (e.noGuard || e.restoreConflict)) ? 'pending' : (online() ? 'error' : 'pending'));
      /* the row is safe on this device and will be retried, but the app asked to save and the
         save did not land: say so instead of answering 201 */
      return writeFailed(lastError);
    }
  }

  /* v197: قبل أي استعادة، الجهاز يقول بصراحة إذا كان شايل شغل السحابة ما أكدتهوش.
     الرقم تقريبي ومقصود: صفوف محلية مش موجودة في الأساس (جديدة أو متغيرة). */
  function unsynced() {
    var out = { dirty: !!(meta && meta.dirty), rows: 0, at: (meta && meta.lastSync) || null, state: state };
    try {
      if (!out.dirty) return out;
      var base = (meta && meta.base && meta.base.a) || {};
      var seen = 0;
      for (var i = 0; i < ARRAYS.length && seen < 5000; i++) {
        var c = ARRAYS[i], arr = [];
        try { arr = readJSON(LS[c], []) || [] } catch (e) { arr = [] }
        if (!Array.isArray(arr)) continue;
        var b = base[c] || {};
        for (var j = 0; j < arr.length; j++) {
          var it = arr[j];
          if (!it || it.id == null) continue;
          seen++;
          if (b[it.id] !== hash(it)) out.rows++;
          if (out.rows > 999) return out;
        }
      }
    } catch (e) {}
    return out;
  }

  /* ---------- full replace (backup restore) ---------- */
  // Restoring a backup must end up as EXACTLY the file, not a merge with what the
  // cloud already has. The merge itself is untouched: we only hand it a base that
  // equals the cloud row as it is right now, so every cloud row missing from the
  // backup reads as "deleted here", and then push the file as it is.
  function replaceAll(payload) {
    /* the restore must not wait behind the app's own sync queue: cut whatever is in flight so the
       queue reaches us, then the read below gets its own bounded wait. */
    try { netAbortNow(true) } catch (e0) {}
    /* keep cutting whatever the queue is running until our turn comes: a slow server leaves several
       20-second syncs queued, and without this the restore waits behind every one of them. Each
       cut task fails fast and retries on its own later; the restore gets its turn in milliseconds. */
    var __drain = setInterval(function () { try { netAbortNow(true) } catch (e) {} }, 300);
    setTimeout(function () { try { clearInterval(__drain) } catch (e) {} }, 12000);
    return serial(async function () {
      try { try { clearInterval(__drain) } catch (e0) {}
      /* when the backup file was made, if the file says so. A restore must be judged against
         the moment the BACKUP was taken, not against the moment the owner queued the restore:
         a sale another device recorded between those two moments is work the card promises to
         protect, and comparing to the queue time let it be deleted without a word. */
      var __backupAt = 0;
      try {
        /* the file itself carries it, so it survives whichever way the restore was started */
        var __in = payload && payload.__backupMeta && payload.__backupMeta.at ? payload.__backupMeta.at : null;
        var __src = __in || (window.__vetoraRestoreMeta && window.__vetoraRestoreMeta.at) || null;
        var __raw = __src ? Date.parse(String(__src)) : 0;
        if (__raw && isFinite(__raw)) __backupAt = __raw;
      } catch (e0) { __backupAt = 0 }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('ملف النسخة الاحتياطية مش صالح');
      }
      /* مصدر الفلاج: مسح ولا استعادة من ملف — بيتسجل معاه عشان يبان بعد كده */
      var __isWipePayload = !!(payload && payload.__wipeMeta && payload.__wipeMeta.at);
      /* دفتر اشتراكات العيادات بتاع صاحب البرنامج مش بيانات عيادة: ملف نسخة اتعمل قبل ما
         الدفتر ده يوجد ما يمسحهوش. لو الملف مش شايله، القائمة اللي على الجهاز تفضل زي ما هي. */
      if (!Object.prototype.hasOwnProperty.call(payload, 'subscriptions')) {
        try {
          var __subs = JSON.parse(localStorage.getItem('vetora_subscriptions_v1') || '[]');
          if (Array.isArray(__subs) && __subs.length) payload = Object.assign({}, payload, { subscriptions: __subs });
        } catch (e) {}
      }
      /* a restore has to work with no connection: that is exactly when a device is broken and
       * he needs the file back. Offline it lands on this device now, and the next sync pushes
       * it as the whole truth, because the base is set to the restored payload itself. */
      /* nothing else may write the device store while the file is landing */
      try { window.__vetoraRestoreHold = Date.now() + 15000 } catch (e) {}
      var __offlineRestore = !online();
      /* what a restore removes must stay removed: a screen that was open before the restore
       * still holds the old rows in memory and would write them back as "new local rows",
       * which is how a restore turned into a union. Every id the file does not carry is
       * recorded here and dropped from both sides of the merge until the next clean push. */
      var __before = null;
      try { __before = localPayload() } catch (e) { __before = null }
      var __tomb = { at: Date.now(), ids: {} };
      if (__before) {
        for (var ti = 0; ti < ARRAYS.length; ti++) {
          var tc = ARRAYS[ti];
          var keep = {}, gone = [];
          var fin = Array.isArray(payload[tc]) ? payload[tc] : [];
          for (var fi = 0; fi < fin.length; fi++) { if (fin[fi] && fin[fi].id != null) keep[fin[fi].id] = 1 }
          var oldRows = Array.isArray(__before[tc]) ? __before[tc] : [];
          for (var oi2 = 0; oi2 < oldRows.length; oi2++) {
            var orow = oldRows[oi2];
            if (orow && orow.id != null && !keep[orow.id]) gone.push(orow.id);
          }
          if (gone.length) __tomb.ids[tc] = gone;
        }
      }
      /* and the file's own rows are sealed: a screen that was open during the restore can
       * push an older copy of a row that exists in both (stock is the one that bites), so
       * the row as the file has it wins over that stale copy until the seal expires */
      var __seal = { at: Date.now(), c: {} };
      for (var si = 0; si < ARRAYS.length; si++) {
        var sc = ARRAYS[si];
        var srows = Array.isArray(payload[sc]) ? payload[sc] : [];
        var smap = {};
        for (var sj = 0; sj < srows.length; sj++) {
          var sr = srows[sj];
          if (sr && sr.id != null) smap[sr.id] = hash(sr);
        }
        __seal.c[sc] = smap;
      }
      /* v196: the flag follows the restore itself (cleared in the finally around this body),
         not a fixed 20 seconds that ran out mid-write on a slow restore. */
      restoring = true;
      var next = {};
      /* قسم مش موجود في الملف: القسم اللي على الجهاز يفضل زي ما هو — الاستعادة بملف قديم
         ما تمسحش حاجة موجودة، بتنقّص بس. (قبل كده كان بيتحوّل لقائمة فاضية = مسح صامت) */
      for (var i = 0; i < ARRAYS.length; i++) {
        if (Array.isArray(payload[ARRAYS[i]])) next[ARRAYS[i]] = payload[ARRAYS[i]];
        else if (__before && Array.isArray(__before[ARRAYS[i]])) next[ARRAYS[i]] = __before[ARRAYS[i]];
        else next[ARRAYS[i]] = [];
      }
      for (var j = 0; j < OBJS.length; j++) {
        var ov = payload[OBJS[j]];
        if (ov && typeof ov === 'object' && !Array.isArray(ov)) next[OBJS[j]] = ov;
        else if (__before && __before[OBJS[j]] && typeof __before[OBJS[j]] === 'object') next[OBJS[j]] = __before[OBJS[j]];
        else next[OBJS[j]] = null;
      }
      /* v196: the read failing is not a reason to abandon the restore. A device that thinks it
         is online but cannot reach the server used to lose the whole restore here, before a byte
         was written. The file is the device's truth now, and the cloud replace is owed
         (meta.pendingReplace) - and that owed replace asks before overwriting work another device
         recorded after the backup (the pendingReplace guard in the merge). What changes is only
         how loudly we say it, and the record of WHY it went local. */
      var row = null, __cloudDown = false, __cloudWhy = '', __cloudStatus = 0, __cloudGate = false, __cloudCap = false;
      if (!__offlineRestore) {
        /* bounded wait: a restore that lands correctly after several minutes has already failed
           its job, because the owner will have decided it broke and tried something else. The
           read gets RESTORE_WAIT_MS and then the device path takes over with its own reason. */
        var __capT = null;
        try {
          row = await Promise.race([
            fetchRemote(BRANCH, { priority: true }),
            new Promise(function (_, rej) { __capT = setTimeout(function () { var e = new Error('wait-cap ' + Math.round(RESTORE_WAIT_MS / 1000) + ' ث'); e.name = 'CapError'; rej(e) }, RESTORE_WAIT_MS) })
          ]);
        }
        catch (eC) {
          __cloudDown = true;
          __cloudWhy = String((eC && eC.message) || eC);
          __cloudCap = /^wait-cap/i.test(__cloudWhy) || String((eC && eC.name) || '') === 'CapError';
          var __mSt = /read\s+(\d{3})/.exec(__cloudWhy);
          if (__mSt) __cloudStatus = Number(__mSt[1]);
          /* البوابة بترمي BackoffError بدل سبب الشبكة الأصلي: لازم يتسجل إن ده انتظار بوابة،
             مش رد سيرفر — عشان السبب اللي المستخدم بيقراه ما يقولش حاجة مش صحيحة */
          __cloudGate = /^backoff/i.test(__cloudWhy);
          __offlineRestore = true;
        }
        finally { try { if (__capT) clearTimeout(__capT) } catch (e0) {} }
      }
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
      /* stock lives on the shared row, so a restore has to carry the file's numbers there too;
       * otherwise the shared copy re-applies the old numbers over the restored ones */
      try {
        var __qmap = {};
        var __finv = Array.isArray(next.inventory) ? next.inventory : [];
        for (var qi = 0; qi < __finv.length; qi++) {
          var qit = __finv[qi];
          if (qit && qit.id != null && qit.quantity !== undefined) __qmap[String(qit.id)] = qit.quantity;
        }
        if (Object.keys(__qmap).length) meta.qtyPending = __qmap;
      } catch (e) {}
      try { meta.tomb = __tomb; meta.seal = __seal; saveMeta() } catch (e) {}
      /* a device that ran the wipe itself, or restored a copy from before it, knows which wipe
       * it holds: recording it here is what stops the next push from adopting that same wipe as
       * if another device had sent it - which emptied a restored clinic on the very next sync. */
      try { meta.wipeId = wipeIdOf(next) || ''; saveMeta() } catch (eW) {}
      /* A restore must not delete what it just restored. The device that ran a wipe recorded a
       * deletion for every row it removed; restoring the copy from before the wipe brings those
       * rows back, and those stale deletions would delete them again on the very next merge -
       * which is exactly how a restore-after-wipe ended up with an empty clinic. Only the ids the
       * file actually contains are dropped: a deletion for a row the file does not carry is a
       * real deletion and stays exactly as it was. A wipe is never pruned, and the conflict
       * confirmation is untouched. */
      (function () {
        if (payload && payload.__wipeMeta && payload.__wipeMeta.at) return;
        function presentOf(c) {
          var seen = {}, arr = Array.isArray(next[c]) ? next[c] : [];
          for (var i = 0; i < arr.length; i++) {
            var row = arr[i];
            if (row && row.id != null) seen[String(row.id)] = 1;
          }
          return seen;
        }
        function prune(t) {
          if (!t || !t.ids) return false;
          var changed = false;
          for (var c in t.ids) {
            if (!Object.prototype.hasOwnProperty.call(t.ids, c) || !Array.isArray(t.ids[c])) continue;
            var seen = presentOf(c), keep = [];
            for (var j = 0; j < t.ids[c].length; j++) {
              if (seen[String(t.ids[c][j])]) { changed = true; continue }
              keep.push(t.ids[c][j]);
            }
            t.ids[c] = keep;
          }
          return changed;
        }
        try {
          var a = prune(meta.tomb), b = prune(next.tomb);
          if (a || b) saveMeta();
        } catch (e0) {}
      })();
      // write locally first: if the push fails the device still shows the restored data
      /* writeJSON never throws: safeSet swallows the failure and returns false, so the loop has to
         read the answer. Before this, a storage that refused one section left the device with half
         the file and nothing said so. */
      /* v196: الفحص قبل أول بايت — القديم + الجديد لازم يدخلوا، لأن الرجوع بيكتب القديم تاني */
      var __sp = spaceCheck(next, __before);
      if (!__sp.ok) {
        restoring = false;
        var __spMsg = 'الجهاز مش فيه مساحة كافية للاستعادة.\n' +
          'محتاجة: ' + kb(__sp.need) + ' كيلو زيادة · فاضي على الجهاز: ' + kb(__sp.free) + ' كيلو · سقف الجهاز: ' + kb(__sp.limit) + ' كيلو.\n' +
          'ما اتغيّرش أي حاجة. أسهل حاجة تفضّيها: النسخ التلقائية القديمة من «النسخ التلقائية»، أو صور الزيارات.';
        setLastError(__spMsg);
        try { setState('error') } catch (eS2) {}
        var __spErr = new Error(__spMsg);
        __spErr.restoreNoSpace = true;
        __spErr.space = __sp;
        throw __spErr;
      }
      var __wErr = null, __wFailed = [];
      try {
        /* من الأصغر للأكبر، وأكبر قسم آخر واحد */
        var __wq = [];
        for (var k = 0; k < ARRAYS.length; k++) { var __kv = next[ARRAYS[k]]; var __ks = 0; try { __ks = JSON.stringify(__kv === undefined ? null : __kv).length } catch (e0) {} __wq.push([ARRAYS[k], __kv, __ks]) }
        for (var m = 0; m < OBJS.length; m++) { var __ov = next[OBJS[m]]; var __os = 0; try { __os = JSON.stringify(__ov === undefined ? null : __ov).length } catch (e0) {} __wq.push([OBJS[m], __ov, __os]) }
        __wq.sort(function (a, b) { return a[2] - b[2] });
        for (var q = 0; q < __wq.length; q++) { if (writeJSON(LS[__wq[q][0]], __wq[q][1]) === false) __wFailed.push(__wq[q][0]) }
        if (__wFailed.length) { __wErr = new Error('التخزين رفض: ' + __wFailed.join(', ')) }
      } catch (eW) { __wErr = eW }
      if (__wErr) {
        /* a restore that wrote half the file is worse than one that refused: put the device back
           the way it was before the first byte, then say it out loud. The pre-restore safety
           snapshot is not touched, so there is a second way back if the rollback itself fails. */
        var __rolled = false, __rFail = [];
        try {
          if (__before) {
            for (var rk = 0; rk < ARRAYS.length; rk++) {
              var rv = __before[ARRAYS[rk]];
              if (writeJSON(LS[ARRAYS[rk]], Array.isArray(rv) ? rv : []) === false) __rFail.push(ARRAYS[rk]);
            }
            for (var rm = 0; rm < OBJS.length; rm++) {
              var ro = __before[OBJS[rm]];
              if (writeJSON(LS[OBJS[rm]], (ro && typeof ro === 'object' && !Array.isArray(ro)) ? ro : null) === false) __rFail.push(OBJS[rm]);
            }
            __rolled = __rFail.length === 0;
          }
        } catch (eR) { __rolled = false }
        restoring = false;
        meta.dirty = true;
        try { saveMeta() } catch (eS) {}
        var __wMsg = __rolled
          ? 'الاستعادة ما تمتش: التخزين رفض جزء من الكتابة، ورجّعت الجهاز لحالته اللي قبلها — بياناتك القديمة زي ما كانت. نزّل نسخة احتياطية وجرّب تاني.'
          : 'الاستعادة ما تمتش: التخزين رفض جزء من الكتابة، ومعرفناش نرجّع الحالة القديمة كلها. نسخة الأمان اللي اتاخدت قبل الاستعادة موجودة في «النسخ التلقائية» — ارجعها من هناك.';
        setLastError(__wMsg);
        try { setState('error') } catch (eT) {}
        var __wFull = new Error(__wMsg + ' (' + String((__wErr && __wErr.message) || __wErr).slice(0, 80) + ')');
        __wFull.restorePartial = true;
        throw __wFull;
      }
      if (__offlineRestore) {
        /* no connection: the file is the device's truth now, and the first sync after the
         * connection returns carries it to the cloud because the base equals the file */
        meta.base = baseOf(next);
        cacheSet(next);
        meta.dirty = true;
        /* the file is the device's truth, not the cloud's: mark the push that is owed so the
           next sync writes it as a whole replace instead of merging it with what the cloud
           still holds (which brought every restored-away row straight back) */
        meta.pendingReplace = { at: Date.now(), backupAt: __backupAt || null, src: __isWipePayload ? 'wipe' : 'restore', why: __cloudDown ? 'cloud-down' : 'offline' };
        /* the record says which it was: no connection at all, or a server that did not answer.
           The recovery is the same, the trust is not - so it is written down, not guessed later */
        meta.restoreLocal = {
          at: Date.now(),
          kind: __cloudDown ? 'cloud-down' : 'offline',
          why: __cloudDown ? __cloudWhy : '',
          status: __cloudStatus || 0,
          gate: !!__cloudGate,
          cap: !!__cloudCap,
          backupAt: __backupAt || null,
          src: __isWipePayload ? 'wipe' : 'restore'
        };
        lastError = __cloudDown
          ? 'الاستعادة اتعملت على الجهاز ده بس: السيرفر ما ردّش (' + (__cloudStatus ? ('status ' + __cloudStatus) : (__cloudCap ? ('استنى ' + Math.round(RESTORE_WAIT_MS / 1000) + ' ثانية وما جاش رد') : (__cloudGate ? ('البوابة مستنية ' + __cloudWhy.replace(/^backoff\s*/, '')) : __cloudWhy.slice(0, 60)))) + ') — السحابة هتلحق بعدين'
          : '';
        saveMeta();
        setState('pending');
        restoring = false;
        next.__restoredLocallyOnly = true;
        next.__restoreCloudDown = __cloudDown ? { why: __cloudWhy, status: __cloudStatus, gate: !!__cloudGate, cap: !!__cloudCap } : null;
        return next;
      }
      /* the same guard online. A restore replaces the whole row, so anything another device
       * recorded after this backup was made is deleted by it - and doing that without a word is
       * the exact harm the queued guard exists to prevent. The file has landed on this device
       * already; the cloud waits for the owner's answer. */
      var __rowAt = row ? Date.parse(String(row.updated_at || '')) : 0;
      /* a wipe is not a restore: it carries the copy it just took (__wipeMeta), the owner has
         already confirmed it and there is no older backup to compare against, so the question
         this guard asks does not apply. Anything else still asks it. */
      var __isWipe = !!(payload && payload.__wipeMeta && payload.__wipeMeta.at);
      var __movedNow = __isWipe ? false : (__rowAt && (__backupAt ? (__rowAt > __backupAt + 2000) : true));
      if (__movedNow) {
        meta.base = baseOf(next);
        cacheSet(next);
        meta.dirty = true;
        meta.pendingReplace = {
          at: Date.now(),
          backupAt: __backupAt || null,
          conflict: true,
          cloudAt: row ? row.updated_at : null,
          why: __backupAt ? 'moved' : 'unknown',
          src: __isWipe ? 'wipe' : 'restore'
        };
        setLastError('الاستعادة مستنية موافقتك: السحابة اتغيرت بعد النسخة دي');
        try { saveMeta() } catch (e5) {}
        try { setState('pending') } catch (e5) {}
        try {
          window.dispatchEvent(new CustomEvent('vetora-restore-conflict', {
            detail: { cloudAt: row ? row.updated_at : null, backupAt: __backupAt || null }
          }));
        } catch (e5) {}
        restoring = false;
        next.__restoredLocallyOnly = true;
        return next;
      }
      /* the same one call as the confirmed replace: both rows in one transaction, or neither.
       * This path is the ordinary restore (the cloud has not moved since the backup), and it used
       * to write the two rows with two requests and a compensating undo. */
      var __rb2 = await restoreBoth(next);
      if (!__rb2.ok) {
        restoring = false;
        var __rbMsg2 = 'الاستعادة محلياً بس: ما وصلتش للسحابة — جرّب المزامنة تاني';
        if (__rb2.kind === 'missing') __rbMsg2 = 'الاستعادة محتاجة تحديث قاعدة البيانات (دالة الاستعادة مش موجودة) — ما اتحفظش حاجة';
        else if (__rb2.kind === 'notOwner') __rbMsg2 = 'الاستعادة للأونر بس — ما اتحفظش حاجة';
        else if (__rb2.kind === 'boundary') __rbMsg2 = 'الاستعادة اتوقفت: في حقل من حق المالك في بيانات الصف المشترك — ما اتحفظش حاجة';
        else if (__rb2.kind === 'moved') __rbMsg2 = 'الاستعادة مستنية موافقتك: فيه شغل اتسجل على السحابة بعد ما النسخة دي اتاخدت';
        else if (__rb2.kind === 'half') __rbMsg2 = 'الاستعادة ناقصة: صف المالك على السحابة والصف المشترك لسه متأخر — ما تفتحش العيادة من جهاز تاني لحد ما المزامنة تنجح';
        else if (__rb2.kind === 'other' && __rb2.detail) __rbMsg2 = 'الاستعادة محلياً بس: ' + __rb2.detail;
        setLastError(__rbMsg2);
        meta.dirty = true;
        /* the file is on this device and the cloud is unchanged: the push is owed, and it must
           not read its own retry as someone else's write */
        meta.pendingReplace = { at: Date.now(), backupAt: Date.now(), src: __isWipe ? 'wipe' : 'restore' };
        if (__rb2.kind === 'moved') meta.pendingReplace.conflict = true;
        try { saveMeta(); } catch (e7) {}
        setState(online() ? 'error' : 'pending');
        throw new Error(__rbMsg2);
      }
      delete meta.qtyPending;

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
      } finally { restoring = false }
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
      var res = await netFetch(tableUrl(q), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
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
    /* نفس الطابور بتاع الحفظ: المراقب ما يقراش ويكتب فوق حفظ شغّال في نفس اللحظة */
    return serial(function () { return watchRemoteInner(); });
  }
  async function watchRemoteInner() {
    // one at a time: a slow network must never stack these up
    if (watchBusy) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    watchBusy = true;
    try {
      if (!online() || busy || restoring) return;
      var row = await fetchRemote();
      if (!row) return;
      var stamp = String(row.updated_at || '') + '|' + String(row.version === undefined || row.version === null ? '' : row.version);
      var changed = false;
      if (!meta.stamp) { meta.stamp = stamp; saveMeta(); }
      else if (stamp !== meta.stamp) { meta.stamp = stamp; changed = true; }
      /* the employee writes the shared row, not this one: an owner screen watching only its own
       * row never noticed a sale rung up next door, so the drawer, the reports and the shift close
       * were computed from a payload that was missing it (V-09) */
      if (roleLocal() !== 'employee') {
        try {
          var srow = await fetchRemote(BRANCH_SHARED);
          if (srow) {
            var sstamp = String(srow.updated_at || '') + '|' + String(srow.version === undefined || srow.version === null ? '' : srow.version);
            var __sMoved = false;
            if (!meta.stampS) { meta.stampS = sstamp; saveMeta(); }
            else if (sstamp !== meta.stampS) { meta.stampS = sstamp; saveMeta(); __sMoved = true; changed = true; }
            if (__sMoved && srow.payload) {
              /* take the employee's sale into this device's own copy straight away: the owner's
               * drawer and reports are computed from what is stored here, not from the row */
              try {
                var __lp2 = localPayload();
                var __folded = foldShared(__lp2, srow);
                if (hash(__folded) !== hash(__lp2)) {
                  for (var fk2 = 0; fk2 < ARRAYS.length; fk2++) writeJSON(LS[ARRAYS[fk2]], Array.isArray(__folded[ARRAYS[fk2]]) ? __folded[ARRAYS[fk2]] : []);
                  for (var fo2 = 0; fo2 < OBJS.length; fo2++) {
                    var fv2 = __folded[OBJS[fo2]];
                    writeJSON(LS[OBJS[fo2]], (fv2 && typeof fv2 === 'object' && !Array.isArray(fv2)) ? fv2 : null);
                  }
                  cacheSet(__folded);
                  /* the base has to describe what this device now holds, or the next merge reads
                   * the folded rows as fresh local work and pushes them back as edits */
                  meta.base = baseOfLocal(__folded, __lp2);
                  /* the shared base has to be the row just folded in: the stock this device now
                   * holds IS the row's number, and measuring the next sale from the old base
                   * subtracted the employee's deduction a second time (V-09) */
                  try { meta.baseS = baseOf(srow.payload); } catch (e4) {}
                  /* الكمية اللي الجهاز استلمها بقت هي اللي في الصف المطوي، وإلا أول حفظ بعد كده
                     بيحسب فرقها كأن المستخدم خصمها تاني (خصم مخزون مزدوج) */
                  try {
                    var __gq = {}, __invF = Array.isArray(__folded.inventory) ? __folded.inventory : [];
                    for (var __gi2 = 0; __gi2 < __invF.length; __gi2++) {
                      var __itF = __invF[__gi2];
                      if (__itF && __itF.id != null && __itF.quantity !== undefined) __gq[String(__itF.id)] = Number(__itF.quantity);
                    }
                    meta.qtyGiven = Object.assign({}, meta.qtyGiven || {}, __gq);
                  } catch (e5) {}
                  saveMeta();
                }
              } catch (e3) {}
            }
          }
        } catch (e2) {}
      }
      if (changed) {
        saveMeta();
        try { window.dispatchEvent(new CustomEvent('vetora-remote-change')); } catch (e) {}
        try { syncNow('shared-change'); } catch (e) {}
      }
    } catch (e) {} finally { watchBusy = false; }
  }
  setInterval(function () { watchRemote(); }, 20000);
  /* the log screen can open between syncs; the banner has to be there whether or not one just ran */
  setInterval(auditBanner, 2000);

  /* ---- the audit chain: one chain per device ------------------------------------------------
   * The log is merged between devices as a union, so a single linear chain would break the moment
   * two devices write. Each device keeps its own chain: every entry carries deviceId, seq (its
   * place in that device's chain), prev (the hash of the entry before it on the same device) and h,
   * a hash over the entry's own fields plus those three. Verification walks each device's chain
   * separately and names the device and the line when one is broken.
   *
   * FNV-1a 64-bit. This is NOT a cryptographic hash and must not be treated as one: it detects an
   * entry edited or removed by hand in storage, and it does not stop anyone who can change this
   * code. Detection, not prevention. */
  function fnv1a(str) {
    var a = 0x811c9dc5, b = 0x1000193, i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619) >>> 0;
      b = Math.imul(b ^ (c + i), 2246822519) >>> 0;
    }
    return ('0000000' + a.toString(16)).slice(-8) + ('0000000' + b.toString(16)).slice(-8);
  }
  function auditCanon(e) {
    return [e.id, e.date, e.time, e.ts, e.actionType, e.target, e.details, e.severity, e.by,
      e.actorId, e.deviceId, e.seq, e.prev].join('|');
  }
  function auditTips() {
    if (!meta.auditTips || typeof meta.auditTips !== 'object') meta.auditTips = {};
    return meta.auditTips;
  }
  function auditStamp(entry) {
    var e = entry || {}, d = new Date(), tips = auditTips();
    var dev = String(devId || 'dev');
    var tip = tips[dev] || { seq: 0, h: '' };
    var out = {
      id: String(e.id || ('aud-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6))),
      date: e.date || (d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)),
      time: e.time || d.toLocaleTimeString('ar-EG'),
      ts: Number(e.ts || Date.now()),
      actionType: String(e.actionType || 'عملية'),
      target: String(e.target || ''),
      details: String(e.details || ''),
      severity: String(e.severity || 'info'),
      by: String(e.by || (window.__vetoraOwnerName || '')),
      actorId: String(e.actorId || ''),
      deviceId: dev,
      seq: Number(tip.seq || 0) + 1,
      prev: String(tip.h || '')
    };
    out.h = fnv1a(auditCanon(out));
    tips[dev] = { seq: out.seq, h: out.h };
    return out;
  }
  /* walks every device's chain in its own order; the tip kept in meta catches a removed tail */
  function auditVerify() {
    try {
      var list = readJSON(LS['auditLogs'], []) || [];
      if (!Array.isArray(list)) list = [];
      var byDev = {}, i, e;
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (!e || !e.deviceId || !Number(e.seq)) continue;
        (byDev[e.deviceId] = byDev[e.deviceId] || []).push(e);
      }
      var tips = auditTips(), problems = [], d, arr, k, prev, want;
      for (d in byDev) {
        arr = byDev[d].slice().sort(function (x, y) { return Number(x.seq) - Number(y.seq) });
        prev = '';
        var trim = (meta.auditTrim && Number(meta.auditTrim[d])) || 0;
        for (k = 0; k < arr.length; k++) {
          want = k + 1 + trim;
          if (Number(arr[k].seq) !== want) { problems.push({ deviceId: d, seq: Number(arr[k].seq), reason: 'missing' }); break; }
          if (String(arr[k].prev || '') !== prev) { problems.push({ deviceId: d, seq: Number(arr[k].seq), reason: 'broken' }); break; }
          if (fnv1a(auditCanon(arr[k])) !== String(arr[k].h || '')) { problems.push({ deviceId: d, seq: Number(arr[k].seq), reason: 'edited' }); break; }
          prev = String(arr[k].h || '');
        }
        var tip = tips[d];
        if (tip && Number(tip.seq) > arr.length) problems.push({ deviceId: d, seq: Number(tip.seq), reason: 'tail' });
        else if (tip && arr.length && String(arr[arr.length - 1].h) !== String(tip.h)) problems.push({ deviceId: d, seq: arr.length, reason: 'tail' });
      }
      return { ok: problems.length === 0, problems: problems, count: list.length };
    } catch (err) { return { ok: false, problems: [{ reason: 'error' }], count: 0 }; }
  }

  /* a restore is itself an audited action, and it has to be appended to the log that
   * came back from the file. The app's audit state is the pre-restore one (empty after a
   * wipe), so logging through the UI state would replace the restored history with one row. */
  function auditAppend(entry) {
    try {
      var key = LS['auditLogs'];
      var list = [];
      try { list = JSON.parse(localStorage.getItem(key) || '[]') || [] } catch (e) { list = [] }
      if (!Array.isArray(list)) list = [];
      var e2 = (entry && typeof entry === 'object') ? entry : {};
      list.unshift(auditStamp({
        id: 'aud-' + String(e2.idSuffix || 'act') + '-' + Date.now(),
        actionType: e2.actionType, target: e2.target, details: e2.details, severity: e2.severity,
        by: e2.by, actorId: e2.actorId
      }));
      writeJSON(key, list);
      meta.dirty = true;
      saveMeta();
      return list.length;
    } catch (e) { return -1 }
  }
  function auditRestore() {
    /* أرقام الفارق اللي المستخدم شافها قبل ما يأكد: تتسجل مع الاستعادة نفسها */
    var extra = '';
    try {
      var nm = window.__vetoraRestoreMeta && window.__vetoraRestoreMeta.numbers;
      if (nm) extra = ' — صفوف مش في الملف: ' + String(nm.missing || 0) + (nm.rows && nm.rows.length ? ' (' + nm.rows.join(' · ') + ')' : '');
    } catch (e) {}
    return auditAppend({
      idSuffix: 'restore',
      actionType: 'استعادة نسخة احتياطية',
      target: 'قاعدة البيانات',
      details: 'استبدال كامل للبيانات من ملف النسخة الاحتياطية — أي صف مش في الملف اتشال' + extra,
      severity: 'warning'
    });
  }

  function boot() {
    /* نسخة أمان الوردية الأولى: لازم تاخد الملف قبل أي حاجة تقدر تغيّره (المزامنة، الفرد، أي حفظ).
       ملفوفة في try/catch: فشل النسخة ما يوقفش الإقلاع ولا اللوحة أبدًا. */
    try { shiftSafetyCopy().catch(function () {}) } catch (e) {}
    setState(online() ? 'idle' : 'offline');
    ui();
    // always pull once on boot: a device whose storage was cleared, or that never synced,
    // must adopt the cloud copy instead of showing an empty app
    registerDevice();
    setTimeout(function () { syncNow('boot'); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* Rollback helper. The split keeps the stock number in the shared row only; an old client
   * reads it from the owner row. Before rolling the site back, the owner opens the app with
   * ?vetoraRestoreQty=1 and this copies the shared numbers into the owner row, so the old
   * client shows the right stock instead of blanks. Idempotent, and it never touches money. */
  async function restoreQuantities() {
    if (roleLocal() === 'employee') return { ok: false, reason: 'employee-device' };
    var srow = await fetchRemote(BRANCH_SHARED);
    if (!srow || !srow.payload) return { ok: false, reason: 'no-shared-row' };
    var row = await fetchRemote(BRANCH);
    if (!row || !row.payload) return { ok: false, reason: 'no-owner-row' };
    var qmap = {};
    (srow.payload.inventory || []).forEach(function (it) { if (it && it.id != null && it.quantity !== undefined) qmap[String(it.id)] = it.quantity; });
    var touched = 0;
    var inv = (row.payload.inventory || []).map(function (it) {
      if (!it || it.id == null || qmap[String(it.id)] === undefined) return it;
      touched++;
      return Object.assign({}, it, { quantity: qmap[String(it.id)] });
    });
    var next = Object.assign({}, row.payload, { inventory: inv });
    await putRemote(next, PUSH_OWNER, row ? row.version : null, BRANCH, !row);
    try { meta.base = baseOf(localPayload()); saveMeta(); } catch (e) {}
    return { ok: true, items: touched };
  }
  window.__vetoraRestoreQty = restoreQuantities;

  /* A new build normally takes over and the page reloads at once (index.html's controllerchange).
   * That is wrong while an invoice is half written: the basket lives in memory, so a reload throws
   * it away - and it survives leaving the POS screen, so "the POS screen is closed" is not a safe
   * moment either. What is safe is the basket itself: reload while there is nothing in it, hold
   * while there is, and reload as soon as it is saved or cleared. A small bar says so and offers a
   * button for whoever does not want to wait. The hold only ever delays a reload; it never skips
   * one, and when the screen cannot be read it assumes there is something to lose. */
  var __swPending = false, __swTimer = null, __swBasket = 'unknown'; /* unknown | empty | busy */
  function posOpen() {
    try {
      var bs = document.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) {
        var t = bs[i].textContent || '';
        if (t.indexOf('إتمام الفاتورة') >= 0) return true;
      }
    } catch (e) {}
    return false;
  }
  function basketEmpty() {
    try {
      var t = (document.body && document.body.innerText) || '';
      if (t.indexOf('اختر خدمات أو منتجات لإضافتها للفاتورة') >= 0) return true;
      var i = t.indexOf('إجمالي الفاتورة');
      if (i >= 0) {
        var seg = t.slice(i + 15, i + 40), ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
        var d = seg.replace(/[٠-٩۰-۹]/g, function (c) {
          var k = ar.indexOf(c);
          return String(k >= 0 ? k : fa.indexOf(c));
        }).replace(/[^0-9]/g, '');
        return d === '' || Number(d) === 0;
      }
    } catch (e) {}
    return false;                      /* cannot tell: assume there is something to lose */
  }
  function swRead() { if (posOpen()) __swBasket = basketEmpty() ? 'empty' : 'busy'; return __swBasket }
  setInterval(function () { try { if (document.visibilityState === 'visible') swRead() } catch (e) {} }, 1500);
  function swBar(show) {
    try {
      var b = document.getElementById('vt-sw-pending');
      if (!show) { if (b && b.parentNode) b.parentNode.removeChild(b); return }
      if (b) return;
      b = document.createElement('div');
      b.id = 'vt-sw-pending';
      b.setAttribute('dir', 'rtl');
      b.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483001;' +
        'background:#0b2447;color:#93c5fd;border:1px solid rgba(0,163,255,.5);border-radius:12px;' +
        'padding:8px 14px;font:800 12px system-ui;display:flex;align-items:center;gap:10px;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.45)';
      var t = document.createElement('span');
      t.textContent = 'فيه تحديث جديد — هيتم أول ما تخلّص الفاتورة';
      var btn = document.createElement('button');
      btn.textContent = 'حدّث دلوقتي';
      btn.style.cssText = 'background:#93c5fd;color:#0b2447;border:0;border-radius:9px;padding:4px 10px;font:800 12px system-ui;cursor:pointer';
      btn.onclick = function () { location.reload() };
      b.appendChild(t);
      b.appendChild(btn);
      document.body.appendChild(b);
    } catch (e) {}
  }
  function swTick() {
    if (!__swPending) return;
    if (swRead() === 'busy') return;
    __swPending = false;
    if (__swTimer) { clearInterval(__swTimer); __swTimer = null }
    swBar(false);
    location.reload();
  }
  window.__vetoraSwUpdate = function () {
    if (swRead() !== 'busy') return false;   /* nothing at risk: let the page reload at once */
    __swPending = true;
    swBar(true);
    if (!__swTimer) __swTimer = setInterval(swTick, 3000);
    return true;                             /* held */
  };


  /* Screens that are built from src/ are loaded here, not in index.html: adding one never means
     editing the shipped bundle, and a device that already has this file gets the new screen on its
     next load. Each one is a plain script, so it needs no module loader in the page. */
  try {
    var BUILT = ['ui/backup-status.js'];
    var loadBuilt = function (src) {
      if (document.querySelector('script[data-built="' + src + '"]')) return;
      var s = document.createElement('script');
      s.src = src;
      s.defer = true;
      s.setAttribute('data-built', src);
      document.head.appendChild(s);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { BUILT.forEach(loadBuilt) });
    } else {
      BUILT.forEach(loadBuilt);
    }
  } catch (e) {}

  /* ---------- backups in their own table ---------- */
  /* A backup is a full copy of the clinic's state, and it used to live inside the payload: in
   * localStorage, in every push, and in the row. At 2000 invoices that is ~778k characters a
   * copy and five copies on top of the data, which is what drove a device to the storage cap.
   * The bodies now go to vetora_backup, one row each, and the payload carries only the index
   * {id, day, at, reason, bytes}.
   * A project that has not run sql/04 yet has no such table. Every path below says so and the
   * old in-payload shape stays in charge, so the app works before the migration as well as after. */
  var BK_TABLE = '/rest/v1/vetora_backup';
  var bkAvail = null, bkAvailAt = 0, BK_PROBE_MS = 10 * 60 * 1000;
  function bkUrl(q) { var cfg = cloudCfg(); return cfg.url + BK_TABLE + (q || ''); }
  function bkBytes(body) { try { return JSON.stringify(body || {}).length } catch (e) { return 0 } }
  /* Three answers, because "no table yet" and "the table is broken" are not the same thing:
   *   yes       the table is there, use it
   *   no-table  a project that has not run sql/04: the old in-payload shape stays in charge
   *   error     the table is there but would not answer: a wipe must stop, not fall back
   * Asked once per ten minutes, and forced before a wipe: a cached "no-table" must not make a
   * wipe fall back to the old shape after the table has been created. */
  async function bkProbe(force) {
    if (!force && bkAvail !== null && (Date.now() - bkAvailAt) < BK_PROBE_MS) return bkAvail;
    var state = 'error';
    try {
      var tok = await token();
      if (!tok) state = 'error';
      else {
        var res = await netFetch(bkUrl('?select=id&limit=1'), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
        if (res.ok) state = 'yes';
        else if (res.status === 404) state = 'no-table';
        else if (res.status === 400) {
          var t = '';
          try { t = await res.text() } catch (e) {}
          state = (t.indexOf('PGRST205') >= 0 || t.indexOf('does not exist') >= 0) ? 'no-table' : 'error';
        } else state = 'error';
      }
    } catch (e) { state = 'error'; }
    bkAvail = { state: state }; bkAvailAt = Date.now();
    return bkAvail;
  }
  async function bkPut(entry) {
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var row = {
      clinic_id: workspaceId(), id: entry.id, day: entry.day, at: entry.at,
      reason: entry.reason || null, bytes: bkBytes(entry.payload), payload: entry.payload
    };
    var res = await netFetch(bkUrl('?on_conflict=clinic_id,id'), {
      method: 'POST',
      headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }, tok),
      body: JSON.stringify(row)
    });
    if (!res.ok) {
      var t = '';
      try { t = await res.text() } catch (e) {}
      throw new Error('backup ' + res.status + ' ' + t.slice(0, 160));
    }
    return { id: row.id, day: row.day, at: row.at, reason: row.reason, bytes: row.bytes };
  }
  async function bkGet(id) {
    var tok = await token();
    if (!tok) throw new Error('مفيش جلسة دخول');
    var q = '?select=id,day,at,reason,bytes,payload&clinic_id=eq.' + encodeURIComponent(workspaceId()) +
            '&id=eq.' + encodeURIComponent(id) + '&limit=1';
    var res = await netFetch(bkUrl(q), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
    if (!res.ok) throw new Error('backup read ' + res.status);
    var rows = await res.json();
    var row = Array.isArray(rows) ? rows[0] : rows;
    return row || null;
  }
  async function bkIndex() {
    var tok = await token();
    if (!tok) return [];
    var q = '?select=id,day,at,reason,bytes&clinic_id=eq.' + encodeURIComponent(workspaceId()) + '&order=at.desc';
    var res = await netFetch(bkUrl(q), { headers: headers({ Accept: 'application/json' }, tok), cache: 'no-store' });
    if (!res.ok) return [];
    var rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  }

  /* v187 تشخيص بس: الضغط وإعادة محاولة النسخة السحابية متوقفين تمامًا.
     مفيش أي كتابة على localStorage في البناء ده — الكتابة الوحيدة نسخة الأمان في IndexedDB. */

  /* v189: قراءة فقط. لا نسخة أمان جديدة ولا تصليح تلقائي — الكتابة الوحيدة في التاريخ كانت
     في v187/v188، والنسخة الأصلية موجودة في IndexedDB من ساعتها. التدقيق بيقرا ويطبع. */
  try { installUnloadGuard() } catch (eUG) {}
  setTimeout(function () {
    try {
      shiftMoneyAudit().then(function (r) {
        try { window.__vetoraShiftMoneyAudit = r } catch (e) {}
        /* البوابة بتترسم قبل ما التدقيق يخلص — بنبلّغ الواجهة عشان ترسم نتيجته على طول */
        try { window.dispatchEvent(new CustomEvent('vetora-money-audit', { detail: r })) } catch (e) {}
      }, function () {});
    } catch (e) {}
  }, 3500);

  window.__vetoraAudit = {
    stamp: auditStamp,
    append: auditAppend,
    verify: auditVerify,
    fnv1a: fnv1a,
    canon: auditCanon
  };
  window.__vetoraOffline = {
    /* fetch خام لاختبار الاتصال اليدوي: بره بوابة الشبكة (مفيش backoff ولا طابور) */
    rawFetch: origFetch,
    /* نفس مكالمة المزامنة الحقيقية، قراءة واحدة، من غير توكن في النتيجة */
    syncProbe: syncProbe,
    /* نفس المسار اللي بيعلّم فشل الكتابة في offline.js — عشان حفظ الشاشة يبان زي أي حفظ تاني */
    writeFailed: noteWriteFail,
    screenSet: screenSet,
    /* عشان شريط فشل (زي قفل رجع شغال وسط استعادة) يوصل لحالة الخطأ اللي التطبيق بيعرضها */
    setLastError: setLastError,
    /* الرابط والمفتاح المحلولين للسحابة (المحفوظ وإلا الافتراضي) — مصدر واحد لكل الوحدات */
    cloud: cloudCfg,
    storage: storageReport,
    expandSales: expandSales,
    compactSalesArr: compactSalesArr,
    salesAudit: salesAudit,
    salesProbe: salesProbe,
    salesDeep: salesDeep,
    salesSalvage: salesSalvage,
    shiftDrill: shiftDrill,
    shiftRepair: shiftRepair,
    shiftMoneyAudit: shiftMoneyAudit,
    netInfo: netInfo,
    retryInMs: function () { return isBackoffErr(null) ? 0 : netRetryLeft() },
    netReset: netReset,
    shiftMoneyAuditState: shiftMoneyAuditState,
    unionHistory: unionShiftHistory,
    shiftRepairState: shiftRepairState,
    shiftSafetyCopy: shiftSafetyCopy,
    shiftSafetyState: shiftSafetyState,
    salesMigrate: salesMigrate,
    retryCloudBackup: retryCloudBackup,
    salesWindow: salesWindow,
    archivePut: idbSalesPut,
    archiveCount: idbSalesCount,
    salesSums: salesSums,
    prune: safePrune,
    defaults: function () { return { url: DEFAULT_URL, key: DEFAULT_KEY } },
    /* switching the device role: employee drops the owner sections from this phone and
       only ever syncs the shared row; owner claims the role and pulls the full row again */
    setRole: async function (r) {
      r = r === 'employee' ? 'employee' : 'owner';
      try { await syncNow('before-role-switch'); } catch (e) {}
      if (r === 'employee') {
        for (var i = 0; i < OWNER_KEYS.length; i++) { try { localStorage.removeItem(LS[OWNER_KEYS[i]]); } catch (e) {} }
      }
      meta.roleClaim = r;
      meta.base = { a: {}, o: {}, q: {} };
      meta.baseS = { a: {}, o: {}, q: {} };
      delete meta.cache;
      writeJSON(ROLE_KEY, r);
      saveMeta();
      try { await syncNow('role-switch'); } catch (e) {}
      return r;
    },
    role: function () { return roleLocal(); },
    /* a code added, changed or revoked has to reach the shared row straight away, not on the next
       timed sync: the roster is published the moment the staff list is saved */
    publishRoster: function () {
      try {
        var list = readJSON(LS.staffList, []);
        var rs = (Array.isArray(list) ? list : []).map(rosterRow).filter(function (x) { return !!x; });
        writeJSON(LS.staffRoster, rs);
        syncNow('roster');
        return rs.length;
      } catch (e) { return -1; }
    },
    ownerAllowed: function () { return roleAllowedOwner(); },
    syncedRoles: function () { return syncedRoles; },
    version: 5,
    /* an explicit deletion: the screen removed this row and says so. A save alone is not evidence
       (a filtered list, an incomplete view and a lost storage copy all look the same), so the
       tombstone comes from here, not from comparing lists. */
    recordDelete: function (collection, id) {
      /* staged, not published: a screen can cancel, the state update can fail, and a save can be
         rolled back. The marker becomes a tombstone only on a save that really left the row out and
         really landed, so a cancelled deletion never reaches the cloud. */
      try {
        if (!collection || id == null || ARRAYS.indexOf(collection) < 0) return false;
        if (!meta.tombPending || typeof meta.tombPending !== 'object') meta.tombPending = {};
        if (!meta.tombPending[collection] || typeof meta.tombPending[collection] !== 'object') meta.tombPending[collection] = {};
        meta.tombPending[collection][String(id)] = Date.now();
        saveMeta();
        return true;
      } catch (e) { return false }
    },
    pendingDeletes: function () { try { return JSON.parse(JSON.stringify(meta.tombPending || {})) } catch (e) { return {} } },
    recordDeletes: function (list) {
      try {
        var n = 0;
        if (!Array.isArray(list)) return 0;
        for (var i = 0; i < list.length; i++) {
          var it = list[i];
          if (it && it.c && it.id != null && this.recordDelete(it.c, it.id)) n++;
        }
        return n;
      } catch (e) { return 0 }
    },
    replaceAll: replaceAll,
    /* the owner saw that other devices recorded work after the backup and chose to replace
       anyway: the queued replace goes through on the next sync, once */
    confirmReplace: function () {
      if (!meta.pendingReplace) return false;
      meta.pendingReplace.force = true;
      meta.pendingReplace.confirmed = true;
      meta.pendingReplace.confirmedAt = Date.now();
      /* what he agreed to is the write in front of him, not every retry after it: the moment he
         pressed it is kept, so a write that lands later is seen as someone's work */
      meta.pendingReplace.forceAt = Date.now();
      meta.dirty = true;
      saveMeta();
      try { syncNow('restore-confirmed'); } catch (e) {}
      return true;
    },
    pendingReplace: function () { return meta.pendingReplace || null; },
    /* مش استعادة هو طلبها: بنشيل الفلاج وبنرفع حالة الجهاز زي ما هي (دمج عادي، مش استبدال) */
    cancelPendingReplace: function () {
      try {
        delete meta.pendingReplace;
        meta.dirty = true;
        saveMeta();
        setLastError('');
        try { setState('pending') } catch (eC) {}
        try { syncNow('restore-cancelled') } catch (eC) {}
        return true;
      } catch (e) { return false }
    },
    auditRestore: auditRestore,
    auditAppend: auditAppend,
    token: token,
    syncNow: syncNow,
    unsynced: unsynced,
    merge: merge,
    conflicts: function () { return conflictsRead(); },
    conflictsClear: function () { __conflictBatch = []; try { writeJSON(CONFLICTS_KEY, []) } catch (e) {} return true; },
    baseOf: baseOf,
    hash: hash,
    localPayload: localPayload,
    meta: function () { return meta; },
    /* اللي هيتكتب على كل صف، من غير ما يتبعت: التست بيقارن مفاتيح الصف المشترك بقائمة
       vetora_restore في ملف الـ SQL، لأن أي مفتاح زيادة بيرجّع الاستعادة كلها */
    outbound: function (which) {
      try {
        var p = localPayload();
        return which === 'shared' ? withMeta(sharedCopy(p), true) : withMeta(p, false);
      } catch (e) { return null }
    },
    state: function () { return state; },
    lastError: function () { try { return String(lastError || '') } catch (e) { return '' } },
    /* نتيجة آخر دمج للوردية: مين كسب وليه — للوحة التشخيص */
    shiftMerge: function () { try { return window.__vetoraShiftMerge || null } catch (e) { return null } },
    isClinicDevice: function () { try { return !!isClinicDevice() } catch (e) { return null } },
    setDirty: function () { meta.dirty = true; saveMeta(); },
    readRemote: function () { return fetchRemote(); },
    /* the backup bodies, out of the payload: probe, put one, read one back, list the index */
    backupTable: {
      probe: bkProbe,
      put: bkPut,
      get: bkGet,
      index: bkIndex,
      available: function () { return !!(bkAvail && bkAvail.state === 'yes') },
      bytes: bkBytes
    },
    readRemoteShared: function () { return fetchRemote(BRANCH_SHARED); },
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
    /* ---- the clinic PIN and its recovery ---- */
    pinRecord: function () { return localPin(); },
    locksList: function () { return locksGet(); },
    /* a wiped clinic starts from a clean first day: a month lock froze figures that no longer
       exist, so it goes with them instead of making the fresh start read like the old one */
    /* a wipe has to clear the shared row too: it carries the sales, stock, shift, roster and
       attendance the employee devices read, and a wiped owner row alone leaves them on the old
       clinic. The roles map stays, so the same devices keep their roles. */
    wipeSharedRow: async function (next) {
      var srow = null;
      try { srow = await fetchRemote(BRANCH_SHARED); } catch (e) { srow = null; }
      var sc = sharedCopy(next || localPayload());
      try {
        var roles = (srow && srow.payload && srow.payload.roles) || syncedRoles || {};
        if (roles && Object.keys(roles).length) sc.roles = roles;
      } catch (e) {}
      await putRemote(sc, PUSH_OWNER, srow ? srow.version : null, BRANCH_SHARED, !srow);
      try { syncedRoles = sc.roles || syncedRoles; } catch (e) {}
      return true;
    },
    locksClear: function () {
      writeJSON(LOCKS_KEY, []);
      meta.locksWipedAt = Date.now();
      saveMeta();
      return true;
    },
    lockMonth: function (month, figures, by) { return lockMonth(month, figures, by); },
    pinSet: function (rec) {
      var r = pinStamp(rec);
      if (!r) return false;
      writeJSON(PIN_KEY, r);
      /* the app writes the record back without a stamp of its own, so the time this device
       * changed the PIN is kept here: it is what decides which copy is newer on a merge */
      try { meta.pinAt = Number(r.setAt || Date.now()); saveMeta(); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('vetora-pin-updated')); } catch (e) {}
      syncNow('pin-set');
      return true;
    },
    pinResetState: function () {
      var r = pinResetGet();
      if (!r) return { pending: false };
      var at = Date.parse(String(r.at)) || 0;
      var cancelled = !!r.cancelled;
      return {
        pending: !cancelled,
        cancelled: cancelled,
        at: r.at,
        byLabel: r.byLabel || '',
        mine: String(r.by || '') === String(devId),
        ripe: !cancelled && at > 0 && (Date.now() - at) >= PIN_RESET_WAIT,
        waitMs: PIN_RESET_WAIT
      };
    },
    pinResetRequest: function () {
      var cur = pinResetGet();
      if (cur && !cur.cancelled) return { ok: false, reason: 'already', at: cur.at };
      var rec = { at: new Date().toISOString(), by: devId, byLabel: deviceLabel(), except: devId, cancelled: false };
      writeJSON(PIN_RESET_KEY, rec);
      try { window.dispatchEvent(new CustomEvent('vetora-pin-reset')); } catch (e) {}
      syncNow('pin-reset-request');
      return { ok: true, at: rec.at };
    },
    pinResetCancel: function () {
      var cur = pinResetGet();
      if (!cur || cur.cancelled) return { ok: false };
      pinResetSet({ at: new Date().toISOString(), cancelled: true, by: devId, byLabel: deviceLabel(), wasAt: cur.at });
      syncNow('pin-reset-cancel');
      return { ok: true };
    },
    pinResetApply: async function (rec) {
      var st = window.__vetoraOffline.pinResetState();
      if (!st.pending || !st.ripe) return false;
      /* the caller may hand us the password or an already built record: a plain password is
       * minted here, and the request is only spent once the new PIN is actually stored */
      try { if (typeof rec === 'string') rec = await window.VetoraPin.make(rec); } catch (e) { return false; }
      var r = pinStamp(rec);
      if (!r) return false;
      if (!writeJSON(PIN_KEY, r)) return false;
      try { meta.pinAt = Number(r.setAt || Date.now()); saveMeta(); } catch (e) {}
      pinResetSet({ at: new Date().toISOString(), cancelled: true, by: devId, byLabel: deviceLabel(), used: true });
      try { window.dispatchEvent(new CustomEvent('vetora-pin-updated')); } catch (e) {}
      syncNow('pin-reset-apply');
      return true;
    },
    signOutOthers: function () {
      var rec = { at: new Date().toISOString(), by: devId, byLabel: deviceLabel(), except: devId };
      signoutSet(rec);
      registerDevice();
      syncNow('signout');
      return rec;
    },
    /* making this device the clinic device: owner mode only (the admin password), and the
       answer is stamped into the row so the other devices stop writing on their next sync */
    clinicState: function () { return clinicInfo(); },
    clinicClaim: function () {
      var owner = false;
      try { owner = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()); } catch (e) { owner = false; }
      if (!owner) return { ok: false, reason: 'owner-only' };
      var rec = { deviceId: devId, label: deviceLabel(), at: new Date().toISOString(), by: 'owner' };
      if (!clinicSet(rec, true)) return { ok: false, reason: 'write-failed' };
      try { window.dispatchEvent(new CustomEvent('vetora-clinic-changed')); } catch (e) {}
      meta.dirty = true;
      saveMeta();
      syncNow('clinic-claim');
      return { ok: true, label: rec.label };
    }
  };
  try {
    window.__vetoraDevice = {
      isClinic: isClinicDevice,
      info: clinicInfo,
      claim: function () { return window.__vetoraOffline.clinicClaim(); },
      devId: function () { return devId; },
      label: deviceLabel
    };
  } catch (e) {}
})();
