/* The first screen that lives in src/ and is built from source.
 *
 * It answers one question the owner asks out loud: are my backups actually there? It reads the
 * index the app already keeps in localStorage (the bodies are in vetora_backup), and shows the
 * newest copy and how many there are. Tapping it opens the same snapshots screen the app has,
 * so it is a shortcut, never a second implementation of restore.
 *
 * It renders nothing when there is nothing to show, so a fresh device sees no chip at all.
 */
import { el } from '../lib/dom.js';

const KEY = 'vetora_backups_v1';
const ID = 'vt-backup-status';

function readIndex() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter((b) => b && b.id) : [];
  } catch (e) {
    return [];
  }
}

function dayOf(b) {
  return String((b && b.day) || String((b && b.at) || '').slice(0, 10));
}

function label(list) {
  if (!list.length) return null;
  const newest = list.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0];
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
  const text = 'نسخ ' + info.count + ' · آخر واحدة ' + info.day;
  if (old) {
    const t = old.querySelector('[data-role=text]');
    if (t) t.textContent = text;
    return info;
  }
  const chip = el('button', {
    id: ID,
    type: 'button',
    title: 'النسخ الاحتياطية',
    style:
      'position:fixed;bottom:112px;left:14px;z-index:9990;background:rgba(3,13,33,.92);' +
      'color:#94B8E8;border:1px solid rgba(0,163,255,.45);border-radius:999px;padding:7px 12px;' +
      'font:700 11px system-ui;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)',
    onclick: function () {
      try {
        if (window.VetoraSnapshots && window.VetoraSnapshots.ui) window.VetoraSnapshots.ui();
      } catch (e) {}
    }
  }, [el('span', { 'data-role': 'text', text: text })]);
  document.body.appendChild(chip);
  try { if (window.__vetoraBottom) window.__vetoraBottom.add(chip, 3); } catch (e) {}
  return info;
}

function start() {
  render();
  /* the app rewrites the index when it takes a copy; a quiet poll is enough and costs nothing */
  setInterval(render, 60000);
  window.addEventListener('online', render);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();

window.__vetoraBackupStatus = { render: render, read: readIndex };
