import { todayLocal } from './lib/today.mjs';
/* شاشة الاستعادة كاملة: ملف أقدم وعنده صفوف مش في الملف → التحذير بيظهر بأرقام كل قسم،
 * وبيقول إن فيه نسخة أمان، والاستعادة مش بتتنفذ لو المستخدم لغى.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8807), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:900,height:900}});
const p=await br.newPage();
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
await p.evaluateOnNewDocument((TODAY)=>{ localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-rw')); localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false})); localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'})); localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s1',invoiceNum:'V-1',date:TODAY,total:100,items:[]},{id:'s2',invoiceNum:'V-2',date:TODAY,total:200,items:[]},{id:'s3',invoiceNum:'V-3',date:TODAY,total:300,items:[]}]));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أحمد'},{id:'c2',name:'منى'}]));
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'i1',name:'علف',quantity:5}]));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:false,date:TODAY,history:[]}));
  /* canBase() بيطلب إن فيه شخص متعرّف عليه قبل أي صلاحية */
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'restore-warn');
await sleep(2600);

/* كلمة مرور إدارة + ملف أقدم ناقص صف فاتورة وصف عميل */
await p.evaluate(async ()=>{
  try{ window.__vetoraMode.unlock() }catch(e){}   /* الاستعادة للمالك: وضع المالك لازم يكون مفتوح */
  const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec);
  const keys={movements:'vetora_movements_v1',clients:'vetora_clients_v5',inventory:'vetora_inventory_v5',sales:'vetora_sales_v5',expenses:'vetora_expenses_v5',grooming:'vetora_grooming_v5',payables:'vetora_payables_v5',staffList:'vetora_staff_v5',auditLogs:'vetora_audit_log_v5',wasteLogs:'vetora_waste_log_v5',instapayPurchases:'vetora_instapay_purchases_v5',petSpecies:'vetora_pet_species_v1'};
  const payload={};
  for(const k in keys){ let v=null; try{ v=JSON.parse(localStorage.getItem(keys[k])||'null') }catch(e){ v=null } payload[k]=Array.isArray(v)?v:[] }
  payload.sales=payload.sales.filter(s=>s.id!=='s3');
  payload.clients=payload.clients.filter(c=>c.id!=='c2');
  payload.shift=JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}');
  payload.__backupMeta={at:new Date(Date.now()-3*24*3600*1000).toISOString(),app:'vetora'};
  window.__didRestore=false;
  const file=new File([JSON.stringify(payload)],'Vetora-Backup-test.json',{type:'application/json'});
  window.__vetoraRestore(file,function(){ window.__didRestore=true; return Promise.resolve(true) });
});
const clickText=async (t)=>{
  return p.evaluate((t)=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.textContent||'').trim()===t)[0]; if(!b) return false; b.click(); return true },t);
};
await sleep(900);
check('ملخص الملف ظهر', await clickText('متابعة'), 'زر «متابعة»');
await sleep(700);
const pinTyped = await p.evaluate(()=>{ const i=[...document.querySelectorAll('input[type=password]')].pop(); if(!i) return false; i.value='123456'; i.dispatchEvent(new Event('input',{bubbles:true})); return true });
check('خانة كلمة المرور موجودة', pinTyped, '');
check('تأكيد الكلمة', await clickText('تأكيد'), '');
await sleep(1200);
const warn = await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('div')].filter(d=>d.style&&d.style.position==='fixed'&&d.style.zIndex==='100002');
  const last=cards[cards.length-1];
  return last?{text:last.innerText, hasDanger:[...last.querySelectorAll('button')].some(b=>/وأنا فاهم/.test(b.textContent||''))}:null;
});
check('تحذير الاستعادة ظهر', !!warn, warn?warn.text.slice(0,80):'مفيش');
check('التحذير فيه فارق الفواتير بالأرقام', /الفواتير[\s\S]*عندك 3[\s\S]*الملف فيه 2[\s\S]*1 مش في الملف/.test(warn?warn.text:''), warn?warn.text.slice(0,400):'');
check('التحذير فيه فارق العملاء بالأرقام', /العملاء[\s\S]*عندك 2[\s\S]*الملف فيه 1[\s\S]*1 مش في الملف/.test(warn?warn.text:''), '');
check('التحذير بيقول إن فيه نسخة أمان', /نسخة أمان من الوضع الحالي[\s\S]*النسخ التلقائية/.test(warn?warn.text:''), '');
check('عمر الملف مكتوب', /قبل 3 أيام/.test(warn?warn.text:''), '');
check('زرار التأكيد الخطر نصه صريح', !!(warn&&warn.hasDanger), '');
await p.screenshot({path:SHOTS+'/restore-warn.png'});
await clickText('إلغاء');
await sleep(500);
const did = await p.evaluate(()=>window.__didRestore);
check('الإلغاء ما نفّذش الاستعادة', did===false, 'didRestore='+did);
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
