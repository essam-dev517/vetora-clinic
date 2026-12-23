/* built from src/backup-status/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/lib/dom.js
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const k in props) {
        if (k === "style") node.style.cssText = props[k];
        else if (k === "text") node.textContent = props[k];
        else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), props[k]);
        else if (props[k] != null) node.setAttribute(k, props[k]);
      }
    }
    (children || []).forEach((c) => node.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
    return node;
  }

  // src/backup-status/index.js
  var KEY = "vetora_backups_v1";
  var ID = "vt-backup-status";
  function readIndex() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(a) ? a.filter((b) => b && b.id) : [];
    } catch (e) {
      return [];
    }
  }
  function dayOf(b) {
    return String(b && b.day || String(b && b.at || "").slice(0, 10));
  }
  function label(list) {
    if (!list.length) return null;
    const newest = list.slice().sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))[0];
    const day = dayOf(newest);
    return { count: list.length, day };
  }
  function render() {
    const info = label(readIndex());
    const old = document.getElementById(ID);
    if (!info) {
      if (old && old.parentNode) old.parentNode.removeChild(old);
      return null;
    }
    const text = "نسخ " + info.count + " · آخر واحدة " + info.day;
    if (old) {
      const t = old.querySelector("[data-role=text]");
      if (t) t.textContent = text;
      return info;
    }
    const chip = el("button", {
      id: ID,
      type: "button",
      title: "النسخ الاحتياطية",
      style: "position:fixed;bottom:112px;left:14px;z-index:9990;background:rgba(3,13,33,.92);color:#94B8E8;border:1px solid rgba(0,163,255,.45);border-radius:999px;padding:7px 12px;font:700 11px system-ui;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)",
      onclick: function() {
        try {
          if (window.VetoraSnapshots && window.VetoraSnapshots.ui) window.VetoraSnapshots.ui();
        } catch (e) {
        }
      }
    }, [el("span", { "data-role": "text", text })]);
    document.body.appendChild(chip);
    try {
      if (window.__vetoraBottom) window.__vetoraBottom.add(chip, 3);
    } catch (e) {
    }
    return info;
  }
  function start() {
    render();
    setInterval(render, 6e4);
    window.addEventListener("online", render);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.__vetoraBackupStatus = { render, read: readIndex };
})();
