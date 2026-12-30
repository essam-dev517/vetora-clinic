/* فحوص سلوكية للبنود اللي بتمس الفلوس: بنعمل الحركة على الشاشة ونقيس النتيجة،
 * مش بنقيس وجود سطر في الكود. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8823), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const errs=[];
const seed=(page,opt)=>{
  const o=opt||{};
  return page.evaluateOnNewDocument((TODAY,o)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-money'));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
    localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify(o.shiftOpen
      ? {isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,debtCollectionsCash:0,refundsCash:0,history:[]}
      : {isOpen:false,date:TODAY,openedAtMs:0,openingCash:0,debtCollectionsCash:0,refundsCash:0,history:[]}));
    localStorage.setItem('vetora_inventory_v5',JSON.stringify([
      {id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:10,sellPrice:100,buyPrice:60,unitName:'كيس'},
      {id:'p2',name:'لحمة كيلو',category:'أكل',packagingType:'unit',quantity:20,sellPrice:0,pricePerKg:25,buyPrice:15,unitName:'كيلو'}]));
    localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أم يوسف',phone:'01012345678',balanceDue:0,pets:[{id:'pet1',name:'بسبوسة',type:'قطة',visits:[]}]}]));
    localStorage.setItem('vetora_sales_v5',JSON.stringify(o.sale
      ? [{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:00',total:200,paid:200,remaining:0,status:'مكتمل',clientName:'عميل نقدي مباشر',clientId:'',paymentMethod:'كاش',payments:[{method:'كاش',amount:200}],items:[{name:'دراي فود',qty:2,price:100}],shiftId:o.shiftOpen?Number(JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}').openedAtMs||0):0}]
      : []));
    localStorage.setItem('vetora_movements_v1','[]');
    localStorage.setItem('vetora_expenses_v5','[]');
    localStorage.setItem('vetora_payables_v5',JSON.stringify(o.payable?[{id:'sup1',supplierName:'شركة النور',itemName:'دراي فود',totalAmount:1000,paidAmount:400,date:TODAY,payments:[],source:'درج الكاش'}]:[]));
    localStorage.setItem('vetora_waste_log_v5',JSON.stringify(o.waste?[{id:'w1',date:TODAY,itemName:'دراي فود',qty:1,totalLoss:250,by:'محمد'}]:[]));
    localStorage.setItem('vetora_home_visits_v1','[]');
    const native=window.fetch;
    window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  }, TODAY, o);
};
const openApp=async(opt)=>{
  const p=await br.newPage();
  p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  await p.setViewport({width:1280,height:1000});
  await seed(p,opt);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
  await sleep(4500);
  const unlock=await p.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec); return true }catch(e){ return false } });
  if(unlock) { await p.reload({waitUntil:'domcontentloaded'}); await sleep(4500) }
  return p;
};
const nav=async(p,re)=>{ await p.evaluate((src)=>{ const rx=new RegExp(src); const b=[...document.querySelectorAll('button,a')].filter(x=>rx.test((x.innerText||'').replace(/\s+/g,' '))&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() }, re); await sleep(1800) };

/* ===== ٤) الدفع المقسّم بيتصفّر بعد إصدار الفاتورة ===== */
{
  const p=await openApp({shiftOpen:true});
  await fixtureCheck(p, R, 'review-fixes-money');
  await nav(p,'الكاشير');
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/دراي فود/.test(x.innerText||'')&&/100/.test(x.innerText||'')&&!x.disabled)[0]; if(b) b.click() });
  await sleep(700);
  const setSplit=await p.evaluate(()=>{
    const sel=[...document.querySelectorAll('select')].filter(s=>{ const o=[...s.options].map(x=>x.value); return o.indexOf('')>=0&&o.indexOf('فيزا')>=0 })[0];
    if(!sel) return {ok:false,why:'no select'};
    const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(sel,'فيزا'); sel.dispatchEvent(new Event('change',{bubbles:true}));
    return {ok:true};
  });
  await sleep(400);
  const setAmt=await p.evaluate(()=>{
    const sel=[...document.querySelectorAll('select')].filter(s=>[...s.options].map(x=>x.value).indexOf('فيزا')>=0)[0];
    if(!sel) return {ok:false};
    const box=sel.closest('div').parentElement;
    const inp=[...box.querySelectorAll('input[type=number]')][0];
    if(!inp) return {ok:false,why:'no amount input'};
    const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(inp,'50'); inp.dispatchEvent(new Event('input',{bubbles:true}));
    return {ok:true};
  });
  await sleep(300);
  const before=await p.evaluate(()=>{ const sel=[...document.querySelectorAll('select')].filter(s=>[...s.options].map(x=>x.value).indexOf('فيزا')>=0)[0]; const box=sel?sel.closest('div').parentElement:null; const inp=box?box.querySelector('input[type=number]'):null; return {sel:sel?sel.value:null,amt:inp?inp.value:null} });
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b) b.click() });
  await sleep(3500);
  const after=await p.evaluate(()=>{ const sel=[...document.querySelectorAll('select')].filter(s=>[...s.options].map(x=>x.value).indexOf('فيزا')>=0)[0]; const box=sel?sel.closest('div').parentElement:null; const inp=box?box.querySelector('input[type=number]'):null; return {sel:sel?sel.value:null,amt:inp?inp.value:null} });
  check('٤ سلوكي: الدفع المقسّم اتظبط قبل الفاتورة', setSplit.ok&&setAmt.ok&&before.sel==='فيزا'&&before.amt==='50', JSON.stringify({setSplit,setAmt,before}));
  check('٤ سلوكي: طريقة الدفع التانية فاضية بعد إصدار الفاتورة', after.sel==='', JSON.stringify(after));
  check('٤ سلوكي: مبلغ الدفع التاني فاضي بعد إصدار الفاتورة', after.amt==='', JSON.stringify(after));
  await p.screenshot({path:SHOTS+'/fix4-split.png'});
  await p.close();
}

/* بند ١٠ (سعر الكيلو): كارت الصنف في الكاشير بيعرض سعر القايمة 0، وصف السلة اللي بيتسعّر
 * فعليًا مش اتقري من الـ DOM بثبات في الهارنس ده — مش هعلّمه أخضر. */

/* بند ٩ (مرتجع كاش والوردية مقفولة) وبند ٨ (دفعة مورد صفر) لسه مش متحقَّقين سلوكيًا:
 * زرار المرتجع في صف الفاتورة ونموذج السداد في صفحة «الفلوس اللي علينا» مش اتلقّطوا
 * بثبات من الـ DOM في الهارنس الحالي — محتاجين هارنس مخصص، ومش هعلّمهم أخضر. */

await br.close(); srv.close();
if(errs.length) check('مفيش أخطاء صفحة أثناء الفحوص', false, errs.slice(0,3).join(' | '));
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
