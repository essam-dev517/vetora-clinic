/* A-3 regression: a shift this device closed must not be reopened by a merge.
 * Synthetic workspace only; the mock server keeps the rows in memory.
 *
 *   MODE=shared  the shared row still holds the shift open (the owner row has the close)
 *   MODE=main    both cloud rows still hold it open (the close never reached the cloud)
 *   MODE=newer   the cloud holds a genuinely newer opening: that one must still be taken
 *
 * The local copy is closed WITHOUT a counted-cash record on purpose: that is the case the old
 * merge let through, because it only protected closes that carried actualCash.
 */
import fs from 'fs';
const PUP = process.env.PUPPETEER_CORE || '/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer = (await import(PUP)).default;

const MODE = process.env.MODE || 'shared';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:8791';
const OUT_DIR = process.env.OUT_DIR || '/tmp';
const WS = process.env.QA_WORKSPACE || 'vtr-qa-par';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = { mode: MODE };

const A = Date.now() - 3 * 3600 * 1000;          /* the shift opened three hours ago */
const NEWER = A + 3600 * 1000;                    /* an opening an hour after that */

const br = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  userDataDir: '/tmp/a3-' + MODE + '-' + Date.now(),
  args: ['--no-sandbox'], defaultViewport: { width: 1280, height: 900 },
});
const p = await br.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));

await p.evaluateOnNewDocument((MOCKURL, openedAtMs) => {
  const t = new Date(openedAtMs);
  const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  localStorage.setItem('vetora_workspace_code', JSON.stringify('vtr-qa-par'));
  localStorage.setItem('vetora_cloud_cfg_v5', JSON.stringify({ url: MOCKURL, key: 'qa', enabled: true }));
  localStorage.setItem('vetora_auth_session_v1', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 7200000, email: 'q@q' }));
  localStorage.setItem('vetora_role_v1', 'owner');
  localStorage.setItem('vetora_pin_skip_v1', '1');
  localStorage.setItem('vetora_staff_signed_v1', JSON.stringify({ id: 'st1', name: 'محمد', at: new Date().toISOString() }));
  localStorage.setItem('vetora_staff_roster_v1', JSON.stringify([{ id: 'st1', name: 'محمد', code: '1234' }]));
  localStorage.setItem('vetora_shift_v5', JSON.stringify({
    isOpen: false, date: ymd, openedAt: new Date(openedAtMs).toISOString(), openedAtMs,
    closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString(), openingCash: 500,
    debtCollectionsCash: 0, refundsCash: 0,
    history: [{ id: 'shf-close-1', date: ymd, openedAtMs, actualCash: null, closedBy: 'clash', closedAt: new Date(openedAtMs + 2 * 3600 * 1000).toISOString() }],
  }));
}, MOCK, A);

await p.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
await sleep(13000);
R.afterBoot = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s && { isOpen: s.isOpen, openedAtMs: s.openedAtMs }; });

/* establish the merge base: the local copy must be unchanged since the last save, which is the
 * state a device is in when the cloud copy changes under it */
await p.evaluate(() => window.__vetoraOffline.syncNow('a3-base'));
await sleep(4000);
R.base = await p.evaluate(() => {
  const m = JSON.parse(localStorage.getItem('vetora_offline_sync_v1') || '{}');
  const b = m.base || {};
  const hit = Object.keys(b).filter((k) => k.indexOf('shift') >= 0).map((k) => k + '=' + JSON.stringify(b[k]));
  return { baseKeys: Object.keys(b).slice(0, 20), shiftBase: hit.slice(0, 3) };
});

/* another device left the shift open in the cloud */
const post = async (branch, openedAtMs) => {
  const t = new Date(openedAtMs);
  const ymd = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
  const open = { isOpen: true, date: ymd, openedAt: t.toISOString(), openedAtMs, openingCash: 500, debtCollectionsCash: 0, refundsCash: 0, history: [] };
  const payload = { shift: open, sales: [], inventory: [], clients: [] };
  const res = await fetch(MOCK + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.' + branch, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'qa' },
    body: JSON.stringify({ payload, updated_by: 'other-device' }),
  });
  return res.status;
};
const readRow = async (branch) => {
  const r = await fetch(MOCK + '/rest/v1/vetora_state?workspace_id=eq.vtr-qa-par&branch_id=eq.' + branch, { headers: { apikey: 'qa', Accept: 'application/json' } });
  const j = await r.json();
  const sh = j && j[0] && j[0].payload && j[0].payload.shift;
  return sh ? { isOpen: sh.isOpen, openedAtMs: sh.openedAtMs } : null;
};

const cloudOpenAt = MODE === 'newer' ? NEWER : A;
R.postShared = await post('shared', cloudOpenAt);
if (MODE === 'main' || MODE === 'newer') R.postMain = await post('main', cloudOpenAt);

await sleep(600);
R.cloudAfterPost = await readRow('shared');
R.cloudMain = await readRow('main');
await p.evaluate(() => window.__vetoraOffline.syncNow('a3-test'));
await sleep(5000);
R.afterMerge = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('vetora_shift_v5') || 'null'); return s && { isOpen: s.isOpen, openedAtMs: s.openedAtMs, histIds: (s.history || []).map((h) => h.id) }; });

R.expected = MODE === 'newer' ? 'open (a newer opening is a real shift)' : 'closed (the close is final)';
R.verdict = {
  bootKeptClose: !!(R.afterBoot && R.afterBoot.isOpen === false),
  closeStuck: MODE === 'newer'
    ? !!(R.afterMerge && R.afterMerge.isOpen === true && Number(R.afterMerge.openedAtMs) === NEWER)
    : !!(R.afterMerge && R.afterMerge.isOpen === false),
  closeRecordKept: !!(R.afterMerge && (R.afterMerge.histIds || []).indexOf('shf-close-1') >= 0),
};
R.pageErrors = errs.slice(0, 5);
fs.writeFileSync(OUT_DIR + '/a3-shift-close-' + MODE + '.json', JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
await br.close();
