import { todayLocal } from './lib/today.mjs';
/* الصف اللي موجود في الملف وفي الجهاز بس اتعدّل بعد النسخة: التحذير لازم يمسكه كرجوع لإصدار
 * أقدم (مش ضياع كامل)، ويعدّه لوحده، وميخوّفش على الفاضي لما الاختلاف يبقى في حقول تنظيم
 * (foldedAt/createdAt/updatedAt/editedAt/editedFields) أو في ترتيب المفاتيح.
 * والبصمة لازم تكون مستقلة عن الترتيب، وإلا التحذير هيظهر كل مرة.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8808), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:900,height:900}});
const p=await br.newPage();
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
await p.evaluateOnNewDocument((TODAY)=>{ localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-rc')); localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false})); localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'})); localStorage.setItem('vetora_role_v1','owner');
  /* الفاتورة s1 على الجهاز اتعدّلت بعد النسخة: الإجمالي 150 بدل 100، وفيها صنف زيادة */
  localStorage.setItem('vetora_sales_v5',JSON.stringify([
    {id:'s1',invoiceNum:'V-1',date:TODAY,total:150,items:[{name:'علف',qty:2,price:75}],foldedAt:'2026-12-23T10:00:00.000Z'},
    {id:'s2',invoiceNum:'V-2',date:TODAY,total:200,items:[],foldedAt:'2026-12-23T10:00:00.000Z'},
    {id:'s3',invoiceNum:'V-3',date:TODAY,total:300,items:[],foldedAt:'2026-12-23T10:00:00.000Z'}]));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أحمد'},{id:'c2',name:'منى'}]));
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'i1',name:'علف',quantity:5}]));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:false,date:TODAY,history:[]}));
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'restore-changed');
await sleep(2600);

/* ===== أ) الوحدة نفسها: بصمة المحتوى والقايمة المتجاهلة ===== */
const unit = await p.evaluate(()=>{
  const D=window.__vetoraRestoreDiff, W=window.__vetoraRestoreWarnRows;
  if(!D||!W) return {err:'helpers missing'};
  const base={sales:[{id:'s1',invoiceNum:'V-1',date:'2026-12-22',total:100,items:[{name:'علف',qty:1,price:100}],foldedAt:'2026-12-22T20:00:00.000Z'}]};
  const run=(dev)=>{ const d=D(base,{sales:dev},{}); return {miss:d.missingTotal,changed:d.changedTotal,rows:d.rows.map(r=>r.label+':'+r.missing.length+'/'+((r.changed||[]).length))} };
  const orig=base.sales[0];
  const editTotal=run([Object.assign({},orig,{total:150})]);
  /* نفس الصف بمفاتيح بترتيب مختلف — لازم بصمة واحدة */
  const reordered={foldedAt:orig.foldedAt,total:orig.total,items:orig.items,date:orig.date,invoiceNum:orig.invoiceNum,id:orig.id};
  const same=run([reordered]);
  /* حقول تنظيم بس */
  const folded=run([Object.assign({},orig,{foldedAt:'2026-12-23T09:00:00.000Z'})]);
  const stamps=run([Object.assign({},orig,{createdAt:'2026-12-20T09:00:00.000Z',updatedAt:'2026-12-23T09:00:00.000Z',editedAt:'2026-12-23T09:00:00.000Z',editedFields:['total']})]);
  /* حقل فيه At وجوّه بيانات حقيقية — لازم يتعدّ */
  const atField=run([Object.assign({},orig,{at:'2026-12-23T09:00:00.000Z'})]);
  /* تغيير جوّه مصفوفة الأصناف */
  const nested=run([Object.assign({},orig,{items:[{name:'علف',qty:2,price:100}]})]);
  /* تعديل + صف ناقص في نفس الملف: العدّين بيتجمعوا */
  const both=D({sales:[{id:'s1',invoiceNum:'V-1',date:'2026-12-22',total:100,items:[{name:'علف',qty:1,price:100}],foldedAt:'2026-12-22T20:00:00.000Z'}]},{sales:[Object.assign({},orig,{total:150}),{id:'s9',invoiceNum:'V-9',date:'2026-12-23',total:50,items:[]}]},{});
  const warn=W(D(base,{sales:[Object.assign({},orig,{total:150})]},{}),[],Date.now()-3600*1000).map(r=>r[0]+' = '+r[1]);
  return {editTotal,same,folded,stamps,atField,nested,
    both:{miss:both.missingTotal,changed:both.changedTotal},
    warn};
});
if(unit.err){ check('helpers موجودة',false,unit.err) } else {
  check('صف اتعدّل بعد النسخة: بيتعد كرجوع مش كضياع', unit.editTotal.changed===1 && unit.editTotal.miss===0, JSON.stringify(unit.editTotal));
  check('نفس الصف بترتيب مفاتيح مختلف: نفس البصمة ومفيش تحذير', unit.same.changed===0 && unit.same.miss===0, JSON.stringify(unit.same));
  check('foldedAt لوحده: مش تعديل', unit.folded.changed===0, JSON.stringify(unit.folded));
  check('createdAt/updatedAt/editedAt/editedFields لوحدهم: مش تعديل', unit.stamps.changed===0, JSON.stringify(unit.stamps));
  check('حقل اسمه at وفيه بيانات حقيقية: بيتعد (مفيش تجاهل تلقائي لـ At)', unit.atField.changed===1, JSON.stringify(unit.atField));
  check('تغيير جوّه مصفوفة الأصناف: بيتعد', unit.nested.changed===1, JSON.stringify(unit.nested));
  check('تعديل + صف ناقص: العدّين بيتجمعوا', unit.both.changed===1 && unit.both.miss===1, JSON.stringify(unit.both));
  check('نص العدّ التالت واضح ومكتوب إنه مش ضياع كامل',
    unit.warn.some(w=>/1 صف اتعدّل بعد النسخة وهيرجع لإصداره القديم — مش ضياع كامل/.test(w)) &&
    unit.warn.some(w=>/هيرجع لإصدار أقدم/.test(w)), JSON.stringify(unit.warn));
  check('التحذير فيه سطر نسخة الأمان', unit.warn.some(w=>/نسخة أمان/.test(w)), JSON.stringify(unit.warn));
}

/* ===== ب) الشاشة الحقيقية: ملف مفيهوش صف ناقص، بس فاتورة اتعدّلت ===== */
await p.evaluate(async ()=>{
  try{ window.__vetoraMode.unlock() }catch(e){}
  const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec);
  const keys={movements:'vetora_movements_v1',clients:'vetora_clients_v5',inventory:'vetora_inventory_v5',sales:'vetora_sales_v5',expenses:'vetora_expenses_v5',grooming:'vetora_grooming_v5',payables:'vetora_payables_v5',staffList:'vetora_staff_v5',auditLogs:'vetora_audit_log_v5',wasteLogs:'vetora_waste_log_v5',instapayPurchases:'vetora_instapay_purchases_v5',petSpecies:'vetora_pet_species_v1'};
  const payload={};
  for(const k in keys){ let v=null; try{ v=JSON.parse(localStorage.getItem(keys[k])||'null') }catch(e){ v=null } payload[k]=Array.isArray(v)?v:[] }
  /* نفس الصفوف بالظبط — مفيش صف ناقص ولا زيادة — بس s1 بالنسخة القديمة (100، من غير الصنف) */
  payload.sales=payload.sales.map(s=> s.id==='s1' ? {id:'s1',invoiceNum:'V-1',date:s.date,total:100,items:[]} : s);
  payload.shift=JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}');
  /* قسم بيانات العيادة موجود في الملف كمان، عشان الحالة تبقى «تعديل» صافي من غير أي قسم ناقص */
  payload.clinicProfile={name:'عيادة الاختبار'};
  payload.__backupMeta={at:new Date(Date.now()-3*24*3600*1000).toISOString(),app:'vetora'};
  window.__didRestore=false;
  const file=new File([JSON.stringify(payload)],'Vetora-Backup-changed.json',{type:'application/json'});
  window.__vetoraRestore(file,function(){ window.__didRestore=true; return Promise.resolve(true) });
});
const clickText=async (t)=>p.evaluate((t)=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.textContent||'').trim()===t)[0]; if(!b) return false; b.click(); return true },t);
await sleep(900);
check('ملخص الملف ظهر', await clickText('متابعة'), 'زر «متابعة»');
await sleep(700);
const pinTyped = await p.evaluate(()=>{ const i=[...document.querySelectorAll('input[type=password]')].pop(); if(!i) return false; i.value='123456'; i.dispatchEvent(new Event('input',{bubbles:true})); return true });
check('خانة كلمة المرور موجودة', pinTyped, '');
check('تأكيد الكلمة', await clickText('تأكيد'), '');
await sleep(1200);
const card = await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('div')].filter(d=>d.style&&d.style.position==='fixed'&&d.style.zIndex==='100002');
  const last=cards[cards.length-1];
  if(!last) return null;
  const btns=[...last.querySelectorAll('button')].map(b=>(b.textContent||'').trim());
  return {text:last.innerText, btns};
});
check('تحذير ظهر رغم إن مفيش صف ناقص', !!card, card?card.text.slice(0,80):'مفيش');
check('مش شاشة «جاهز للاستعادة»', !/جاهز للاستعادة/.test(card?card.text:''), '');
check('سطر التعديل ظاهر برقمه', /1 صف اتعدّل بعد النسخة وهيرجع لإصداره القديم/.test(card?card.text:''), card?card.text.slice(0,500):'');
check('مفيش سطر «مش في الملف» في الحالة دي', !/مش في الملف/.test(card?card.text:''), card?card.text.slice(0,500):'');
check('زرار التأكيد بيتكلم عن رجوع الإصدار مش عن ضياع', (card?card.btns:[]).some(b=>/التعديلات هترجع لإصدار أقدم/.test(b)) && !(card?card.btns:[]).some(b=>/اللي بعده هيضيع/.test(b)), JSON.stringify(card?card.btns:[]));
await p.screenshot({path:SHOTS+'/restore-changed.png'});
await clickText('إلغاء');
await sleep(500);
const did = await p.evaluate(()=>window.__didRestore);
check('الإلغاء ما نفّذش الاستعادة', did===false, 'didRestore='+did);
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
