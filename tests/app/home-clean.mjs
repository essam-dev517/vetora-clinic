/* الرئيسية نضيفة: أرقام مهمة بس، وسجل تقفيل الورديات بقى شاشة في القائمة الجانبية. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8851), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
/* استنى لحد ما التطبيق يرسم فعلًا — التحميل تحت حمل الـfull run بياخد أطول من أي رقم ثابت */
const ready=async()=>{try{await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)}, {timeout:60000})}catch(e){} await sleep(1500)};
const unlockOwner=async()=>{
  for(let i=0;i<3;i++){
    const isOwner=await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}});
    if(isOwner) return true;
    await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1500);
    await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(400);
    await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(3000);
  }
  return await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}});
};

const TODAY=todayLocal();
const p=await br.newPage(); await p.setViewport({width:1280,height:1000});
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-home'));
  /* الجهاز نفسه: ثابت ومعرّف كجهاز العيادة، وإلا شريط «مفيش جهاز عيادة متحدد» بيغطي الرئيسية */
  localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-home'));
  localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-home',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,debtCollectionsCash:0,refundsCash:0,
    history:[{id:'shf-1',date:TODAY,openedAt:'09:00',closedAt:'14:00',staffName:'محمد',openingCash:300,expectedCash:800,actualCash:790,diff:-10}]}));
  localStorage.setItem('vetora_inventory_v5','[]');localStorage.setItem('vetora_clients_v5','[]');localStorage.setItem('vetora_sales_v5','[]');
  localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');localStorage.setItem('vetora_payables_v5','[]');localStorage.setItem('vetora_home_visits_v1','[]');
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
},TODAY);
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await ready();
await fixtureCheck(p, R, 'home-clean');
await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await ready();
await p.evaluate(()=>{const b=document.getElementById('vm-owner');if(b)b.click()}); await sleep(600);
await unlockOwner();

/* الجهاز متسجّل من البذرة: نتأكد إن الشريط مش موجود، من غير أي ضغط على زرار
   (الزرار بيفتح window.confirm وده بيعلّق الصفحة في الهيدلس) */
const bar=await p.evaluate(()=>{const b=document.getElementById('vt-clinic-bar');return b?b.innerText.replace(/\s+/g,' ').slice(0,120):null});
check('مفيش شريط «مفيش جهاز عيادة متحدد» فوق الرئيسية', bar===null, String(bar));
const ownerMode=await p.evaluate(()=>!!(window.__vetoraMode&&window.__vetoraMode.isOwner&&window.__vetoraMode.isOwner()));
check('الفحص شغال في وضع المالك (وإلا الكروت مش هتظهر)', ownerMode===true, String(ownerMode));
const home=await p.evaluate(()=>{
  const t=document.body.innerText.replace(/\s+/g,' ');
  /* العنوان بتاع الكارت القديم بالتحديد — «سجل تقفيل الورديات» لوحدها موجودة في القائمة الجانبية */
  return {card:/سجل تقفيل الورديات السابقة/.test(t), tiles:/رصيد بداية اليوم/.test(t)&&/كاش دخل الدرج/.test(t), txt:t.slice(0,200)};
});
check('الرئيسية: كارت «سجل تقفيل الورديات السابقة» مش موجود فيها', home.card===false, JSON.stringify(home).slice(0,200));
check('الرئيسية: الأرقام المهمة لسه بتظهر (الرصيد والدرج)', home.tiles===true, JSON.stringify(home).slice(0,200));
await p.screenshot({path:SHOTS+'/home-clean.png'});

const nav=await p.evaluate(()=>{
  const b=[...document.querySelectorAll('button,a')].filter(x=>/سجل تقفيل الورديات/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0];
  if(!b) return false; b.click(); return true;
});
await sleep(2000);
const screen=await p.evaluate(()=>{
  const t=document.body.innerText.replace(/\s+/g,' ');
  return {hasLog:/سجل تقفيل الورديات السابقة/.test(t), entry:/14:00/.test(t)&&/محمد/.test(t), homeTiles:/رصيد بداية اليوم/.test(t)&&/كاش دخل الدرج/.test(t), txt:t.slice(0,220)};
});
check('القائمة الجانبية: فيه مدخل «سجل تقفيل الورديات» وبيعرض الشاشة', nav===true && screen.hasLog===true, JSON.stringify({nav, screen}).slice(0,260));
check('شاشة السجل: بتعرض التقفيل المسجّل بأرقامه', screen.entry===true, JSON.stringify(screen).slice(0,220));
await p.screenshot({path:SHOTS+'/shiftlog-screen.png'});
/* قفل المالك: الافتراضي بقى 20 دقيقة، والإعداد اليدوي بيتحترم، والقفل نفسه لسه شغال */
const idle=await p.evaluate(()=>({def:window.__vetoraMode.idleMs(),owner:window.__vetoraMode.isOwner()}));
check('قفل المالك: الافتراضي 20 دقيقة (1200000 مللي)', idle.def===1200000 && idle.owner===true, JSON.stringify(idle));
const idle2=await p.evaluate(async()=>{
  localStorage.setItem('vetora_owner_idle_ms','1200');
  window.__qaMarker='stay';
  window.__vetoraMode.unlock();
  const trace=[];
  for(let i=0;i<9;i++){await new Promise(r=>setTimeout(r,300));trace.push([i*300+300,window.__vetoraMode.isOwner(),Number(window.__vetoraIdleLockAt||0)])}
  return {ms:window.__vetoraMode.idleMs(),owner:window.__vetoraMode.isOwner(),lockAt:Number(window.__vetoraIdleLockAt||0),marker:window.__qaMarker||'',trace};
});
/* القفل بيحصل عن طريق السكون فعلًا (__vetoraIdleLockAt بيتسجّل لحظة القفل) — وبعده التطبيق
   بيصفّره، فبنقرا القيمة من التتبع مش من آخر لحظة. وmarker بيثبت إن الصفحة ما عملتش reload. */
const idleLocked=idle2.trace.some(t=>t[2]>0);
check('قفل المالك: لسه بيقفل لوحده بعد السكون، وvetora_owner_idle_ms بيتحترم',
  idle2.ms===1200 && idle2.owner===false && idleLocked && idle2.marker==='stay',
  JSON.stringify({ms:idle2.ms,owner:idle2.owner,idleLocked,marker:idle2.marker,trace:idle2.trace}));
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
