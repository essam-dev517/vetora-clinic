/* إصلاحات مراجعة v155 — فحص واحد لكل بند، مسمّى على اسمه.
 * السلوكي بيشتغل على التطبيق نفسه (دمج جهازين، بوابة الدخول، نافذة الوردية)،
 * والنصّي بيقفل الموضع اللي اتعدّل في الكود عشان ما يرجعش تاني. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8817);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const read=(rel)=>{ try { return fs.readFileSync(path.join(REPO,rel),'utf8') } catch(e){ return '' } };
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:900}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const idx=read('index.html');

/* ===== ١) زرار «أضف صورة / أشعة» ===== */
const viSrc=read('src/visit-images/index.js'), viBuilt=read('ui/visit-images.js');
check('١ إصلاح زرار أضف صورة: متغير الزرار اسمه addBtn مش add',
  /var addBtn = document\.createElement\('button'\)/.test(viSrc) && !/var add = document\.createElement\('button'\)/.test(viSrc),
  'src ok=' + /var addBtn/.test(viSrc));
check('١ إصلاح زرار أضف صورة: الملف المبني فيه نفس التعديل',
  /addBtn/.test(viBuilt) && !/var add=document\.createElement\("button"\)/.test(viBuilt),
  'built bytes=' + viBuilt.length);

/* ===== ٢) لينك صفحة العميل ===== */
const ts=read('supabase/functions/client-page/index.ts');
check('٢ لينك العميل: apikey بقت مفتاح المشروع مش توكن المستخدم',
  /apikey: projectKey/.test(ts) && !/apikey: jwt/.test(ts), 'ts=' + ts.length);
check('٢ لينك العميل: استعلام الصف على workspace_id',
  /vetora_state\?workspace_id=eq\./.test(ts), /workspace_id=eq\./.test(ts));
check('٢ لينك العميل: توكن من غير صلاحية مرفوض 400 bad_link',
  /if \(!\(Number\(p\.e \|\| 0\) > 0\)\) return json\(\{ error: "bad_link" \}, 400\)/.test(ts), 'ok');
check('٢ لينك العميل: خريطة النسخ من clinicProfile.clientLinks والافتراضي "1"',
  /payload\.clinicProfile && payload\.clinicProfile\.clientLinks/.test(ts) && /linksMap\[String\(p\.k\)\] \|\| "1"/.test(ts), 'ok');
const clSrc=read('src/client-link/index.js');
check('٢ لينك العميل: saveLinks بترفع الخريطة للسحابة وبتعلّم dirty',
  /__vetoraSetProfile\(\{ clientLinks/.test(clSrc) && /__vetoraOffline\.setDirty/.test(clSrc), 'ok');

/* ===== صفحة التطبيق للاختبارات السلوكية ===== */
const open=(seedFn)=>br.newPage().then(async (p)=>{ await p.evaluateOnNewDocument(seedFn); await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); return p });
const seedBase=(TODAY)=>{ localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-review'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
};
const p1=await open((TODAY)=>seedBase(TODAY));
await fixtureCheck(p1, R, 'review-fixes', { pure: true, why: 'فحص مواضع الإصلاح + دمج حمولتين ثابتتين + بوابة الدخول — مفيش بيانات عيادة متزرعة' });
await sleep(3000);

/* ٣) دمج العملاء من جهازين — دمج حقيقي على حمولتين */
const merged=await p1.evaluate(()=>{
  const off=window.__vetoraOffline; if(!off||!off.merge) return {err:'no merge'};
  const base={clients:[{id:'c1',name:'أم يوسف',visits:[],pets:[]}],sales:[],inventory:[],movements:[],expenses:[],payables:[]};
  const remote={clients:[{id:'c1',name:'أم يوسف',visits:[{id:'v-remote',date:'2026-12-30',visitType:'كشف'}],pets:[{id:'pet-r',name:'بسبوسة'}]}],sales:[],inventory:[],movements:[],expenses:[],payables:[]};
  const local={clients:[{id:'c1',name:'أم يوسف',visits:[{id:'v-local',date:'2026-12-29',visitType:'تحصيل'}],pets:[{id:'pet-l',name:'مشمش'}]}],sales:[],inventory:[],movements:[],expenses:[],payables:[]};
  const b=off.baseOf(base);
  const out=off.merge(remote,local,b);
  const c=((out&&out.payload&&out.payload.clients)||[]).filter(x=>x&&x.id==='c1')[0];
  return c?{visits:(c.visits||[]).map(v=>v.id).sort(),pets:(c.pets||[]).map(v=>v.id).sort()}:{err:'no client'};
});
check('٣ دمج العملاء: زيارة الجهازين موجودة بعد الدمج',
  JSON.stringify(merged.visits)==='["v-local","v-remote"]', JSON.stringify(merged));
check('٣ دمج العملاء: حيوانات الجهازين موجودة بعد الدمج',
  JSON.stringify(merged.pets)==='["pet-l","pet-r"]', JSON.stringify(merged));
const offSrc=read('offline.js');
check('٣ دمج العملاء: watchRemote بيمشي في نفس طابور الحفظ (serial)',
  /return serial\(function \(\) \{ return watchRemoteInner\(\); \}\);/.test(offSrc), 'ok');
check('٣ دمج العملاء: qtyGiven بيتحدّث بعد طي الصف المشترك',
  /meta\.qtyGiven = Object\.assign\(\{\}, meta\.qtyGiven \|\| \{\}, __gq\)/.test(offSrc), 'ok');

/* ٧) نافذة الوردية: shiftId */
const winRes=await p1.evaluate(()=>{
  const W=window.__vetoraShiftWin; if(!W||!W.inWin) return {err:'no inWin'};
  const shift={isOpen:true,date:'2026-12-30',openedAtMs:1700000000000};
  const other={id:'s-1',date:'2026-12-30',shiftId:1700000000001};
  const same={id:'s-2',date:'2026-12-30',shiftId:1700000000000};
  return {other:W.inWin(other,shift,'2026-12-30'),same:W.inWin(same,shift,'2026-12-30')};
});
check('٧ نافذة الوردية: حركة على وردية تانية مش من ضمنها', winRes.other===false, JSON.stringify(winRes));
check('٧ نافذة الوردية: حركة على نفس الوردية من ضمنها', winRes.same===true, JSON.stringify(winRes));

/* ٨/٩/١٠/٤/٥ — مواضع الكود اللي اتعدّلت (سطر واحد لكل إصلاح) */
check('٤ تصفير الدفع المقسّم بعد إصدار الفاتورة',
  /e\(\[\]\),\n        n\(""\),\n        __setP2\(""\),\n        __setA2\(""\),/.test(idx), 'index.html');
check('٥ الهالك في قفل الشهر بيقرا totalLoss',
  /f\.waste\+=n\(z\.totalLoss\|\|z\.cost\|\|z\.amount\|\|z\.value\);/.test(read('src/period-lock/index.js')), 'period-lock');
check('٨ دفعة مورد بمبلغ فاضي أو صفر مرفوضة',
  /if \(!\(Number\(u\) > 0\)\) \{ s\("اكتب مبلغ أكبر من صفر", "error"\); return \}/.test(idx), 'index.html');
check('٩ مرتجع كاش والوردية مقفولة مرفوض',
  /__paySum\(\[C\], "كاش"\) > 0 && !\(s && s\.isOpen\)/.test(idx), 'index.html');
check('١٠ سعر الصنف بالكيلو بيرجع لـ pricePerKg',
  /price: Number\(S\.sellPrice\) \|\| \(S\.unitName === "كيلو" \? Number\(S\.pricePerKg\) \|\| 0 : 0\)/.test(idx), 'index.html');
check('٦ نافذة الدخول في index.html بتقبل كلمة مرور الإدارة (حد ١٦ رقم)',
  /maxLength: 16,/.test(idx), 'index.html');
await p1.close();

/* ===== ٦) بوابة الدخول: كلمة مرور الإدارة ٦ أرقام + كود الموظف ٤ أرقام زي الأول ===== */
const gate=async(kind)=>{
  const p=await br.newPage();
  await p.evaluateOnNewDocument((kind)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-review'));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
    localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
    /* الجهاز متظبط خلاص: من غير الاسم ده التطبيق بيفتح شاشة أول تشغيل وبوابة الكود ما بتظهرش */
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
    const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  }, kind);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
  await sleep(2500);
  /* نسجّل الخروج مرة واحدة قبل الاختبار — مش جوه seed، لأن seed بيعيد نفسه بعد الـ reload
     وكان بيمسح الجلسة اللي لسه متسجّلة */
  await p.evaluate(()=>{ try { localStorage.removeItem('vetora_staff_signed_v1') } catch(e){} });
  await p.reload({waitUntil:'domcontentloaded'});
  await sleep(3000);
  const has=await p.evaluate(()=>!!document.getElementById('vm-code'));
  if(!has) { await p.close(); return {gate:false} }
  await p.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) }catch(e){} });
  /* دخل زي المستخدم بالظبط: تركيز على الخانة، كتابة، ودوسة على الزرار */
  await p.click('#vm-code');
  await p.keyboard.type(kind==='password'?'123456':(kind==='wrong'?'999999':'1234'), {delay: 40});
  const typed=await p.evaluate(()=>String((document.getElementById('vm-code')||{}).value||''));
  await p.click('#vm-go');
  await sleep(3500);
  const errTxt=await p.evaluate(()=>String((document.getElementById('vm-err')||{}).textContent||''));
  const gateAfter=await p.evaluate(()=>!!document.getElementById('vm-code'));
  const verified=await p.evaluate(async()=>{ try { const rec=JSON.parse(localStorage.getItem('vetora_admin_pin_v6')||'null'); return await window.VetoraPin.verify(rec,'123456') } catch(e){ return false } });
  const st=await p.evaluate(()=>{ try { return JSON.parse(localStorage.getItem('vetora_staff_signed_v1')||'null') } catch(e){ return null } });
  await p.close();
  return {gate:true, typed, err:errTxt, verified, signed:st, gateAfter};
};
const gp=await gate('password');
/* الخانة بقت بتاخد كلمة مرور الإدارة: ٦ أرقام بتوصل كاملة، ومفيش رفض «الكود ٤ أرقام» */
check('٦ بوابة الدخول: الخانة بتاخد كلمة مرور الإدارة ٦ أرقام كاملة',
  gp.gate && gp.typed==='123456', JSON.stringify(gp));
check('٦ بوابة الدخول: مفيش رفض «الكود ٤ أرقام» لكلمة مرور الإدارة',
  gp.gate && !/٤ أرقام/.test(gp.err||''), JSON.stringify({err:gp.err}));
check('٦ بوابة الدخول: كلمة مرور الإدارة بتتحقق فعلًا (VetoraPin.verify)',
  gp.verified===true, JSON.stringify({verified:gp.verified}));
check('٦ بوابة الدخول: جلسة المالك بتفضل بعد الـ reload (البوابة ما بترجعش)',
  !!(gp.signed && String(gp.signed.id)==='owner') && gp.gateAfter===false, JSON.stringify(gp));
const gw=await gate('wrong');
check('٦ بوابة الدخول: كلمة مرور غلط بتترفض ومفيش جلسة بتتكتب',
  !(gw.signed && gw.signed.id) && gw.gateAfter===true, JSON.stringify(gw));
const gs=await gate('code');
check('٦ بوابة الدخول: كود الموظف ٤ أرقام لسه بيدخّل زي الأول',
  !!(gs.signed && String(gs.signed.id)==='st1'), JSON.stringify(gs));

await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
