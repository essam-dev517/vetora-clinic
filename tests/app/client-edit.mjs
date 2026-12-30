/* تعديل بيانات العميل من كارت العميل: بيحفظ على نفس الملف (نفس الـid) — مش بيعمل عميل جديد،
 * وبيحافظ على الزيارات والفواتير والمتبقي. تغيير التليفون لرقم عميل تاني بيترفض. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8897), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1400,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const CL1={id:'c1',name:'عميل الاختبار',phone:'01000000000',balanceDue:150,
  pets:[{id:'p1',name:'قطة',type:'قطة',breed:'شيرازي',age:'2',place:'clinic'}],
  visits:[{id:'v1',date:TODAY,time:'10:30',petName:'قطة',visitType:'كشف بيطري',diagnosis:'التهاب أذن',serviceCost:500,paidAmount:350,remainingAmount:150,saleNum:'V-1',services:{},testPrices:{},vaccines:[]},
          {id:'v0',date:TODAY,time:'09:00',petName:'قطة',visitType:'تطعيم',diagnosis:'تطعيم سنوي',serviceCost:300,paidAmount:300,remainingAmount:0,saleNum:'V-0',services:{},testPrices:{},vaccines:[]}]};
const CL2={id:'c2',name:'محمود التاني',phone:'01099998888',balanceDue:0,pets:[{id:'p2',name:'سيمبا',type:'كلب'}],visits:[]};
const openApp=async()=>{
  const p=await br.newPage(); await p.setViewport({width:1400,height:1000});
  p.on('pageerror',e=>{R.errors=(R.errors||[]).concat(String((e&&e.message)||e))});
  await p.evaluateOnNewDocument((TODAY,CL1,CL2)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-clientedit'));
    localStorage.setItem('vetora_offline_dev_v1',JSON.stringify('off-qa-clientedit'));
    localStorage.setItem('vetora_clinic_device_v1',JSON.stringify({deviceId:'off-qa-clientedit',label:'جهاز الاختبار',at:new Date().toISOString(),by:'owner'}));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
    localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
    localStorage.setItem('vetora_inventory_v5',JSON.stringify([]));
    localStorage.setItem('vetora_clients_v5',JSON.stringify([CL1,CL2]));
    localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:30',total:500,paid:350,remaining:150,status:'مكتمل',clientId:'c1',clientName:'عميل الاختبار',paymentMethod:'كاش',payments:[{method:'كاش',amount:350}],items:[{name:'كشف',qty:1,price:500}]}]));
    ['vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5','vetora_home_visits_v1'].forEach(k=>localStorage.setItem(k,'[]'));
    const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
  },TODAY,CL1,CL2);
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
  /* شاشة العيادة والعملاء */
  await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const el=[...document.querySelectorAll('button,a')].filter(x=>t(x).indexOf('العيادة والعملاء')===0&&x.getBoundingClientRect().width>0)[0];
    if(el)el.click()});
  await sleep(2500);
  /* اختيار العميل c1 من القائمة */
  await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const el=[...document.querySelectorAll('button')].filter(x=>t(x).indexOf('عميل الاختبار')===0&&x.getBoundingClientRect().width>0)[0];
    if(el)el.click()});
  await sleep(1500);
  return p;
};
const readClients=(p)=>p.evaluate(()=>JSON.parse(localStorage.getItem('vetora_clients_v5')||'[]'));
const readSales=(p)=>p.evaluate(()=>JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]'));
const setInput=(p,label,value)=>p.evaluate((label,value)=>{
  const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
  const lab=[...document.querySelectorAll('label')].filter(e=>t(e).indexOf(label)===0)[0];
  if(!lab) return false;
  const box=lab.parentElement;
  const inp=box&&box.querySelector('input');
  if(!inp) return false;
  const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  set.call(inp,value); inp.dispatchEvent(new Event('input',{bubbles:true}));
  return true;
},label,value);
const submitEdit=(p)=>p.evaluate(()=>{
  const f=[...document.querySelectorAll('form')].filter(x=>(x.innerText||'').indexOf('حفظ التعديل')>=0)[0];
  if(!f) return false;
  f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  return true;
});

/* ١) زرار التعديل موجود على كارت العميل، والفورم بيفتح بالبيانات الحالية */
{
  const p=await openApp();
  await fixtureCheck(p, R, 'client-edit');
  const btn=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const b=[...document.querySelectorAll('button')].filter(x=>t(x)==='تعديل بيانات العميل'&&x.getBoundingClientRect().width>0)[0];
    if(!b) return null; b.click(); return t(b)});
  await sleep(800);
  const pre=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const f=[...document.querySelectorAll('form')].filter(x=>t(x).indexOf('حفظ التعديل')>=0)[0];
    if(!f) return null;
    const ins=[...f.querySelectorAll('input')];
    return {title:(document.body.innerText.indexOf('تعديل بيانات العميل')>=0), n:ins.length, vals:ins.map(i=>i.value)}});
  check('زرار «تعديل بيانات العميل» موجود على الكارت', !!btn, String(btn));
  check('الفورم بيفتح بالاسم والتليفون الحاليين', !!pre&&pre.vals[0]==='عميل الاختبار'&&pre.vals[1]==='01000000000', JSON.stringify(pre));

  /* ٢) تغيير الاسم والتليفون: نفس الملف، الزيارات والفواتير والمتبقي زي ما هي */
  await setInput(p,'اسم العميل','عميل بعد التعديل');
  await setInput(p,'رقم الهاتف','01111111111');
  await sleep(300);
  const submitted=await submitEdit(p);
  await sleep(1500);
  const cs=await readClients(p), sl=await readSales(p);
  const c1=cs.find(c=>c.id==='c1'), c2=cs.find(c=>c.id==='c2');
  check('الحفظ اتنفذ (فورم التعديل اتسلّم)', submitted===true, String(submitted));
  check('مفيش عميل جديد اتزاد — العدد لسه ٢', cs.length===2, JSON.stringify(cs.map(c=>({id:c.id,name:c.name,phone:c.phone}))));
  check('نفس ملف العميل (نفس الـid) والاسم اتغيّر', !!c1&&c1.id==='c1'&&c1.name==='عميل بعد التعديل', JSON.stringify(c1&&{id:c1.id,name:c1.name}));
  check('التليفون اتغيّر على نفس الملف', !!c1&&c1.phone==='01111111111', c1&&c1.phone);
  check('الزيارات زي ما هي (٢ زيارات بنفس التفاصيل)', !!c1&&(c1.visits||[]).length===2&&c1.visits[0].diagnosis==='التهاب أذن'&&c1.visits[1].saleNum==='V-0', JSON.stringify((c1&&c1.visits||[]).map(v=>v.diagnosis)));
  check('المتبقي زي ما هو (١٥٠)', !!c1&&Number(c1.balanceDue||0)===150, String(c1&&c1.balanceDue));
  check('الحيوانات زي ما هي', !!c1&&(c1.pets||[]).length===1&&c1.pets[0].name==='قطة', JSON.stringify(c1&&c1.pets));
  check('الفاتورة لسه مربوطة بنفس العميل', sl.length===1&&sl[0].clientId==='c1'&&Number(sl[0].total)===500, JSON.stringify(sl.map(s=>({id:s.id,clientId:s.clientId,total:s.total}))));
  check('العميل التاني ما اتلمسش', !!c2&&c2.name==='محمود التاني'&&c2.phone==='01099998888', JSON.stringify(c2&&{name:c2.name,phone:c2.phone}));
  const header=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    return (document.body.innerText.indexOf('عميل بعد التعديل')>=0)});
  check('الكارت بيعرض الاسم الجديد', header===true, String(header));
  await p.screenshot({path:SHOTS+'/client-edit.png'});

  /* ٣) رقم عميل تاني: بيترفض ومفيش تكرار */
  await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const b=[...document.querySelectorAll('button')].filter(x=>t(x)==='تعديل بيانات العميل'&&x.getBoundingClientRect().width>0)[0];
    if(b)b.click()});
  await sleep(800);
  const setDup=await setInput(p,'رقم الهاتف','01099998888');
  await sleep(200);
  const formVals=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const f=[...document.querySelectorAll('form')].filter(x=>t(x).indexOf('حفظ التعديل')>=0)[0];
    return f?[...f.querySelectorAll('input')].map(i=>i.value):null});
  check('الفورم اتفتح تاني والقيمة اللي كتبتها وصلت للحقل', setDup===true&&!!formVals&&formVals[1]==='01099998888', JSON.stringify({setDup,formVals}));
  await submitEdit(p);
  await sleep(600);
  const cs2=await readClients(p); const c1b=cs2.find(c=>c.id==='c1');
  const toast=await p.evaluate(()=>{const t=document.getElementById('vt-app-toast'); const body=document.body.innerText;
    return {has:!!t&&(t.innerText||'').indexOf('مسجل بالفعل')>=0, body:body.indexOf('مسجل بالفعل')>=0}});
  check('رقم عميل تاني بيترفض برسالة واضحة', toast.has||toast.body, JSON.stringify(toast));
  check('بعد الرفض التليفون ما اتغيّرش ومفيش تكرار', cs2.length===2&&!!c1b&&c1b.phone==='01111111111', JSON.stringify(cs2.map(c=>({id:c.id,phone:c.phone}))));

  /* ٤) اسم فاضي: ممنوع */
  await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const b=[...document.querySelectorAll('button')].filter(x=>t(x)==='تعديل بيانات العميل'&&x.getBoundingClientRect().width>0)[0];
    if(b)b.click()});
  await sleep(800);
  const setEmpty=await setInput(p,'اسم العميل','   ');
  await sleep(200);
  const formVals2=await p.evaluate(()=>{const t=(el)=>(el.innerText||'').replace(/\s+/g,' ').trim();
    const f=[...document.querySelectorAll('form')].filter(x=>t(x).indexOf('حفظ التعديل')>=0)[0];
    return f?[...f.querySelectorAll('input')].map(i=>i.value):null});
  check('اسم فاضي: الحقل فعلًا فاضي قبل الحفظ', setEmpty===true&&!!formVals2&&String(formVals2[0]).trim()==='', JSON.stringify({setEmpty,formVals2}));
  await submitEdit(p);
  await sleep(1200);
  const cs3=await readClients(p); const c1c=cs3.find(c=>c.id==='c1');
  check('اسم فاضي مش بيتمسح بيه اسم العميل', !!c1c&&c1c.name==='عميل بعد التعديل', JSON.stringify(c1c&&c1c.name));
  await p.close();
}
check('no page errors', !(R.errors&&R.errors.length), R.errors||[]);
await br.close(); srv.close();
delete R.errors;
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
