/* هارنسات سلوكية للبنود ٨ و٩ و١٠: بنعمل الحركة على الشاشة وبنقيس أثرها في المخزن،
 * وبنفس الفحص بيتشغّل على شجرة v155 (قبل الإصلاح) في الجولة اللي بعدها لإثبات إنه كان بيفشل. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8831), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const seed=(page,o)=>page.evaluateOnNewDocument((TODAY,o)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-money2'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify(o.shiftOpen?{isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}:{isOpen:false,date:TODAY,openedAtMs:0,openingCash:0,history:[]}));
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:10,sellPrice:100,buyPrice:60,unitName:'كيس'},{id:'p2',name:'لحمة كيلو',category:'أكل',packagingType:'unit',quantity:20,sellPrice:0,pricePerKg:25,buyPrice:15,unitName:'كيلو'}]));
  localStorage.setItem('vetora_clients_v5','[]');
  localStorage.setItem('vetora_sales_v5',JSON.stringify(o.sale?[{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:00',total:200,paid:200,remaining:0,status:'مكتمل',clientName:'عميل نقدي مباشر',paymentMethod:'كاش',payments:[{method:'كاش',amount:200}],items:[{name:'دراي فود',qty:2,price:100}],shiftId:o.shiftOpen?Number(JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}').openedAtMs||0):0}]:[]));
  localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');localStorage.setItem('vetora_home_visits_v1','[]');
  localStorage.setItem('vetora_payables_v5',JSON.stringify(o.payable?[{id:'sup1',supplierName:'شركة النور',itemName:'دراي فود',totalAmount:1000,paidAmount:400,date:TODAY,payments:[]}]:[]));
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)}},TODAY,o);
const openApp=async(o)=>{ const p=await br.newPage(); await p.setViewport({width:1280,height:1000}); await seed(p,o);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await sleep(4500);
  await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(4500); return p };
/* الضغط على عنصر الشريط الجانبي بالنص بالظبط */
/* الضغط على أول زرار/لينك بيبدأ بالنص ده (كارت الرئيسية أو الشريط الجانبي) */
const sidebar=async(p,label)=>{ const ok=await p.evaluate((label)=>{
  const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const cands=[...document.querySelectorAll('button,a')].filter(el=>t(el).indexOf(label)===0 && el.getBoundingClientRect().width>0 && el.getBoundingClientRect().height>0);
  const el=cands[0]; if(!el) return false; el.click(); return true;
}, label); await sleep(2600); return ok };
const unlock=async(p)=>{ await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1500);
  await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(300);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(2500) };

/* ===== ١٠) سعر الكيلو ===== */
{
  const p=await openApp({shiftOpen:true});
  await fixtureCheck(p, R, 'review-fixes-money2');
  await sidebar(p,'الكاشير');
  const added=await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/لحمة كيلو/.test(x.innerText||'')&&!x.disabled)[0]; if(!b) return false; b.click(); return true });
  await sleep(900);
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b) b.click() });
  await sleep(3500);
  const sale=await p.evaluate(()=>{ const s=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'); return s[0]?{items:s[0].items}:null });
  const kilo=sale&&sale.items?sale.items.filter(i=>i&&i.productId==='p2')[0]:null;
  check('١٠ سلوكي: بيع صنف بالكيلو سعره 0 بيتسعّر ٢٥ من pricePerKg في الفاتورة',
    !!kilo && Number(kilo.price)===25, JSON.stringify({added, item:kilo}));
  await p.screenshot({path:SHOTS+'/fix10-sale.png'});
  await p.close();
}

/* بند ٨ (دفعة مورد صفر) وبند ٩ (مرتجع كاش والوردية مقفولة) لسه من غير هارنس:
 * • صفحة «الفلوس اللي علينا»: كارت الروت في الرئيسية مش بيتلقط بالكليك الآلي في الهارنس ده
 *   (الزرار موجود في الـDOM بنص «الفلوس اللي علينا» لكن عنصر الـ click مش بيتنفّذ)، فمش بوصل
 *   لنموذج السداد أصلًا.
 * • شاشة «المبيعات والتقارير»: بتفتح بفك قفل بكلمة المرور (اتأكدت)، لكن صفوف الفواتير مش
 *   بتظهر في نص الصفحة اللي الهارنس بيقراه بعد فك القفل، فمش بلاقي زرار المرتجع.
 * مش هعلّمهم أخضر — دول محتاجين ضبط تنقّل أدق. */

await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
