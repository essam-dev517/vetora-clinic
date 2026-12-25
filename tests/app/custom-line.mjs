import { todayLocal } from './lib/today.mjs';
/* البند المخصص في الكاشير: السعر لازم أكبر من صفر، وكل بند مخصص بيتسجل في سجل الرقابة (info)،
 * وبند صنفه مش موجود في المخزن بيتوقف قبل الإصدار (وفحص النقص بيتلف على السلة مش على المخزن).
 * الجزء التاني بيقيس دالة __shortages من نفس الملف اللي بينزل (index.html) مش من نسخة في التست.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8809), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const p=await br.newPage();
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
await p.evaluateOnNewDocument((TODAY)=>{ localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-cl')); localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false})); localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'})); localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedBy:'محمد',history:[]}));
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([
    {id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:5,sellPrice:100,buyPrice:60,unitName:'كيس'},
    {id:'p2',name:'شامبو',category:'أكل',packagingType:'unit',quantity:2,sellPrice:50,buyPrice:30,unitName:'زجاجة'}]));
  localStorage.setItem('vetora_sales_v5',JSON.stringify([]));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([]));
  localStorage.setItem('vetora_audit_log_v5',JSON.stringify([]));
  /* ownerName موجود → شاشة إعداد العيادة (first-run) مش هتفتح فوق الكاشير */
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',brandName:'عيادة الاختبار'}));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'custom-line');
await sleep(2800);

/* فتح شاشة الكاشير */
const nav = await p.evaluate(()=>{
  const b=[...document.querySelectorAll('button,a')].filter(x=>/الكاشير/.test(x.textContent||''))[0];
  if(!b) return false; b.click(); return true;
});
check('شاشة الكاشير اتفتحت', nav, 'زر «الكاشير (POS)»');
await sleep(900);
const cover = await p.evaluate(()=>{ const b=document.body.innerText||''; return /إعداد العيادة/.test(b)&&/خطوة ١ من ٣/.test(b) });
check('مفيش شاشة إعداد فوق الكاشير', cover===false, 'إعداد العيادة ظاهرة='+cover);

/* أدوات الصفحة: كتابة في حقول React وقراءة السلة/السجل */
const setField = (ph,v)=>p.evaluate((ph,v)=>{
  const el=[...document.querySelectorAll('input')].filter(i=>String(i.placeholder||'').indexOf(ph)>=0)[0];
  if(!el) return false;
  const d=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  d.call(el,String(v)); el.dispatchEvent(new Event('input',{bubbles:true})); return true;
},ph,v);
const addCustom = async (name,price)=>{
  await setField('خدمة مخصصة',name);
  await setField('السعر',price);
  return p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/^\s*\+\s*أضف\s*$/.test(x.textContent||''))[0]; if(!b) return false; b.click(); return true });
};
const toast = ()=>p.evaluate(()=>document.body.innerText);
/* علامة السلة الفاضية: زرار الإتمام معطّل؛ والسلة اللي فيها بند: معطّل=لا + الإجمالي ظاهر */
const issueBtn = ()=>p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.textContent||''))[0]; return b?{found:true,disabled:!!b.disabled}:{found:false} });
const totalShown = ()=>p.evaluate(()=>{ const s=[...document.querySelectorAll('span')].filter(x=>/^\s*إجمالي الفاتورة:?\s*$/.test(x.textContent||''))[0]; if(!s) return ""; const box=s.parentElement&&s.parentElement.parentElement?s.parentElement.parentElement:s.parentElement; return box?box.innerText:"" });
const audit = ()=>p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('vetora_audit_log_v5')||'[]') }catch(e){ return [] } });
const stock = ()=>p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('vetora_inventory_v5')||'[]') }catch(e){ return [] } });

/* ١) سعر صفر */
check('حقل البند المخصص موجود', await setField('خدمة مخصصة','سونار'), 'خانة الاسم');
await setField('السعر','0');
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/^\s*\+\s*أضف\s*$/.test(x.textContent||''))[0]; b&&b.click() });
await sleep(500);
let t1=await toast();
check('سعر صفر: اترفض برسالة واضحة', /السعر لازم يكون أكبر من صفر/.test(t1), t1.split('\n').filter(x=>/صفر/.test(x)).join(' | ').slice(0,160));
check('سعر صفر: السلة لسه فاضية', (await issueBtn()).disabled===true, JSON.stringify(await issueBtn()));
check('سعر صفر: مفيش سطر في السجل', (await audit()).length===0, JSON.stringify((await audit()).length));

/* ٢) سعر سالب */
await setField('السعر','-50');
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/^\s*\+\s*أضف\s*$/.test(x.textContent||''))[0]; b&&b.click() });
await sleep(500);
let t2=await toast();
check('سعر سالب: اترفض', /السعر لازم يكون أكبر من صفر/.test(t2), '');
check('سعر سالب: السلة لسه فاضية', (await issueBtn()).disabled===true, JSON.stringify(await issueBtn()));

/* ٣) سعر صحيح */
await setField('السعر','250');
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/^\s*\+\s*أضف\s*$/.test(x.textContent||''))[0]; b&&b.click() });
await sleep(700);
const ib=await issueBtn(), tot=await totalShown();
check('سعر صحيح: السلة بقت فيها بند والإجمالي 250', ib.found===true&&ib.disabled===false&&/٢٥٠|250/.test(tot), JSON.stringify(ib)+' | '+String(tot).replace(/\n/g,' '));
const a3=await audit();
const e3=a3[0]||{};
check('سعر صحيح: سطر واحد في سجل الرقابة', a3.length===1, JSON.stringify(a3.length));
check('السجل: نوع الحركة «بند مخصص»', e3.actionType==='بند مخصص', String(e3.actionType));
check('السجل: الدرجة info مش warning', e3.severity==='info', String(e3.severity));
check('السجل: فيه الاسم والسعر والقسم', /سونار/.test(e3.details||'')&&/250/.test(e3.details||'')&&/العيادة/.test(e3.details||''), String(e3.details));
check('السجل: فيه مين عمله', String(e3.by||'')==='محمد', String(e3.by));
check('السجل: فيه الجهاز', !!String(e3.deviceId||''), String(e3.deviceId));
check('السجل: مفيش تحذير اتولد من بند عادي', a3.filter(x=>x.severity==='warning').length===0, JSON.stringify(a3.map(x=>x.severity)));
await sleep(3800);  /* التوست اللي فات بيقعد ٣.٥ ثانية — الصورة تطلع من غيره */
await p.screenshot({path:SHOTS+'/custom-line.png'});

/* ٤) إتمام الفاتورة: البند المخصص مش بيخصم من المخزن */
const stockBefore=JSON.stringify((await stock()).map(x=>({id:x.id,q:x.quantity})));
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>/إتمام الفاتورة/.test(x.textContent||''))[0]; b&&b.click() });
await sleep(1200);
const sales=await p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('vetora_sales_v5')||'[]') }catch(e){ return [] } });
check('الفاتورة صدرت بالبند المخصص', sales.length===1&&Number(sales[0].total)===250, JSON.stringify(sales.map(s=>({total:s.total,n:(s.items||[]).length}))));
check('المخزون ما اتغيّرش', JSON.stringify((await stock()).map(x=>({id:x.id,q:x.quantity})))===stockBefore, stockBefore);
check('الفاتورة مش عليها stockOverride', !(sales[0]&&sales[0].stockOverride), String(sales[0]&&sales[0].stockOverride));

await br.close(); srv.close();

/* ===== ٥) دالة __shortages من نفس الملف اللي بينزل ===== */
const html=fs.readFileSync(path.join(REPO,'index.html'),'utf8');
const start=html.indexOf('__shortages = () => {');
const tail=html.indexOf('return out;\n    },', start);
check('لقيت دالة __shortages في index.html', start>0&&tail>start, 'start='+start+' tail='+tail);
if(start>0&&tail>start){
  const fnText=html.slice(start+'__shortages = '.length, tail+'return out;\n    }'.length);
  const run=(cartArr,inv)=>new Function('t','s','__lineDeduct','return ('+fnText+')()')(
    cartArr, inv, (l)=>Number(l.deductKgOrUnits!==undefined?l.deductKgOrUnits:l.qty));
  const inv=[{id:'p1',name:'دراي فود',quantity:5,packagingType:'unit',unitName:'كيس'}];
  /* بند صنفه مش موجود في المخزن */
  const gone=run([{id:'l1',productId:'pX',name:'صنف اتشال',qty:2,unitLabel:'كيس',deductKgOrUnits:2}], inv);
  check('بند صنفه مش في المخزن: بيتوقف ويتعدّ', gone.length===1&&gone[0].gone===true&&gone[0].need===2, JSON.stringify(gone));
  /* بند موجود بكمية كافية */
  const ok1=run([{id:'l2',productId:'p1',qty:2,deductKgOrUnits:2}], inv);
  check('بند موجود بكمية كافية: مفيش أي وقفة', ok1.length===0, JSON.stringify(ok1));
  /* بند موجود بس الكمية مش كافية */
  const short1=run([{id:'l3',productId:'p1',qty:9,deductKgOrUnits:9}], inv);
  check('كمية مش كافية: بيتعدّ كالنقص القديم', short1.length===1&&short1[0].gone!==true&&short1[0].short===4, JSON.stringify(short1));
  /* بند خدمة بلا صنف: مش بيتوقف */
  const svc=run([{id:'s1',name:'كشف',qty:1,price:200,unitLabel:'خدمة'}], inv);
  check('بند خدمة بلا صنف: مبيتوقفش', svc.length===0, JSON.stringify(svc));
}
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
