(function(){
"use strict";
/* Vetora restore guard: validate -> summary -> PIN -> snapshot -> explicit confirm -> replace */
var SNAP = "vetora_restore_snapshot_v1";
var ARR = [["movements","سجل الحركات المالية"],["clients","العملاء"],["inventory","المخزن"],["sales","الفواتير"],["expenses","المصاريف"],["grooming","الجرومينج"],["payables","الفلوس اللي علينا"],["staffList","الموظفين"],["auditLogs","سجل الرقابة"],["wasteLogs","الهالك"],["instapayPurchases","مشتريات إنستاباي"],["petSpecies","أنواع الحيوانات"]];
var OBJ = [["shift","الوردية"],["clinicProfile","بيانات العيادة"]];
/* الفارق الحقيقي بين الملف واللي على الجهاز: الصفوف اللي على الجهاز ومش في الملف (هتضيع)،
   والصفوف اللي في الملف والجهاز شايلها كإنها اتشالت (هترجع). المقارنة بالمعرّف مش بالعدد:
   العدد ممكن يتساوى والصفوف مختلفة. */
/* الحقول اللي مش محتوى: بتتغير لوحدها أو بتتكتب للتنظيم، واختلافها مش تعديل بشري.
   القايمة مكتوبة صريحة بقصد — مفيش تجاهل تلقائي لأي حقل فيه "At" في اسمه، لأن ده هيخفي
   تعديلات حقيقية (زي `at` بتاع الجرعة و`atMs` بتاع فتح الوردية). */
var DIFF_IGNORE = {
  id:1,           /* المعرّف نفسه */
  foldedAt:1,     /* ختم بيتكتب على صف الفاتورة لما تتقفل في الوردية — تنظيم، مش تعديل */
  createdAt:1,    /* وقت الإنشاء، مش بيتغير بعد كده */
  updatedAt:1,    /* وقت التعديل نفسه — بنقارن المحتوى، فوجوده مش محتوى */
  editedAt:1,     /* زي updatedAt */
  editedFields:1  /* قايمة أسماء الحقول اللي اتعدلت، مش بيانات */
};
function stableStr(v){
  if(v===null||typeof v!=="object") return JSON.stringify(v);
  if(Array.isArray(v)){ var a=[]; for(var i=0;i<v.length;i++) a.push(stableStr(v[i])); return "["+a.join(",")+"]" }
  var ks=Object.keys(v).sort(), parts=[];
  for(var j=0;j<ks.length;j++) parts.push(JSON.stringify(ks[j])+":"+stableStr(v[ks[j]]));
  return "{"+parts.join(",")+"}";
}
/* بصمة المحتوى: نفس دالة hash بتاعة الدمج لو موجودة، وإلا نسخة محلية مستقلة عن ترتيب المفاتيح */
function contentHash(row){
  var clean={};
  for(var k in row){ if(!Object.prototype.hasOwnProperty.call(row,k)) continue; if(DIFF_IGNORE[k]) continue; clean[k]=row[k] }
  try{
    var off=window.__vetoraOffline;
    if(off&&typeof off.hash==="function") return off.hash(clean);
  }catch(e){}
  return stableStr(clean);
}
function restoreDiff(data, cur, tomb){
  data=data||{}; cur=cur||{}; tomb=tomb||{};
  var out=[], missTotal=0, backTotal=0, changedTotal=0;
  for(var i=0;i<ARR.length;i++){
    var k=ARR[i][0], lbl=ARR[i][1];
    var fileRows=Array.isArray(data[k])?data[k]:[];
    var devRows=Array.isArray(cur[k])?cur[k]:[];
    var inFile={}, dead={};
    for(var a=0;a<fileRows.length;a++){var r=fileRows[a]; if(r&&r.id!=null) inFile[String(r.id)]=r}
    var deadIds=Array.isArray(tomb[k])?tomb[k]:[];
    for(var b=0;b<deadIds.length;b++) dead[String(deadIds[b])]=1;
    var missing=[], back=[], changed=[];
    for(var c=0;c<devRows.length;c++){
      var d=devRows[c];
      if(!d||d.id==null) continue;
      var inF=inFile[String(d.id)];
      if(!inF){ missing.push(d); continue }
      /* موجود في الاتنين: لو المحتوى مختلف، النسخة القديمة هتكتب فوق التعديل */
      if(contentHash(inF)!==contentHash(d)) changed.push(d);
    }
    for(var e=0;e<fileRows.length;e++){var f=fileRows[e]; if(f&&f.id!=null&&dead[String(f.id)]) back.push(f)}
    if(missing.length||back.length||changed.length) out.push({key:k,label:lbl,fileN:fileRows.length,devN:devRows.length,missing:missing,back:back,changed:changed});
    missTotal+=missing.length; backTotal+=back.length; changedTotal+=changed.length;
  }
  return {rows:out,missingTotal:missTotal,backTotal:backTotal,changedTotal:changedTotal};
}
/* صفوف التحذير: الفارق معدود لكل قسم، ومعاها إن فيه نسخة أمان وإزاي يرجعها */
function restoreWarnRows(diff, wouldClear, fileAt){
  var wrows=[];
  (diff&&diff.rows||[]).forEach(function(r){
    if(r.missing.length) wrows.push([r.label,"عندك "+r.devN+" • الملف فيه "+r.fileN+" • "+r.missing.length+" مش في الملف","#fbbf24"]);
    if(r.changed&&r.changed.length) wrows.push([r.label+" — هيرجع لإصدار أقدم",r.changed.length+" صف اتعدّل بعد النسخة وهيرجع لإصداره القديم — مش ضياع كامل","#fbbf24"]);
    if(r.back.length) wrows.push([r.label+" — هترجع","+"+r.back.length+" صف اتشالوا بعد الملف","#94a3b8"]);
  });
  (wouldClear||[]).forEach(function(lbl){ wrows.push([lbl,"الملف مفيهوش القسم ده خالص","#fbbf24"]) });
  wrows.push(["الملف",ageText(fileAt),"#94a3b8"]);
  wrows.push(["نسخة أمان من الوضع الحالي","اتحفظت على الجهاز — الإعدادات ← النسخ التلقائية","#34d399"]);
  return wrows;
}
function ageText(at){
  if(!at) return "الملف مش مكتوب فيه تاريخ";
  var ms=Date.now()-at;
  if(!(ms>0)) return "تاريخ الملف مش مفهوم";
  var mins=Math.round(ms/60000);
  if(mins<2) return "الملف اتعمل حالًا";
  if(mins<60) return "الملف اتعمل قبل "+mins+" دقيقة";
  var hrs=Math.round(mins/60);
  if(hrs<24) return "الملف اتعمل قبل "+hrs+" ساعة";
  var days=Math.floor(hrs/24), rest=hrs%24;
  var word=days===1?"يوم":(days===2?"يومين":(days<=10?"أيام":"يوم"));
  var head=days===2?("قبل يومين"):("قبل "+days+" "+word);
  return "الملف اتعمل "+head+(rest?(" و"+rest+" ساعة"):"");
}
try{window.__vetoraRestoreDiff=restoreDiff}catch(e){}
try{window.__vetoraRestoreWarnRows=restoreWarnRows}catch(e){}
try{window.__vetoraRestoreAge=ageText}catch(e){}
var LS = {movements:"vetora_movements_v1",clients:"vetora_clients_v5",inventory:"vetora_inventory_v5",sales:"vetora_sales_v5",expenses:"vetora_expenses_v5",grooming:"vetora_grooming_v5",payables:"vetora_payables_v5",staffList:"vetora_staff_v5",auditLogs:"vetora_audit_log_v5",wasteLogs:"vetora_waste_log_v5",instapayPurchases:"vetora_instapay_purchases_v5",petSpecies:"vetora_pet_species_v1",shift:"vetora_shift_v5",clinicProfile:"vetora_clinic_profile_v5"};

function readJSON(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}}

/* ledger is optional in a backup: restore it only when the file carries it, never wipe it otherwise */
function mvInject(p){try{if(p&&typeof p==="object"&&!Object.prototype.hasOwnProperty.call(p,"movements")){var a=JSON.parse(localStorage.getItem("vetora_movements_v1")||"[]");p.movements=Array.isArray(a)?a:[]}}catch(e){}return p}
function mvApply(p){try{if(!p||typeof p!=="object")return;if(!Object.prototype.hasOwnProperty.call(p,"movements"))return;var a=p.movements;if(!Array.isArray(a))return;localStorage.setItem("vetora_movements_v1",JSON.stringify(a))}catch(e){}}
try{window.__mvRestoreOpt=mvApply}catch(e){}
/* home visits are optional in a backup, exactly like the ledger: a file that carries them gets
   them restored, a file made before this change keeps the device's copy instead of clearing it */
function hvApply(p){try{if(!p||typeof p!=="object")return;if(!Object.prototype.hasOwnProperty.call(p,"homeVisits"))return;var a=p.homeVisits;if(!Array.isArray(a))return;
  var ok=true;for(var i=0;i<a.length;i++){var r=a[i];if(!r||typeof r!=="object"||Array.isArray(r)||r.id==null||String(r.id).trim()===""){ok=false;break}}
  if(!ok)return;localStorage.setItem("vetora_home_visits_v1",JSON.stringify(a))}catch(e){}}
try{window.__hvRestoreOpt=hvApply}catch(e){}
/* daily backup: one snapshot per day, kept on this device AND in the cloud so a wiped
   device can still be recovered from a device that synced that day */
function cloudBackupsRead(){try{var a=JSON.parse(localStorage.getItem("vetora_backups_v1")||"[]");return Array.isArray(a)?a:[]}catch(e){return[]}}
function cloudBackupsWrite(a){try{localStorage.setItem("vetora_backups_v1",JSON.stringify(a));return true}catch(e){return false}}
/* the bodies live in vetora_backup now; the array above carries the index only. A project that
   has not run sql/04 has no table, so an entry can still carry its own payload and both shapes
   are read the same way. */
function bkTable(){ try{ var off=window.__vetoraOffline; return (off&&off.backupTable)||null }catch(e){ return null } }
/* the index entry the payload carries: no body, so the payload stops growing with every copy */
function bkIndexEntry(e){ return {id:e.id,day:e.day,at:e.at,reason:e.reason,bytes:e.bytes} }
async function syncBackupsToLocal(){
  try{
    var cb=cloudBackupsRead(); if(!cb.length)return;
    var loc=snapsRead(), ids={}, days={}, added=false;
    var dayOf=function(sp){ return String((sp&&sp.day)||String((sp&&sp.at)||"").slice(0,10)) };
    for(var i=0;i<loc.length;i++){
      if(loc[i]&&loc[i].id) ids[loc[i].id]=1;
      /* a day that already has a snapshot on this device needs no second copy of the same day */
      if(loc[i]&&loc[i].reason!=="قبل استعادة نسخة"&&loc[i].reason!=="قبل مسح البيانات التجريبية") days[dayOf(loc[i])]=1;
    }
    var bt=bkTable();
    for(var j=0;j<cb.length;j++){
      var s2=cb[j]; if(!s2||!s2.id||ids[s2.id]) continue;
      var d2=dayOf(s2); if(days[d2]) continue;
      /* an index entry has no body: fetch it before it becomes a snapshot on this device, and
         skip it if the fetch fails rather than leaving an empty copy that looks restorable */
      if(!s2.payload&&bt){ try{ var row=await bt.get(s2.id); if(row&&row.payload) s2=Object.assign({},s2,{payload:row.payload}) }catch(e){} }
      if(!s2.payload) continue;
      loc.push(s2); ids[s2.id]=1; days[d2]=1; added=true;
    }
    if(added){ loc.sort(function(a,b){return String((b&&b.at)||"").localeCompare(String((a&&a.at)||""))}); loc=snapsTrim(loc); snapsWrite(loc) }
  }catch(e){}
}
/* wipe: full backup first (device snapshot + a cloud copy inside the payload), verify it,
   then replace everything with an empty working set. Refuses when the backup fails. */
window.__vetoraWipe = {
  run: function () {
    var out = { ok: false, step: 'start' };
    if (window.__vetoraCaps && !window.__vetoraCaps.can('wipe')) { out.error = 'المسح للمالك بس — كلمة مرور الإدارة مطلوبة'; return Promise.resolve(out); }
    return Promise.resolve().then(async function () {
      var off = window.__vetoraOffline;
      if (!off || typeof off.replaceAll !== 'function' || typeof off.readRemote !== 'function') {
        out.error = 'المزامنة السحابية مش جاهزة على الجهاز ده — اعمل تحديث للصفحة وجرب تاني';
        return out;
      }
      var p = currentPayload();
      var n = 0, k;
      for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && Array.isArray(p[k])) n += p[k].length }
      if (n === 0) { out.error = 'مفيش بيانات على الجهاز أصلاً'; return out }
      out.rows = n;

      out.step = 'snapshot';
      var sid = snapTake('قبل مسح البيانات التجريبية');
      if (!sid) { out.error = 'مش قادر أعمل نسخة احتياطية على الجهاز — المسح اتوقف'; return out }
      var loc = snapsRead(), okL = false;
      for (var i = 0; i < loc.length; i++) { if (loc[i] && loc[i].id === sid) okL = true }
      if (!okL) { out.error = 'النسخة الاحتياطية مش موجودة بعد الحفظ — المسح اتوقف'; return out }
      out.localBackup = sid;

      out.step = 'cloudBackup';
      var d = new Date();
      var day = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      var stamp = day + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + ('0' + d.getSeconds()).slice(-2);
      var bid = 'bk-' + stamp;
      var cb = cloudBackupsRead();
      var __locks = [];
      try { __locks = (off.locksList && off.locksList()) || [] } catch (__e) {}
      var reason = 'نسخة قبل مسح البيانات التجريبية';
      /* the body goes to vetora_backup first, and the local index entry is written only after
         the row is on the server. With no table yet (a project that has not run sql/04) the body
         stays in the entry exactly as before, so the wipe works either way. */
      var bt = bkTable(), btOk = false, btErr = null, btEntry = null;
      if (bt) {
        var st = { state: 'no-table' };
        try { st = await bt.probe(true) } catch (e) { st = { state: 'error' } }
        /* the table is there but would not answer: stop. A wipe that falls back to the old shape
           on a broken table is a wipe whose copy nobody checked. */
        if (st.state === 'error') { out.error = 'جدول النسخ مش بيرد — المسح اتوقف والبيانات زي ما هي. جرّب تاني بعد شوية'; return out }
        if (st.state === 'yes') {
          try { btEntry = await bt.put({ id: bid, day: day, at: d.toISOString(), reason: reason, payload: p }); btOk = true }
          catch (e) { btErr = String((e && e.message) ? e.message : e) }
          if (btErr) { out.error = 'مش قادر أحفظ نسخة السحابة (' + btErr + ') — المسح اتوقف'; return out }
        }
      }
      var entry = btOk ? Object.assign({ id: bid, at: d.toISOString(), day: day, reason: reason }, bkIndexEntry(btEntry))
                       : { id: bid, at: d.toISOString(), day: day, reason: reason, payload: p, periodLocks: __locks };
      cb.unshift(entry);
      while (cb.length > 8) cb.pop();
      if (!cloudBackupsWrite(cb)) { out.error = 'مش قادر أحفظ نسخة السحابة — المسح اتوقف'; return out }
      var cb2 = cloudBackupsRead(), okC = false;
      for (var j = 0; j < cb2.length; j++) { if (cb2[j] && cb2[j].id === bid) okC = true }
      if (!okC) { out.error = 'نسخة السحابة مش موجودة بعد الحفظ — المسح اتوقف'; return out }
      out.cloudBackup = bid;
      out.cloudBackupTable = btOk;
      out.wipeId = 'wipe-' + d.getTime();

      out.step = 'clear';
      var cleared = {};
      for (var a = 0; a < ARR.length; a++) cleared[ARR[a][0]] = [];
      cleared.backups = cb2;
      cleared.movements = [];
      /* الدفتر ده مش بيانات عيادة — المسح بيمسح الشغل، مش دفتر صاحب البرنامج */
      cleared.subscriptions = readJSON("vetora_subscriptions_v1", []);
      /* the staff roster and the attendance days go with the staff list: a wiped clinic must not
         keep codes that sign someone in to a place with no staff */
      cleared.staffRoster = [];
      cleared.attendance = [];
      cleared.shift = { isOpen: false, date: '', openedAt: '', openedAtMs: 0, openingCash: 0, debtCollectionsCash: 0, refundsCash: 0, history: [], wipeId: 'wipe-' + d.getTime() };
      var cp = null;
      try { cp = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5') || 'null') } catch (e) { cp = null }
      cleared.clinicProfile = (cp && typeof cp === 'object' && !Array.isArray(cp)) ? cp : null;
      /* the copy above was taken a moment ago, so nothing on the cloud can be newer than it: the
         replace goes through without the "the cloud moved after the backup" question a file
         restore gets. Without this the wipe queued a pending replace and then verified against a
         cloud row it had never written. */
      try { cleared.__wipeMeta = { at: d.toISOString(), by: String((window.__vetoraDevice && window.__vetoraDevice.devId && window.__vetoraDevice.devId()) || '') } } catch (e) {}

      /* the month locks go with the data they froze: a wiped clinic reads as day one, not as a
         month still locked over figures that no longer exist (the old lock rows stay inside the
         pre-wipe cloud backup above, as an archive) */
      try { out.locksCleared = (off.locksClear && off.locksClear()) ? true : false } catch (__e) { out.locksCleared = false }

      return off.replaceAll(cleared).then(function () {
        out.step = 'shared';
        return Promise.resolve()
          .then(function () { return off.wipeSharedRow ? off.wipeSharedRow(cleared) : null; })
          .then(function () { out.sharedCleared = true; })
          .catch(function (e) { out.sharedError = String((e && e.message) ? e.message : e); });
      }).then(async function () {
        out.step = 'verify';
        return off.readRemote().then(async function (row) {
          var rp = (row && row.payload) || {};
          var hasBk = false, list = rp.backups;
          if (Array.isArray(list)) { for (var q = 0; q < list.length; q++) { if (list[q] && list[q].id === bid) hasBk = true } }
          /* with the table, the proof is the row read back from the server with its body in it */
          if (btOk && bt) {
            hasBk = false;
            try { var bkRow = await bt.get(bid); hasBk = !!(bkRow && bkRow.payload) } catch (e) { hasBk = false }
            out.cloudBackupRowRead = hasBk;
          }
          var left = 0;
          var work = ['sales', 'inventory', 'clients', 'expenses', 'payables', 'grooming', 'movements', 'wasteLogs', 'staffList', 'instapayPurchases'];
          for (var w = 0; w < work.length; w++) { left += Array.isArray(rp[work[w]]) ? rp[work[w]].length : 0 }
          out.cloudBackupOnCloud = hasBk;
          out.cloudRowsLeft = left;
          /* الصف المشترك بيشيل العملاء والمخزن والمبيعات والوردية، والجهاز الموظف بيقرا منه.
             لو فضل فيه صفوف، أي جهاز بيفتح بعد كده بيرجّعها تاني للجهاز اللي اتمسح. */
          var leftS = 0;
          try {
            var srow2 = off.readRemoteShared ? await off.readRemoteShared() : null;
            var sp2 = (srow2 && srow2.payload) || {};
            for (var w2 = 0; w2 < work.length; w2++) { leftS += Array.isArray(sp2[work[w2]]) ? sp2[work[w2]].length : 0 }
          } catch (eS) { leftS = 0 }
          out.cloudRowsLeftShared = leftS;
          /* لو التأكيد فشل، الجهاز بيرجع لصورته اللي كان عليها قبل المسح: مسح محلي
             ونسخة مش متأكدة معناها جهاز فاضي وسحابة لسه فيها الداتا، وأي جهاز تاني
             يرفع النسخة القديمة بعدها. الرجوع بيخلي الجهاز والسحابة متطابقين. */
          var __rollback = function () {
            try {
              return Promise.resolve(off.replaceAll(p)).then(function () { out.rolledBack = true; return out; }).catch(function () { return out; });
            } catch (e) { return out }
          };
          if (!hasBk) { out.error = 'النسخة الاحتياطية مش ظاهرة في السحابة — المسح اتوقف والبيانات رجعت زي ما كانت. اتأكد من النت وجرّب تاني'; return __rollback() }
          if (left > 0) { out.error = 'السحابة لسه فيها ' + left + ' صف — المسح اتوقف والبيانات رجعت زي ما كانت. جرّب تاني لما النت يستقر'; return __rollback() }
          if (leftS > 0) { out.error = 'الصف المشترك لسه فيه ' + leftS + ' صف — المسح اتوقف والبيانات رجعت زي ما كانت. جرّب تاني'; return __rollback() }
          out.ok = true;
          return out;
        });
      });
    }).catch(function (e) {
      out.error = String((e && e.message) ? e.message : e);
      return out;
    });
  }
};
async function snapDailyCloud(p){
  try{
    var d=new Date(), today=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);
    var cb=cloudBackupsRead();
    for(var i=0;i<cb.length;i++){ if(cb[i]&&cb[i].day===today) return }
    var id="bk-"+today, at=d.toISOString(), reason="نسخة سحابية يومية";
    /* the body goes to the table; only its index travels in the payload. If the table is not
       there yet (or the write fails) the old shape is used, so a day is never left without a copy. */
    var bt=bkTable(), entry=null, putOk=false;
    if(bt){
      try{
        var st=await bt.probe();
        if(st&&st.state==='yes'){
          /* one retry: a body this size can lose its connection, and a second attempt costs a
             moment where falling back puts the whole copy back into the payload for the day */
          for(var tryN=0; tryN<2 && !putOk; tryN++){
            try{ entry=await bt.put({id:id,day:today,at:at,reason:reason,payload:p}); putOk=true }
            catch(e){ if(tryN===1) putOk=false }
          }
        }
      }catch(e){ putOk=false }
    }
    var snap = putOk ? Object.assign({id:id,at:at,day:today,reason:reason},bkIndexEntry(entry))
                     : {id:id,at:at,day:today,reason:reason,payload:p};
    cb.unshift(snap);
    while(cb.length>5)cb.pop();
    if(cloudBackupsWrite(cb)){
      try{ if(window.__vetoraOffline){ window.__vetoraOffline.setDirty(); window.__vetoraOffline.syncNow("daily-backup") } }catch(e){}
    }
  }catch(e){}
}
setTimeout(function(){
  snapsReady().then(function(){
  try{ syncBackupsToLocal().catch(function(){}) }catch(e){}
  try{
    var p=currentPayload(), n=0, k;
    for(k in p){ if(Object.prototype.hasOwnProperty.call(p,k)&&Array.isArray(p[k])) n+=p[k].length }
    if(n>0){ snapDaily(); snapDailyCloud(p).catch(function(){}) }
  }catch(e){}
  }).catch(function(){});
  /* الجهاز ممكن يفضل مفتوح باليوم كله: نفس الفحص كل ٥ دقايق، وبياخد مرة واحدة في اليوم بس */
  try{
    setInterval(function(){
      try{
        var sid=snapDaily();
        if(sid){ snapDailyCloud(currentPayload()).catch(function(){}) }
      }catch(e){}
    }, 300000);
  }catch(e){}
}, 6000);
try{ snapsHydrate() }catch(e){}


function currentPayload(){
  try{ if(window.__vetoraOffline&&window.__vetoraOffline.localPayload){var p=window.__vetoraOffline.localPayload();if(p&&typeof p==="object")return mvInject(p)} }catch(e){}
  var o={}; for(var i=0;i<ARR.length;i++){var v=readJSON(LS[ARR[i][0]],[]);o[ARR[i][0]]=Array.isArray(v)?v:[]}
  for(var j=0;j<OBJ.length;j++){var w=readJSON(LS[OBJ[j][0]],null);o[OBJ[j][0]]=(w&&typeof w==="object"&&!Array.isArray(w))?w:null}
  return mvInject(o);
}

/* النسخ التلقائية: بحد أقصى 10، وبميزانية حجم حوالي نسخة كاملة من البيانات،
   عشان جهاز فيه سنة كاملة ما يوصّلش التخزين للسقف. النسخ اللي بتتاخد قبل خطوة
   خطيرة (استعادة/مسح/ترحيل) مش بتتشال بالميزانية. */
var SNAP_AUTO_MAX = 10;
var SNAP_BUDGET_CHARS = 2000000;
function snapsTrim(a){
  var out=[], autoN=0, autoChars=0;
  for(var i=0;i<a.length;i++){
    var sp=a[i]; if(!sp) continue;
    var deliberate=(sp.reason==="قبل استعادة نسخة"||sp.reason==="قبل مسح البيانات التجريبية"||sp.reason==="قبل ترحيل فواتير الزيارات");
    if(deliberate){ out.push(sp); continue }
    var n=0; try{ n=JSON.stringify(sp).length }catch(e){ n=0 }
    if(autoN>=SNAP_AUTO_MAX) continue;
    if(autoN>0 && autoChars+n>SNAP_BUDGET_CHARS) continue;
    out.push(sp); autoN++; autoChars+=n;
  }
  return out;
}
/* النسخ بتتخزن في IndexedDB مش في localStorage: النسخة الواحدة نسخة كاملة من البيانات،
   وفيه جهاز بيشتغل سنة كاملة، فالنسخ على localStorage كانت بتوصل لسقف التخزين.
   الشكل نفسه ({id, at, day, reason, payload}) والضمانات نفسها، والقراءة بقت من كاش
   في الذاكرة بيتحمّل أول ما الصفحة تفتح، فباقي الكود بيقرا ويكتب زي ما هو. */
var SNAPS = "vetora_snapshots_v1";          /* المفتاح القديم: بيتنقل منه مرة واحدة وبعدها بيتشال */
var SNAPS_DB = "vetora_snaps", SNAPS_STORE = "snapshots", SNAPS_KEY = "all";
var SNAPS_CACHE = [], SNAPS_LOADED = false, SNAPS_IDB_OK = true, SNAPS_HYDRATING = null;

function snapsIdbOpen(){
  return new Promise(function(res,rej){
    try{
      if(!window.indexedDB) return rej(new Error('no-idb'));
      var r=indexedDB.open(SNAPS_DB,1);
      r.onupgradeneeded=function(){ try{ if(!r.result.objectStoreNames.contains(SNAPS_STORE)) r.result.createObjectStore(SNAPS_STORE) }catch(e){} };
      r.onsuccess=function(){ res(r.result) };
      r.onerror=function(){ rej(r.error||new Error('idb-open')) };
      r.onblocked=function(){ rej(new Error('idb-blocked')) };
    }catch(e){ rej(e) }
  });
}
function snapsIdbReadAll(){
  return snapsIdbOpen().then(function(db){ return new Promise(function(res,rej){
    try{
      var tx=db.transaction(SNAPS_STORE,'readonly');
      var g=tx.objectStore(SNAPS_STORE).get(SNAPS_KEY);
      g.onsuccess=function(){ var v=g.result; res(Array.isArray(v)?v:[]) };
      g.onerror=function(){ rej(g.error||new Error('idb-get')) };
    }catch(e){ rej(e) }
  }) });
}
function snapsIdbWriteAll(a){
  return snapsIdbOpen().then(function(db){ return new Promise(function(res,rej){
    try{
      var tx=db.transaction(SNAPS_STORE,'readwrite');
      tx.objectStore(SNAPS_STORE).put(a,SNAPS_KEY);
      tx.oncomplete=function(){ res(true) };
      tx.onerror=function(){ rej(tx.error||new Error('idb-put')) };
    }catch(e){ rej(e) }
  }) });
}
function snapsLegacyRead(){ try{var a=JSON.parse(localStorage.getItem(SNAPS)||"[]");return Array.isArray(a)?a:[]}catch(e){return[]} }
function snapsLegacyDrop(){ try{ localStorage.removeItem(SNAPS) }catch(e){} }
function snapsHydrate(){
  if(SNAPS_HYDRATING) return SNAPS_HYDRATING;
  var legacy=snapsLegacyRead();
  SNAPS_HYDRATING=snapsIdbReadAll().then(function(fromDb){
    if(fromDb.length){
      SNAPS_CACHE=fromDb; snapsLegacyDrop();
      if(legacy.length) snapsIdbWriteAll(fromDb).catch(function(){});
    }else if(legacy.length){
      SNAPS_CACHE=legacy;
      return snapsIdbWriteAll(legacy).then(function(){ snapsLegacyDrop(); return legacy }).catch(function(){ SNAPS_IDB_OK=false; return legacy });
    }else{
      SNAPS_CACHE=[];
    }
    SNAPS_LOADED=true;
    return SNAPS_CACHE;
  }).catch(function(){
    SNAPS_IDB_OK=false; SNAPS_CACHE=legacy; SNAPS_LOADED=true; SNAPS_HYDRATING=null; return SNAPS_CACHE;
  });
  return SNAPS_HYDRATING;
}
function snapsReady(){ return SNAPS_LOADED ? Promise.resolve(SNAPS_CACHE) : snapsHydrate() }
try{ snapsHydrate() }catch(e){}
function snapsRead(){ return SNAPS_CACHE }
function snapsWrite(a){
  a=Array.isArray(a)?a:[];
  if(!SNAPS_LOADED){
    /* أول كتابة ممكن تحصل قبل ما القايمة القديمة تتحمّل (ترحيل فواتير الزيارات مثلاً):
       بنلم اللي في المفتاح القديم معاها ونشيله، بدل ما نكتب فوقه ونضيّعه */
    try{
      var lg=snapsLegacyRead();
      if(lg.length){
        var seen={}; a.forEach(function(x){ if(x&&x.id) seen[x.id]=1 });
        lg.forEach(function(x){ if(x&&x.id&&!seen[x.id]){ a.push(x); seen[x.id]=1 } });
      }
      snapsLegacyDrop();
    }catch(e){}
  }
  SNAPS_CACHE=a;
  SNAPS_LOADED=true;
  if(!SNAPS_IDB_OK){ try{ localStorage.setItem(SNAPS,JSON.stringify(SNAPS_CACHE)); return true }catch(e){ return false } }
  snapsIdbWriteAll(SNAPS_CACHE).catch(function(){
    /* لو IndexedDB مش متاح (وضع خاص أو متصفح قديم): بنرجع للمفتاح القديم بدل ما نضيع النسخ */
    SNAPS_IDB_OK=false;
    try{ localStorage.setItem(SNAPS,JSON.stringify(SNAPS_CACHE)) }catch(e){}
  });
  return true;
}
function snapsAdd(snap){
  if(!snap) return null;
  var a=snapsRead().slice();
  a.unshift(snap);
  a=snapsTrim(a);
  snapsWrite(a);
  return snap.id||null;
}
function snapTake(reason){
  var p=currentPayload();
  var __d=new Date(),__day=__d.getFullYear()+"-"+("0"+(__d.getMonth()+1)).slice(-2)+"-"+("0"+__d.getDate()).slice(-2);
  var snap={id:"snap-"+Date.now()+"-"+Math.random().toString(36).slice(2,6),at:__d.toISOString(),day:__day,reason:String(reason||""),payload:p};
  var a=snapsTrim([snap].concat(snapsRead()));
  var ok=snapsWrite(a);
  while(!ok&&a.length>1){a.pop();ok=snapsWrite(a)}
  return ok?snap.id:null;
}
function snapDaily(){
  var a=snapsRead(),d=new Date();
  var today=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);
  for(var i=0;i<a.length;i++){
    var sp=a[i]; if(!sp) continue;
    var day=sp.day||String(sp.at||"").slice(0,10);
    var auto=(sp.reason==="تلقائي"||sp.reason==="نسخة سحابية يومية");
    if(auto&&day===today) return null;   /* اليوم له نسخة تلقائية بالفعل — مش هتتكرر */
  }
  return snapTake("تلقائي");
}
function snapCounts(sp){
  var out=[],p=(sp&&sp.payload)||{};
  for(var i=0;i<ARR.length;i++){var k=ARR[i][0],n=Array.isArray(p[k])?p[k].length:0;if(n)out.push(ARR[i][1]+": "+n)}
  return out;
}
function snapUI(){
  var arr=snapsRead();
  var wrap=document.createElement("div");
  wrap.setAttribute("dir","rtl");
  wrap.style.cssText="position:fixed;inset:0;z-index:100003;background:rgba(2,8,20,.88);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif";
  var card=document.createElement("div");
  card.style.cssText="max-width:560px;width:100%;max-height:88vh;overflow:auto;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:20px;color:#fff";
  var h=document.createElement("div");h.style.cssText="font-size:16px;font-weight:900;margin-bottom:4px";h.textContent="النسخ التلقائية (آخر 10)";
  var sub=document.createElement("div");sub.style.cssText="font-size:12px;color:#94B8E8;margin-bottom:8px";sub.textContent="نسخة واحدة بتتاخد أول فتح في اليوم، ونسخة قبل أي استعادة أو مسح. الجهاز بيحتفظ بآخر 10. النسخ اللي عليها \"سحابي\" محفوظة في السحابة كمان، فبتنفع لو الجهاز ضاع.";
  var refB=document.createElement("button");
  refB.style.cssText="width:100%;margin-bottom:12px;background:#0b2447;color:#fff;border:1px solid rgba(0,163,255,.45);border-radius:10px;padding:8px;font:800 12px system-ui;cursor:pointer";
  refB.textContent="تحديث من السحابة";
  refB.onclick=function(){ try{ refreshCloudSnaps(wrap) }catch(e){} };
  card.appendChild(h);card.appendChild(sub);card.appendChild(refB);
  if(!arr.length){var em=document.createElement("div");em.style.cssText="font-size:12px;color:#94B8E8";em.textContent="مفيش نسخ لسه.";card.appendChild(em)}
  arr.forEach(function(sp){
    var row=document.createElement("div");
    row.style.cssText="border:1px solid rgba(30,73,138,.8);background:#030D21;border-radius:12px;padding:10px;margin-bottom:8px;display:flex;justify-content:space-between;gap:10px;align-items:center";
    var box=document.createElement("div");
    var t=document.createElement("div");t.style.cssText="font-size:12px;font-weight:800";
    try{t.textContent=(sp.reason||"نسخة")+" — "+new Date(sp.at).toLocaleString("ar-EG")}catch(e){t.textContent=(sp.reason||"نسخة")}
    if(String(sp.id||"").indexOf("bk-")===0){
      var tag=document.createElement("span");
      tag.style.cssText="display:inline-block;margin-inline-start:6px;background:rgba(0,119,255,.22);border:1px solid rgba(0,163,255,.5);color:#7CC4FF;border-radius:6px;padding:1px 6px;font:800 10px system-ui";
      tag.textContent="سحابي";
      t.appendChild(tag);
    }
    var c=document.createElement("div");c.style.cssText="font-size:11px;color:#94B8E8;margin-top:3px";c.textContent=snapCounts(sp).join(" • ").slice(0,140);
    box.appendChild(t);box.appendChild(c);
    var b=document.createElement("button");
    b.style.cssText="flex:0 0 auto;background:#0077FF;color:#fff;border:0;border-radius:10px;padding:8px 12px;font:800 12px system-ui;cursor:pointer";
    b.textContent="استعادة";
    b.onclick=function(){restoreFromSnap(sp.id,wrap)};
    row.appendChild(box);row.appendChild(b);
    card.appendChild(row);
  });
  var close=document.createElement("button");
  close.style.cssText="width:100%;margin-top:6px;background:#0b2447;color:#fff;border:1px solid rgba(0,163,255,.4);border-radius:12px;padding:10px;font:800 13px system-ui;cursor:pointer";
  close.textContent="إغلاق";close.onclick=function(){if(wrap.parentNode)wrap.parentNode.removeChild(wrap)};
  card.appendChild(close);
  wrap.appendChild(card);
  wrap.addEventListener("click",function(e){if(e.target===wrap&&wrap.parentNode)wrap.parentNode.removeChild(wrap)});
  document.body.appendChild(wrap);
}
async function snapUIAsync(){ try{ await snapsReady() }catch(e){} snapUI() }
async function refreshCloudSnaps(wrap){
  var off=window.__vetoraOffline;
  if(!off||typeof off.readRemote!=="function"){ await info("مش متاح","الصفحة دي مش بتوصل للسحابة. اعمل تحديث وجرّب."); return; }
  if(typeof navigator!=="undefined"&&navigator.onLine===false){ await info("مفيش نت","تحديث النسخ من السحابة محتاج نت. النسخ اللي على الجهاز شغالة عادي."); return; }
  var row=null;
  try{ row=await off.readRemote() }catch(e){ row=null }
  if(!row||!row.payload){ await info("مش قادر أجيب من السحابة","محاولة القراءة ما رجعتش بيانات. جرّب تاني بعد شوية."); return; }
  var remote=Array.isArray(row.payload.backups)?row.payload.backups:[];
  var cur=cloudBackupsRead(), ids={}, merged=[];
  for(var i=0;i<remote.length;i++){ var b1=remote[i]; if(b1&&b1.id&&!ids[b1.id]){ ids[b1.id]=1; merged.push(b1) } }
  for(var j=0;j<cur.length;j++){ var b2=cur[j]; if(b2&&b2.id&&!ids[b2.id]){ ids[b2.id]=1; merged.push(b2) } }
  merged.sort(function(a,b){ return String((b&&b.at)||"").localeCompare(String((a&&a.at)||"")) });
  while(merged.length>5) merged.pop();
  if(!merged.length){ await info("مفيش نسخ سحابية","السحابة مفيهاش نسخ محفوظة دلوقتي. النسخ بتتاخد أول فتح وردية كل يوم."); return; }
  cloudBackupsWrite(merged);
  await syncBackupsToLocal();
  if(wrap&&wrap.parentNode) wrap.parentNode.removeChild(wrap);
  snapUI();
}
async function restoreFromSnap(id,wrap){
  try{ await snapsReady() }catch(e){}
  var arr=snapsRead(),sp=null;
  for(var i=0;i<arr.length;i++)if(arr[i].id===id)sp=arr[i];
  if(!sp)return;
  var ok=await modal({title:"استعادة نسخة",note:"هيتم استبدال بيانات الجهاز بالنسخة دي. هتتاخد نسخة أمان من الوضع الحالي الأول.",
    rows:[["النسخة",(sp.reason||"")+" — "+new Date(sp.at).toLocaleString("ar-EG"),"#94B8E8"]],
    buttons:[{label:"إلغاء",value:"cancel"},{label:"متابعة",value:"go",primary:true}]});
  if(!ok||ok.value!=="go")return;
  var pin=await askPin(); if(!pin)return;
  snapTake("قبل استعادة نسخة");
  if(!(await unsyncedGuard())) return;
  var __heldSnap=false;
  try{ if(window.__vetoraMode&&typeof window.__vetoraMode.hold==="function"){ window.__vetoraMode.hold("restore-snap"); __heldSnap=true } }catch(e){}
  try{
  var fn=window.__vetoraDoRestore;
  var canApp=!!(window.__vetoraOffline&&window.__vetoraOffline.replaceAll);
  try{if(window.__mvRestoreOpt)window.__mvRestoreOpt(sp.payload)}catch(e){}
  if(typeof fn==="function"&&canApp){
    try{fn(sp.payload);if(wrap&&wrap.parentNode)wrap.parentNode.removeChild(wrap);return}catch(e){}
  }
  try{
    var p=sp.payload||{};
    for(var k in LS){if(Object.prototype.hasOwnProperty.call(LS,k)&&p[k]!==undefined){try{localStorage.setItem(LS[k],JSON.stringify(p[k]))}catch(e){}}}
    try{localStorage.setItem(SNAP,JSON.stringify({at:new Date().toISOString(),payload:p}))}catch(e){}
    if(wrap&&wrap.parentNode)wrap.parentNode.removeChild(wrap);
    location.reload();
  }catch(e){await info("الاستعادة ما تمتش","حصلت مشكلة: "+String(e&&e.message?e.message:e))}
  }finally{ if(__heldSnap){ try{ window.__vetoraMode.release() }catch(e){} } }
}
/* a shop with no copy of its data off the phone is one lost phone away from losing everything.
   This notice was a full-width bar pinned over the page: it sat on top of the drawer card at 430
   and on the device chips at both widths, and it never went away on its own. It is now a real
   toast: narrow and centred, above the bottom stack, gone in 12 seconds or on a tap, and shown
   once per session. The backup chip still shows the standing state, so nothing is lost by the
   notice stepping back. */
var __backupNoteShown=false;   /* في الذاكرة كمان: لو sessionStorage مقفول (وضع خاص) ميرجعش كل دقيقة */
function backupNotice(){
  try{
    var id="vt-backup-note", SHOWN="vetora_backup_note_shown_v1", el=document.getElementById(id);
    var already=__backupNoteShown;
    try{ if(sessionStorage.getItem(SHOWN)==="1") already=true }catch(e){}
    if(already){ if(el&&el.parentNode) el.parentNode.removeChild(el); return }
    var lb=null;
    try{ lb=JSON.parse(localStorage.getItem("vetora_last_manual_backup_v1")||"null") }catch(e){ lb=null }
    var at=(lb&&lb.at)?Date.parse(lb.at):0;
    /* a wipe starts this reminder again: the clinic is empty, so a file copy from before the wipe
       says nothing about whether the work done since is backed up. The clock restarts from the
       wipe itself; no backup is touched and the notice never claims a file was downloaded. */
    try{
      var __m=JSON.parse(localStorage.getItem("vetora_offline_sync_v1")||"null")||{};
      var __w=Number(__m.locksWipedAt||0);
      if(__w>at) at=__w;
    }catch(e){}
    var days=at?Math.floor((Date.now()-at)/86400000):null;
    if(days!==null&&days<7){ if(el&&el.parentNode) el.parentNode.removeChild(el); return }
    if(!el){
      el=document.createElement("div");
      el.id=id; el.setAttribute("dir","rtl");
      /* عرض محدود في النص: على 1280 كان بياخد الشاشة كلها ويلبس على الكارت اللي تحته */
      el.style.cssText="position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100003;background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.65);color:#FDE68A;border-radius:12px;padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45);cursor:pointer";
      var close=function(){
        __backupNoteShown=true;
        try{ sessionStorage.setItem(SHOWN,"1") }catch(e){}
        try{ if(el&&el.parentNode) el.parentNode.removeChild(el) }catch(e){}
      };
      el.onclick=close;
      document.body.appendChild(el);
      /* فوق المكدّس مش فوقه: بيتقاس مع الشيبس وأزرار التصدير */
      try{ if(window.__vetoraBottom) window.__vetoraBottom.raise(el) }catch(e){}
      setTimeout(close,12000);
    }
    el.textContent = days===null
      ? "لسه ما نزّلتش نسخة احتياطية على ملف — نزّلها من الإعدادات › المزامنة السحابية والأمان"
      : ("بقالك "+days+" يوم من غير نسخة احتياطية على ملف — نزّل نسخة من الإعدادات");
  }catch(e){}
}
window.__vetoraBackupNotice=backupNotice;
/* a wipe pressed on another device can remove rows this device recorded after it: say so in
   plain words and point at the device snapshot that keeps them, instead of deleting them quietly */
(function(){
  function card(info){
    if(document.getElementById("vt-wipe-lost")) return;
    var total=Number(info&&info.total||0);
    if(!total) return;
    var sales=Number((info.counts&&info.counts.sales||[]).length);
    var host=document.createElement("div");
    host.id="vt-wipe-lost";
    host.setAttribute("dir","rtl");
    host.style.cssText="position:fixed;inset:0;z-index:100019;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,.72);padding:16px";
    var box=document.createElement("div");
    box.style.cssText="max-width:440px;width:100%;background:#1c1917;border:1px solid rgba(244,63,94,.6);border-radius:16px;padding:16px;color:#ffe4e6;font:700 13px/1.9 system-ui;box-shadow:0 20px 50px rgba(0,0,0,.5)";
    var h=document.createElement("div");
    var __by=(info&&typeof info.by==="number")?info.by:-1;
    h.textContent=__by===1?"مسح اتعمل من الجهاز ده شال شغل منه":(__by===0?"مسح من جهاز تاني شال شغل من الجهاز ده":"مسح شال شغل من الجهاز ده");
    h.style.cssText="font:800 15px system-ui;color:#fb7185;margin-bottom:8px";
    var p=document.createElement("div");
    p.textContent=(__by===1?"المسح اللي اتعمل من الجهاز ده شال ":__by===0?"المسح اللي اتعمل من جهاز تاني شال ":"المسح اللي اتعمل شال ")+total+" صف كانوا لسه على الجهاز ده"+(sales?("، منهم "+sales+" فاتورة"):"")+". الحاجات دي محفوظة في نسخة على الجهاز باسم «قبل استلام مسح من جهاز تاني» — تقدر ترجعها لو محتاجها.";
    var row=document.createElement("div");
    row.style.cssText="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap";
    var open=document.createElement("button");
    open.textContent="افتح النسخ على الجهاز";
    open.style.cssText="flex:1;min-width:170px;background:#0077FF;color:#fff;border:0;border-radius:10px;padding:10px;font:800 13px system-ui;cursor:pointer";
    open.onclick=function(){
      try{ localStorage.removeItem("vetora_wipe_lost_v1") }catch(e){}
      host.remove();
      try{ if(typeof snapUI==="function") snapUI() }catch(e){}
    };
    var ok=document.createElement("button");
    ok.textContent="تمام، سيبهم متشالين";
    ok.style.cssText="flex:1;min-width:140px;background:#292524;color:#e7e5e4;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px;font:800 13px system-ui;cursor:pointer";
    ok.onclick=function(){ try{ localStorage.removeItem("vetora_wipe_lost_v1") }catch(e){}; host.remove() };
    row.appendChild(open); row.appendChild(ok);
    box.appendChild(h); box.appendChild(p); box.appendChild(row);
    host.appendChild(box);
    document.body.appendChild(host);
  }
  function check(){
    try{
      var raw=localStorage.getItem("vetora_wipe_lost_v1");
      if(!raw) return;
      card(JSON.parse(raw));
    }catch(e){}
  }
  window.addEventListener("vetora-wipe-lost",function(ev){ try{ card(ev&&ev.detail) }catch(e){} });
  setTimeout(check,3500);
})();
/* two devices changing the same row is resolved by the merge, silently. This panel says what
   each side had and what the app kept, so nothing is decided behind the owner's back. */
(function(){
  var COL={clients:"عميل",inventory:"صنف",sales:"فاتورة",expenses:"مصروف",payables:"مورد",grooming:"جرومينج",staffList:"موظف",wasteLogs:"هالك",instapayPurchases:"إنستاباي",movements:"حركة",auditLogs:"سجل",backups:"نسخة"};
  var RES={"kept-local":"اتحل لصالح الجهاز ده","kept-remote":"اتحل لصالح الجهاز التاني","added":"اتجمع الرقمين"};
  var filter="all";
  function list(){
    try{ var a=window.__vetoraOffline&&window.__vetoraOffline.conflicts?window.__vetoraOffline.conflicts():[]; return Array.isArray(a)?a:[] }catch(e){ return [] }
  }
  function esc(x){ return String(x==null?"":x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;") }
  function fmt(at){
    try{ var d=new Date(at); var p=function(n){return (n<10?"0":"")+n}; return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+" "+p(d.getHours())+":"+p(d.getMinutes()) }catch(e){ return "" }
  }
  function render(host){
    var all=list();
    var rows=all.filter(function(r){ return filter==="all" ? true : (filter==="local" ? r.resolution==="kept-local" : (filter==="remote" ? r.resolution==="kept-remote" : r.resolution==="added")) });
    var head='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px">'+
      '<div style="font:800 14px system-ui;color:#e2e8f0">تعارض في صفوف</div>'+
      '<div style="font:700 11px system-ui;color:#94a3b8">'+(all.length?all.length+" صف اتغير في نسختين مختلفتين":"مفيش تعارضات")+'</div>'+
      '</div>';
    var bar='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">'+
      [["all","الكل"],["local","لصالح الجهاز ده"],["remote","لصالح التاني"],["added","اتجمع الرقمين"]].map(function(p){
        var on=filter===p[0];
        return '<button data-f="'+p[0]+'" style="padding:6px 10px;border-radius:10px;font:800 11px system-ui;cursor:pointer;border:1px solid '+(on?"#0077FF":"rgba(30,73,138,.6)")+';background:'+(on?"#0077FF":"#030D21")+';color:'+(on?"#fff":"#94B8E8")+'">'+p[1]+'</button>';
      }).join('')+
      (all.length?'<button data-clear="1" style="padding:6px 10px;border-radius:10px;font:800 11px system-ui;cursor:pointer;border:1px solid rgba(244,63,94,.5);background:#3b0d16;color:#fecdd3">مسح القايمة</button>':'')+
      '</div>';
    var body=rows.length?rows.map(function(r){
      var f=(r.fields||[]).map(function(x){
        return '<div dir="rtl" style="display:flex;gap:6px;align-items:center;justify-content:flex-start;font:700 11px system-ui;color:#cbd5e1;margin-top:3px">'+
          '<span style="color:#93c5fd;min-width:78px">'+esc(x.k)+'</span>'+
          '<span dir="ltr" style="background:#0b2547;border-radius:6px;padding:1px 6px">'+esc(x.mine)+'</span>'+
          '<span style="color:#64748b">←</span>'+
          '<span dir="ltr" style="background:#0b2547;border-radius:6px;padding:1px 6px">'+esc(x.theirs)+'</span>'+
          '</div>';
      }).join('');
      var col=COL[r.collection]||r.collection;
      return '<div style="border:1px solid rgba(30,73,138,.5);border-radius:12px;padding:9px 11px;margin-bottom:8px;background:#030D21">'+
        '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">'+
        '<div style="font:800 12px system-ui;color:#e2e8f0">'+esc(col)+(r.label?" — "+esc(r.label):"")+'</div>'+
        '<div style="font:700 11px system-ui;color:#94a3b8">'+esc(fmt(r.at))+'</div></div>'+
        '<div style="font:700 11px system-ui;color:#fbbf24;margin-top:3px">'+esc(RES[r.resolution]||r.resolution)+'</div>'+
        f+'</div>';
    }).join(''):'<div style="font:700 12px system-ui;color:#64748b;padding:6px 2px">مفيش صفوف في الفلتر ده</div>';
    host.innerHTML='<div style="border:1px solid rgba(30,73,138,.6);border-radius:16px;padding:12px;background:#06122b;direction:rtl">'+head+bar+body+'</div>';
    host.querySelectorAll("button[data-f]").forEach(function(b){ b.onclick=function(){ filter=b.getAttribute("data-f"); render(host) } });
    var cl=host.querySelector("button[data-clear]");
    if(cl) cl.onclick=function(){ try{ window.__vetoraOffline.conflictsClear() }catch(e){}; render(host) };
  }
  var lastSig="";
  function tick(){
    var host=document.getElementById("vt-conflict-mount");
    if(!host) return;
    var a=list();
    var sig=filter+"|"+JSON.stringify(a.map(function(r){ return [r.at,r.id,r.resolution] }));
    if(sig===lastSig) return;
    lastSig=sig;
    try{ render(host) }catch(e){}
  }
  setInterval(tick,1500);
  setTimeout(tick,2500);
  window.__vtConflicts={list:list,refresh:function(){ lastSig=""; tick() }};
})();
/* a restore that is owed to the cloud, while other devices recorded work after the backup:
   nothing is replaced until the owner says so in plain words, and the device stays pending */
(function(){
  var held=false;
  function card(){
    if(held) return;
    if(document.getElementById("vt-restore-conflict")) return;
    var host=document.createElement("div");
    host.id="vt-restore-conflict";
    host.setAttribute("dir","rtl");
    host.style.cssText="position:fixed;inset:0;z-index:100020;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,.72);padding:16px";
    var box=document.createElement("div");
    box.style.cssText="max-width:440px;width:100%;background:#1c1917;border:1px solid rgba(245,158,11,.65);border-radius:16px;padding:16px;color:#fef3c7;font:700 13px/1.9 system-ui;box-shadow:0 20px 50px rgba(0,0,0,.5)";
    var __pr=null;
    try{ __pr=window.__vetoraOffline&&window.__vetoraOffline.pendingReplace?window.__vetoraOffline.pendingReplace():null }catch(e){ __pr=null }
    var __unconfirmed=!!(__pr&&__pr.confirmed!==true&&__pr.force!==true);
    var h=document.createElement("div");
    h.textContent=__unconfirmed?"فيه استعادة معلّقة على الجهاز ده":"الاستعادة مستنية موافقتك";
    h.style.cssText="font:800 15px system-ui;color:#fbbf24;margin-bottom:8px";
    var p=document.createElement("div");
    p.textContent=__unconfirmed
      ? "الاستعادة دي معلّقة على الجهاز من غير ما حد يأكّدها، ومش هتتنفذ لوحدها. لو كمّلتها، صف السحابة هيتبدّل بالنسخة اللي على الجهاز — أي شغل اتسجل على جهاز تاني بعد النسخة هيتشال ومش هيرجع. ولو مش انت اللي طلبتها، الغيها: بياناتك هتترفع زي ما هي من غير أي استبدال."
      : (__pr&&__pr.why==="unknown")
      ? "الملف ده مش مكتوب فيه تاريخ النسخة، فمش قادرين نتأكد إن السحابة اتغيرت بعده ولا لأ. لو كمّلت، أي شغل اتسجل بعد النسخة هيتشال ومش هيرجع."
      : "فيه شغل اتسجل على السحابة بعد ما النسخة الاحتياطية دي اتاخدت. لو كمّلت الاستعادة، الشغل ده هيتشال من السحابة ومش هيرجع.";
    var p2=document.createElement("div");
    p2.textContent="لو مش متأكد، سيبها على الجهاز ده بس، والسحابة تفضل زي ما هي.";
    p2.style.cssText="margin-top:8px;opacity:.85";
    var row=document.createElement("div");
    row.style.cssText="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap";
    var yes=document.createElement("button");
    yes.textContent="استبدل السحابة بالنسخة";
    yes.style.cssText="flex:1;min-width:170px;background:#9f1239;color:#fff;border:0;border-radius:10px;padding:10px;font:800 13px system-ui;cursor:pointer";
    yes.onclick=function(){
      try{ if(window.__vetoraOffline && window.__vetoraOffline.confirmReplace) window.__vetoraOffline.confirmReplace() }catch(e){}
      host.remove();
      try{ window.dispatchEvent(new CustomEvent("vetora-toast",{detail:{t:"تمام — الاستعادة هتتنفذ على السحابة دلوقتي",k:"ok"}})) }catch(e){}
    };
    var no=document.createElement("button");
    no.textContent="سيبها على الجهاز";
    no.style.cssText="flex:1;min-width:140px;background:#292524;color:#e7e5e4;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px;font:800 13px system-ui;cursor:pointer";
    /* "keep it on the device": the card stays away for this page instead of popping back on
       every sync tick. The device stays pending, and the next time the page opens it asks again. */
    no.onclick=function(){ held=true; host.remove() };
    var cancel=document.createElement("button");
    cancel.textContent="الغِها — ارفع بياناتي زي ما هي";
    cancel.style.cssText="flex:1;min-width:190px;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:10px;font:800 13px system-ui;cursor:pointer";
    cancel.onclick=function(){
      try{ if(window.__vetoraOffline && window.__vetoraOffline.cancelPendingReplace) window.__vetoraOffline.cancelPendingReplace() }catch(e){}
      host.remove();
      try{ window.dispatchEvent(new CustomEvent("vetora-toast",{detail:{t:"تمام — الاستعادة المعلّقة اتشالت، وبياناتك هتترفع زي ما هي",k:"ok"}})) }catch(e){}
    };
    row.appendChild(yes); row.appendChild(no); row.appendChild(cancel);
    box.appendChild(h); box.appendChild(p); box.appendChild(p2); box.appendChild(row);
    host.appendChild(box);
    document.body.appendChild(host);
  }
  window.addEventListener("vetora-restore-conflict",function(){ try{ card() }catch(e){} });
  window.__vetoraRestoreConflictCard=card;
  setTimeout(function(){
    try{
      var pr=window.__vetoraOffline && window.__vetoraOffline.pendingReplace ? window.__vetoraOffline.pendingReplace() : null;
      if(pr && pr.conflict) card();
    }catch(e){}
  },3000);
})();
/* a restore done with no connection is finished on this device, not in the cloud yet:
   say so plainly until the sync actually lands it there */
(function(){
  try{
    var __raw=sessionStorage.getItem("vetora_restore_local_only");
    if(!__raw) return;
    sessionStorage.removeItem("vetora_restore_local_only");
    var __kind="offline", __why="", __st=0;
    try{ var __o=JSON.parse(__raw); if(__o&&typeof __o==="object"){ __kind=String(__o.kind||"offline"); __why=String(__o.why||""); __st=Number(__o.status||0) } }catch(e){}
    var el=document.createElement("div");
    el.setAttribute("dir","rtl");
    el.style.cssText="position:fixed;left:10px;right:10px;top:8px;z-index:100005;background:rgba(120,53,15,.96);border:1px solid rgba(245,158,11,.7);color:#FDE68A;border-radius:12px;padding:10px 12px;font:800 12px system-ui;line-height:1.7;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.35)";
    el.textContent="الاستعادة اتمت على الجهاز ده بس — لسه ما وصلتش للسحابة"+(__kind==="cloud-down"?(" (السيرفر ما ردّش"+(__st?(" — status "+__st):"")+")"):" (مفيش نت)")+". المزامنة هتحاول لوحدها، وأول ما تنجح السحابة تبقى زي الجهاز. ما تعملش استعادة لنفس الملف على جهاز تاني قبل كده.";
    var x=document.createElement("button");
    x.textContent="تمام";
    x.style.cssText="margin-inline-start:8px;background:#FDE68A;color:#7c2d12;border:0;border-radius:8px;padding:2px 10px;font:800 11px system-ui;cursor:pointer";
    x.onclick=function(){ if(el.parentNode) el.parentNode.removeChild(el) };
    el.appendChild(x);
    document.body.appendChild(el);
    window.addEventListener("online",function(){ if(el.parentNode) el.parentNode.removeChild(el) });
  }catch(e){}
})();
/* a hold that hit its cap means the idle lock came back while a restore may still have been
   running: that is a failure, and it is announced the same way a failed restore is */
window.addEventListener("vetora-hold-capped",function(){
  try{
    var el=document.createElement("div");
    el.setAttribute("dir","rtl");
    el.style.cssText="position:fixed;left:10px;right:10px;top:8px;z-index:100006;background:rgba(127,29,29,.96);border:1px solid rgba(248,113,113,.7);color:#FEE2E2;border-radius:12px;padding:10px 12px;font:800 12px system-ui;line-height:1.7;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.35)";
    el.textContent="الاستعادة طولت أكتر من ١٠ دقايق، والقفل التلقائي رجع شغال. لو الاستعادة لسه بتشتغل: سجّل دخول تاني ولا تقفل الصفحة لحد ما تخلص، ولو خلصت بعد كده راجع البيانات.";
    var x=document.createElement("button");
    x.textContent="تمام";
    x.style.cssText="margin-inline-start:8px;background:#FEE2E2;color:#7f1d1d;border:0;border-radius:8px;padding:2px 10px;font:800 11px system-ui;cursor:pointer";
    x.onclick=function(){ if(el.parentNode) el.parentNode.removeChild(el) };
    el.appendChild(x);
    document.body.appendChild(el);
    try{ if(window.__vetoraOffline&&window.__vetoraOffline.setLastError) window.__vetoraOffline.setLastError("الاستعادة طولت والقفل رجع شغال — راجع البيانات") }catch(e){}
  }catch(e){}
});
document.addEventListener("vetora-backup-saved",function(){try{backupNotice()}catch(e){}});
setTimeout(function(){try{backupNotice()}catch(e){}},7000);
setInterval(function(){try{backupNotice()}catch(e){}},60000);
/* a phone that was signed out from another phone says so on its login screen, and says
   plainly that its own copy of the data is still on it */
(function(){
  try{
    var raw=null;
    try{ raw=JSON.parse(localStorage.getItem("vetora_signed_out_notice_v1")||"null") }catch(e){ raw=null }
    if(!raw||!raw.at) return;
    try{ localStorage.removeItem("vetora_signed_out_notice_v1") }catch(e){}
    var host=document.getElementById("vt-login");
    if(!host) return;
    var box=host.firstElementChild||host;
    var n=document.createElement("div");
    n.setAttribute("dir","rtl");
    n.style.cssText="margin-bottom:14px;background:rgba(120,53,15,.55);border:1px solid rgba(245,158,11,.6);color:#FDE68A;border-radius:12px;padding:10px 12px;font:800 12px system-ui;line-height:1.7;text-align:center";
    n.textContent="الجهاز ده اتسجل خروجه من جهاز تاني. البيانات اللي على الجهاز لسه موجودة زي ما هي، وبتدخل تاني بنفس الإيميل وكلمة المرور.";
    box.insertBefore(n, box.firstChild);
  }catch(e){}
})();
function mountSnapButton(){
  if(document.getElementById("vt-snaps-btn"))return;
  var b=document.createElement("button");
  b.id="vt-snaps-btn";
  b.style.cssText="position:fixed;bottom:56px;right:14px;z-index:100004;display:none;background:#0b2447;color:#fff;border:1px solid rgba(0,163,255,.5);border-radius:10px;padding:9px 12px;font:800 12px system-ui;cursor:pointer;opacity:.95";
  b.textContent="النسخ التلقائية";
  b.onclick=function(){try{snapUI()}catch(e){}};
  document.body.appendChild(b);
  setInterval(function(){try{b.style.display=document.body.innerText.indexOf("المزامنة السحابية للأجهزة والأمان")>=0?"block":"none"}catch(e){}},700);
}
function storageBanner(msg){
  var have=document.getElementById("vt-storage-banner");
  if(have){
    /* v198: لو الشريط ظهر قبل كده بكلام عام، الرسالة المسمّاة بتحل مكانه */
    try{ var sp=have.querySelector("span"); if(msg&&sp) sp.textContent=String(msg) }catch(e){}
    return;
  }
  var b=document.createElement("div");
  b.id="vt-storage-banner";b.setAttribute("dir","rtl");
  b.style.cssText="position:fixed;top:0;left:0;right:0;z-index:100006;background:#7f1d1d;color:#fff;font:800 12px system-ui;text-align:center;padding:8px 12px;display:flex;align-items:center;justify-content:center;gap:10px";
  var t=document.createElement("span");t.textContent=msg?String(msg):"التخزين المحلي مليان، البيانات مش بتتحفظ على الجهاز ده";
  var x=document.createElement("button");x.textContent="×";
  x.style.cssText="background:#fff;color:#7f1d1d;border:0;border-radius:8px;padding:2px 8px;font:800 12px system-ui;cursor:pointer";
  x.onclick=function(){if(b.parentNode)b.parentNode.removeChild(b)};
  b.appendChild(t);b.appendChild(x);
  document.body.appendChild(b);
}
try{window.addEventListener("vetora-storage-error",function(ev){try{storageBanner(ev&&ev.detail&&ev.detail.msg)}catch(e){}})}catch(e){}

function visitMigDone(){try{return !!localStorage.getItem("vetora_visit_invoice_mig_v1")}catch(e){return false}}
function visitMigDeclined(){try{return !!localStorage.getItem("vetora_visit_invoice_mig_declined_v1")}catch(e){return false}}
/* خطة الترحيل من غير أي كتابة: كام زيارة عليها متبقي وملهاش فاتورة، وبكام — نفس شروط الترحيل بالحرف */
function visitMigPlan(){
  try{
    var clients=readJSON(LS.clients,[]),sales0=readJSON(LS.sales,[]);
    if(!Array.isArray(sales0))sales0=[];
    if(!Array.isArray(clients)||!clients.length)return {count:0,remaining:0};
    var num=function(n){var x=Number(n||0);return isFinite(x)?x:0};
    var haveVisit={},haveId={};
    for(var i=0;i<sales0.length;i++){var s0=sales0[i];if(!s0)continue;if(s0.id)haveId[s0.id]=s0;if(s0.visitId)haveVisit[s0.visitId]=1}
    function loose(cl,vi,cost,paid){
      for(var j=0;j<sales0.length;j++){
        var s2=sales0[j];
        if(!s2||s2.visitId)continue;
        if(String(s2.clientId||"")!==String(cl.id||""))continue;
        if(String(s2.date||"")!==String(vi.date||""))continue;
        if(Math.abs(num(s2.total)-cost)>.01)continue;
        if(Math.abs(num(s2.paid)-paid)>.01)continue;
        return s2;
      }
      return null;
    }
    var count=0,remaining=0;
    for(var c=0;c<clients.length;c++){
      var cl=clients[c],vs=(cl&&Array.isArray(cl.visits))?cl.visits:[];
      for(var v=0;v<vs.length;v++){
        var vi=vs[v];
        if(!vi)continue;
        var rem=num(vi.remainingAmount);
        if(!(rem>0))continue;
        if(haveVisit[vi.id])continue;
        var cost=num(vi.serviceCost),paid=num(vi.paidAmount); if(paid<0)paid=0;
        if(!(cost>0))cost=Number((rem+paid).toFixed(2));
        if(loose(cl,vi,cost,paid))continue;
        var tSale=vi.testsSaleId?haveId[vi.testsSaleId]:null;
        var tAmt=tSale?num(tSale.total):0;
        var adjRem=rem;
        if(tAmt>0){
          var adjCost=Number((cost-tAmt).toFixed(2));
          adjRem=Number((rem-tAmt).toFixed(2));
          if(!(adjCost>0)&&!(adjRem>0))continue;
        }
        count++; remaining=Number((remaining+adjRem).toFixed(2));
      }
    }
    return {count:count,remaining:remaining};
  }catch(e){return {count:0,remaining:0,error:String(e&&e.message?e.message:e)}}
}
/* الترحيل نفسه (نفس الكود بالحرف) — بيتشغّل بس بموافقة صاحب العيادة أو من الزرار في الإعدادات */
function runVisitMigration(){
  try{
    if(localStorage.getItem("vetora_visit_invoice_mig_v1"))return {created:0,skipped:0,done:!0};
    var clients=readJSON(LS.clients,[]);
    var sales=readJSON(LS.sales,[]);
    if(!Array.isArray(sales))sales=[];
    if(!Array.isArray(clients)||!clients.length){return {created:0,skipped:0}}
    var num=function(n){var x=Number(n||0);return isFinite(x)?x:0};
    var haveVisit={},haveId={};
    for(var i=0;i<sales.length;i++){
      var s=sales[i];
      if(!s)continue;
      if(s.id)haveId[s.id]=s;
      if(s.visitId)haveVisit[s.visitId]=1;
    }
    function looseSale(cl,vi,cost,paid){
      for(var j=0;j<sales.length;j++){
        var s2=sales[j];
        if(!s2||s2.visitId)continue;
        if(String(s2.clientId||"")!==String(cl.id||""))continue;
        if(String(s2.date||"")!==String(vi.date||""))continue;
        if(Math.abs(num(s2.total)-cost)>.01)continue;
        if(Math.abs(num(s2.paid)-paid)>.01)continue;
        return s2;
      }
      return null;
    }
    var plan=[],skipped=0;
    for(var c=0;c<clients.length;c++){
      var cl=clients[c],vs=(cl&&Array.isArray(cl.visits))?cl.visits:[];
      for(var v=0;v<vs.length;v++){
        var vi=vs[v];
        if(!vi)continue;
        var rem=num(vi.remainingAmount);
        if(!(rem>0))continue;
        if(haveVisit[vi.id]){skipped++;continue}
        var cost=num(vi.serviceCost);
        var paid=num(vi.paidAmount); if(paid<0)paid=0;
        if(!(cost>0))cost=Number((rem+paid).toFixed(2));
        if(looseSale(cl,vi,cost,paid)){skipped++;continue}
        var tSale=vi.testsSaleId?haveId[vi.testsSaleId]:null;
        var tAmt=tSale?num(tSale.total):0;
        var adjCost=cost,adjRem=rem;
        if(tAmt>0){
          adjCost=Number((cost-tAmt).toFixed(2));
          adjRem=Number((rem-tAmt).toFixed(2));
          if(!(adjCost>0)&&!(adjRem>0)){skipped++;continue}
        }
        plan.push({cl:cl,vi:vi,rem:adjRem,total:adjCost,paid:paid,testsCut:tAmt});
      }
    }
    if(!plan.length){return {created:0,skipped:skipped}}
    snapTake("قبل ترحيل فواتير الزيارات");
    var created=0;
    for(var p=0;p<plan.length;p++){
      var cl2=plan[p].cl,vi2=plan[p].vi,rem2=plan[p].rem,total2=plan[p].total,paid2=plan[p].paid;
      var num2="";
      try{num2=window.VetoraInvoice?window.VetoraInvoice.next("CLN"):""}catch(e){num2=""}
      sales.unshift({id:"sale-cln-mig-"+vi2.id,invoiceNum:num2,date:vi2.date||"",time:vi2.time||"",clientId:cl2.id,clientName:cl2.name||"",visitId:vi2.id,cashierName:"",cashierId:"",items:[{id:"cln-mig-"+vi2.id,name:(vi2.visitType||"زيارة")+" ("+(vi2.petName||"")+")",department:"العيادة",subCategory:"العيادة",qty:1,unitLabel:"زيارة",price:total2}],total:total2,paid:paid2,remaining:rem2,paymentMethod:vi2.paymentMethod||"كاش",status:"مكتمل",migrated:!0});
      created++;
    }
    localStorage.setItem(LS.sales,JSON.stringify(sales));
    localStorage.setItem("vetora_visit_invoice_mig_v1","1");
    try{
      var a=readJSON(LS.auditLogs,[]);
      if(!Array.isArray(a))a=[];
      var d=new Date();
      a.unshift({id:"aud-mig-"+Date.now(),date:d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2),time:d.toLocaleTimeString("ar-EG"),ts:d.getTime(),actionType:"ترحيل فواتير زيارات",target:"العيادة",details:"اتعمل فاتورة لـ "+created+" زيارة قديمة عليها متبقي، من غير خصم مخزون تاني",severity:"warning"});
      localStorage.setItem(LS.auditLogs,JSON.stringify(a.slice(0,2000)));
    }catch(e){}
    return {created:created,skipped:skipped};
  }catch(e){return {error:String(e&&e.message?e.message:e)}}
}

/* الحارس: مفيش أي فاتورة بتتولد لوحده. لو فيه زيارات قديمة، بنسأل صاحب العيادة الأول. */
function migrateVisits(){
  try{
    if(visitMigDone())return {created:0,skipped:0,done:!0};
    if(visitMigDeclined())return {created:0,skipped:0,declined:!0};
    var p=visitMigPlan();
    if(!p||!p.count){try{localStorage.setItem("vetora_visit_invoice_mig_v1","1")}catch(e){};return {created:0,skipped:0,none:!0}}
    return {asked:true,count:p.count,remaining:p.remaining};
  }catch(e){return {error:String(e&&e.message?e.message:e)}}
}
/* الواجهة: سؤال واضح قبل الترحيل + زرار في الإعدادات. مفيش أي فاتورة بتتولد من غير موافقة صاحب العيادة. */
var MIG_DECLINED = "vetora_visit_invoice_mig_declined_v1";
/* اتجاوب في الجلسة دي؟ (استعادة نسخة بتمسح الأعلام، ومش عايزين نسأل تاني في نفس الفتحة) */
var MIG_ANSWERED = false;
function arNum(n){
  var x = Number(n || 0);
  if(!isFinite(x)) x = 0;
  var s = (Math.round(x * 100) / 100).toFixed(2).replace(/\.00$/, "");
  var p = s.split(".");
  p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u066C");
  return p.join(".").replace(/[0-9]/g, function(d){ return "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669"[Number(d)] });
}
function migIsOwner(){
  try { return !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()) } catch (e) { return false }
}
function migToast(msg, bad){
  try {
    var old = document.getElementById("vt-mig-toast");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var t = document.createElement("div");
    t.id = "vt-mig-toast";
    t.setAttribute("dir", "rtl");
    t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);width:min(620px,93vw);bottom:26px;z-index:100020;background:" + (bad ? "rgba(127,29,29,.97)" : "rgba(6,24,56,.97)") + ";border:1px solid " + (bad ? "rgba(251,113,133,.6)" : "rgba(0,163,255,.5)") + ";color:#fff;border-radius:14px;padding:11px 15px;font:800 12px/1.8 system-ui;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.5)";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function(){ try { if (t.parentNode) t.parentNode.removeChild(t) } catch (e) {} }, 7000);
  } catch (e) {}
}
/* صياغة عربية سليمة للعدد (١ زيارة / ٢ زيارتين / ٣ زيارات / ٥٦ زيارة) */
function migQuestion(count, remaining){
  var n = Number(count || 0), many = n >= 3 && n <= 10;
  var word = n === 1 ? "زيارة واحدة قديمة" : n === 2 ? "زيارتين قديمتين" : (many ? arNum(n) + " زيارات قديمة" : arNum(n) + " زيارة قديمة");
  var on = n >= 2 ? "عليهم" : "عليها";
  var noInv = n >= 2 ? "وملهمش فواتير" : "وملهاش فواتير";
  var ask = n === 1 ? "نعملها فاتورة؟" : "نعملهم فواتير؟";
  return "فيه " + word + " " + on + " متبقي " + arNum(remaining) + " ج.م " + noInv + ". " + ask;
}
function migDialog(p, opts){
  try {
    var old = document.getElementById("vt-mig-dlg");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ov = document.createElement("div");
    ov.id = "vt-mig-dlg";
    ov.setAttribute("dir", "rtl");
    ov.style.cssText = "position:fixed;inset:0;z-index:100015;background:rgba(2,10,25,.72);display:flex;align-items:center;justify-content:center;padding:16px";
    var card = document.createElement("div");
    card.style.cssText = "width:min(560px,94vw);background:#061838;border:1px solid rgba(0,163,255,.45);border-radius:18px;padding:20px;color:#fff;box-shadow:0 18px 50px rgba(0,0,0,.55)";
    var h = document.createElement("div");
    h.style.cssText = "font:900 15px/1.9 system-ui;color:#fff";
    h.setAttribute("data-testid", "mig-question");
    h.textContent = migQuestion(p.count, p.remaining);
    card.appendChild(h);
    var sub = document.createElement("div");
    sub.style.cssText = "font:700 11.5px/1.9 system-ui;color:#94B8E8;margin-top:8px";
    sub.textContent = "دي زيارات قديمة من قبل ما الفواتير التلقائية تتضاف. مش بنعمل أي فاتورة غير لما توافق، وبناخد نسخة أمان قبلها، والزيارات الجديدة مش بتتأثر.";
    card.appendChild(sub);
    var row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;margin-top:16px;flex-wrap:wrap";
    var yes = document.createElement("button");
    yes.setAttribute("data-testid", "mig-do");
    yes.style.cssText = "flex:1;min-width:130px;padding:11px 14px;border-radius:12px;border:0;background:#0077FF;color:#fff;font:900 13px system-ui;cursor:pointer";
    yes.textContent = "اعملهم";
    var no = document.createElement("button");
    no.setAttribute("data-testid", "mig-later");
    no.style.cssText = "flex:1;min-width:130px;padding:11px 14px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:900 13px system-ui;cursor:pointer";
    no.textContent = "مش دلوقتي";
    yes.onclick = function(){
      MIG_ANSWERED = true;
      try { if (ov.parentNode) ov.parentNode.removeChild(ov) } catch (e) {}
      try { localStorage.removeItem(MIG_DECLINED) } catch (e) {}
      var r = runVisitMigration();
      var n = r && r.created ? r.created : 0;
      if (n > 0) migToast("اتعملت " + arNum(n) + " فاتورة للزيارات القديمة. النسخة اللي قبلها محفوظة في النسخ التلقائية.", false);
      else migToast("مفيش فواتير اتعملت — الزيارات دي اتظبطت خلاص.", false);
      if (opts && opts.onDone) { try { opts.onDone(r) } catch (e) {} }
    };
    no.onclick = function(){
      MIG_ANSWERED = true;
      try { if (ov.parentNode) ov.parentNode.removeChild(ov) } catch (e) {}
      try { localStorage.setItem(MIG_DECLINED, "1") } catch (e) {}
      migToast("تمام — مش هنسأل تاني لوحده. تقدر تشغّل الترحيل من الإعدادات وقت ما تحب.", false);
      if (opts && opts.onDone) { try { opts.onDone(null) } catch (e) {} }
    };
    row.appendChild(yes); row.appendChild(no);
    card.appendChild(row);
    ov.appendChild(card);
    document.body.appendChild(ov);
    return true;
  } catch (e) { return false }
}
function askVisitMigration(){
  try {
    if (MIG_ANSWERED) return;
    if (visitMigDone() || visitMigDeclined()) return;
    if (!migIsOwner()) return;
    if (document.getElementById("vt-mig-dlg")) return;
    var p = visitMigPlan();
    if (!p || !p.count) { try { localStorage.setItem("vetora_visit_invoice_mig_v1", "1") } catch (e) {} return }
    migDialog(p);
  } catch (e) {}
}
/* زرار في الإعدادات (وضع المالك) — يشتغل الترحيل وقت ما صاحب العيادة يحب */
function migSettingsMount(){
  try {
    if (!migIsOwner()) { var o = document.getElementById("vt-mig-settings"); if (o && o.parentNode) o.parentNode.removeChild(o); return }
    if (document.getElementById("vt-mig-settings")) return;
    var hs = [].slice.call(document.querySelectorAll("h2,h3"));
    var h = null;
    for (var i = 0; i < hs.length; i++) if (/المزامنة السحابية للأجهزة والأمان/.test(hs[i].textContent || "")) { h = hs[i]; break }
    if (!h) return;
    var card = h.closest && h.closest(".vetora-card") || h.parentElement;
    if (!card || !card.parentElement) return;
    var box = document.createElement("div");
    box.id = "vt-mig-settings";
    box.setAttribute("dir", "rtl");
    box.style.cssText = "background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:14px;margin:12px 0;color:#fff";
    var t = document.createElement("div");
    t.style.cssText = "font:900 14px system-ui";
    t.textContent = "ترحيل فواتير الزيارات القديمة";
    var d = document.createElement("div");
    d.style.cssText = "font:700 11px/1.8 system-ui;color:#94B8E8;margin:6px 0 10px";
    d.textContent = "الزيارات القديمة اللي عليها متبقي وملهاش فاتورة. الترحيل بياخد نسخة أمان الأول وبيسجّل سطر في الرقابة، والزيارات الجديدة مش بتتأثر.";
    var b = document.createElement("button");
    b.id = "vt-mig-run";
    b.setAttribute("data-testid", "mig-settings-run");
    b.style.cssText = "padding:9px 16px;border-radius:11px;border:0;background:#0077FF;color:#fff;font:900 12px system-ui;cursor:pointer";
    b.textContent = "شغّل الترحيل";
    b.onclick = function(){
      var p = visitMigPlan();
      if (!p || !p.count) { migToast("مفيش زيارات قديمة عليها متبقي — كله متفوتر خلاص.", false); return }
      migDialog(p, { onDone: function(){ try { migSettingsMount() } catch (e) {} } });
    };
    box.appendChild(t); box.appendChild(d); box.appendChild(b);
    card.parentElement.insertBefore(box, card.nextSibling || null);
  } catch (e) {}
}
function migTick(){ try { askVisitMigration(); migSettingsMount() } catch (e) {} }
try { window.addEventListener("vetora-mode-changed", migTick) } catch (e) {}
try { setInterval(migTick, 2000) } catch (e) {}

try{migTick()}catch(e){}

function migrateVisitPetIds(){
  try{
    if(localStorage.getItem("vetora_visit_petid_mig_v1"))return;
    var cl=readJSON(LS.clients,[]);
    if(!Array.isArray(cl)||!cl.length)return;
    var changed=0,conf=0;
    cl=cl.map(function(c){
      if(!c||typeof c!=="object")return c;
      var pets=Array.isArray(c.pets)?c.pets:[];
      var visits=Array.isArray(c.visits)?c.visits:[];
      var nv=visits.map(function(v){
        if(!v||typeof v!=="object")return v;
        if(v.petId)return v;
        var nm=String(v.petName||"").trim();
        if(!nm)return v;
        var m=pets.filter(function(pp){return String(pp.name||"").trim()===nm});
        if(m.length===1){changed++;return Object.assign({},v,{petId:m[0].id})}
        if(m.length>1){conf++;return Object.assign({},v,{petIdConflict:true})}
        return v;
      });
      return Object.assign({},c,{visits:nv});
    });
    localStorage.setItem(LS.clients,JSON.stringify(cl));
    localStorage.setItem("vetora_visit_petid_mig_v1","1");
    try{
      var a=readJSON(LS.auditLogs,[]);if(!Array.isArray(a))a=[];
      var d=new Date();
      a.unshift({id:"aud-mig-petid-"+Date.now(),date:d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2),time:d.toLocaleTimeString("ar-EG"),ts:d.getTime(),actionType:"ربط الزيارات بالحيوان",target:"العيادة",details:"اتربطت "+changed+" زيارة بملف الحيوان"+(conf?" — "+conf+" زيارة فيها اسم حيوان مكرر ومحتاجة مراجعة يدوية":""),severity:conf?"warning":"info"});
      localStorage.setItem(LS.auditLogs,JSON.stringify(a.slice(0,2000)));
    }catch(e){}
  }catch(e){}
}
window.VetoraVisitPetIdMigration={run:migrateVisitPetIds};
try{migrateVisitPetIds()}catch(e){}


function __vetoraLinkVisitPet(clientId,visitId){
  try{
    var cl=readJSON(LS.clients,[]);
    var c=(cl||[]).filter(function(x){return x&&x.id===clientId})[0];
    if(!c)return;
    var v=((c.visits)||[]).filter(function(x){return x&&x.id===visitId})[0];
    if(!v)return;
    var pets=Array.isArray(c.pets)?c.pets:[];
    if(!pets.length){try{toast("مفيش حيوانات مسجلة للعميل ده")}catch(e){}return}
    var wrap=document.createElement("div");wrap.setAttribute("dir","rtl");
    wrap.style.cssText="position:fixed;inset:0;z-index:100005;background:rgba(2,8,20,.9);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif";
    var card=document.createElement("div");
    card.style.cssText="max-width:480px;width:100%;max-height:88vh;overflow:auto;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:18px;color:#fff";
    var h=document.createElement("div");h.style.cssText="font-size:16px;font-weight:900;margin-bottom:2px";h.textContent="ربط الزيارة بالحيوان";
    var sub=document.createElement("div");sub.style.cssText="font-size:11px;color:#94B8E8;margin-bottom:12px";
    sub.textContent="الزيارة دي مربوطة بالاسم بس، وفيه أكتر من حيوان بنفس الاسم. اختار الحيوان الصح.";
    card.appendChild(h);card.appendChild(sub);
    var info=document.createElement("div");info.style.cssText="font-size:12px;color:#fff;margin-bottom:10px";
    info.textContent="الزيارة: "+String(v.date||"")+" • "+(v.visitType||"زيارة")+" • الاسم: "+String(v.petName||"");
    card.appendChild(info);
    var sel=document.createElement("select");
    sel.style.cssText="width:100%;padding:9px 10px;border-radius:10px;border:1px solid #1E498A;background:#030D21;color:#fff;font:700 13px system-ui";
    pets.forEach(function(pp){
      var op=document.createElement("option");op.value=String(pp.id||"");op.textContent=String(pp.name||"")+(pp.type?" — "+String(pp.type):"")+(pp.breed?" — "+String(pp.breed):"");
      sel.appendChild(op);
    });
    card.appendChild(sel);
    var row=document.createElement("div");row.style.cssText="display:flex;gap:8px;margin-top:14px";
    var save=document.createElement("button");save.type="button";save.textContent="ربط";
    save.style.cssText="flex:1;background:#0077FF;color:#fff;border:0;border-radius:12px;padding:10px;font:800 13px system-ui;cursor:pointer";
    var cancel=document.createElement("button");cancel.type="button";cancel.textContent="إلغاء";
    cancel.style.cssText="flex:1;background:#0b2447;color:#fff;border:1px solid rgba(0,163,255,.4);border-radius:12px;padding:10px;font:800 13px system-ui;cursor:pointer";
    row.appendChild(save);row.appendChild(cancel);card.appendChild(row);wrap.appendChild(card);document.body.appendChild(wrap);
    cancel.onclick=function(){wrap.remove()};
    save.onclick=async function(){
      var pid=String(sel.value||"");
      if(!pid)return;
      var ok=false;
      try{ok=await askPin()}catch(e){ok=false}
      if(!ok)return;
      var pet=pets.filter(function(pp){return String(pp.id||"")===pid})[0]||null;
      var cl2=readJSON(LS.clients,[]);
      cl2=(cl2||[]).map(function(c2){
        if(!c2||c2.id!==clientId)return c2;
        var nvs=(c2.visits||[]).map(function(v2){
          if(!v2||v2.id!==visitId)return v2;
          var o=Object.assign({},v2);
          o.petId=pid;
          delete o.petIdConflict;
          return o;
        });
        return Object.assign({},c2,{visits:nvs});
      });
      try{localStorage.setItem(LS.clients,JSON.stringify(cl2))}catch(e){try{toast("مش قادرين نحفظ")}catch(_){}return}
      try{
        var a=readJSON(LS.auditLogs,[]);if(!Array.isArray(a))a=[];
        var d=new Date();
        a.unshift({id:"aud-visit-link-"+Date.now(),date:d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2),time:d.toLocaleTimeString("ar-EG"),ts:d.getTime(),actionType:"ربط زيارة بحيوان",target:String(c.name||"")+" — "+String(v.date||""),details:"اتربطت بالحيوان: "+String(pet?pet.name:"")+(v.petName&&String(v.petName)!==String(pet?pet.name:"")?" (الاسم في الزيارة: "+String(v.petName)+")":""),severity:"info"});
        localStorage.setItem(LS.auditLogs,JSON.stringify(a.slice(0,2000)));
      }catch(e){}
      wrap.remove();
      try{toast("اتربطت الزيارة بالحيوان")}catch(e){}
      setTimeout(function(){try{location.reload()}catch(e){}},900);
    };
  }catch(e){try{toast("حصلت مشكلة: "+String(e&&e.message?e.message:e))}catch(_){}}
}
window.__vetoraLinkVisitPet=__vetoraLinkVisitPet;

function __vetoraEditVisit(clientId,visitId){
  try{
    var cl=readJSON(LS.clients,[]);
    var c=(cl||[]).filter(function(x){return x&&x.id===clientId})[0];
    if(!c)return;
    var v=((c.visits)||[]).filter(function(x){return x&&x.id===visitId})[0];
    if(!v)return;
    var fields=[["diagnosis","التشخيص"],["treatment","الإجراء"],["notes","ملاحظات"],["weight","الوزن"],["temp","الحرارة"],["doctor","الطبيب"]];
    var wrap=document.createElement("div");wrap.setAttribute("dir","rtl");
    wrap.style.cssText="position:fixed;inset:0;z-index:100005;background:rgba(2,8,20,.9);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif";
    var card=document.createElement("div");
    card.style.cssText="max-width:520px;width:100%;max-height:88vh;overflow:auto;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:18px;color:#fff";
    var h=document.createElement("div");h.style.cssText="font-size:16px;font-weight:900;margin-bottom:2px";h.textContent="تعديل الزيارة";
    var sub=document.createElement("div");sub.style.cssText="font-size:11px;color:#94B8E8;margin-bottom:12px";sub.textContent="التشخيص والإجراء والملاحظات والوزن والحرارة والطبيب بس. الأسعار والبنود مش بتتعدل.";
    card.appendChild(h);card.appendChild(sub);
    var inputs={};
    fields.forEach(function(f){
      var lab=document.createElement("label");lab.style.cssText="display:block;font-size:11px;font-weight:800;color:#94B8E8;margin:8px 0 4px";lab.textContent=f[1];
      var inp=document.createElement("input");inp.type="text";inp.value=String(v[f[0]]||"");
      inp.style.cssText="width:100%;padding:8px 10px;border-radius:10px;border:1px solid #1E498A;background:#030D21;color:#fff;font:700 13px system-ui";
      card.appendChild(lab);card.appendChild(inp);inputs[f[0]]=inp;
    });
    var doseHead=document.createElement("div");doseHead.style.cssText="margin-top:14px;font-size:11px;font-weight:900;color:#66B8FF";doseHead.textContent="خطة جرعات (اختياري)";
    card.appendChild(doseHead);
    var dIn={};
    [["drug","الدواء"],["perDay","كل كام ساعة"],["days","عدد الأيام"]].forEach(function(f){
      var lab=document.createElement("label");lab.style.cssText="display:block;font-size:11px;font-weight:800;color:#94B8E8;margin:8px 0 4px";lab.textContent=f[1];
      var inp=document.createElement("input");inp.type=f[0]==="drug"?"text":"number";inp.value="";inp.setAttribute("data-dose",f[0]);
      inp.style.cssText="width:100%;padding:8px 10px;border-radius:10px;border:1px solid #1E498A;background:#030D21;color:#fff;font:700 13px system-ui";
      card.appendChild(lab);card.appendChild(inp);dIn[f[0]]=inp;
    });
    var row=document.createElement("div");row.style.cssText="display:flex;gap:8px;margin-top:14px";
    var save=document.createElement("button");save.type="button";save.textContent="حفظ التعديل";
    save.style.cssText="flex:1;background:#0077FF;color:#fff;border:0;border-radius:12px;padding:10px;font:800 13px system-ui;cursor:pointer";
    var cancel=document.createElement("button");cancel.type="button";cancel.textContent="إلغاء";
    cancel.style.cssText="flex:1;background:#0b2447;color:#fff;border:1px solid rgba(0,163,255,.4);border-radius:12px;padding:10px;font:800 13px system-ui;cursor:pointer";
    row.appendChild(save);row.appendChild(cancel);card.appendChild(row);wrap.appendChild(card);document.body.appendChild(wrap);
    cancel.onclick=function(){wrap.remove()};
    save.onclick=async function(){
      var changes=[];
      fields.forEach(function(f){
        var nv=String(inputs[f[0]].value||"").trim(),ov=String(v[f[0]]||"").trim();
        if(nv!==ov)changes.push({field:f[1],key:f[0],from:ov,to:nv});
      });
      var drug=String(dIn.drug.value||"").trim();
      if(!changes.length&&!drug){try{toast("مفيش أي تغيير")}catch(e){}wrap.remove();return}
      var ok=false;
      try{ok=await askPin()}catch(e){ok=false}
      if(!ok)return;
      var dose=null;
      if(drug){
        var startISO=String(v.date||"").trim()||new Date().toISOString().slice(0,10);
        dose={id:"dose-"+Date.now(),drug:drug,perDay:Math.max(1,Number(dIn.perDay.value)||1),days:Math.max(1,Number(dIn.days.value)||1),startDate:startISO,by:String(v.doctor||""),at:new Date().toISOString()};
      }
      var cl2=readJSON(LS.clients,[]);
      cl2=(cl2||[]).map(function(c2){
        if(!c2||c2.id!==clientId)return c2;
        var nvs=(c2.visits||[]).map(function(v2){
          if(!v2||v2.id!==visitId)return v2;
          var o=Object.assign({},v2);
          changes.forEach(function(ch){o[ch.key]=ch.to});
          o.editedAt=new Date().toISOString();
          o.editedFields=changes.map(function(ch){return ch.key});
          return o;
        });
        var np=(c2.pets||[]).map(function(pp){
          if(!dose)return pp;
          if(String(pp.name||"")!==String(v.petName||""))return pp;
          var plan=Array.isArray(pp.dosePlan)?pp.dosePlan.slice():[];
          plan.unshift(dose);
          return Object.assign({},pp,{dosePlan:plan});
        });
        return Object.assign({},c2,{pets:np,visits:nvs});
      });
      try{localStorage.setItem(LS.clients,JSON.stringify(cl2))}catch(e){try{toast("مش قادرين نحفظ التعديل")}catch(_){}return}
      try{
        var a=readJSON(LS.auditLogs,[]);if(!Array.isArray(a))a=[];
        var d=new Date();
        var det=changes.map(function(ch){return ch.field+": "+(ch.from||"—")+" ⬅ "+(ch.to||"—")}).join(" | ");
        if(dose)det=(det?det+" | ":"")+"خطة جرعات: "+dose.drug+" كل "+dose.perDay+" ساعة لمدة "+dose.days+" يوم";
        a.unshift({id:"aud-visit-edit-"+Date.now(),date:d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2),time:d.toLocaleTimeString("ar-EG"),ts:d.getTime(),actionType:dose?"تعديل زيارة وخطة جرعات":"تعديل زيارة",target:String(c.name||"")+" — "+String(v.date||""),details:det,severity:"warning"});
        localStorage.setItem(LS.auditLogs,JSON.stringify(a.slice(0,2000)));
      }catch(e){}
      wrap.remove();
      try{toast("تم تعديل الزيارة وتسجيل التغييرات في سجل الرقابة")}catch(e){}
      setTimeout(function(){try{location.reload()}catch(e){}},900);
    };
  }catch(e){try{toast("حصلت مشكلة: "+String(e&&e.message?e.message:e))}catch(_){}}
}
window.__vetoraEditVisit=__vetoraEditVisit;

window.VetoraVisitMigration={run:migrateVisits};
try{window.__vetoraMigrationResult=migrateVisits()}catch(e){}

window.VetoraSnapshots={take:snapTake,daily:snapDaily,list:snapsRead,counts:snapCounts,ui:snapUIAsync,ready:snapsReady,add:snapsAdd,where:function(){return SNAPS_IDB_OK?"indexeddb":"localstorage"}};
try{if(document.body)mountSnapButton();else document.addEventListener("DOMContentLoaded",mountSnapButton)}catch(e){}

function modal(cfg){
  return new Promise(function(resolve){
    var wrap=document.createElement("div");
    wrap.setAttribute("dir","rtl");
    wrap.style.cssText="position:fixed;inset:0;z-index:100002;background:rgba(2,8,20,.85);display:flex;align-items:center;justify-content:center;padding:18px;font-family:system-ui,-apple-system,sans-serif";
    var card=document.createElement("div");
    card.style.cssText="max-width:480px;width:100%;max-height:90vh;overflow:auto;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:22px;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)";
    var h=document.createElement("div");
    h.style.cssText="font-size:16px;font-weight:900;margin-bottom:10px";
    h.textContent=cfg.title;
    card.appendChild(h);
    if(cfg.note){
      var n=document.createElement("div");
      n.style.cssText="font-size:12.5px;color:#94B8E8;line-height:1.9;margin-bottom:10px;white-space:pre-line";
      n.textContent=cfg.note; card.appendChild(n);
    }
    if(cfg.rows&&cfg.rows.length){
      var t=document.createElement("div");
      t.style.cssText="border:1px solid #1E498A;border-radius:12px;overflow:hidden;margin-bottom:12px";
      cfg.rows.forEach(function(r){
        var row=document.createElement("div");
        row.style.cssText="display:flex;justify-content:space-between;gap:8px;padding:7px 11px;font-size:12.5px;border-bottom:1px solid rgba(30,73,138,.5)";
        var a=document.createElement("span"); a.style.color="#94B8E8"; a.textContent=r[0];
        var b=document.createElement("span"); b.style.fontWeight="800"; b.style.color=r[2]||"#fff"; b.textContent=r[1];
        row.appendChild(a); row.appendChild(b); t.appendChild(row);
      });
      card.appendChild(t);
    }
    var pinInp=null;
    if(cfg.pin){
      var lbl=document.createElement("div");
      lbl.style.cssText="font-size:12px;color:#94B8E8;margin:2px 0 6px";
      lbl.textContent="كلمة مرور الإدارة"; card.appendChild(lbl);
      pinInp=document.createElement("input");
      pinInp.type="password"; pinInp.inputMode="numeric"; pinInp.placeholder="••••";
      pinInp.style.cssText="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:16px;text-align:center;outline:none;margin-bottom:10px";
      card.appendChild(pinInp);
    }
    var msg=document.createElement("div");
    msg.style.cssText="font-size:12px;color:#fb7185;min-height:16px;margin-bottom:8px;white-space:pre-line;line-height:1.7";
    card.appendChild(msg);
    var bar=document.createElement("div");
    bar.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
    (cfg.buttons||[]).forEach(function(bt){
      var b=document.createElement("button");
      b.type="button"; b.textContent=bt.label;
      b.style.cssText="flex:1;min-width:120px;padding:11px;border-radius:12px;font-weight:800;font-size:13px;cursor:pointer;"+
        (bt.danger?"background:#e11d48;color:#fff;border:0":bt.primary?"background:#0077FF;color:#fff;border:0":"background:#0b2547;color:#cfe3ff;border:1px solid #1E498A");
      b.onclick=function(){
        if(bt.download){ bt.download(); return; }
        if(bt.needsPin){
          var v=pinInp?String(pinInp.value||"").trim():"";
          if(!v){ msg.textContent="اكتب كلمة مرور الإدارة الأول"; return; }
          resolve({value:bt.value,pin:v}); wrap.remove(); return;
        }
        resolve({value:bt.value}); wrap.remove();
      };
      bar.appendChild(b);
    });
    card.appendChild(bar);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    if(pinInp) setTimeout(function(){ try{pinInp.focus()}catch(e){} },90);
  });
}

function info(title,note){
  return modal({title:title,note:note,buttons:[{label:"تمام",value:"ok",primary:true}]});
}

function fmtDate(){
  try{var d=new Date();var p=function(x){return (x<10?"0":"")+x};
    return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"_"+p(d.getHours())+p(d.getMinutes());}catch(e){return "backup"}
}

function downloadSnapshot(payload){
  try{
    var blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    var url=URL.createObjectURL(blob);
    var a=document.createElement("a");
    a.href=url; a.download="Vetora-BeforeRestore-"+fmtDate()+".json";
    document.body.appendChild(a); a.click();
    setTimeout(function(){ try{URL.revokeObjectURL(url);a.remove()}catch(e){} },600);
  }catch(e){}
}

async function askPin(){
  var rec=null;
  try{ rec=window.VetoraPin&&window.VetoraPin.peek?window.VetoraPin.peek():null }catch(e){ rec=null }
  if(!rec&&window.VetoraPin&&window.VetoraPin.load){ try{ rec=await window.VetoraPin.load() }catch(e){ rec=null } }
  if(!rec){ await info("مفيش كلمة مرور إدارة","مفيش كلمة مرور إدارة متظبطة على الجهاز ده، والاستعادة محتاجة واحدة.\nظبطها من الإعدادات الأول وبعدين جرّب تاني."); return null; }
  for(var i=0;i<3;i++){
    var r=await modal({title:"تأكيد بكلمة مرور الإدارة",note:"الاستعادة بتستبدل كل البيانات الحالية باللي في الملف.",pin:true,
      buttons:[{label:"إلغاء",value:"cancel"},{label:"تأكيد",value:"ok",primary:true,needsPin:true}]});
    if(r.value!=="ok")return null;
    var ok=false;
    try{ ok=await window.VetoraPin.verify(rec,r.pin) }catch(e){ ok=false }
    if(ok)return true;
    await info("كلمة المرور غلط","كلمة مرور الإدارة اللي كتبتها مش مظبوطة. الاستعادة ما اتعملتش.");
    return null;
  }
  return null;
}

/* what a restore that landed on this device only has to say out loud. The safety of it is not
   this text: it is the pendingReplace guard, which refuses to replace the cloud row without the
   owner's word when another device recorded work after the backup. The text exists so he knows
   the cloud has not caught up and does not restore the same file on a second device meanwhile. */
function restoreLocalOnlyText(res){
  var cd=res&&res.__restoreCloudDown?res.__restoreCloudDown:null;
  var kind=cd?"cloud-down":"offline";
  var why=cd
    ? (cd.cap ? ("استنى ١٥ ثانية وما جاش رد من السيرفر")
      : cd.status ? ("السيرفر رد بـ status "+cd.status)
      : (cd.gate || /^backoff/i.test(String(cd.why||"")) ? ("بوابة الشبكة كانت مستنية "+String(cd.why||"").replace(/^backoff\s*/,"")+" بعد فشل قبل كده") : String(cd.why||"").slice(0,120)))
    : "الجهاز مش متصل بالنت";
  return {
    kind:kind,
    title:"الاستعادة تمت على الجهاز ده بس",
    body:[
      "بيانات الملف رجعت على الجهاز ده بالكامل، وهي اللي شغالة عليه دلوقتي.",
      "السحابة لسه ما لحقتش: "+(kind==="cloud-down"?"الاتصال بالسيرفر فشل — "+why:"مفيش نت دلوقتي")+".",
      "المزامنة هتحاول لوحدها، وأول ما تنجح السحابة تبقى زي الجهاز. لو السحابة اتغيرت بعد النسخة دي، البرنامج هيوقف ويسألك قبل ما يستبدلها — مش هيستبدل شغل حد من غير كلامك.",
      "ما تعملش استعادة لنفس الملف على جهاز تاني قبل ما المزامنة تنجح — كده ممكن تستعيد فوق شغل اتسجل هناك."
    ].join("\n")
  };
}
async function restoreLocalOnlyNotice(res){
  try{
    if(!res) return;
    if(!(res.__restoredLocallyOnly||res.__restoreCloudDown)) return;
    var t=restoreLocalOnlyText(res);
    await info(t.title,t.body);
  }catch(e){}
}

/* شغل على الجهاز لسه ما اترفعش للسحابة: الاستعادة هتبدّله. لازم يتقال بالنص قبل، مش يتستنتج
   من كارت الخطر. بيرجّع false لو المستخدم اختار إنه ما يكمّلش. */
async function unsyncedGuard(){
  try{
    var __un = (window.__vetoraOffline && window.__vetoraOffline.unsynced) ? window.__vetoraOffline.unsynced() : null;
    if (!__un || !__un.dirty) return true;
    var __rows = Number(__un.rows || 0);
    var __uw = await modal({
      title:"في شغل على الجهاز ده لسه ما اترفعش للسحابة",
      note:"الجهاز فيه تغييرات السحابة ما أكدتهاش" + (__rows ? (" (حوالي " + __rows + " صف)") : "") + ".\nالاستعادة بتستبدل بيانات الجهاز باللي في الملف، فالشغل ده هيتشال من الجهاز. الرجوع الوحيد ليه هو نسخة الأمان اللي اتاخدت دلوقتي — موجودة في «النسخ التلقائية».",
      rows:[["شغل مش مرفوع", __rows ? (__rows + " صف") : "فيه تغييرات", "#fbbf24"],
            ["نسخة الأمان","اتاخدت قبل الاستعادة — ترجعها من «النسخ التلقائية»","#34d399"]],
      buttons:[{label:"إلغاء",value:"cancel"},{label:"زامن الأول",value:"sync",primary:true},{label:"كمّل الاستعادة وأنا فاهم إن الشغل ده هيتشال",value:"go",danger:true}]
    });
    if (__uw.value === "sync") {
      try { if (window.__vetoraOffline.syncNow) await window.__vetoraOffline.syncNow("restore-prefetch") } catch(e) {}
      var __after = (window.__vetoraOffline && window.__vetoraOffline.unsynced) ? window.__vetoraOffline.unsynced() : null;
      if (__after && __after.dirty) { await info("لسه فيه شغل مش مرفوع","المزامنة ما كملتش — الشغل لسه على الجهاز. لو كمّلت الاستعادة، الشغل ده هيتبدّل."); return false; }
      return true;
    }
    return __uw.value === "go";
  }catch(e){ return true }
}

async function flow(file,doRestore){
  if(!file){ return; }
  if(window.__vetoraCaps && !window.__vetoraCaps.can("restore")){ await info("الاستعادة للمالك بس","استعادة نسخة بتستبدل كل البيانات اللي على الجهاز — دي للمالك بس."); return; }
  /* the idle lock must not fire anywhere in the restore - not in the modals and not in the write.
     It is taken before the first modal and released once, in the finally at the end of the flow. */
  var __held=false;
  try{ if(window.__vetoraMode&&typeof window.__vetoraMode.hold==="function"){ window.__vetoraMode.hold("restore"); __held=true } }catch(e){}
  try{
  if(typeof doRestore!=="function"){
    await info("الاستعادة مش متاحة","الصفحة محتاجة تحديث الأول. اعمل تحديث وكرّر.");
    return;
  }
  try{window.__vetoraDoRestore=function(__p){try{if(window.__mvRestoreOpt)window.__mvRestoreOpt(__p)}catch(e){};return doRestore(__p)}}catch(e){}
  var text="";
  try{ text=await new Promise(function(res,rej){ var fr=new FileReader(); fr.onload=function(){res(String(fr.result||""))}; fr.onerror=function(){rej(new Error("read"))}; fr.readAsText(file); }); }
  catch(e){ await info("مش قادرين نقرا الملف","جرّب تختار الملف تاني."); return; }

  var data=null;
  try{ data=JSON.parse(text) }catch(e){
    await info("الملف مش صالح","الملف ده مش JSON صالح، يعني مش ملف نسخة احتياطية.\nاختار الملف اللي اسمه بيبدأ بـ Vetora-Backup.");
    return;
  }
  if(!data||typeof data!=="object"||Array.isArray(data)){
    await info("الملف مش صالح","الملف ده مش نسخة احتياطية من Vetora.");
    return;
  }
  /* the file's own timestamp, when it has one: files written before this carry none, and then
     the restore has to ask the owner after reconnecting instead of assuming nothing changed */
  try{
    window.__vetoraRestoreMeta={
      at:(data.__backupMeta&&data.__backupMeta.at)?data.__backupMeta.at:null,
      name:(file&&file.name)?String(file.name):""
    };
  }catch(e){ window.__vetoraRestoreMeta=null }

  var bad=[],badId=[],missing=[];
  ARR.forEach(function(p){
    var k=p[0],lbl=p[1];
    if(!(k in data)){ missing.push(lbl); return; }
    if(!Array.isArray(data[k])){ bad.push(lbl+": مش قائمة"); return; }
    for(var i=0;i<data[k].length;i++){
      var rec=data[k][i];
      if(!rec||typeof rec!=="object"||Array.isArray(rec)){ bad.push(lbl+": فيه سجل مش صالح"); break; }
      if(rec.id==null||String(rec.id).trim()===""){ badId.push(lbl); break; }
    }
  });
  OBJ.forEach(function(p){
    var k=p[0],lbl=p[1];
    if(k in data && data[k]!=null && (typeof data[k]!=="object"||Array.isArray(data[k]))) bad.push(lbl+": مش صالحة");
  });
  if(bad.length){ await info("الملف مش صالح","لقينا مشاكل في الملف:\n"+bad.slice(0,4).join("\n")); return; }
  if(badId.length){ await info("الملف مش صالح","فيه سجلات من غير رقم تعريف (id) في: "+badId.slice(0,4).join("، ")+"\nالملف ده مش هيتقبل."); return; }
  /* ملف قديم أو ناقص: بنكمّل بدل ما نرفض. الأقسام الناقصة بتفضل على الجهاز زي ما هي
     (التطبيق مش بيمسحها) — فالتنبيه بيقول ده بصراحة ويطلب تأكيد. */
  if(missing.length){
    var __mw = await modal({
      title:"الملف مش فيه بعض الأقسام",
      note:"الملف ده مش فيه: "+missing.slice(0,6).join("، ")+".\nهنستعيد باقي الأقسام زي ما هي في الملف، والأقسام دي هتفضل على الجهاز زي ما هي دلوقتي — مش هتتمسح.",
      rows:missing.map(function(lbl){ return [lbl,"هيفضل زي ما هو على الجهاز","#fbbf24"] }),
      buttons:[{label:"إلغاء",value:"cancel"},{label:"كمّل الاستعادة",value:"go",primary:true}]
    });
    if(__mw.value!=="go")return;
  }

  var cur=currentPayload();
  var rows=[];
  ARR.forEach(function(p){
    var k=p[0],lbl=p[1];
    var f=(data[k]||[]).length, c=Array.isArray(cur[k])?cur[k].length:0;
    rows.push([lbl, "في الملف "+f+" • عندك "+c, (f<c?"#fbbf24":"#34d399")]);
  });
  var s1=await modal({title:"ملخص الملف قبل الاستعادة",note:"الاستعادة بتستبدل بيانات الجهاز والسحابة باللي في الملف.",rows:rows,
    buttons:[{label:"إلغاء",value:"cancel"},{label:"متابعة",value:"go",primary:true}]});
  if(s1.value!=="go")return;

  var pinOk=await askPin();
  if(!pinOk)return;

  var cur2=currentPayload();
  var wouldClear=[];
  OBJ.forEach(function(p){
    var k=p[0],lbl=p[1];
    var hasNow=cur2[k]&&typeof cur2[k]==="object";
    var hasFile=data[k]&&typeof data[k]==="object";
    if(hasNow&&!hasFile)wouldClear.push(lbl);
  });
  /* الفارق الحقيقي، مش العمر ومش العدد لوحده */
  var tomb={};
  try{ var __m=window.__vetoraOffline&&window.__vetoraOffline.meta?window.__vetoraOffline.meta():null; tomb=(__m&&__m.tomb&&__m.tomb.ids)||{} }catch(e){ tomb={} }
  var diff=restoreDiff(data,cur2,tomb);
  var fileAt=0;
  try{ fileAt=Date.parse(String((data.__backupMeta&&data.__backupMeta.at)||""))||0 }catch(e){ fileAt=0 }

  /* نسخة الأمان قبل الاستعادة: IndexedDB الأول (مساحة أكبر — الـlocalStorage بيخلص على البيانات
     الكبيرة)، وبعدين localStorage كخط تاني، ولو الاتنين فشلوا بنوقف الاستعادة: ممنوع استعادة
     من غير طريق رجوع. */
  var snap=null, __snapWhere="";
  try{
    /* v196: النسخ بتتحمّل من IndexedDB بشكل غير متزامن؛ القرار «مفيش نسخة أمان» ما يتاخدش قبل
       ما التحميل يخلص، وإلا استعادة سليمة تترفض لمجرد إن الصفحة لسه ما قرأتش الفهرس. */
    try{ await snapsReady() }catch(e0){}
    var __sid=snapTake("قبل استعادة نسخة");
    if(__sid){ snap={id:__sid}; __snapWhere="idb" }
  }catch(e){ __snapWhere="" }
  /* v196: مفيش مكان تاني لنسخة الأمان. الـfallback على localStorage كان بيزقّ جهازًا مليان فوق
     السقف — وهو نفسه الوقت اللي الاستعادة بتحتاج فيه مساحة. لو IndexedDB مش متاح، ما فيش استعادة. */
  if(!snap){
    await info("مش قادر أحفظ نسخة أمان","مش قادر أحفظ نسخة أمان للوضع الحالي. نزّل نسخة احتياطية يدوية من الإعدادات الأول، وبعدين ارجع استعيد.");
    return;
  }
  try{ window.__vetoraSafetySnapWhere=__snapWhere }catch(e){}
  var dl=function(){ downloadSnapshot(cur2) };

  var lossTotal=diff.missingTotal+(diff.changedTotal||0)+(wouldClear.length?1:0);
  if(lossTotal>0){
    var wrows=restoreWarnRows(diff,wouldClear,fileAt);
    /* الشرح بيتكتب على قد اللي حاصل فعلًا: رجوع لإصدار أقدم مش زي ضياع، فمش بنحط الشرحين مع بعض */
    var noteLines=["ده الفارق الحقيقي بين الملف واللي عندك:"];
    if(diff.missingTotal>0||wouldClear.length) noteLines.push("• «مش في الملف» = هتتشال خالص، ومش هترجع.");
    if((diff.changedTotal||0)>0) noteLines.push("• «هيرجع لإصدار أقدم» = الصف موجود في الاتنين، بس اتعدّل بعد النسخة، فالتعديل هيرجع لشكله القديم — مش ضياع كامل.");
    noteLines.push("لو مش متأكد: إلغاء، أو نزّل نسخة الوضع الحالي الأول. ولو غلطت بعد كده، الوضع الحالي محفوظ في «النسخ التلقائية».");
    var s2=await modal({title:"الملف ده هيغيّر بيانات موجودة على جهازك",note:noteLines.join("\n"),
      rows:wrows,
      buttons:[{label:"إلغاء",value:"cancel"},{label:"نزّل نسخة الوضع الحالي",value:"dl",download:dl},
        {label:(diff.missingTotal||wouldClear.length)?"رجّع الملف ده وأنا فاهم إن اللي بعده هيضيع":"رجّع الملف ده وأنا فاهم إن التعديلات هترجع لإصدار أقدم",value:"wipe",danger:true}]});
    if(s2.value!=="wipe")return;
    try{ window.__vetoraRestoreMeta=Object.assign({},window.__vetoraRestoreMeta||{},{numbers:{missing:diff.missingTotal,changed:diff.changedTotal||0,back:diff.backTotal,rows:diff.rows.map(function(r){return r.label+":"+r.missing.length+(r.changed&&r.changed.length?"/"+r.changed.length:"")})}}) }catch(e){}
  }else{
    var s3=await modal({title:"جاهز للاستعادة",note:"الملف فيه كل اللي على جهازك (مفيش صف هيتشال). نسخة أمان من الوضع الحالي اتحفظت على الجهاز — لو غلطت، ارجعها من الإعدادات ← النسخ التلقائية.",
      rows:[["الملف",ageText(fileAt),"#34d399"],["الفرق","مفيش صف على جهازك مش في الملف","#34d399"]],
      buttons:[{label:"إلغاء",value:"cancel"},{label:"نزّل نسخة الوضع الحالي",value:"dl",download:dl},{label:"ابدأ الاستعادة",value:"go",primary:true}]});
    if(s3.value!=="go")return;
  }

  if(!(await unsyncedGuard())) return;
  try{
    var __rp=doRestore(data);
    var __res=(__rp&&typeof __rp.then==="function")?await __rp:__rp;
    /* بعد استعادة ناجحة: نشيل النسخة القديمة الكبيرة من localStorage (اللي في IDB بتفضل
       ضمن قايمة النسخ المحدودة — هي طريق الرجوع لو الاستعادة كانت غلط) */
    try{ localStorage.removeItem(SNAP) }catch(e){}
    await restoreLocalOnlyNotice(__res);
  }catch(e){
    await info("الاستعادة ما تمتش","حصلت مشكلة: "+String(e&&e.message?e.message:e));
  }
  }finally{
    if(__held){ try{ window.__vetoraMode.release() }catch(e){} }
  }
}


/* ---- receipt out of the device: a PDF through the print dialog, or the receipt itself
   as text on WhatsApp. Both take the same sale object the preview shows. ---- */
function __rcptProf(prof){
  var P = prof && typeof prof === 'object' ? prof : null;
  if(!P){ try{ P = JSON.parse(localStorage.getItem('vetora_clinic_profile_v5')||'null') }catch(e){ P = null } }
  return P || {};
}
function __rcptText(sale, prof){
  var P=__rcptProf(prof), S=sale||{}, L=[];
  var brand=P.brandName||"Vetora";
  L.push("*"+brand+"* — إيصال دفع");
  if(S.invoiceNum) L.push("فاتورة رقم: "+S.invoiceNum);
  var when=[S.date,S.time].filter(Boolean).join(" ");
  if(when) L.push(when);
  if(S.clientName) L.push("العميل: "+S.clientName);
  L.push("———————————");
  var items=Array.isArray(S.items)?S.items:[];
  for(var i=0;i<items.length;i++){
    var it=items[i]||{}, q=Number(it.qty||0), pr=Number(it.price||0);
    var money=Math.round(pr*q*100)/100;
    L.push(String(it.name||"")+" × "+q+(it.unitLabel?(" "+it.unitLabel):"")+" = "+money+" ج.م");
  }
  L.push("———————————");
  L.push("الإجمالي: "+(S.total||0)+" ج.م");
  L.push("المدفوع: "+(S.paid||0)+" ج.م");
  if(Number(S.remaining||0)>0) L.push("المتبقي: "+S.remaining+" ج.م");
  L.push("");
  L.push("شكراً لزيارتكم "+brand);
  var ph=[P.phone1,P.phone2].filter(Boolean).join(" • ");
  if(ph) L.push(ph);
  return L.join("\n");
}
function __rcptHtml(sale, prof){
  var P=__rcptProf(prof), S=sale||{};
  var esc=function(x){ return String(x==null?"":x).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;") };
  var brand=esc(P.brandName||"Vetora"), tag=esc(P.tagline||"Veterinary Clinic - Grooming - Pet Shop");
  var rows="", items=Array.isArray(S.items)?S.items:[];
  for(var i=0;i<items.length;i++){
    var it=items[i]||{}, q=Number(it.qty||0), pr=Number(it.price||0);
    rows+='<tr><td class="n">'+esc(it.name)+'</td><td class="c">'+esc(q)+(it.unitLabel?(" "+esc(it.unitLabel)):"")+'</td><td class="l">'+(Math.round(pr*q*100)/100)+' ج.م</td></tr>';
  }
  var ph=[P.phone1,P.phone2].filter(Boolean).map(esc).join(" • ");
  var addr=[P.branchName,P.address].filter(Boolean).map(esc).join(" • ");
  var h='<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">'+
    '<title>'+brand+' - '+esc(S.invoiceNum||"")+'</title>'+
    '<style>@page{size:A5 portrait;margin:8mm}'+
    'body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#111;margin:0}'+
    '.w{max-width:360px;margin:0 auto}'+
    '.hd{text-align:center;border-bottom:1px dashed #999;padding-bottom:8px}'+
    '.hd h1{font-size:19px;margin:0 0 2px;letter-spacing:-.3px}'+
    '.hd p{margin:1px 0;font-size:10px;color:#444}'+
    '.meta{display:flex;justify-content:space-between;font-size:11px;font-weight:700;margin:8px 0 2px}'+
    '.cl{font-size:11px;font-weight:700}'+
    'table{width:100%;border-collapse:collapse;font-size:11px;margin:6px 0;border-top:1px dashed #999;border-bottom:1px dashed #999}'+
    'th{font-size:10px;text-align:right;padding:4px 0;border-bottom:1px solid #ddd}'+
    'td{padding:3px 0;border-bottom:1px solid #eee}.n{font-weight:700}.c{text-align:center;width:70px}.l{text-align:left;width:80px;font-weight:700}'+
    '.tot{font-size:12px;font-weight:800;margin-top:6px}.tot div{display:flex;justify-content:space-between;padding:2px 0}'+
    '.tot .big{font-size:14px}.rem{color:#b91c1c}'+
    '.ft{text-align:center;font-size:10px;color:#555;border-top:1px dashed #999;margin-top:8px;padding-top:6px}'+
    '</style></head><body><div class="w">'+
    '<div class="hd"><h1>'+brand+'</h1><p dir="ltr">'+tag+'</p>'+
    (addr?'<p>'+addr+'</p>':'')+(ph?'<p dir="ltr">'+ph+'</p>':'')+'</div>'+
    '<div class="meta"><span>فاتورة: '+esc(S.invoiceNum||"")+'</span><span>'+esc([S.date,S.time].filter(Boolean).join(" "))+'</span></div>'+
    (S.clientName?'<div class="cl">العميل: '+esc(S.clientName)+'</div>':'')+
    '<table><thead><tr><th>الصنف</th><th style="text-align:center">الكمية</th><th style="text-align:left">الإجمالي</th></tr></thead><tbody>'+rows+'</tbody></table>'+
    '<div class="tot"><div class="big"><span>الإجمالي الكلي:</span><span>'+esc(S.total||0)+' ج.م</span></div>'+
    '<div><span>المدفوع:</span><span>'+esc(S.paid||0)+' ج.م</span></div>'+
    (Number(S.remaining||0)>0?'<div class="rem"><span>المتبقي على العميل:</span><span>'+esc(S.remaining)+' ج.م</span></div>':'')+
    '</div><div class="ft">شكراً لزيارتكم '+brand+' • نتمنى لأليفكم دوام الصحة</div></div></body></html>';
  return h;
}
window.__vetoraReceiptText = __rcptText;
window.__vetoraReceiptPdf = function(sale, prof){
  var html=__rcptHtml(sale, prof);
  var url=null;
  try{ url=URL.createObjectURL(new Blob([html],{type:'text/html'})) }catch(e){ url=null }
  if(url){
    var w=null;
    try{ w=window.open(url,'_blank') }catch(e){ w=null }
    if(w){ return true }
    try{ URL.revokeObjectURL(url) }catch(e){}
  }
  try{
    var fr=document.createElement('iframe');
    fr.setAttribute('aria-hidden','true');
    fr.style.cssText='position:fixed;left:-10000px;top:0;width:760px;height:1000px;border:0';
    fr.onload=function(){
      try{ fr.contentWindow.focus(); fr.contentWindow.print() }catch(e){}
      setTimeout(function(){ try{ if(fr.parentNode) fr.parentNode.removeChild(fr) }catch(e){} },60000);
    };
    fr.srcdoc=html;
    document.body.appendChild(fr);
    return true;
  }catch(e){ return false }
};
/* رقم العميل اللي الإيصال بيروح له: من البيع نفسه، أو من ملف العميل بالمعرّف، أو بالاسم */
function __waClientPhone(sale){
  try{
    var S=sale||{};
    var direct=S.clientPhone||S.phone||S.client_phone||'';
    if(direct) return String(direct);
    var cl=[];
    try{ cl=JSON.parse(localStorage.getItem('vetora_clients_v5')||'[]') }catch(e){ cl=[] }
    if(!Array.isArray(cl)) cl=[];
    var id=String(S.clientId||''), nm=String(S.clientName||'').trim();
    for(var i=0;i<cl.length;i++){
      var c=cl[i]||{};
      if(id && String(c.id||'')===id) return String(c.phone||c.phone1||'');
    }
    if(nm) for(var j=0;j<cl.length;j++){
      var c2=cl[j]||{};
      if(String(c2.name||'').trim()===nm) return String(c2.phone||c2.phone1||'');
    }
  }catch(e){}
  return '';
}
function __waSay(msg){
  try{ if(window.__vetoraWa&&window.__vetoraWa.say) return window.__vetoraWa.say(msg) }catch(e){}
  try{
    var el=document.createElement('div');
    el.id='vt-wa-note'; el.setAttribute('dir','rtl');
    el.style.cssText='position:fixed;left:50%;transform:translateX(-50%);width:min(560px,92vw);bottom:24px;z-index:100005;'+
      'background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.65);color:#FDE68A;border-radius:12px;'+
      'padding:10px 14px;font:800 12px/1.7 system-ui;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.45)';
    el.textContent=msg;
    var old=document.getElementById('vt-wa-note'); if(old&&old.parentNode) old.parentNode.removeChild(old);
    document.body.appendChild(el);
    try{ if(window.__vetoraBottom) window.__vetoraBottom.raise(el) }catch(e){}
    setTimeout(function(){ try{ if(el.parentNode) el.parentNode.removeChild(el) }catch(e){} },6000);
    return true;
  }catch(e){ return false }
}
/* مشاركة الإيصال على واتساب بتروح لرقم العميل. لو الرقم مش موجود أو مش صالح:
   مفيش فتح لواتساب خالص، ورسالة بتقول السبب. القاعدة نفسها في ui/wa-link.js. */
window.__vetoraReceiptShare = function(sale, prof){
  var txt=__rcptText(sale, prof);
  var ph=__waClientPhone(sale);
  var url=null;
  try{ url=window.__vetoraWa?window.__vetoraWa.link(ph, txt):null }catch(e){ url=null }
  if(!url){
    __waSay(ph?'رقم واتساب العميل مش صالح — صحّحه من ملف العميل':'مفيش رقم واتساب للعميل — ضيفه من ملف العميل');
    return false;
  }
  try{
    var a=document.createElement('a');
    a.href=url;
    a.target='_blank'; a.rel='noopener';
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  }catch(e){ return false }
};
/* a snapshot restore must not depend on the settings screen having been opened:
   give it a working restore path at load, and let the settings screen replace it later */
if(typeof window.__vetoraDoRestore!=="function"){
  window.__vetoraDoRestore=function(payload){
    var off=window.__vetoraOffline;
    if(!off||typeof off.replaceAll!=="function"){ return Promise.reject(new Error("الاستعادة مش جاهزة على الصفحة دي — اعمل تحديث وجرّب")) }
    return off.replaceAll(payload).then(function(r){
      try{ sessionStorage.setItem("vetora_restore_ok","1") }catch(e){}
      try{ if(off.auditRestore) off.auditRestore() }catch(e){}
      setTimeout(function(){ try{ location.reload() }catch(e){} },700);
      return r;
    });
  };
}
window.__vetoraRestore=flow;
window.__vetoraRestoreSnapshot=function(){
  try{ var raw=localStorage.getItem(SNAP); if(!raw){ return false } var s=JSON.parse(raw); downloadSnapshot(s&&s.payload?s.payload:null); return true }catch(e){ return false }
};
})();
