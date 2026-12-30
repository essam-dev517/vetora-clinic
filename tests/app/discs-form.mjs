/* ديسك التحاليل من الشاشة نفسها: تعلّم صنف من فورم التعديل (نوع + عدد التحاليل) والحقلين بيتحفظوا. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8905), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1400,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const p=await br.newPage(); await p.setViewport({width:1400,height:1000});
p.on('pageerror',e=>{R.errors=(R.errors||[]).concat(String((e&&e.message)||e))});
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-discform'));
  localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-discform'));
  localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-discform',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
  /* صنف عادي من غير أي حقول ديسك */
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'d1',name:'ديسك تحاليل',category:'مكافآت وفيتامينات',packagingType:'unit',quantity:5,sellPrice:0,buyPrice:320,totalCost:1600,unitName:'ديسك'}]));
  localStorage.setItem('vetora_clients_v5','[]'); localStorage.setItem('vetora_sales_v5','[]');
  ['vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5','vetora_home_visits_v1'].forEach(k=>localStorage.setItem(k,'[]'));
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
},TODAY);
const ready=async()=>{try{await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)},{timeout:60000})}catch(e){} await sleep(1500)};
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await ready();
await fixtureCheck(p, R, 'discs-form');
await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await ready();
for(let i=0;i<3;i++){
  const isOwner=await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}});
  if(isOwner) break;
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1200);
  await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(300);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(2500);
}
const nav=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('المخزن والجرد')===0&&x.getBoundingClientRect().width>0)[0];
  if(!el)return false; el.click(); return true});
await sleep(2500);
check('وصلنا لشاشة المخزن', nav===true, String(nav));
/* نفتح قسم الصنف */
const cat=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const b=[...document.querySelectorAll('button')].filter(x=>t(x).indexOf('مكافآت وفيتامينات')>=0&&x.getBoundingClientRect().width>0)[0];
  if(!b)return false; b.click(); return true});
await sleep(2000);
check('قسم الصنف اتفتح', cat===true, String(cat));
/* فتح تعديل الصنف */
const editClicked=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const b=[...document.querySelectorAll('button')].filter(x=>t(x)==='تعديل'&&x.getBoundingClientRect().width>0)[0];
  if(!b)return false; b.click(); return true});
await sleep(1500);
/* كلمة مرور الإدارة للتعديل */
const pinTyped=await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];
  if(!inp) return false;
  const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(inp,'123456'); inp.dispatchEvent(new Event('input',{bubbles:true}));
  const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0];
  if(b) b.click(); return true});
await sleep(2500);
check('فورم التعديل اتفتح بعد كلمة المرور', editClicked===true && pinTyped===true, JSON.stringify({editClicked,pinTyped}));
/* الحقلين الجداد */
const fields=await p.evaluate(()=>{
  const sel=[...document.querySelectorAll('select')].filter(s=>[...s.options].some(o=>/مش ديسك/.test(o.textContent||'')))[0];
  const labels=[...document.querySelectorAll('label')];
  const lab=labels.filter(l=>/عدد التحاليل في الديسك/.test(l.innerText||''))[0];
  const num=lab&&lab.parentElement?lab.parentElement.querySelector('input[type=number]'):null;
  return {hasSelect:!!sel, hasNum:!!num};
});
check('فورم التعديل فيه حقل نوع الديسك وحقل عدد التحاليل', fields.hasSelect===true && fields.hasNum===true, JSON.stringify(fields));
const filled=await p.evaluate(()=>{
  const sel=[...document.querySelectorAll('select')].filter(s=>[...s.options].some(o=>/مش ديسك/.test(o.textContent||'')))[0];
  const lab=[...document.querySelectorAll('label')].filter(l=>/عدد التحاليل في الديسك/.test(l.innerText||''))[0];
  const num=lab&&lab.parentElement?lab.parentElement.querySelector('input[type=number]'):null;
  if(!sel||!num) return false;
  const setV=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  const setS=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set;
  setS.call(sel,'labs'); sel.dispatchEvent(new Event('change',{bubbles:true}));
  setV.call(num,'10'); num.dispatchEvent(new Event('input',{bubbles:true}));
  return true;
});
await sleep(600);
const saved=await p.evaluate(()=>{
  const b=[...document.querySelectorAll('button')].filter(x=>/اعتماد التعديل/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0];
  if(!b) return 'no-save-button';
  /* في الهيدلس ضغط الزرار مش بيعمل submit للفورم — بنبعت حدث submit على الفورم نفسه */
  const f=b.form || b.closest('form');
  if(f){ f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); return 'submit-event'; }
  b.click(); return 'clicked';
});
await sleep(2500);
const item=await p.evaluate(()=>{const inv=JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]'); const d=inv.filter(x=>x.id==='d1')[0]; return d?{testKind:d.testKind,testsPerDisc:d.testsPerDisc,buyPrice:d.buyPrice,totalCost:d.totalCost,quantity:d.quantity}:null});
check('الحقلين اتحفظوا على الصنف من الشاشة', !!item && item.testKind==='labs' && Number(item.testsPerDisc)===10, JSON.stringify({filled,saved,item}));
check('سعر الديسك لسه موجود بعد الحفظ', !!item && (Number(item.buyPrice)>0 || Number(item.totalCost)>0), JSON.stringify(item));
await p.screenshot({path:SHOTS+'/discs-form.png'});
check('no page errors', !(R.errors&&R.errors.length), R.errors||[]);
await br.close(); srv.close();
delete R.errors;
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
