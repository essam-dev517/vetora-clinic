(function(){try{
var AUTH_KEY="vetora_auth_session_v1";
var DEF_URL="https://hhklidqfgvkgbnvjojem.supabase.co";
var DEF_KEY="sb_publishable_Pf9_-lxqm2prbA0w11JRiQ_daBQT5iS";
function cfg(){try{var c=JSON.parse(localStorage.getItem("vetora_cloud_cfg_v5")||"null");if(c&&c.url&&c.key)return c}catch(e){}return{url:DEF_URL,key:DEF_KEY}}
function sess(){try{var s=JSON.parse(localStorage.getItem(AUTH_KEY)||"null");return (s&&s.access_token)?s:null}catch(e){return null}}
function saveSess(d){try{var u=(d.user&&d.user.email)||"";var s={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Date.now()+((d.expires_in||3600)*1000),email:u};localStorage.setItem(AUTH_KEY,JSON.stringify(s))}catch(e){}}
window.addEventListener("vetora-auth-expired",function(){try{localStorage.removeItem(AUTH_KEY)}catch(e){};try{location.reload()}catch(e){}});
/* الجلسة موجودة على الجهاز بس مش بتتجدد (السيرفر مش بيرد، أو الشبكة قاطعة في نص التجديد).
   بدل ما البرنامج يفضل في حالة خطأ من غير أي مخرج، بنقول له ونحط زرار دخول تاني. */
window.addEventListener("vetora-session-stale",function(){try{reloginBar()}catch(e){}});
function reloginBar(){
  if(document.getElementById("vt-relogin"))return;
  var d=document.createElement("div");
  d.id="vt-relogin";d.setAttribute("dir","rtl");
  d.style.cssText="position:fixed;top:44px;left:50%;transform:translateX(-50%);z-index:2147482500;background:#4c0519;color:#ffe4e6;border:1px solid rgba(244,63,94,.6);border-radius:12px;padding:9px 13px;font:800 12px/1.7 system-ui,-apple-system,sans-serif;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,.45);max-width:92vw";
  var t=document.createElement("span");
  t.textContent="الجلسة محتاجة دخول تاني — الحفظ شغال على الجهاز، والرفع بيستنى.";
  var b=document.createElement("button");
  b.textContent="دخول تاني";
  b.style.cssText="background:#ffe4e6;color:#7f1d1d;border:0;border-radius:9px;font:800 11px system-ui;padding:5px 11px;cursor:pointer;white-space:nowrap";
  b.onclick=function(){try{localStorage.removeItem(AUTH_KEY)}catch(e){};try{location.reload()}catch(e){}};
  d.appendChild(t);d.appendChild(b);
  try{document.body.appendChild(d)}catch(e){}
}
/* a sale written by a device still on the old version was folded into the shared row */
window.addEventListener('vetora-old-sale-folded', function (ev) {
  try {
    var n = (ev && ev.detail && ev.detail.count) || 1;
    var bar = document.getElementById('vt-old-sale-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'vt-old-sale-bar';
      bar.setAttribute('dir', 'rtl');
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:14px;z-index:99998;background:rgba(245,158,11,.96);color:#3b2600;font:800 13px/1.7 system-ui,sans-serif;padding:11px 14px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center';
      document.body.appendChild(bar);
    }
    bar.textContent = 'فيه ' + n + ' عملية بيع من جهاز لسه على النسخة القديمة — اتضافت للمخزن واتخصمت من الأرقام';
    var go = document.createElement('button');
    go.textContent = 'تحديث';
    go.style.cssText = 'margin-inline-start:auto;background:#3b2600;color:#ffd88a;border:0;border-radius:10px;font:800 12px system-ui;padding:7px 12px;cursor:pointer';
    go.onclick = function () { try { location.reload(); } catch (e) {} };
    bar.appendChild(go);
    clearTimeout(bar.__t);
    bar.__t = setTimeout(function () { try { bar.remove(); } catch (e) {} }, 12000);
  } catch (e) {}
});

/* rollback helper: ?vetoraRestoreQty=1 copies the shared stock numbers into the owner row
   so an old client reads the right stock again */
(function(){
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('vetoraRestoreQty') !== '1') return;
    window.addEventListener('load', function(){
      setTimeout(function(){
        try {
          var f = window.__vetoraRestoreQty;
          if (!f) return;
          f().then(function(r){
            var d = document.createElement('div');
            d.setAttribute('dir','rtl');
            d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:14px;z-index:99999;background:#10B981;color:#04231A;font:800 14px system-ui,sans-serif;padding:12px 14px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35)';
            d.textContent = (r && r.ok) ? ('تم رجوع أرقام المخزن لصف المالك — ' + r.items + ' صنف') : 'الرجوع ما اشتغلش';
            document.body.appendChild(d);
          });
        } catch (e) {}
      }, 4000);
    });
  } catch (e) {}
})();

/* another device changed the numbers: refresh if this phone is sitting idle, otherwise
   offer a tap. Never reloads under someone who is typing or mid-form. */
(function(){
  var lastAct = Date.now();
  try {
    ['pointerdown','keydown','touchstart','input','change'].forEach(function(ev){
      document.addEventListener(ev, function(){ lastAct = Date.now(); }, true);
    });
  } catch (e) {}
  function idleLimit(){ var v = window.__vetoraIdleMs; return typeof v === 'number' ? v : 60000; }
  function busyTyping(){
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function bar(){
    if (document.getElementById('vt-remote-bar')) return;
    var d = document.createElement('div');
    d.id = 'vt-remote-bar';
    d.setAttribute('dir', 'rtl');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:14px;z-index:99999;background:#F59E0B;color:#1A1200;font-family:system-ui,-apple-system,sans-serif;font-weight:800;font-size:14px;padding:12px 14px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer';
    d.innerHTML = '<span>في أرقام جديدة من جهاز تاني</span><span style="background:#1A1200;color:#FDE68A;padding:6px 10px;border-radius:10px;white-space:nowrap">تحديث</span>';
    d.onclick = function(){ try { location.reload(); } catch (e) {} };
    document.body.appendChild(d);
  }
  window.addEventListener('vetora-remote-change', function(){
    var dirty = false;
    try { dirty = !!(window.__vetoraOffline && window.__vetoraOffline.meta && window.__vetoraOffline.meta().dirty); } catch (e) {}
    if (!dirty && document.visibilityState === 'visible' && !busyTyping() && (Date.now() - lastAct) > idleLimit()) {
      try { location.reload(); return; } catch (e) {}
    }
    bar();
  });
})();
setInterval(function(){try{var o=window.__vetoraOffline;if(o&&o.token)o.token()}catch(e){}},300000);
if(sess())return;
function wsCode(){try{var raw=localStorage.getItem("vetora_workspace_code"),c="";try{c=raw?JSON.parse(raw):""}catch(e){c=raw||""}return String(c||"").trim()}catch(e){return ""}}
if(!wsCode()){
  var w=document.createElement("div");w.setAttribute("dir","rtl");w.id="vt-wscode";
  w.style.cssText="position:fixed;inset:0;z-index:100000;background:#020814;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;padding:20px";
  w.innerHTML='<div style="max-width:430px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:26px;text-align:center;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)"><div style="font-size:24px;font-weight:900;margin-bottom:4px">Vet<span style="color:#00A3FF">ora</span></div><div style="font-size:13px;color:#94B8E8;line-height:1.7;margin:10px 0 18px">الجهاز ده محتاج كود مساحة العمل الأول.<br>الكود بيتدخل مرة واحدة على كل جهاز وبيتحفظ عليه، وبعد كده تدخل بالإيميل وكلمة المرور.</div><input id="vw-input" placeholder="كود مساحة العمل" autocomplete="off" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;letter-spacing:1px;outline:none"><div id="vw-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;line-height:1.5"></div><button id="vw-go" style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer">حفظ الكود وكمّل</button><div style="font-size:11px;color:#5b7ba6;margin-top:14px;line-height:1.7">لو مش معاك الكود، كلّم اللي ظبطلك النظام.</div></div>';
  document.body.appendChild(w);
  var wi=document.getElementById("vw-input"),wgo=document.getElementById("vw-go"),werr=document.getElementById("vw-err");
  var goCode=function(){var v=(wi.value||"").trim();if(!v){werr.style.color="#fb7185";werr.textContent="اكتب كود مساحة العمل الأول";return}try{localStorage.setItem("vetora_workspace_code",JSON.stringify(v))}catch(e){}location.reload()};
  wgo.onclick=goCode;
  wi.addEventListener("keydown",function(e){if(e.key==="Enter")goCode()});
  wi.focus();
  return;
}
var d=document.createElement("div");d.setAttribute("dir","rtl");d.id="vt-login";
d.style.cssText="position:fixed;inset:0;z-index:99999;background:#020814;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;padding:20px";
d.innerHTML='<div style="max-width:430px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:26px;text-align:center;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)"><div style="font-size:24px;font-weight:900;margin-bottom:4px">Vet<span style="color:#00A3FF">ora</span></div><div id="vt-hint" style="font-size:13px;color:#94B8E8;line-height:1.7;margin:10px 0 18px">ادخل بإيميلك وكلمة المرور بتاعتك</div><input id="vt-email" type="email" inputmode="email" autocomplete="username" placeholder="الإيميل" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;outline:none;margin-bottom:10px"><input id="vt-pass" type="password" autocomplete="current-password" placeholder="كلمة المرور" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;outline:none"><div id="vt-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;line-height:1.5"></div><div id="vt-resend" style="display:none;margin-top:8px"><span id="vt-resend-link" style="color:#00A3FF;cursor:pointer;font-weight:700;font-size:12px">ابعت رسالة التفعيل تاني</span></div><button id="vt-go" style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer">دخول</button><div style="font-size:11px;color:#5b7ba6;margin-top:14px;line-height:1.7">لو أول مرة، اعمل حساب من <span id="vt-signup" style="color:#00A3FF;cursor:pointer;font-weight:700">هنا</span></div></div>';
document.body.appendChild(d);
var email=document.getElementById("vt-email"),pass=document.getElementById("vt-pass"),err=document.getElementById("vt-err"),go=document.getElementById("vt-go"),hint=document.getElementById("vt-hint");
var mode="in";
function say(m,c){err.style.color=c||"#fb7185";err.textContent=m}
var resendBox=document.getElementById("vt-resend");
function showResend(on){if(resendBox)resendBox.style.display=on?"block":"none"}
function errText(r){var j=(r&&r.json)||{};return String(j.error_description||j.msg||j.error||(r&&r.text)||"")}
function errCode(r){var j=(r&&r.json)||{};return String(j.error_code||j.code||"")}
function isUnconfirmed(r){return errCode(r)==="email_not_confirmed"||/Email not confirmed/i.test(errText(r))}
function msgFor(txt,code){
  var t=String(txt||""),c=String(code||"");
  if(c==="email_not_confirmed"||/Email not confirmed/i.test(t))return "الإيميل لسه مااتفعّلش — افتح الرسالة اللي جتلك واضغط على اللينك، وبعدين ادخل";
  if(c==="invalid_credentials"||/Invalid login credentials/i.test(t))return "الإيميل أو كلمة المرور غلط";
  if(/already registered|already been registered/i.test(t))return "الإيميل ده متسجل قبل كده، ادخل بيه";
  if(c==="weak_password"||/Password should be at least/i.test(t))return "كلمة المرور قصيرة، 6 حروف على الأقل";
  if(c==="over_email_send_rate_limit"||/rate limit|too many/i.test(t))return "محاولات كتير، استنى شوية وجرّب تاني";
  if(/workspace code required/i.test(t))return "محتاج كود مساحة العمل الأول — اعمل تحديث للصفحة واكتب الكود";
  if(/Failed to fetch|NetworkError|network/i.test(t))return "مفيش نت — اتأكد من الاتصال وجرّب تاني";
  return "حصلت مشكلة: "+(t.slice(0,140)||"خطأ غير معروف");
}
function post(path,body){
  var c=cfg();
  return fetch(c.url+path,{method:"POST",headers:{apikey:c.key,"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(r){
    return r.text().then(function(t){var j=null;try{j=JSON.parse(t)}catch(e){}return{ok:r.ok,status:r.status,json:j,text:t}})
  })
}
function busy(on){go.disabled=!!on;go.style.opacity=on?".6":"1";go.textContent=on?(mode==="in"?"بيدخل...":"بيعمل الحساب..."):(mode==="in"?"دخول":"اعمل الحساب")}
function setMode(m){
  mode=(m==="up")?"up":"in";
  hint.textContent=(mode==="in")?"ادخل بإيميلك وكلمة المرور بتاعتك":"اكتب إيميلك وكلمة مرور جديدة (6 حروف على الأقل)";
  document.getElementById("vt-signup").textContent=(mode==="in")?"هنا":"ادخل بحساب موجود";
  go.textContent=(mode==="in")?"دخول":"اعمل الحساب";
  showResend(false);say("");
}
function run(){
  var e=(email.value||"").trim(),p=pass.value||"";
  if(!e||e.indexOf("@")<0){say("اكتب الإيميل صح");return}
  if(!p){say("اكتب كلمة المرور");return}
  say("");busy(true);showResend(false);
  if(mode==="in"){
    post("/auth/v1/token?grant_type=password",{email:e,password:p}).then(function(r){
      if(r.ok&&r.json&&r.json.access_token){saveSess(r.json);location.reload();return}
      busy(false);
      var un=isUnconfirmed(r);
      showResend(un);
      say(msgFor(errText(r),errCode(r)));
    }).catch(function(x){busy(false);showResend(false);say(msgFor(x&&x.message))});
  }else{
    post("/auth/v1/signup",{email:e,password:p}).then(function(r){
      if(r.ok&&r.json&&r.json.access_token){saveSess(r.json);location.reload();return}
      if(r.ok){
        busy(false);
        var ids=((r.json&&r.json.user&&r.json.user.identities)||null);
        var existing=(Object.prototype.toString.call(ids)==="[object Array]")&&ids.length===0;
        setMode("in");
        if(existing){
          say("الإيميل ده متسجل عندك بالفعل — اكتب كلمة المرور واضغط دخول. ولو مش فاكرها، ابعت رسالة تفعيل تانية من تحت","#fbbf24");
          showResend(true);
          try{pass.focus()}catch(e){}
        }else{
          say("لو الإيميل ده جديد، هتجيلك رسالة تفعيل — افتحها واضغط على اللينك وبعدين ادخل. ولو عندك حساب بالفعل، اضغط دخول","#34d399");
        }
        return;
      }
      busy(false);
      showResend(isUnconfirmed(r));
      say(msgFor(errText(r),errCode(r)));
    }).catch(function(x){busy(false);showResend(false);say(msgFor(x&&x.message))});
  }
}
document.getElementById("vt-signup").onclick=function(){setMode(mode==="in"?"up":"in")};
document.getElementById("vt-resend-link").onclick=function(){
  var e=(email.value||"").trim();
  if(!e||e.indexOf("@")<0){say("اكتب الإيميل الأول");return}
  var c=cfg();
  say("بيبعت…","#94B8E8");
  fetch(c.url+"/auth/v1/resend",{method:"POST",headers:{apikey:c.key,"Content-Type":"application/json"},body:JSON.stringify({email:e,type:"signup"})}).then(function(r){
    return r.text().then(function(t){
      if(r.ok){say("بعتنالك رسالة تفعيل تانية — بص على الإنبوكس (وكمان Spam)","#34d399");return}
      var j=null;try{j=JSON.parse(t)}catch(x){}
      var m=String((j&&(j.msg||j.error_description||j.error))||t);
      if(/already confirmed/i.test(m)){say("الإيميل ده متفعل خلاص — ادخل بكلمة المرور","#34d399");return}
      if(/rate limit|too many/i.test(m)){say("محاولات كتير، استنى دقيقة وجرّب تاني");return}
      say("مش قادرين نبعت الرسالة دلوقتي: "+m.slice(0,120));
    })
  }).catch(function(){say("مفيش نت — اتأكد من الاتصال وجرّب تاني")});
};
go.onclick=run;
pass.addEventListener("keydown",function(e){if(e.key==="Enter")run()});
email.addEventListener("keydown",function(e){if(e.key==="Enter")pass.focus()});
email.focus();
}catch(e){}})();