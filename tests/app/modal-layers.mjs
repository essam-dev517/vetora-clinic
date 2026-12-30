/* سلّم الطبقات: أي شاشة/مودال لازم يطلع فوق الأزرار والشرايط العايمة، والتوست فوق الكل.
 * الفحص بيقيس اللي فوق فعلًا بـelementFromPoint مش بس وجود العنصر. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8891), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:900}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const p=await br.newPage(); await p.setViewport({width:1280,height:900});
p.on('pageerror',e=>{R.errors=(R.errors||[]).concat(String((e&&e.message)||e))});
const ready=async()=>{try{await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)},{timeout:60000})}catch(e){} await sleep(1500)};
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
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-layers'));
  localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-layers'));
  localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-layers',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:new Date().toLocaleDateString('en-CA'),openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'عميل الاختبار',phone:'01000000000',balanceDue:0,visits:[]}]));
  ['vetora_inventory_v5','vetora_sales_v5','vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5','vetora_home_visits_v1'].forEach(k=>localStorage.setItem(k,'[]'));
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
});
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await ready();
await fixtureCheck(p, R, 'modal-layers');
await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await ready();
await p.evaluate(()=>{const b=document.getElementById('vm-owner');if(b)b.click()}); await sleep(600);
const ownerOK=await unlockOwner();
check('وضع المالك مفتوح', ownerOK===true, String(ownerOK));
/* نقف على شاشة العملاء زي ما هو كان واقف */
const onClients=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('العيادة والعملاء')===0&&x.getBoundingClientRect().width>0)[0];
  if(!el)return false; el.click(); return true});
await sleep(2500);
check('واقفين على شاشة العيادة والعملاء', onClients===true, String(onClients));

/* ١) شاشة العيادات والاشتراكات: زرار الرجوع لازم يكون هو اللي فوق، مش زرار فتح الشاشة */
const opened=await p.evaluate(()=>{const b=document.getElementById('vt-subs-btn'); if(!b)return false; b.click(); return true});
await sleep(1800);
const subs=await p.evaluate(()=>{
  const ov=document.getElementById('vt-subs'); if(!ov) return {none:true};
  const x=document.getElementById('vt-subs-x'); if(!x) return {noBtn:true, ovZ:getComputedStyle(ov).zIndex};
  const r=x.getBoundingClientRect();
  const top=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
  let maxFloat=0;
  [...document.querySelectorAll('body *')].forEach(e=>{
    if(e===ov||ov.contains(e)) return;
    const cs=getComputedStyle(e), rr=e.getBoundingClientRect();
    const z=Number(cs.zIndex);
    if(z>1000&&z<100010&&(cs.position==='fixed'||cs.position==='absolute')&&rr.width>0&&rr.height>0) maxFloat=Math.max(maxFloat,z);
  });
  return {ovZ:Number(getComputedStyle(ov).zIndex), maxFloat, btn:true, btnVisible:r.width>0&&r.height>0,
    topId:top?(top.id||top.tagName):null, topZ:top?Number(getComputedStyle(top).zIndex):null,
    topIsBtn:!!(top&&(top===x||x.contains(top)))};
});
check('شاشة الاشتراكات فوق الأزرار العايمة (z >= 200000)', subs.ovZ>=200000, JSON.stringify(subs));
check('زرار «رجوع» هو اللي فوق في مكانه — مش زرار الشاشة العايم', subs.btn===true && subs.topIsBtn===true, JSON.stringify(subs));
const back=await p.evaluate(()=>{const x=document.getElementById('vt-subs-x'); if(!x)return false; x.click(); return true});
await sleep(1200);
const afterBack=await p.evaluate(()=>({ov:!!document.getElementById('vt-subs'), home:/لوحة التحكم|رصيد بداية اليوم|العيادة والعملاء/.test(document.body.innerText)}));
check('الرجوع بيسكّر الشاشة ويرجّع للشاشة اللي قبلها', back===true && afterBack.ov===false && afterBack.home===true, JSON.stringify(afterBack));
await p.screenshot({path:SHOTS+'/layers-subs.png'});

/* ٢) مودال كلمة مرور الإدارة فوق شاشة العملاء */
await p.evaluate(()=>{try{window.__vetoraMode.lock('exit')}catch(e){}}); await sleep(800);
const pinOpen=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0]; if(!b)return false; b.click(); return true});
await sleep(1500);
const pin=await p.evaluate(()=>{
  const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];
  if(!inp) return {none:true};
  const box=inp.closest('div[style*="position:fixed"]')||inp.parentElement.parentElement;
  const r=box.getBoundingClientRect();
  const top=document.elementFromPoint(r.left+r.width/2, Math.min(r.top+30, window.innerHeight-10));
  return {boxZ:Number(getComputedStyle(box).zIndex), topId:top?(top.id||top.tagName):null, topZ:top?Number(getComputedStyle(top).zIndex):null,
    topInside:!!(top&&(box===top||box.contains(top)))};
});
check('مودال كلمة مرور الإدارة فوق كل الأزرار العايمة', pinOpen===true && pin.boxZ>=200000 && pin.topInside===true, JSON.stringify(pin));
await p.screenshot({path:SHOTS+'/layers-pin.png'});

/* ٣) السلّم نفسه: طبقة المودال فوق أعلى طبقة عايمة موجودة على الشاشة */
check('طبقة المودال فوق أعلى طبقة عايمة على الشاشة', subs.maxFloat>0 && subs.ovZ>subs.maxFloat, JSON.stringify({modal:subs.ovZ, topFloat:subs.maxFloat}));
check('no page errors', !(R.errors&&R.errors.length), R.errors||[]);
await br.close(); srv.close();
delete R.errors;
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
