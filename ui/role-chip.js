/* built from src/role-chip/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/role-chip/index.js
  var ID = "role-chip";
  function chip() {
    if (document.getElementById(ID)) return;
    if (!(window.__vetoraRole && window.__vetoraRole.isEmployee())) return;
    const isDoctor = !!(window.__vetoraRole.isDoctor && window.__vetoraRole.isDoctor());
    const b = document.createElement("div");
    b.id = ID;
    b.setAttribute("dir", "rtl");
    b.style.cssText = "position:fixed;bottom:14px;right:14px;z-index:99996;background:#0b2447;color:#fbbf24;border:1px solid #b45309;border-radius:10px;padding:7px 11px;font:800 11px system-ui;opacity:.9";
    b.textContent = isDoctor ? "جهاز دكتور" : "جهاز موظف";
    document.body.appendChild(b);
  }
  try {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", chip);
    else chip();
  } catch (e) {
  }
})();
