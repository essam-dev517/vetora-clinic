(function(){try{
if(!(window.__vetoraRole&&window.__vetoraRole.isEmployee()))return;
function chip(){if(document.getElementById("role-chip"))return;var b=document.createElement("div");b.id="role-chip";b.setAttribute("dir","rtl");b.style.cssText="position:fixed;bottom:14px;right:14px;z-index:99996;background:#0b2447;color:#fbbf24;border:1px solid #b45309;border-radius:10px;padding:7px 11px;font:800 11px system-ui;opacity:.9";b.textContent="جهاز موظف";document.body.appendChild(b)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",chip);else chip();
}catch(e){}})();