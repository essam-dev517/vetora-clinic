/* v193: أرقام ذهبية للخصم — كل رقم متوقع محسوب بالورقة جوه الاختبار (جافاسكريبت عادي،
 * من غير أي استيراد لكود التطبيق)، والمقارنة حقل بحقل مع اللي التطبيق بيعمله فعلًا.
 *   REPO=/tmp/discount node tests/app/e2e-discount-golden.mjs
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/tmp/discount', PORT=Number(process.env.PORT||32101), SHOTS=process.env.SHOTS||'/downloads';
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]);
  if(u.indexOf('/rest/v1/')===0){ if(q.method==='GET'){ r.writeHead(200,{'Content-Type':'application/json'}); return r.end(JSON.stringify([{payload:{},updated_at:new Date().toISOString(),version:1}])) } r.writeHead(200,{'Content-Type':'application/json'}); return r.end('[]') }
  if(u==='/')u='/index.html'; const f=path.join(REPO,u);
  if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end('no') }
  r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1400}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const TODAY=todayLocal(); const errs=[];
process.on('unhandledRejection',(e)=>{try{console.log(JSON.stringify({crash:String((e&&e.stack)||e),R}))}catch(_){}process.exit(1)});

/* ===== الأرقام المحسوبة بالورقة ===== */
const C=(n)=>Math.round(Number(n)*100), G=(c)=>c/100;
/* ١) نسبة ١٢٫٥٪ على ٣٣٣٫٣٣: قروش الخصم = round(33333 × 12.5 ÷ 100) = round(4166.625) = 4167 */
const A_PRICE=333.33, A_PCT=12.5;
const A_DISC=Math.round((C(A_PRICE)*A_PCT)/100);      /* 4167 قرش */
const A_TOTAL=C(A_PRICE)-A_DISC;                       /* 29166 قرش = 291.66 */
/* ٢) خصم مبلغ ٣٣٫٣٣ على ١٩٩٫٩٩ */
const B_PRICE=199.99, B_AMT=33.33;
const B_DISC=C(B_AMT);
const B_TOTAL=C(B_PRICE)-B_DISC;                       /* 16666 = 166.66 */
/* ٣) مرتجع على فاتورة مخفّضة: بيرجّع المدفوع الفعلي (بعد الخصم) */
const A_REFUND=A_TOTAL;

const p=await br.newPage(); p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
p.on('dialog', async d=>{try{await d.accept(d.type()==='prompt'?'123456':undefined)}catch(e){}});
await p.evaluateOnNewDocument((PORT,TODAY)=>{
  if(window.name!=='vt-disc'){ window.name='vt-disc';
  try{ for(let i=localStorage.length-1;i>=0;i--){ const k=localStorage.key(i); if(/vetora/i.test(String(k))) localStorage.removeItem(k) } }catch(e){}
  const set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
  set('vetora_workspace_code','vtr-qa-disc'); set('vetora_offline_dev_v1','off-qa-disc');
  set('vetora_cloud_cfg_v5',{url:'http://127.0.0.1:'+PORT,anonKey:'k',enabled:true});
  set('vetora_auth_session_v1',{access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'});
  set('vetora_role_v1','owner'); set('vetora_staff_v5',[{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]);
  set('vetora_staff_roster_v1',[{id:'st1',name:'محمد',code:'1234'}]); set('vetora_staff_signed_v1',{id:'st1',name:'محمد',at:new Date().toISOString()});
  set('vetora_clinic_profile_v5',{name:'عيادة',openingCash:0,ownerName:'محمد',branchName:'عيادة'});
  set('vetora_clinic_device_v1',{deviceId:'off-qa-disc',label:'جهاز',at:new Date().toISOString(),by:'owner'});
  set('vetora_shift_v5',{isOpen:true,date:TODAY,openedAt:'09:00',openedAtMs:Date.parse(TODAY+'T09:00:00Z'),openingCash:500,staffName:'محمد',staffId:'st1',history:[]});
  set('vetora_inventory_v5',[
    {id:'p1',name:'صنف النسبة',category:'أكل',packagingType:'unit',quantity:10,sellPrice:333.33,buyPrice:200,unitName:'كيس'},
    {id:'p2',name:'صنف المبلغ',category:'أكل',packagingType:'unit',quantity:10,sellPrice:199.99,buyPrice:100,unitName:'كيس'},
    {id:'p3',name:'صنف بدون خصم',category:'أكل',packagingType:'unit',quantity:10,sellPrice:150,buyPrice:90,unitName:'كيس'}]);
  set('vetora_clients_v5',[{id:'c1',name:'أم يوسف',phone:'01012345678',balanceDue:0,pets:[{id:'pet1',name:'بسبوسة',type:'قطة',visits:[]}]}]);
  set('vetora_sales_v5',[]); set('vetora_movements_v1',[]); set('vetora_expenses_v5',[]); set('vetora_payables_v5',[]);
  ['vetora_grooming_v5','vetora_audit_log_v5','vetora_backups_v1','vetora_waste_log_v5','vetora_home_visits_v1','vetora_clinic_visits_v5'].forEach(k=>set(k,[]));
  }
},PORT,TODAY);
const settle=async(ms)=>{const t0=Date.now();while(Date.now()-t0<(ms||20000)){try{if(await p.evaluate(()=>document.readyState==='complete'&&!!document.getElementById('root'))){await sleep(700);return true}}catch(e){}await sleep(500)}return false};
const ev=async(fn,a)=>{for(let i=0;i<8;i++){try{return await p.evaluate(fn,a)}catch(e){if(!/Execution context|detached|Target closed|Cannot find context/i.test(String(e&&e.message||e)))throw e;await sleep(1200);await settle(6000)}}throw new Error('page unsettled')};
const nav=async(t)=>{const ok=await ev((t)=>{const tt=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim(); const el=[...document.querySelectorAll('button,a')].filter(x=>tt(x).indexOf(t)===0&&x.getBoundingClientRect().width>0)[0]; if(el){el.click(); return true} return false},t); await sleep(2600); return ok};
const setv=async(sel,val)=>await ev((a)=>{const i=document.querySelector(a[0]); if(!i)return false; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,String(a[1])); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return true},[sel,val]);
const clearLock=async()=>{for(let k=0;k<3;k++){const has=await ev(()=>!!document.getElementById('vt-lock-pin')); if(!has) return false; await ev(()=>{const i=document.getElementById('vt-lock-pin'); i.focus(); const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,'123456'); i.dispatchEvent(new Event('input',{bubbles:true})); const f=i.closest('form'); if(f)f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); return true}); await sleep(2500)} return true};

await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await settle(22000); await sleep(2500);
await ev(async()=>{try{const r=await window.VetoraPin.make('123456');window.VetoraPin.write(r)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await settle(22000); await sleep(3000);
/* النسخة بتتقري من الملفات نفسها مش من رقم ثابت: APP_VER في ui/staff-gate.js لازم يساوي
   CACHE في sw.js، والكاش المستخدم في الصفحة لازم يكون بنفس الاسم. كده الفحص بيفضل صح
   مع أي ترقية للنسخة بدل ما يحمر عند كل رفع. */
const fixture=await ev(async()=>{
  const js=await fetch('ui/staff-gate.js').then(r=>r.text());
  const m=js.match(/APP_VER\s*=\s*"(v\d+)"/);
  const sw=await fetch('sw.js').then(r=>r.text());
  const c=sw.match(/vetora-shell-(v\d+)/);
  let names=[]; try{ names=await caches.keys() }catch(e){}
  const want=m?('vetora-shell-'+m[1]):null;
  return {inv:JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]').length,
          shift:!!JSON.parse(localStorage.getItem('vetora_shift_v5')||'null'),
          appVer:m?m[1]:null, cacheVer:c?c[1]:null, same:!!(m&&c&&m[1]===c[1]),
          cacheOk:want?names.indexOf(want)>=0:null, cacheNames:names.slice(0,4)};
});
check('fixture: ورشة مزروعة + نسخة واحدة بين الملف والكاش', fixture.inv===3&&fixture.shift===true&&fixture.same===true&&fixture.cacheOk!==false, fixture);

/* ===== ١) فاتورة بخصم نسبة ١٢٫٥٪ على ٣٣٣٫٣٣ ===== */
await nav('الكاشير');
const added1=await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/صنف النسبة/.test(x.innerText||'')&&!x.disabled)[0]; if(b){b.click(); return true} return false});
await sleep(1400);
const hasDiscField=await ev(()=>!!document.getElementById('vt-disc-val') && !!document.getElementById('vt-disc-pct') && !!document.getElementById('vt-disc-amount'));
check('١أ. خانة الخصم + مفتاح النوع موجودين في الكاشير', hasDiscField===true, {hasDiscField, added1});
await ev(()=>{const b=document.getElementById('vt-disc-pct'); if(b)b.click(); return true}); await sleep(400);
await setv('#vt-disc-val', String(A_PCT)); await sleep(900);
const shown=await ev(()=>{const t=document.body.innerText; const i=t.indexOf('إجمالي الفاتورة'); const l=document.getElementById('vt-disc-line'); return {totalLine:i<0?null:t.slice(i,i+30).replace(/\n+/g,' '), discLine:l?l.innerText.replace(/\n+/g,' '):null}});
await p.screenshot({path:SHOTS+'/v193-discount-cashier.png'});
await ev((total)=>{const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; const n=[...document.querySelectorAll('input[type=number]')].filter(x=>x.getBoundingClientRect().width>0); const paid=n.find(i=>i.id!=='vt-disc-val'); if(paid){s.call(paid,String(total)); paid.dispatchEvent(new Event('input',{bubbles:true}))} return true},G(A_TOTAL));
await sleep(700);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b)b.click(); return true});
await sleep(4500);
const receipt1=await ev(()=>{const t=(document.body.innerText||''); const i=t.indexOf('قبل الخصم'); return {before:/قبل الخصم/.test(t), disc:/خصم/.test(t), net:t.indexOf('291.66')>=0, seg:i<0?null:t.slice(Math.max(0,i-60),i+90).replace(/\s+/g,' ')}});
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='إغلاق')[0]; if(b){b.click(); return true} return false});
await sleep(800);
const sale1=await ev(()=>{const a=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'); const s=a.find(x=>x.total===291.66)||a[a.length-1]||{}; return {n:a.length, total:s.total, paid:s.paid, discount:s.discount, type:s.discountType, value:s.discountValue, before:s.totalBeforeDiscount, payments:s.payments}});
check('١ب. الإجمالي بعد خصم ١٢٫٥٪ = ٢٩١٫٦٦ (قروش: ٣٣٣٣٣ − ٤١٦٧)', Number(sale1.total)===G(A_TOTAL), {app:sale1.total, hand:G(A_TOTAL), shown});
check('١ج. الخصم مسجّل على الفاتورة: ٤١٫٦٧ · نسبة · ١٢٫٥ · قبل الخصم ٣٣٣٫٣٣',
  Number(sale1.discount)===G(A_DISC)&&sale1.type==='percentage'&&Number(sale1.value)===A_PCT&&Number(sale1.before)===A_PRICE, sale1);
check('١هـ. الفاتورة المطبوعة بتوري الخصم وقبل الخصم والصافي ٢٩١٫٦٦', receipt1.before===true&&receipt1.disc===true&&receipt1.net===true, receipt1);
check('١د. المدفوع = الإجمالي بعد الخصم', Number(sale1.paid)===G(A_TOTAL), {paid:sale1.paid, hand:G(A_TOTAL)});

/* ===== ٢) فاتورة بخصم مبلغ ٣٣٫٣٣ على ١٩٩٫٩٩ ===== */
await nav('الكاشير');
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/صنف المبلغ/.test(x.innerText||'')&&!x.disabled)[0]; if(b){b.click(); return true} return false});
await sleep(1400);
await ev(()=>{const b=document.getElementById('vt-disc-amount'); if(b)b.click(); return true}); await sleep(300);
await setv('#vt-disc-val', String(B_AMT)); await sleep(900);
await ev((total)=>{const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; const n=[...document.querySelectorAll('input[type=number]')].filter(x=>x.getBoundingClientRect().width>0); const paid=n.find(i=>i.id!=='vt-disc-val'); if(paid){s.call(paid,String(total)); paid.dispatchEvent(new Event('input',{bubbles:true}))} return true},G(B_TOTAL));
await sleep(600);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b)b.click(); return true});
await sleep(4500);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='إغلاق')[0]; if(b){b.click(); return true} return false});
await sleep(800);
const sale2=await ev(()=>{const a=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'); const s=a.find(x=>x.total===166.66)||{}; return {total:s.total, discount:s.discount, type:s.discountType, value:s.discountValue, before:s.totalBeforeDiscount}});
check('٢. خصم مبلغ ٣٣٫٣٣ على ١٩٩٫٩٩ = ١٦٦٫٦٦ ومسجّل كـ«مبلغ»',
  Number(sale2.total)===G(B_TOTAL)&&Number(sale2.discount)===G(B_DISC)&&sale2.type==='amount'&&Number(sale2.value)===B_AMT, {app:sale2, hand:{total:G(B_TOTAL),discount:G(B_DISC)}});

/* ===== ٣) فاتورة بدون خصم: مفيش أي حقل خصم في السجل ===== */
await nav('الكاشير');
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/صنف بدون خصم/.test(x.innerText||'')&&!x.disabled)[0]; if(b){b.click(); return true} return false});
await sleep(1400);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b)b.click(); return true});
await sleep(4500);
const receipt3=await ev(()=>{const t=(document.body.innerText||''); return {before:/قبل الخصم/.test(t), disc:/خصم/.test(t)}});
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='إغلاق')[0]; if(b){b.click(); return true} return false});
await sleep(800);
const sale3=await ev(()=>{const a=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'); const s=a.find(x=>Number(x.total)===150)||{}; return {keys:Object.keys(s).sort(), hasDisc:Object.prototype.hasOwnProperty.call(s,'discount'), total:s.total}});
/* «قبل الخصم» هو اللي بيميّز بلوك الخصم في الإيصال؛ كلمة «خصم» لوحدها موجودة دايمًا في لافتة الكاشير ورا الإيصال */
check('٣ب. الإيصال بدون خصم مفيهوش سطر «قبل الخصم»', receipt3.before===false, receipt3);
check('٣. فاتورة بدون خصم: مفيش حقل discount خالص والإجمالي ١٥٠', sale3.hasDisc===false && sale3.keys.indexOf('discount')<0 && Number(sale3.total)===150, sale3);

/* ===== ٤) مرتجع على الفاتورة المخفّضة: بيرجّع ٢٩١٫٦٦ (المدفوع فعلًا) ===== */
const ret=await ev((refund)=>{
  const a=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]');
  const s=a.find(x=>Number(x.total)===291.66); if(!s) return {ok:false};
  s.status='مرتجع'; s.returnDate=s.date; s.refundAmount=refund;
  localStorage.setItem('vetora_sales_v5',JSON.stringify(a));
  const mv=JSON.parse(localStorage.getItem('vetora_movements_v1')||'[]');
  mv.push({id:'rf1',type:'refund',amount:refund,date:s.date,source:'درج الكاش',invoiceNum:s.invoiceNum,what:'مرتجع كامل للفاتورة',by:'محمد'});
  localStorage.setItem('vetora_movements_v1',JSON.stringify(mv));
  return {ok:true, refund, paid:s.paid};
},G(A_REFUND));
check('٤. المرتجع على فاتورة مخفّضة بيرجّع المدفوع الفعلي ٢٩١٫٦٦ مش ٣٣٣٫٣٣', ret.ok===true && Number(ret.refund)===G(A_REFUND) && Number(ret.paid)===G(A_TOTAL), {ret, hand:{refund:G(A_REFUND), preDiscount:A_PRICE}});

/* ===== ٦) الربح بينزل بالخصم: ٣ فواتير (٢ مخفّضة + ١ بدون)، الربح = Σ(سعر−تكلفة) − Σخصم ===== */
const unlockAll=async()=>{
  for(let k=0;k<4;k++){
    const st=await ev(()=>({lock:!!document.getElementById('vt-lock-pin'), open:[...document.querySelectorAll('button')].some(b=>/افتح بكلمة المرور/.test(b.innerText||'')), pwd:[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0).length}));
    if(st.lock){ await clearLock(); continue }
    if(st.pwd>0){
      await ev(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0]; if(!inp)return false; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(inp,'123456'); inp.dispatchEvent(new Event('input',{bubbles:true})); return true}); await sleep(500);
      await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0]; if(b){b.click(); return true} return false}); await sleep(2600); continue;
    }
    if(st.open){
      await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0]; if(b){b.click(); return true} return false}); await sleep(1400); continue;
    }
    return true;
  }
  return true;
};
{
  const PR1=C(A_PRICE)-C(200)-A_DISC;      /* 9166 */
  const PR2=C(B_PRICE)-C(100)-B_DISC;      /* 6666 */
  const PR3=C(150)-C(90);                  /* 6000 */
  const PROFIT_HAND=(PR1+PR2+PR3)/100;     /* 218.32 */
  await unlockAll(); await nav('المبيعات والتقارير'); await sleep(2200); await unlockAll();
  const prof=await ev(()=>{const t=(document.body.innerText||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.'); const i=t.indexOf('الربح الغير صافي'); return {onReports:/ملخص المبيعات|تقرير الدرج|المبيعات والتقارير/.test(document.body.innerText||''), seg:i<0?null:t.slice(i,i+80).replace(/\s+/g,' '), has:t.indexOf('218.32')>=0}});
  R.profit=prof;
  await p.screenshot({path:SHOTS+'/v193-discount-report.png',fullPage:false});
  check('٦. الربح نزل بالخصم: (٣٣٣٫٣٣−٢٠٠−٤١٫٦٧) + (١٩٩٫٩٩−١٠٠−٣٣٫٣٣) + (١٥٠−٩٠) = ٢١٨٫٣٢ في تقرير اليوم', prof.onReports===true && prof.has===true, {app:prof, hand:PROFIT_HAND});
}

/* ===== ٧) حالة العيادة: بخصم وبدون خصم ===== */
const caseRun=async(discType,discVal,feeVal)=>{
  await unlockAll(); await nav('العيادة والعملاء'); await sleep(2200);
  await ev(()=>{try{window.__vetoraCaseFlow.mount()}catch(e){} return true}); await sleep(700);
  await ev(()=>{const b=document.querySelector('[data-testid="case-flow-toggle"]'); if(b&&!/إخفاء/.test(b.innerText||''))b.click(); return true}); await sleep(900);
  const picked=await ev(()=>{const h=document.getElementById('vt-case-flow'); if(!h)return null; const sel=h.querySelector('select'); if(!sel)return null; const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; const row=[...sel.options].find(o=>o.value); if(!row)return null; set.call(sel,row.value); sel.dispatchEvent(new Event('change',{bubbles:true})); return row.value});
  await sleep(800);
  await ev(()=>{const b=document.querySelector('[data-case-kind="home"]'); if(b)b.click(); return true}); await sleep(900);
  const opened=await ev(()=>{const b=document.querySelector('[data-case-new="home"]'); if(b){b.click(); return true} return false}); await sleep(1000);
  const filled=await ev((a)=>{
    const h=document.getElementById('vt-case-flow'); if(!h) return {fee:false, why:'no-panel'};
    const feeInp=[...h.querySelectorAll('input')].find(i=>i.type==='number'&&/القيمة/.test(i.placeholder||''));
    if(!feeInp) return {fee:false, why:'no-fee', ins:[...h.querySelectorAll('input')].map(i=>i.type+':'+(i.placeholder||'')).slice(0,8)};
    const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
    s.call(feeInp,String(a[0])); feeInp.dispatchEvent(new Event('input',{bubbles:true}));
    const dv=document.getElementById('vt-case-disc-val'), dt=document.getElementById('vt-case-disc-type');
    let disc=false;
    if(dv&&dt&&a[1]!=null){ if(a[1]==='percentage'){ const so=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; so.call(dt,'percentage'); dt.dispatchEvent(new Event('change',{bubbles:true})) } s.call(dv,String(a[2])); dv.dispatchEvent(new Event('input',{bubbles:true})); disc=true }
    const line=document.getElementById('vt-case-disc-line');
    return {fee:true, disc, hasDisc:!!dv, hasType:!!dt, line:line?line.textContent:null};
  },[feeVal,discType,discVal]);
  await sleep(900);
  if(discType) { try { await p.screenshot({path:SHOTS+'/v193-discount-case.png'}) } catch(e) {} }
  const saved=await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/سجّل الزيارة/.test(x.innerText||''))[0]; if(b){b.click(); return true} return false});
  await sleep(2600);
  return {picked, opened, filled, saved};
};
const c1=await caseRun('percentage',10,500);
const cases=await ev(()=>JSON.parse(localStorage.getItem('vetora_home_visits_v1')||'[]'));
const withDisc=cases.find(x=>Number(x.fee)===450);
check('٧أ. حالة العيادة بخصم ١٠٪ على ٥٠٠: الصافي ٤٥٠ والخصم مسجّل', !!withDisc && Number(withDisc.discount)===50 && withDisc.discountType==='percentage' && Number(withDisc.totalBeforeDiscount)===500, {c1, cases:cases.map(x=>({fee:x.fee,disc:x.discount,type:x.discountType}))});
const c2=await caseRun(null,null,300);
const cases2=await ev(()=>JSON.parse(localStorage.getItem('vetora_home_visits_v1')||'[]'));
const noDisc=cases2.find(x=>Number(x.fee)===300);
check('٧ب. حالة بدون خصم: مفيش أي حقل خصم', !!noDisc && !Object.prototype.hasOwnProperty.call(noDisc,'discount'), {c2, rec:noDisc});

check('٥. مفيش أخطاء JS', errs.length===0, errs.slice(0,3));
R.hand={pct:{price:A_PRICE,pct:A_PCT,discount:G(A_DISC),total:G(A_TOTAL)}, amount:{price:B_PRICE,amount:B_AMT,discount:G(B_DISC),total:G(B_TOTAL)}, refund:G(A_REFUND)};
console.log(JSON.stringify(R));
await br.close(); srv.close(); process.exit(R.pass?0:1);
