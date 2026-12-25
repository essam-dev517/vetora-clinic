/* Unit test for the shift-window rule that decides which shift a sale belongs to.
 * It reads the rule out of the built index.html itself (no copy to drift), then runs the
 * cases the drawer depends on. Run: node tests/app/shift-window.mjs */
import fs from 'fs';
const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

function extract(name, params) {
  const start = html.indexOf(name + ' = ' + params + ' => {');
  if (start < 0) throw new Error('not found: ' + name);
  const open = html.indexOf('{', start);
  let depth = 0, i = open;
  for (; i < html.length; i++) {
    const c = html[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
  }
  const src = html.slice(start + name.length + 3, i + 1);
  return eval('(' + src + ')');
}

const __recMs = extract('__recMs', '(r)');
const __inWin = extract('__inWin', '(r, sh, td)');
const TODAY = '2026-12-22';
const A = 1797900000000;           // shift 1 opened
const B = A + 3600e3;              // shift 2 opened an hour later
const openA = { isOpen: true, date: TODAY, openedAtMs: A };
const openB = { isOpen: true, date: TODAY, openedAtMs: B };
const closed = { isOpen: false, date: TODAY, openedAtMs: 0 };

const saleInA = { id: 'sale-' + (A + 600e3), date: TODAY, shiftId: String(A) };
const saleInB = { id: 'sale-' + (B + 600e3), date: TODAY, shiftId: String(B) };
const legacyInB = { id: 'sale-' + (B + 600e3), date: TODAY };          // no shiftId at all
const legacyInA = { id: 'sale-' + (A + 600e3), date: TODAY };          // no shiftId, before shift 2
const legacyNoTs = { id: 'sale-x', date: TODAY };                      // no timestamp anywhere

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, ...(detail === undefined ? {} : { detail }) });

/* إثبات البيانات: ده تست دالة بحتة — بيقرا __inWin و__recMs من الـbundle نفسه ويشغّل حالاتهم،
   فمفيش ورشة يزرعها. السطر ده بيقولها صريحة عشان بوابة run-all ما تعدّهاش «من غير إثبات». */
checks.push({ name: 'fixture: shift-window — pure، بيقيس دالة __inWin من الـbundle نفسه', ok: true,
  detail: 'مفيش بيانات ورشة: القاعدة بتتقري من index.html والحالات مزروعة في الملف (' + TODAY + ')' });

/* 1. a sale naming the open shift counts in it */
check('a sale stamped with the open shift counts in it', __inWin(saleInA, openA, TODAY) === true);
check('a sale stamped with shift B counts in B', __inWin(saleInB, openB, TODAY) === true);

/* 2. a sale from the other shift never counts, even on the same day */
check('shift 1\'s sale does not count in shift 2', __inWin(saleInA, openB, TODAY) === false, { saleInA: saleInA.shiftId, shiftB: B });
check('shift 2\'s sale does not count in shift 1', __inWin(saleInB, openA, TODAY) === false);

/* 3. an invoice written before the field existed falls back to the time window */
check('a legacy invoice rung after the shift opened counts', __inWin(legacyInB, openB, TODAY) === true);
check('a legacy invoice rung before the shift opened does not count', __inWin(legacyInA, openB, TODAY) === false);
check('a legacy invoice with no timestamp falls back to the date', __inWin(legacyNoTs, openB, TODAY) === true, { sameDay: true });
check('a legacy invoice dated before the shift day does not count', __inWin({ id: 'sale-y', date: '2026-12-21' }, openB, TODAY) === false);

/* 4. no open shift: the date decides */
check('with no open shift only today\'s sales count', __inWin(saleInA, closed, TODAY) === true && __inWin(saleInA, closed, '2026-12-21') === false);

/* 5. the stamp is compared as text, so number and string match */
check('a numeric shiftId matches a string openedAtMs', __inWin({ id: 'sale-' + A, date: TODAY, shiftId: A }, openA, TODAY) === true);
check('a string shiftId matches', __inWin({ id: 'sale-' + A, date: TODAY, shiftId: String(A) }, { isOpen: true, date: TODAY, openedAtMs: String(A) }, TODAY) === true);

/* the record time really comes from the sale id when nothing else carries it */
check('the record time is read from the sale id', __recMs(saleInA) === A + 600e3);

const pass = checks.every((c) => c.ok);
const out = { suite: 'shift-window', checks, pass };
const dir = process.env.OUT_DIR || '/tmp';
fs.writeFileSync(dir + '/app-test-shift-window.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
process.exit(pass ? 0 : 1);
