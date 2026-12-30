/* تذكير واتساب: المتصفح بيمنع الفتح البرمجي (Brave shields) — لازم اللينك يظهر على الشاشة
 * مع النص جاهز للنسخ، مش no-op صامت. الفحص بيوقف window.open عمدًا وبيقيس اللي بيظهر. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8841), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const p=await br.newPage(); await p.setViewport({width:1280,height:1000});
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-wa'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'كوكي',phone:'01012345678',balanceDue:0,pets:[{id:'pet1',name:'بسبوسة',type:'قطة',visits:[]}]}]));
  localStorage.setItem('vetora_inventory_v5','[]');localStorage.setItem('vetora_sales_v5','[]');localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');localStorage.setItem('vetora_payables_v5','[]');localStorage.setItem('vetora_home_visits_v1','[]');
  /* المتصفح اللي بيمنع الفتح البرمجي: window.open بترجّع null */
  window.__waOpenCalls=[];
  window.open=function(u){ window.__waOpenCalls.push(String(u)); return null };   /* Brave: بيرجّع null والتاب بيفتح */
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
},TODAY);
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await sleep(4500);
await fixtureCheck(p, R, 'review-fixes-wa', { pure: true, why: 'بيفحص مسار الإرسال نفسه على مدخلات ثابتة؛ مفيش بيانات عيادة متزرعة' });
const send1=await p.evaluate(()=>{
  const T=window.__vetoraWaTemplates;
  if(!T||!T.send) return {err:'no module'};
  const c={id:'c1',name:'كوكي',phone:'01012345678',pets:[{name:'بسبوسة'}]};
  let out=null,e=null;
  try{ out=T.send('vaccine',c,{}) }catch(x){ e=String(x) }
  const bar=document.getElementById('vt-wa-fallback');
  const a=document.getElementById('vt-wa-fallback-link');
  const overlay=[...document.querySelectorAll('div')].filter(d=>{const st=getComputedStyle(d); return st.position==='fixed'&&st.inset==='0px'&&Number(st.zIndex)>100000&&d.id&&/^vt-wa/.test(d.id)});
  return {out,e,bar:!!bar, href:a?a.getAttribute('href'):null,
          text:bar?bar.innerText.replace(/\s+/g,' ').slice(0,120):null,
          copy:!!document.getElementById('vt-wa-fallback-copy'), overlays:overlay.map(o=>o.id),
          openCalls:(window.__waOpenCalls||[]).length,
          body:document.body.innerText.replace(/\s+/g,' ').slice(0,0)};
});
check('تذكير واتساب: البناء بيحاول يفتح wa.me بالرقم الصح',
  (send1.openCalls||0)>=1 && /^https:\/\/wa\.me\/201012345678\?text=/.test(String(send1.href||'')), JSON.stringify({openCalls:send1.openCalls, href:send1.href}));
check('تذكير واتساب: الشريط الاحتياطي بيظهر دايمًا (حتى لو الفتح نجح)',
  send1.bar===true, JSON.stringify({bar:send1.bar, out:send1.out&&send1.out.ok}));
check('تذكير واتساب: الشريط فيه لينك wa.me حقيقي ونص «لو واتساب مش مفتوح، دوس هنا»',
  !!send1.href && /^https:\/\/wa\.me\/201012345678\?text=/.test(send1.href) && /لو واتساب مش مفتوح، دوس هنا/.test(String(send1.text||'')),
  JSON.stringify({href:String(send1.href).slice(0,60), text:send1.text}));
check('تذكير واتساب: زرار «انسخ الرسالة» موجود على الشريط', send1.copy===true, JSON.stringify({copy:send1.copy}));
check('تذكير واتساب: مفيش مودال بيغطي الشاشة ولا اتهام للمتصفح',
  (send1.overlays||[]).length===0 && !/منع|اتمنع|رفض/.test(String(send1.text||'')), JSON.stringify({overlays:send1.overlays, text:send1.text}));

/* الحالة اللي المتصفح بيرمي فيها استثناء: هنا بس مسموح نقول إنه رفض */
const send2=await p.evaluate(()=>{
  window.open=function(){ throw new Error('blocked-by-browser') };
  const T=window.__vetoraWaTemplates;
  const c={id:'c1',name:'كوكي',phone:'01012345678',pets:[{name:'بسبوسة'}]};
  let out=null; try{ out=T.send('followup',c,{}) }catch(e){}
  const note=document.getElementById('vt-wa-note');
  return {bar:!!document.getElementById('vt-wa-fallback'), note:note?note.textContent:null, threw:out?out.threw:null};
});
check('تذكير واتساب: لو الفتح رمى استثناء بيقول للمستخدم واللينك بيفضل ظاهر',
  send2.bar===true && /رفض فتح واتساب/.test(String(send2.note||'')), JSON.stringify(send2));
await p.screenshot({path:SHOTS+'/wa-fallback.png'});
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
