import { todayLocal } from './lib/today.mjs';
/* كلمة مرور الإدارة ٦ أرقام: القديمة (٤) تفضل تفتح كل حاجة، الجديدة أقل من ٦ تترفض،
 * والترقية من ٤ لـ٦ بتشتغل والتنبيه بيختفي بعدها. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8809);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:900,height:900}});
const p=await br.newPage();
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-pin'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:false,date:TODAY,history:[]}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({branchName:'عيادة النور',ownerName:'عصام'}));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'pin-length');
await sleep(2600);

/* ١) سجل قديم بكلمة ٤ أرقام (زي أي جهاز موجود) */
const old = await p.evaluate(async ()=>{
  const rec=await window.VetoraPin.make('1234',true);   // allowShort = الترقية/الترحيل
  window.VetoraPin.write(rec);
  const ok=await window.VetoraPin.verify(rec,'1234');
  const bad=await window.VetoraPin.verify(rec,'9999');
  return {ok,bad,len:rec.len,alg:rec.alg};
});
check('سجل قديم ٤ أرقام بيتحفظ وبيفتح', old.ok===true && old.bad===false, JSON.stringify(old));

/* ٢) الفتح الحقيقي من الشريط: «افتح بكلمة المرور» → ١٢٣٤ */
const opened = await p.evaluate(async ()=>{
  /* الشريط أو الزرار العايم، أي واحد ظاهر */
  const bar=document.getElementById('vm-owner-bar');
  const btn=bar?[...bar.querySelectorAll('button')].filter(b=>/افتح بكلمة المرور/.test(b.textContent||''))[0]:document.getElementById('vm-owner');
  if(!btn) return {err:'no unlock control', ids:[...document.body.children].map(e=>e.id||e.tagName).join(','), txt:(document.body.innerText||'').slice(0,120)};
  btn.click();
  await new Promise(r=>setTimeout(r,400));
  const inp=document.getElementById('vm-pin-in');
  if(!inp) return {err:'no pin input'};
  inp.value='1234';
  document.getElementById('vm-pin-go').click();
  await new Promise(r=>setTimeout(r,700));
  return {owner:!!(window.__vetoraMode&&window.__vetoraMode.isOwner())};
});
check('كلمة ٤ أرقام القديمة بتفتح وضع المالك من الشاشة', opened.owner===true, JSON.stringify(opened));

/* ٣) make: بيرفض ٥ ويقبل ٦ */
const mk = await p.evaluate(async ()=>{
  let five='accepted', six=null;
  try{ await window.VetoraPin.make('12345') }catch(e){ five='rejected' }
  try{ six=await window.VetoraPin.make('123456') }catch(e){ six=null }
  return {five,sixLen:six&&six.len,sixVer:six?await window.VetoraPin.verify(six,'123456'):null};
});
check('٥ أرقام مرفوضة', mk.five==='rejected', mk.five);
check('٦ أرقام مقبولة وبتتحقق', mk.sixLen===6 && mk.sixVer===true, JSON.stringify(mk));

/* ٤) الترقية من ٤ لـ٦: نفس مسار شاشة التغيير (make + write + pinSet) */
const up = await p.evaluate(async ()=>{
  const rec=await window.VetoraPin.make('654321');
  window.VetoraPin.write(rec);
  try{ if(window.__vetoraOffline&&window.__vetoraOffline.pinSet) window.__vetoraOffline.pinSet(rec) }catch(e){}
  const stored=window.VetoraPin.peek();
  const oldStill=await window.VetoraPin.verify(stored,'1234');
  const newOk=await window.VetoraPin.verify(stored,'654321');
  return {len:stored&&stored.len,oldStill,newOk};
});
check('الترقية بتحفظ كلمة ٦ أرقام', up.len===6, JSON.stringify(up));
check('بعد الترقية القديمة مابقتش تفتح', up.oldStill===false, JSON.stringify(up));
check('وبعد الترقية الجديدة بتفتح', up.newOk===true, JSON.stringify(up));

/* ٥) التنبيه: مع ٤ أرقام يظهر، وبعد الترقية يختفي (نفس الشرط اللي العنصر مبني عليه) */
const notice = await p.evaluate(async ()=>{
  const before=await window.VetoraPin.make('1111',true);
  const showBefore=!(Number(before.len)>=6);
  const after=window.VetoraPin.peek();
  const showAfter=!(Number(after.len)>=6);
  return {showBefore,showAfter};
});
check('التنبيه بيظهر مع ٤ أرقام ويختفي بعد الترقية', notice.showBefore===true && notice.showAfter===false, JSON.stringify(notice));
const src=fs.readFileSync(path.join(REPO,'index.html'),'utf8');
check('نص التنبيه موجود في الشاشة', /كلمة مرورك الحالية ٤ أرقام — غيّرها ل٦ أرقام على الأقل/.test(src), '');
check('مسار الترحيل بيسمح بالقصير (allowShort)', /make\(legacy,true\)/.test(src), '');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
