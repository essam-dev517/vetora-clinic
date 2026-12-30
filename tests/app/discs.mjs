/* ديسكات التحاليل: تكلفة التحليل = سعر الديسك ÷ عدد التحاليل، وبتتخصم من الربح وقت الزيارة.
 * مفيش ديسك مسجّل = تكلفة «غير معروفة» وبتتقال، مش صفر. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8895), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1400,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const readNum=(s)=>{const t=String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.\-]/g,'');return t===''?null:Number(t)};
/* أول رقم في النص (كارت الزيارات المنزلية بيبقى فيه «(1)» و«بعد خصم تحاليل ٣٢» بعده) */
const firstNum=(s)=>{const t=String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));const m=t.match(/-?\d+(?:\.\d+)?/);return m?Number(m[0]):null};

const openApp=async(disc)=>{
  const p=await br.newPage(); await p.setViewport({width:1400,height:1000});
  p.on('pageerror',e=>{R.errors=(R.errors||[]).concat(String((e&&e.message)||e))});
  await p.evaluateOnNewDocument((TODAY,disc)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-discs'));
    localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-discs'));
    localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-discs',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
    localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
    /* صنف بضاعة معروف التكلفة: تكلفة ٦٠ × ٢ = ١٢٠، إيراد ١٠٠ × ٢ = ٢٠٠ → ربح ٨٠ */
    localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:8,sellPrice:100,buyPrice:60,unitName:'كيس'}].concat(disc&&disc.item?[{id:'d1',name:'ديسك تحاليل ١٠',category:'تحاليل',packagingType:'unit',quantity:5,sellPrice:0,buyPrice:320,totalCost:1600,purchaseQty:5,unitName:'ديسك',testKind:'labs',testsPerDisc:10}]:[]).concat([{id:'v1',name:'تطعيم سعار',category:'مكافآت وفيتامينات',packagingType:'unit',quantity:5,sellPrice:150,buyPrice:100,unitName:'جرعة'}])));
    localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:00',total:200,paid:200,remaining:0,status:'مكتمل',clientName:'عميل نقدي مباشر',paymentMethod:'كاش',payments:[{method:'كاش',amount:200}],items:[{name:'دراي فود',productId:'p1',qty:2,price:100,unitCost:60}]}]));
    /* زيارة فيها تحاليل مختارة */
    localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'عميل الاختبار',phone:'01000000000',balanceDue:0,visits:(disc&&disc.hvOnly)?[]:[{id:'v1',date:TODAY,time:'10:30',doctor:'د. سارة',by:'محمد',typePrice:500,serviceCost:500,paidAmount:500,remainingAmount:0,services:{xray:false,sono:false,labs:true},testPrices:{xray:0,sono:0,labs:0},vaccines:[]}]}]));
    localStorage.setItem('vetora_home_visits_v1',JSON.stringify((disc&&disc.hv)?[disc.hv]:[]));
    ['vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5'].forEach(k=>localStorage.setItem(k,'[]'));
    const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
  },TODAY,disc);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
  const ready=async()=>{try{await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)},{timeout:60000})}catch(e){} await sleep(1500)};
  await ready();
  await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
  await p.reload({waitUntil:'domcontentloaded'}); await ready();
  for(let i=0;i<3;i++){
    const isOwner=await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}});
    if(isOwner) break;
    await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1200);
    await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(300);
    await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(2500);
  }
  await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('المبيعات والتقارير')===0&&x.getBoundingClientRect().width>0)[0];
    if(el)el.click()});
  await sleep(3000);
  /* الشاشة ممكن تطلب كلمة المرور تاني */
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1200);
  await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(300);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(2500);
  return p;
};

const report=async(p)=>p.evaluate(()=>{
  const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const lab=[...document.querySelectorAll('span,div')].filter(e=>t(e)==='الربح الإجمالي')[0];
  const profit=lab&&lab.parentElement?t(lab.parentElement):null;
  const body=document.body.innerText.replace(/\s+/g,' ');
  const dbg=(function(){try{const inv=JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]');const cl=JSON.parse(localStorage.getItem('vetora_clients_v5')||'[]');const v=(cl[0]&&cl[0].visits||[])[0];return {hasD:!!window.__vetoraDiscs, invN:inv.length, disc:inv.filter(x=>x.testKind), vc:window.__vetoraDiscs&&v?window.__vetoraDiscs.visitCost(v):null, note:(body.match(/ديسكات التحاليل[^.]{0,60}/)||[''])[0]}}catch(e){return {err:String(e)}}})();
  const hvLab=[...document.querySelectorAll('span,div')].filter(e=>t(e)==='أرباح الزيارات المنزلية (خارج الدرج)')[0];
  const hv=hvLab&&hvLab.parentElement?t(hvLab.parentElement):null;
  return {profit, hv, dbg, body:body.slice(0,120),
    noteCost:/ديسكات التحاليل: تكلفة/.test(body),
    noteUnknown:/من غير ديسك مسجّل/.test(body),
    noteHvCost:(function(){const toL=(x)=>x.replace(/[\u0660-\u0669]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      const m=body.match(/تكلفة الزيارات المنزلية اللي اتخصمت من أرباحها[\s\S]{0,140}?تطعيمات من المخزن\s+[^\s]+/);
      if(!m)return null; const tx=toL(m[0]);
      const g=tx.match(/تحاليل \(ديسكات\)\s+([\d.]+)[\s\S]*?تطعيمات من المخزن\s+([\d.]+)/);
      return {text:tx, tests:g?Number(g[1]):null, vacc:g?Number(g[2]):null};})()};
});

/* ١) فيه ديسك: الربح = ٨٠ − (٣٢٠÷١٠) = ٤٨ */
{
  const p=await openApp({item:true});
  await fixtureCheck(p, R, 'discs');
  await sleep(4000);
  const r=await report(p);
  const pv=readNum(r.profit);
  check('مع ديسك: الربح الإجمالي نزل بتكلفة التحليل (٨٠ − ٣٢ = ٤٨)', pv===48, JSON.stringify({profitText:r.profit, value:pv, dbg:r.dbg}));
  check('مع ديسك: بيقول تكلفة الديسكات اللي اتخصمت', r.noteCost===true, r.body);
  check('مع ديسك: مفيش تحذير «من غير ديسك مسجّل»', r.noteUnknown===false, r.body);
  await p.screenshot({path:SHOTS+'/discs-with.png'});
  await p.close();
}
/* ٢) مفيش ديسك: الربح ٨٠ زي ما هو، وفيه تحذير إن التكلفة غير معروفة */
{
  const p=await openApp({item:false});
  const r=await report(p);
  const pv=readNum(r.profit);
  check('بدون ديسك: الربح مش بيتغير (٨٠) — مفيش خصم وهمي', pv===80, JSON.stringify({profitText:r.profit, value:pv}));
  check('بدون ديسك: بيقول إن فيه تحليل تكلفته غير معروفة', r.noteUnknown===true, r.body);
  check('بدون ديسك: مفيش سطر خصم', r.noteCost===false, r.body);
  await p.screenshot({path:SHOTS+'/discs-none.png'});
  await p.close();
}
/* ٣) زيارة منزلية فيها تحاليل: كارت أرباح الزيارات بينزل بتكلفة الديسك */
{
  const p=await openApp({item:true, hvOnly:true, hv:{id:'hv1',date:TODAY,clientId:'c1',clientName:'عميل الاختبار',petName:'قطة',address:'',doctor:'د. سارة',kind:'كشف منزلي',fee:200,method:'كاش',note:'',saleIds:[],status:'paid',services:{xray:false,sono:false,labs:true},testPrices:{xray:0,sono:0,labs:0}}});
  const r=await report(p);
  const hv=firstNum(r.hv);
  const hvDbg=await p.evaluate(()=>({raw:(localStorage.getItem('vetora_home_visits_v1')||'').slice(0,120), vc:window.__vetoraDiscs?window.__vetoraDiscs.visitCost((JSON.parse(localStorage.getItem('vetora_home_visits_v1')||'[]')[0])||{}):null}));
  check('زيارة منزلية فيها تحاليل: الكارت نزل بتكلفة الديسك (٢٠٠ − ٣٢ = ١٦٨)', hv===168, JSON.stringify({hvText:r.hv, value:hv, hvDbg}));
  check('زيارة منزلية فيها تحاليل: سطر التكلفة ظاهر (تحاليل ٣٢، تطعيمات ٠)', !!r.noteHvCost && r.noteHvCost.tests===32 && r.noteHvCost.vacc===0, JSON.stringify({note:r.noteHvCost}));
  await p.screenshot({path:SHOTS+'/discs-home.png'});
  await p.close();
}
/* ٤) زيارة منزلية قديمة من غير حقل تحاليل: مفيش خصم ومفيش تغيير */
{
  const p=await openApp({item:true, hvOnly:true, hv:{id:'hv2',date:TODAY,clientId:'c1',clientName:'عميل الاختبار',petName:'قطة',address:'',doctor:'د. سارة',kind:'كشف منزلي',fee:200,method:'كاش',note:'',saleIds:[],status:'paid'}});
  const r=await report(p);
  const hv=firstNum(r.hv);
  check('زيارة منزلية قديمة (من غير تحاليل): الكارت ٢٠٠ زي ما هو', hv===200, JSON.stringify({hvText:r.hv, value:hv}));
  check('زيارة منزلية قديمة: مفيش سطر خصم', r.noteHvCost===null, JSON.stringify({note:r.noteHvCost}));
  await p.close();
}
/* ٥) زيارة منزلية كاملة: تشخيص + علاج + تطعيم من المخزن + تحاليل بديسك */
{
  const p=await openApp({item:true, hvOnly:true, hv:{id:'hv3',date:TODAY,clientId:'c1',clientName:'عميل الاختبار',petName:'قطة',address:'',doctor:'د. سارة',kind:'كشف منزلي',fee:300,method:'كاش',note:'',saleIds:[],status:'paid',
    diagnosis:'التهاب أذن', treatment:'مضاد حيوي', services:{xray:false,sono:false,labs:true}, testPrices:{xray:0,sono:0,labs:0},
    vaccines:[{name:'تطعيم سعار',productId:'v1',price:150,qty:2,cost:100}]}});
  const r=await report(p);
  const hv=firstNum(r.hv);
  check('زيارة منزلية كاملة: الكارت = ٣٠٠ − ٣٢ (ديسك) − ٢٠٠ (تطعيمين) = ٦٨', hv===68, JSON.stringify({hvText:r.hv, value:hv}));
  const row=await p.evaluate(()=>{const a=JSON.parse(localStorage.getItem('vetora_home_visits_v1')||'[]')[0]||{};return {d:a.diagnosis,t:a.treatment,v:(a.vaccines||[]).length,svc:a.services&&a.services.labs}});
  check('سطر التكلفة بيوضح التحاليل والتطعيمات (٣٢ + ٢٠٠)', !!r.noteHvCost && r.noteHvCost.tests===32 && r.noteHvCost.vacc===200, JSON.stringify({note:r.noteHvCost}));
  check('الزيارة المنزلية بتحمل التشخيص والعلاج والتطعيمات والتحاليل', row.d==='التهاب أذن'&&row.t==='مضاد حيوي'&&row.v===1&&row.svc===true, JSON.stringify(row));
  await p.screenshot({path:SHOTS+'/discs-home-full.png'});
  await p.close();
}
check('no page errors', !(R.errors&&R.errors.length), R.errors||[]);
await br.close(); srv.close();
delete R.errors;
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
