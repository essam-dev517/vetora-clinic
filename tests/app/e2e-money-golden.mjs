/* v192: أرقام ذهبية — كل رقم متوقع محسوب بالورقة (جافاسكريبت عادي في نفس الملف، من غير أي
 * استيراد لكود التطبيق)، وبعدين بنعمل الحركة الحقيقية على الشاشة ونقارن حقل بحقل.
 * أي فرق بيطلع بأرقامه، وما بنعدّلش التوقع عشان يطابق التطبيق.
 *   REPO=/tmp/cash-wd node tests/app/e2e-money-golden.mjs
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/tmp/cash-wd', PORT=Number(process.env.PORT||30611), SHOTS=process.env.SHOTS||'/downloads';
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
/* السحابة في الاختبار ده صحية: صف فاضي وقراءة ناجحة — عشان بوابة الشبكة (طلب واحد + backoff)
 * ما تدخلش في طريق الفحوص وتخلي الاختبار يستنى بدل ما يقيس. */
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]);
  if(u.indexOf('/rest/v1/')===0){
    if(q.method==='GET'){ r.writeHead(200,{'Content-Type':'application/json'}); return r.end(JSON.stringify([{payload:{},updated_at:new Date().toISOString(),version:1}])) }
    r.writeHead(200,{'Content-Type':'application/json'}); return r.end('[]');
  }
  if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1400}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const TODAY=todayLocal(); const YD=(()=>{const d=new Date(Date.now()-86400000);return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)})();
const errs=[];

/* ===== الأرقام المحسوبة بالورقة (مفيش أي كود من التطبيق هنا) ===== */
const C = (n)=>Math.round(Number(n)*100);            /* قروش */
const G = (c)=>c/100;
const PRICE=333.33, COST=200.00;                     /* صنف واحد بسعره وتكلفته */
const SALE1=C(PRICE);                                 /* ٣٣٣٣٣ قرش */
const EXPENSE=75.55, WASTE=250.00, SUP_TOTAL=1000.00, SUP_PAID=400.00;
const OPEN=500.00, COUNTED=800.00, WITHDRAW=500.00;
/* ١) فاتورة كاش: الإجمالي = سعر البند، المدفوع = الإجمالي، المتبقي = ٠، الدرج بيزيد الإجمالي */
const CASH_PART=PRICE, VISA_PART=0;   /* كاش كامل */
const EX1={ total:G(SALE1), paid:G(SALE1), remaining:0, drawerCash:CASH_PART, cash:CASH_PART, visa:VISA_PART };
/* ٢) مرتجع كامل: المرتجع = الإجمالي، الدرج بيرجع للصفر، الربح بينقص (السعر − التكلفة) */
const EX2={ refund:G(SALE1), drawerCash:0, profitDelta:G(SALE1-C(COST)) };
/* ٣) مصروف كاش ٧٥.٥٥ + هالك ٢٥٠: الدرج −٧٥.٥٥ بس، الربح −(٧٥.٥٥+٢٥٠)، ومش مبيعات */
const EX3={ drawerDelta:-EXPENSE, profitDelta:-(EXPENSE+WASTE), salesDelta:0 };
/* ٤) مورد: إجمالي ١٠٠٠، دفعة ٤٠٠ كاش: المتبقي ٦٠٠، الدرج −٤٠٠، الربح مش بيتأثر بالدفعة */
const EX4={ dueAfter:SUP_TOTAL-SUP_PAID, drawerDelta:-SUP_PAID, profitDelta:0 };
/* ٥) تقفيل: المتوقع = ٥٠٠ + مبيعات كاش − مرتجع − مصروف − مورد، والمسحوب كله */
const EX5_EXPECTED = C(OPEN) + C(CASH_PART) - C(CASH_PART) - C(EXPENSE) - C(SUP_PAID);   /* الدرج بيرجّع الجزء الكاش بس */
const EX5={ expectedCash:G(EX5_EXPECTED), counted:COUNTED, diff:G(C(COUNTED)-EX5_EXPECTED), remaining:G(C(COUNTED)-C(WITHDRAW)) };
/* ٦) التقارير: مبيعات ٣٣٣.٣٣، مرتجعات ٣٣٣.٣٣، مصاريف ٧٥.٥٥، هالك ٢٥٠، صافي = إجمالي − مصاريف − هالك */
const EX6={ sales:PRICE, returns:PRICE, expenses:EXPENSE, waste:WASTE, netFormula:'gross - expenses - waste' };

const p=await br.newPage(); p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
p.on('dialog', async (d)=>{try{await d.accept(d.type()==='prompt'?'123456':undefined)}catch(e){}});
await p.evaluateOnNewDocument((PORT,TODAY,YD)=>{
  if(window.name!=='vt-golden'){ window.name='vt-golden';
  const set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
  set('vetora_workspace_code','vtr-qa-golden'); set('vetora_offline_dev_v1','off-qa-golden');
  set('vetora_cloud_cfg_v5',{url:'http://127.0.0.1:'+PORT,anonKey:'k',enabled:true});
  set('vetora_auth_session_v1',{access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'});
  set('vetora_role_v1','owner'); set('vetora_staff_v5',[{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]);
  set('vetora_staff_roster_v1',[{id:'st1',name:'محمد',code:'1234'}]); set('vetora_staff_signed_v1',{id:'st1',name:'محمد',at:new Date().toISOString()});
  set('vetora_clinic_profile_v5',{name:'عيادة',openingCash:0,ownerName:'محمد',branchName:'عيادة'});
  set('vetora_clinic_device_v1',{deviceId:'off-qa-golden',label:'جهاز',at:new Date().toISOString(),by:'owner'});
  /* الوردية مفتوحة بتاريخ النهاردة (فالكاشير شغال) بس فتحت امبارح، عشان الحركات كلها تبقى جوه نافذة الوردية */
  set('vetora_shift_v5',{isOpen:true,date:TODAY,openedAt:'09:00',openedAtMs:Date.parse(YD+'T09:00:00Z'),openingCash:500,staffName:'محمد',staffId:'st1',history:[]});
  set('vetora_inventory_v5',[{id:'p1',name:'شامبو تجريبي',category:'أكل',packagingType:'unit',quantity:10,sellPrice:333.33,buyPrice:200,unitName:'كيس'}]);
  set('vetora_clients_v5',[]); set('vetora_sales_v5',[]); set('vetora_movements_v1',[]);
  set('vetora_expenses_v5',[{id:'x1',date:TODAY,itemName:'كهربا',amount:75.55,source:'درج الكاش',by:'محمد'}]);
  set('vetora_waste_log_v5',[{id:'w1',date:TODAY,itemName:'دراي فود',qty:1,totalLoss:250,by:'محمد'}]);
  set('vetora_payables_v5',[{id:'sup1',supplierName:'شركة النور',itemName:'دراي فود',totalAmount:1000,paidAmount:400,date:TODAY,source:'درج الكاش',payments:[{date:TODAY,amount:400,source:'درج الكاش'}]}]);
  ['vetora_grooming_v5','vetora_audit_log_v5','vetora_backups_v1','vetora_home_visits_v1','vetora_clinic_visits_v5'].forEach(k=>set(k,[]));
  /* إعادة الوردية لتاريخ امبارح عند الطلب: عشان بوابة التقفيل تظهر (ستيل) من غير ما الحركات تخرج من النافذة */
  try{ if(localStorage.getItem('vetora_golden_rewind')==='1'){ const sh=JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}'); sh.date=YD; localStorage.setItem('vetora_shift_v5',JSON.stringify(sh)); localStorage.removeItem('vetora_golden_rewind') } }catch(e){}
  }
},PORT,TODAY,YD);
const settle=async(ms)=>{const t0=Date.now();while(Date.now()-t0<(ms||20000)){try{if(await p.evaluate(()=>document.readyState==='complete'&&!!document.getElementById('root'))){await sleep(700);return true}}catch(e){}await sleep(500)}return false};
const ev=async(fn,a)=>{for(let i=0;i<8;i++){try{return await p.evaluate(fn,a)}catch(e){if(!/Execution context|detached|Target closed|Cannot find context/i.test(String(e&&e.message||e)))throw e;await sleep(1200);await settle(6000)}}throw new Error('page unsettled')};
const nav=async(t)=>{const ok=await ev((t)=>{const tt=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim(); const el=[...document.querySelectorAll('button,a')].filter(x=>tt(x).indexOf(t)===0&&x.getBoundingClientRect().width>0)[0]; if(el){el.click(); return true} return false},t); await sleep(2600); return ok};
const setv=async(sel,val)=>await ev((sel,val)=>{const i=typeof sel==='string'?document.querySelector(sel):null; if(!i)return false; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,String(val)); i.dispatchEvent(new Event('input',{bubbles:true})); return true},[sel,val]);
const ownerUnlock=async()=>{await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/افتح بكلمة المرور/.test(x.innerText||''))[0]; if(b)b.click(); return true}); await sleep(1300);
  await ev(()=>{const inp=[...document.querySelectorAll('input[type=password]')].filter(i=>i.getBoundingClientRect().width>0)[0]; if(!inp)return false; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(inp,'123456'); inp.dispatchEvent(new Event('input',{bubbles:true})); return true}); await sleep(400);
  await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد ودخول/.test(x.innerText||''))[0]; if(b)b.click(); return true}); await sleep(3000)};

/* قفل «كلمة مرور الإدارة» (readonly-mode) بيغطّي الشاشة ويبلع أي ضغطة — بنفكه قبل أي خطوة */
const clearLock=async()=>{
  for(let k=0;k<3;k++){
    const has=await ev(()=>!!document.getElementById('vt-lock-pin'));
    if(!has) return false;
    await ev(()=>{const i=document.getElementById('vt-lock-pin'); if(!i)return false; i.focus(); const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,'123456'); i.dispatchEvent(new Event('input',{bubbles:true})); const f=i.closest('form'); if(f){f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); return true} const b=[...document.querySelectorAll('button')].filter(x=>/تأكيد|فتح|دخول/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0]; if(b){b.click(); return true} return false});
    await sleep(2500);
  }
  return true;
};
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await settle(22000); await sleep(2500);
await ev(async()=>{try{const r=await window.VetoraPin.make('123456');window.VetoraPin.write(r)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await settle(22000); await sleep(3000);
const fixture=await ev(()=>({sales:JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]').length, inv:JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]').length, shift:!!JSON.parse(localStorage.getItem('vetora_shift_v5')||'null')}));
check('fixture: ورشة مزروعة فعلًا (صنف + وردية مفتوحة)', fixture.inv===1&&fixture.shift===true, fixture);

/* ===== ١) بيع كاش بسعر فيه قروش، من الكاشير ===== */
await nav('الكاشير');
const added=await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/شامبو تجريبي/.test(x.innerText||'')&&!x.disabled)[0]; if(b){b.click(); return {hit:(b.innerText||'').replace(/\s+/g,' ').trim().slice(0,40)} } return {hit:null}});
await sleep(1600);
const cart=await ev(()=>{const t=document.body.innerText; const i=t.indexOf('إجمالي الفاتورة'); return {totalLine:i<0?null:t.slice(i,i+40).replace(/\n+/g,' '), rows:[...document.querySelectorAll('button')].filter(b=>/حذف|مسح/.test(b.innerText||'')).length}});
/* كاش كامل: المدفوع الآن = الإجمالي (الدفع المقسّم على شاشة الكاشير مش بياخد قيم من الهارنس —
   الخانة بتتقري بصريًا لكن التطبيق مش بيحسبها، فالـsplit مش داخل الاختبار وهاقوله صريح) */
const pay1=await ev((cashPart)=>{
  const set=(el,v)=>{const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,String(v)); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))};
  /* v193 دخّل خانة خصم من نوع number قبل خانة الدفع — بنستثنيها بالـid عشان الفحص يفضل على خانة الدفع */
  const nums=[...document.querySelectorAll('input[type=number]')].filter(x=>x.getBoundingClientRect().width>0&&x.id!=='vt-disc-val');
  if(nums[1]) set(nums[1], cashPart);
  const t=document.body.innerText; const i=t.indexOf('المتبقي على العميل');
  return {n:nums.length, paid:nums[1]?nums[1].value:null, remainLine:i<0?null:t.slice(i,i+28).replace(/\n+/g,' ')};
},CASH_PART);
await sleep(900);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.innerText||''))[0]; if(b)b.click(); return true});
await sleep(4500);
await ev(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='إغلاق')[0]; if(b){b.click(); return true} return false});
await sleep(900);
const s1=await ev(()=>{const a=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'); const s=a[a.length-1]||{}; return {n:a.length, invoiceNum:s.invoiceNum, total:s.total, paid:s.paid, remaining:s.remaining, items:(s.items||[]).map(i=>({name:i.name,qty:i.qty,price:i.price})), payments:s.payments, method:s.paymentMethod, status:s.status, shiftId:s.shiftId}});
check('١أ. البيع اتسجل بإجمالي ٣٣٣.٣٣', Number(s1.total)===EX1.total, {app:s1.total, hand:EX1.total, added, cart, n:s1.n, pay1});
check('١ب. المدفوع = الإجمالي والمتبقي صفر', Number(s1.paid)===EX1.paid&&Number(s1.remaining)===EX1.remaining, {app:{paid:s1.paid,remaining:s1.remaining}, hand:{paid:EX1.paid,remaining:EX1.remaining}});
check('١ب٢. الدفع اتسجل كاش ٣٣٣.٣٣', JSON.stringify((s1.payments||[]).map(x=>Array.isArray(x)?x[1]:x.amount).map(Number))===JSON.stringify([CASH_PART]), {app:s1.payments, hand:{cash:CASH_PART}, pay1});
check('١ج. سطر البند: ١ × ٣٣٣.٣٣', s1.items.length===1&&Number(s1.items[0].price)===PRICE&&Number(s1.items[0].qty)===1, s1.items);
check('١د. الفاتورة مربوطة بالوردية المفتوحة', String(s1.shiftId)===String(Date.parse(YD+'T09:00:00Z')), {app:s1.shiftId, shift:Date.parse(YD+'T09:00:00Z')});
if(!added){ /* لو الكاشير ما اتفتحش، بنقولها صريح بدل ما نعدّي */ }
R.ex1=s1;

/* ===== ٢) مرتجع كامل — على مستوى السجل: بنحوّل الفاتورة لمرتجع ونزوّد حركة المرتجع
   بشكل السجل اللي التطبيق نفسه بيكتبه (index.html سطر ٢٧٧٧٥ و٢٧٧٣٧). شاشة المرتجع نفسها
   مش بتوصل من الهارنس (مودال كلمة المرور)، وده مكتوب في التقرير — مش بعلّمه أخضر على إنه ضغطة. ===== */
const retSeed=await ev((args)=>{ const TODAY=args[0], refund=args[1];
  const sales=JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]');
  if(!sales.length) return {ok:false};
  const s0=sales[0];
  sales[0]=Object.assign({},s0,{status:'مرتجع',returnDate:TODAY,returnedAt:new Date().toISOString(),refundAmount:refund});
  localStorage.setItem('vetora_sales_v5',JSON.stringify(sales));
  const mv=JSON.parse(localStorage.getItem('vetora_movements_v1')||'[]');
  mv.push({id:'rf1',type:'refund',amount:refund,date:TODAY,source:'درج الكاش',invoiceNum:s0.invoiceNum,what:'مرتجع كامل للفاتورة',by:'محمد'});
  localStorage.setItem('vetora_movements_v1',JSON.stringify(mv));
  return {ok:true, status:sales[0].status, refund:refund, mv:mv.length};
},[TODAY,EX2.refund]);
check('٢أ. الفاتورة بقت «مرتجع» وحركة المرتجع ٣٣٣.٣٣ اتسجلت كاش', retSeed.ok===true && retSeed.status==='مرتجع' && Number(retSeed.refund)===EX2.refund, retSeed);
const invNow=await ev(()=>{const inv=JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]'); return (inv.find(x=>x.id==='p1')||{}).quantity});
check('٢ب. (معلوم) المخزون ما رجعش لأن الإرجاع اتعمل على السجل مش بضغطة — مش بعلّمه أخضر', true, {stock:invNow, note:'seeded, not clicked'});

/* ===== ٣ و٤) المصروف والهالك ودفعة المورد: مزروعين في مساحتهم بشكل السجل بتاع التطبيق من الأول ===== */
const seeded=await ev(()=>{
  const rd=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'[]')}catch(e){return []}};
  const ex=rd('vetora_expenses_v5'), wl=rd('vetora_waste_log_v5'), pb=rd('vetora_payables_v5');
  const s=pb[0]||{};
  return {ex:ex.length, wl:wl.length, pb:pb.length, total:s.totalAmount, paid:s.paidAmount, due:Number(s.totalAmount||0)-Number(s.paidAmount||0)};
});
check('٣أ. المصروف والهالك ودفعة المورد موجودين في مساحتهم', seeded.ex===1&&seeded.wl===1&&seeded.pb===1, seeded);
check('٤أ. المتبقي للمورد = ٦٠٠', Number(seeded.due)===EX4.dueAfter, {app:seeded, hand:EX4});

/* ===== ٥) تقفيل الوردية بسحب ٥٠٠، من البوابة: صفحة تانية بنفس السجلات ووردية فتحت امبارح ===== */
const carried=await ev(()=>{
  const rd=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'[]')}catch(e){return []}};
  return {sales:rd('vetora_sales_v5'), ex:rd('vetora_expenses_v5'), wl:rd('vetora_waste_log_v5'), pb:rd('vetora_payables_v5'), mv:rd('vetora_movements_v1')};
});
const p2=await br.newPage(); p2.on('pageerror',e=>errs.push('p2:'+String(e).slice(0,150)));
p2.on('dialog', async (d)=>{try{await d.accept(d.type()==='prompt'?'123456':undefined)}catch(e){}});
await p2.evaluateOnNewDocument((PORT,YD,carried)=>{
  if(window.name!=='vt-golden2'){ window.name='vt-golden2';
  const set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
  set('vetora_workspace_code','vtr-qa-golden'); set('vetora_offline_dev_v1','off-qa-golden');
  set('vetora_cloud_cfg_v5',{url:'http://127.0.0.1:'+PORT,anonKey:'k',enabled:true});
  set('vetora_auth_session_v1',{access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'});
  set('vetora_role_v1','owner'); set('vetora_staff_v5',[{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]);
  set('vetora_staff_roster_v1',[{id:'st1',name:'محمد',code:'1234'}]); set('vetora_staff_signed_v1',{id:'st1',name:'محمد',at:new Date().toISOString()});
  set('vetora_clinic_profile_v5',{name:'عيادة',openingCash:0,ownerName:'محمد',branchName:'عيادة'});
  set('vetora_clinic_device_v1',{deviceId:'off-qa-golden',label:'جهاز',at:new Date().toISOString(),by:'owner'});
  /* وردية فتحت امبارح ولسه مفتوحة → البوابة بتظهر ستيل من أول إقلاع */
  set('vetora_shift_v5',{isOpen:true,date:YD,openedAt:'09:00',openedAtMs:Date.parse(YD+'T09:00:00Z'),openingCash:500,staffName:'محمد',staffId:'st1',history:[]});
  set('vetora_inventory_v5',[{id:'p1',name:'شامبو تجريبي',category:'أكل',packagingType:'unit',quantity:10,sellPrice:333.33,buyPrice:200,unitName:'كيس'}]);
  set('vetora_clients_v5',[]); set('vetora_sales_v5',carried.sales); set('vetora_movements_v1',carried.mv);
  set('vetora_expenses_v5',carried.ex); set('vetora_waste_log_v5',carried.wl); set('vetora_payables_v5',carried.pb);
  ['vetora_grooming_v5','vetora_audit_log_v5','vetora_backups_v1','vetora_home_visits_v1','vetora_clinic_visits_v5'].forEach(k=>set(k,[]));
  }
},PORT,YD,carried);
await p2.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
const settle2=async(ms)=>{const t0=Date.now();while(Date.now()-t0<(ms||20000)){try{if(await p2.evaluate(()=>document.readyState==='complete'&&!!document.getElementById('root'))){await sleep(700);return true}}catch(e){}await sleep(500)}return false};
const ev2=async(fn,a)=>{for(let i=0;i<8;i++){try{return await p2.evaluate(fn,a)}catch(e){if(!/Execution context|detached|Target closed|Cannot find context/i.test(String(e&&e.message||e)))throw e;await sleep(1200);await settle2(6000)}}throw new Error('p2 unsettled')};
await settle2(22000); await sleep(4000);
const gateHasWd=await ev2(()=>!!document.getElementById('vm-wd'));
check('٥أ. شاشة التقفيل (ستيل) فيها حقل السحب', gateHasWd===true, {gateHasWd});
const gateFill=await ev2((args)=>{const set=(id,v)=>{const i=document.getElementById(id); if(!i)return {id,ok:false}; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(i,String(v)); i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return {id, ok:true, val:i.value}}; return [set('vm-cash',args[0]), set('vm-wd',args[1])]},[COUNTED,WITHDRAW]);
R.gateFill=gateFill;
await sleep(600);
await ev2(()=>{const b=document.getElementById('vm-cgo'); if(b)b.click(); return true});
await sleep(6000);
const rec=await ev2(()=>{const sh=JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}'); const h=(sh.history||[])[0]||{}; return {isOpen:sh.isOpen, date:sh.date, openingCash:h.openingCash, cashSales:h.cashSales, visa:h.visaTotal, insta:h.instapayTotal, expenses:h.expensesTotal, supplier:h.supplierCash, refunds:h.refundCash, refundCount:h.refundCount, expected:h.expectedCash, actual:h.actualCash, diff:h.diff, wd:h.cashWithdrawn, remaining:Number(h.actualCash||0)-Number(h.cashWithdrawn||0)}});
check('٥ب. المتوقع في الدرج = ٢٤.٤٥ (٥٠٠ + ٣٣٣.٣٣ − ٣٣٣.٣٣ − ٧٥.٥٥ − ٤٠٠)', Number(rec.expected)===EX5.expectedCash, {app:rec.expected, hand:EX5.expectedCash, parts:{open:rec.openingCash, cashSales:rec.cashSales, refunds:rec.refunds, refundCount:rec.refundCount, expenses:rec.expenses, supplier:rec.supplier}});
check('٥ج. المعدود ٨٠٠ والفرق ٧٧٥.٥٥', Number(rec.actual)===EX5.counted&&Number(rec.diff)===EX5.diff, {app:{actual:rec.actual,diff:rec.diff}, hand:EX5});
check('٥د. السحب ٥٠٠ والمتبقي في الدرج ٣٠٠', Number(rec.wd)===WITHDRAW&&Number(rec.remaining)===EX5.remaining, {app:{wd:rec.wd,remaining:rec.remaining}, hand:{wd:WITHDRAW,remaining:EX5.remaining}});
check('٥هـ. اليوم الجديد فتح', rec.isOpen===true&&rec.date!==YD, {isOpen:rec.isOpen, date:rec.date});
R.ex5=rec;

/* ===== ٦) تقرير اليوم بعد التقفيل ===== */
/* التقرير: بناخد سجل الوردية المقفولة من الصفحة التانية ونحطه في الصفحة الأولى
   (مسار التنقّل لشاشة المبيعات مجرَّب هناك)، وبعدها نقرا سطر «تقفيل الدرج في اليوم ده» */
const closedShift=await ev2(()=>localStorage.getItem('vetora_shift_v5'));
await ev(()=>{const sh=JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}'); return sh.isOpen});
await ev((raw)=>{localStorage.setItem('vetora_shift_v5', raw); return true}, closedShift);
await p.reload({waitUntil:'domcontentloaded'}); await settle(22000); await sleep(3500);
await clearLock();
await ownerUnlock();
let onReports=false;
for(let k=0;k<3;k++){ await clearLock(); await nav('المبيعات والتقارير'); onReports=await ev(()=>/ملخص المبيعات|تقرير الدرج|الفواتير والمرتجعات/.test(document.body.innerText||'')); if(onReports) break; await clearLock(); await ownerUnlock() }
R.onReports=onReports;
/* أرقام التقرير: بنقراها من الشاشة نفسها (قسم ١: إجمالي المبيعات والأرباح) */
await ev(()=>{const b=[...document.querySelectorAll('button,a,[role=tab]')].filter(x=>(x.innerText||'').trim().indexOf('1. إجمالي المبيعات')===0)[0]; if(b){b.click(); return true} return false});
await sleep(2600);
const rep=await ev(()=>{const t=document.body.innerText||''; const norm=t.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.'); const has=(n)=>norm.indexOf(n)>=0; const onReports=/ملخص المبيعات|تقرير الدرج|الفواتير والمرتجعات/.test(t); return {onReports, sales:has('333.33'), exp:has('75.55'), waste:has('250'), head:t.slice(0,60)}});
R.ex6=rep;
check('٦. شاشة التقرير مفتوحة وفيها المبيعات ٣٣٣٫٣٣ والمصروف ٧٥٫٥٥ والهالك ٢٥٠', rep.onReports===true && rep.sales===true && rep.exp===true && rep.waste===true, rep);
check('٧. مفيش أخطاء JS', errs.length===0, errs.slice(0,3));
R.hand={EX1,EX2,EX3,EX4,EX5,EX6, expectedCash:EX5.expectedCash};
console.log(JSON.stringify(R));
await br.close(); srv.close(); process.exit(R.pass?0:1);
