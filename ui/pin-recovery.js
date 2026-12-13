(function(){
"use strict";
/* a PIN recovery request is visible on every device of the clinic, and any one of them can cancel
   it, so a device that is not his cannot quietly take the PIN over */
function off(){ try { return window.__vetoraOffline } catch(e) { return null } }
function bar(){
  try{
    var o = off(); if(!o || !o.pinResetState) return;
    var st = o.pinResetState();
    var el = document.getElementById('vt-pin-reset-bar');
    if(!st || !st.pending){
      if(el && el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    var left = Math.max(0, Math.ceil((st.waitMs - (Date.now() - (Date.parse(String(st.at))||0))) / 3600000));
    if(!el){
      el = document.createElement('div');
      el.id = 'vt-pin-reset-bar';
      el.setAttribute('dir','rtl');
      el.style.cssText = 'position:fixed;left:10px;right:10px;bottom:66px;z-index:2147483001;background:rgba(120,53,15,.97);border:1px solid rgba(245,158,11,.7);color:#FDE68A;border-radius:12px;padding:10px 12px;font:800 12px/1.7 system-ui,sans-serif;display:flex;gap:10px;align-items:center;box-shadow:0 8px 24px rgba(0,0,0,.4)';
      document.body.appendChild(el);
    }
    var txt = st.mine
      ? ('طلب استرجاع كلمة المرور شغال — كلمة جديدة تبقى متاحة بعد ' + left + ' ساعة. أي جهاز تاني في العيادة بيشوف الطلب ده ويقدر يلغيه.')
      : ('طلب استرجاع كلمة مرور من جهاز (' + String(st.byLabel||'جهاز') + ') — لو مش انت اللي طلبته الغيه دلوقتي.');
    var btnId = 'vt-pin-reset-cancel';
    if(el.getAttribute('data-txt') !== txt){
      el.setAttribute('data-txt', txt);
      el.innerHTML = '<span style="flex:1">' + txt.replace(/[<>&]/g,'') + '</span>';
      if(!st.mine){
        var b = document.createElement('button');
        b.id = btnId;
        b.textContent = 'إلغاء الطلب';
        b.style.cssText = 'flex:0 0 auto;background:#FDE68A;color:#3b2600;border:0;border-radius:9px;padding:6px 10px;font:800 12px system-ui;cursor:pointer';
        b.onclick = function(){
          try{ var o2 = off(); if(o2 && o2.pinResetCancel) o2.pinResetCancel(); }catch(e){}
          try{ el.parentNode.removeChild(el); }catch(e){}
        };
        el.appendChild(b);
      }
    }
  }catch(e){}
}
try{ window.addEventListener('vetora-pin-reset', bar); }catch(e){}
setTimeout(bar, 4000);
setInterval(bar, 15000);
})();
