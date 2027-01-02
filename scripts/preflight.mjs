/* فحص قبل أي إصدار: لازم نسخة الكاش تكون مطابقة لنسخة البرنامج، ومتقدّمة على اللي على السيرفر،
   ومفيش symlink لـnode_modules متتبَّع في الشجرة. لو أي شرط اتكسر، exit 1.
   الاستخدام: node scripts/preflight.mjs [--live]   (--live بيقارن مع sw.js المنشور) */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const fail = [];
const ok = [];
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const sw = read('sw.js');
const m = sw.match(/const CACHE = 'vetora-shell-(v\d+)'/);
if (!m) fail.push('sw.js: مفيش CACHE بالشكل vetora-shell-vNNN');
const cacheVer = m ? m[1] : null;

const sg = read('src/staff-gate/index.js');
const a = sg.match(/var APP_VER="(v\d+)"/);
if (!a) fail.push('src/staff-gate/index.js: مفيش APP_VER');
const appVer = a ? a[1] : null;

if (cacheVer && appVer && cacheVer !== appVer) {
  fail.push(`نسخة الكاش (${cacheVer}) مش مطابقة لنسخة البرنامج (${appVer}) — لازم الاتنين يتغيّروا مع بعض`);
} else if (cacheVer && appVer) {
  ok.push(`الكاش والبرنامج على نفس النسخة: ${cacheVer}`);
}

/* نسخة الكاش لازم تكون ظاهرة في ui/staff-gate.js المبني كمان */
const built = read('ui/staff-gate.js');
if (appVer && !built.includes(`"${appVer}"`)) {
  fail.push(`ui/staff-gate.js المبني لسه مش على ${appVer} — شغّل node scripts/build.mjs`);
} else if (appVer) {
  ok.push(`الملف المبني متزامن: ${appVer}`);
}

/* مفيش symlink لـnode_modules متتبَّع */
try {
  const tracked = execFileSync('git', ['ls-files', '-s', 'node_modules'], { encoding: 'utf8' }).trim();
  if (tracked) fail.push('node_modules متتبَّع في الشجرة — لازم يتشال: git rm --cached node_modules');
  else ok.push('node_modules مش متتبَّع');
} catch (e) {
  fail.push('مش قادر أقرا git ls-files (الشجرة مش git؟)');
}

/* مقارنة مع المنشور */
if (process.argv.includes('--live') && cacheVer) {
  const url = process.env.LIVE_SW || 'https://essam-dev517.github.io/vetora-clinic/sw.js';
  try {
    const r = await fetch(url, { cache: 'no-store' });
    const live = (await r.text()).match(/const CACHE = 'vetora-shell-(v\d+)'/);
    if (!live) fail.push(`مش لاقي CACHE في ${url}`);
    else {
      const num = (v) => Number(String(v).replace('v', ''));
      if (num(cacheVer) <= num(live[1])) fail.push(`نسخة الكاش ${cacheVer} مش متقدّمة على المنشور ${live[1]}`);
      else ok.push(`الكاش ${cacheVer} متقدّم على المنشور ${live[1]}`);
    }
  } catch (e) {
    fail.push(`مش قادر أجيب ${url}: ${e.message}`);
  }
}

for (const l of ok) console.log('✓ ' + l);
for (const l of fail) console.log('✗ ' + l);
if (fail.length) { console.log(`\npreflight: ${fail.length} مشكلة — الإصدار ممنوع`); process.exit(1); }
console.log('\npreflight: تمام');
