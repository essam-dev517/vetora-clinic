/* صف الدكتور في التقارير لازم يجمع: التكلفة = اللي اتحصّل فعلًا (نوع + تحاليل + تطعيمات)،
 * والمتبقي ما يخفيش زيادة مدفوعة. زيارتين: واحدة بتطعيم (تكلفة = مدفوع) وواحدة زيادة (مدفوع > تكلفة). */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8881), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1400,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
/* استنى لحد ما التطبيق يرسم فعلًا — التحميل تحت حمل الـfull run بياخد أطول من أي رقم ثابت */
/* التطبيق بيعمل reload بنفسه في بعض المسارات، فالـframe بيتفصل — بنعيد المحاولة */
const ev=async(fn,arg)=>{for(let i=0;i<4;i++){try{return await p.evaluate(fn,arg)}catch(e){await sleep(1500)}}return null};
const ready=async()=>{try{await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)}, {timeout:60000})}catch(e){} await sleep(1500)};
const unlockOwner=async()=>{
  for(let i=0;i<3;i++){
    /* الصفحة بتعمل reload بنفسها في بعض المسارات، فالـframe بيتفصل — بنعيد المحاولة بدل ما السويت تقع */
    try { await p.waitForFunction(()=>{const r=document.getElementById('root');return !!(r&&r.children.length>0)},{timeout:30000}) } catch(e) {}
    await sleep(600);
    let isOwner=false;
    try { isOwner=await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}}) } catch(e) { await sleep(1200); continue }
    if(isOwner) return true;
    try {
      await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(1500);
      await p.evaluate(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0];if(!inp)return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(400);
      await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()}); await sleep(3000);
    } catch(e) { await sleep(1500) }
  }
  try { return await p.evaluate(()=>{try{return !!(window.__vetoraMode&&window.__vetoraMode.isOwner())}catch(e){return false}}) } catch(e) { return false }
};

const TODAY=todayLocal();
const p=await br.newPage(); await p.setViewport({width:1400,height:1000});
p.on('pageerror',e=>{R.errors=(R.errors||[]).concat(String(e&&e.message||e))});
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-docrow'));
  localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-docrow'));
  localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-docrow',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
  localStorage.setItem('vetora_inventory_v5','[]'); localStorage.setItem('vetora_sales_v5','[]');
  localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');
  localStorage.setItem('vetora_payables_v5','[]');localStorage.setItem('vetora_home_visits_v1','[]');
  /* زيارة فيها تطعيم: serviceCost = ناتج __vt كامل (١٠٠٠ نوع + ٢٣٩ أشعة + ٤٤٠ تطعيم = ١٦٧٩)، اتدفعت كاملة */
  const visitA={id:'vis-a',date:TODAY,time:'10:20',doctor:'د. سارة',by:'محمد',typePrice:1000,
    serviceCost:1679,paidAmount:1679,remainingAmount:0,paymentMethod:'إنستاباي',
    services:{xray:true,sono:false,labs:false},testPrices:{xray:239,sono:0,labs:0},
    vaccines:[{name:'تطعيم',price:440,qty:1}]};
  /* زيارة مدفوع فيها أكتر من التكلفة (٤٠٠ زيادة): لازم تظهر زيادة مش صفر */
  const visitB={id:'vis-b',date:TODAY,time:'11:10',doctor:'د. كريم',by:'محمد',typePrice:1000,
    serviceCost:1000,paidAmount:1400,remainingAmount:0,paymentMethod:'كاش',
    services:{},testPrices:{xray:0,sono:0,labs:0},vaccines:[]};
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'عميل الاختبار',phone:'01000000000',balanceDue:0,visits:[visitA,visitB]}]));
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
},TODAY);
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await ready();
await fixtureCheck(p, R, 'doc-row');
await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await ready();
/* وضع المالك */
const ownerOK=await unlockOwner();
check('وضع المالك مفتوح قبل قراءة التقرير', ownerOK===true, String(ownerOK));
/* المبيعات والتقارير */
const nav=await ev(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('المبيعات والتقارير')===0&&x.getBoundingClientRect().width>0)[0];
  if(!el)return false; el.click(); return true});
await sleep(3000);
/* بعض شاشات الفلوس بتطلب كلمة المرور تاني بعد ما تفتح: بنفتحها لو ظهرت */
/* البوابة بتعمل reload بعد كلمة المرور (staff-gate: reload() بعد التأكيد)، فبنستنى التحميل
   الجديد بدل ما نقرا على frame بيتفصل، وبعدها بنرجع لشاشة التقارير. */
const pinOnce=async()=>{
  await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0];if(b)b.click()});
  await sleep(1200);
  await ev(()=>{const inp=[...document.querySelectorAll('input')].filter(i=>i.type==='password'&&i.getBoundingClientRect().width>0)[0];if(!inp||inp.tagName!=='INPUT')return;const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;set.call(inp,'123456');inp.dispatchEvent(new Event('input',{bubbles:true}))});
  await sleep(400);
  const navP = p.waitForNavigation({waitUntil:'domcontentloaded', timeout:20000}).catch(()=>null);
  await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0];if(b)b.click()});
  await navP;
  await ready();
};
await pinOnce();
let onReports = await ev(()=>!!document.querySelector('[data-testid="doc-report-summary"]'));
if(!onReports){
  await ev(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('المبيعات والتقارير')===0&&x.getBoundingClientRect().width>0)[0];
    if(!el)return false; el.click(); return true});
  await sleep(2500);
  onReports = await ev(()=>!!document.querySelector('[data-testid="doc-report-summary"]'));
}
check('وصلنا لشاشة التقارير بعد تحميل الصفحة', onReports===true, String(onReports));
const docProbe=await ev(()=>({sum:!!document.querySelector('[data-testid="doc-report-summary"]'), det:!!document.querySelector('[data-testid="doc-report"]'), sums:document.querySelectorAll('summary').length, dist:!!document.querySelector('[data-testid="sales-dist-summary"]'), staff:!!document.querySelector('[data-testid="staff-details-summary"]')}));
const docOpen=await ev(()=>{const b=document.querySelector('[data-testid="doc-report-summary"]'); if(!b) return false; b.click(); return true});
check('شريط تقرير الدكتور موجود في الصفحة', docProbe.sum===true, JSON.stringify(docProbe));
await sleep(900);
check('شريط «تقرير لكل دكتور» مطوي واتفتح بضغطة', docOpen===true, String(docOpen));
await p.evaluate(()=>{try{window.scrollTo(0,document.body.scrollHeight)}catch(e){} const m=[...document.querySelectorAll('div')].filter(d=>d.scrollHeight>d.clientHeight+50); m.forEach(d=>{try{d.scrollTop=d.scrollHeight}catch(e){}}) }); await sleep(1200);
const rows=await p.evaluate(()=>{
  const num=(s)=>{const m=String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.\-]/g,'');return m===''?null:Number(m)};
  const tbls=[...document.querySelectorAll('table')];
  const out=[];
  tbls.forEach(tb=>{
    const head=(tb.querySelector('thead')||{}).innerText||'';
    if(head.indexOf('الدكتور')<0) return;
    [...tb.querySelectorAll('tbody tr')].forEach(tr=>{
      const tds=[...tr.querySelectorAll('td')];
      if(tds.length<5) return;
      const txt=(tds[4].innerText||'').replace(/\s+/g,' ').trim();
      out.push({doc:(tds[0].innerText||'').trim(), visits:num(tds[1].innerText), cost:num(tds[2].innerText), paid:num(tds[3].innerText),
        remCell:txt, over:/زيادة/.test(txt), overVal:(txt.match(/زيادة\s*([\d.,٠-٩]+)/)||[])[1]||null});
    });
  });
  const bt=document.body.innerText.replace(/\s+/g,' '); const at=bt.indexOf('تقرير لكل دكتور'); return {found:out.length, rows:out, hasTable:!!tbls.length, hasDocHead:at>=0, body:(at>=0?bt.slice(at,at+260):bt.slice(0,240))};
});
check('وصلنا لجدول الدكتور في التقارير', nav===true && rows.found>=2, JSON.stringify({nav,found:rows.found,body:rows.body}).slice(0,260));
const A=rows.rows.filter(r=>/سارة/.test(r.doc))[0]||{};
const B=rows.rows.filter(r=>/كريم/.test(r.doc))[0]||{};
check('زيارة بتطعيم: التكلفة = اللي اتحصّل (١٦٧٩) مش ١٢٣٩', A.cost===1679, JSON.stringify(A));
const remOf=(s)=>{const t=String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.\-]/g,'');return t===''?null:Number(t)};
check('زيارة بتطعيم: مدفوع ١٦٧٩ ومتبقي ٠ من غير أي «زيادة»', A.paid===1679 && remOf(A.remCell)===0 && A.over===false, JSON.stringify(A));
check('زيادة مدفوعة: المتبقي بتبيّن «زيادة ٤٠٠» مش صفر مخفي', B.cost===1000 && B.paid===1400 && B.over===true, JSON.stringify(B));
const shot=await p.evaluate(()=>{const tb=[...document.querySelectorAll('table')].filter(t=>((t.querySelector('thead')||{}).innerText||'').indexOf('الدكتور')>=0)[0];if(!tb)return false;tb.scrollIntoView({block:'center'});return true});
await sleep(700);
await p.screenshot({path:SHOTS+'/doc-row.png'});
check('no page errors', !(R.errors&&R.errors.length), R.errors||[]);
await br.close(); srv.close();
delete R.errors;
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
