/* built from src/type-scale/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/type-scale/index.js
  var CSS = "body{font-variant-numeric:tabular-nums}.vt-fig{font-size:1.6rem!important;line-height:1.12!important;font-weight:900!important;letter-spacing:-.015em;font-variant-numeric:tabular-nums}.vt-fig-s{font-size:1.25rem!important;line-height:1.2!important;font-weight:900!important;letter-spacing:-.01em;font-variant-numeric:tabular-nums}.vetora-hi-n{font-size:2rem!important;line-height:1.06!important;font-weight:900!important;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.vetora-hi-t{font-size:11px!important;line-height:1.5!important;opacity:.92}";
  function injectTypeScale() {
    if (document.getElementById("vt-type-scale")) return;
    const s = document.createElement("style");
    s.id = "vt-type-scale";
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  try {
    injectTypeScale();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", injectTypeScale);
    }
  } catch (e) {
  }
})();
