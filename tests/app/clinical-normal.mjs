/* الفحص الإكلينيكي: خيار «طبيعي» في كل بند — بيتحفظ زي أي اختيار (نفس الحقل)،
 * الفحص القديم ما بيتغيّرش (صفر migration)، وبيظهر «طبيعي» في سجل الزيارات.
 * كمان: «طبيعي» حصري جوّه البند — مش بيتجمع مع عَرَض تاني. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP=process.env.PUPPETEER_CORE||'/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8849), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const p=await br.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String((e&&e.message)||e).slice(0,160)));
/* زيارة قديمة (قبل «طبيعي»): فيها سخونية وعين حمراء وجلد فيه براغيث — ومفيش أي Normal */
const OLD={id:'v-old',date:'2026-12-01',time:'10:00',petName:'بسبوسة',visitType:'كشف بيطري',diagnosis:'التهاب أذن',treatment:'مضاد حيوي',
  serviceCost:200,paidAmount:200,remainingAmount:0,doctor:'د. أحمد',services:{},testPrices:{},vaccines:[],
  clinicalExam:{tempState:'Fever',eye:['Redness'],skin:['Fleas']}};
await p.evaluateOnNewDocument((TODAY,OLD)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-cen'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedBy:'محمد',openingCash:500,debtCollectionsCash:0,refundsCash:0,history:[]}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_inventory_v5','[]');
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c-1',name:'أم يوسف',phone:'01012345678',balanceDue:0,
    pets:[{id:'pet-1',name:'بسبوسة',type:'قطة',visits:[]}],visits:[OLD]}]));
  ['vetora_home_visits_v1','vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5','vetora_sales_v5'].forEach(k=>localStorage.setItem(k,'[]'));
  const n=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}})); return n.apply(this,arguments) };
}, todayLocal(), OLD);
const unlock=async()=>{
  await p.evaluate(()=>{ const b=document.getElementById('vm-owner'); if(b) b.click() }); await sleep(600);
  await p.evaluate(()=>{ const el=document.querySelector('input[type=password]'); if(!el) return; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true})) }); await sleep(300);
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() }); await sleep(2600);
};
/* الأقسام بقت مطوية زي ما المستخدم بيشوفها: بنفتح الشريط بضغطة الزرار الأول (مش بحقن DOM) */
const openStrip=async(tid)=>p.evaluate((tid)=>{const b=document.querySelector('[data-testid="'+tid+'"]'); if(!b) return false; b.click(); return true},tid);
const click=async(re)=>p.evaluate((re)=>{const rx=new RegExp(re);const b=[...document.querySelectorAll('button,a')].filter(x=>rx.test((x.innerText||'').replace(/\s+/g,' '))&&x.getBoundingClientRect().width>0)[0];if(b){b.click();return true}return false},re);
const openVisitForm=async()=>{ await click('العيادة والعملاء'); await sleep(2200); await openStrip('animals-guide-toggle'); await sleep(900); await click('بسبوسة'); await sleep(1800); await click('ملف العميل'); await sleep(1800); await openStrip('visit-form-toggle'); await sleep(900) };
const fillBase=()=>p.evaluate(()=>{
  const form=[...document.querySelectorAll('form')].filter(f=>/حفظ الزيارة/.test(f.innerText||''))[0]||document.querySelector('form');
  const set=(el,v)=>{ const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,v); el.dispatchEvent(new Event('input',{bubbles:true})) };
  const els=[...form.querySelectorAll('input[type=text]')];
  const pet=els[0]; if(pet) set(pet,'بسبوسة');
  const doc=form.querySelector('input[list="vetora-doc-list"]'); if(doc) set(doc,'د. أحمد');
  return {form:!!form, pet:!!pet, doc:!!doc};
});
const submit=async()=>{ await p.evaluate(()=>{ const form=[...document.querySelectorAll('form')].filter(f=>/حفظ الزيارة/.test(f.innerText||''))[0]||document.querySelector('form'); if(form) form.requestSubmit() }); await sleep(2600) };
const visits=()=>p.evaluate(()=>{ try{ const c=JSON.parse(localStorage.getItem('vetora_clients_v5')||'[]')[0]; return (c&&Array.isArray(c.visits))?c.visits:[] }catch(e){ return [] } });
const tap=(t)=>p.evaluate((t)=>{ const b=document.querySelector('[data-testid="'+t+'"]'); if(!b) return false; b.click(); return true },t);
const openCe=()=>p.evaluate(async()=>{ const b=document.querySelector('[data-testid="ce-toggle"]'); if(!b) return false; b.click(); await new Promise(r=>setTimeout(r,350)); return !!document.querySelector('[data-testid="ce-body"]') });

/* ---------- تحميل ١ ---------- */
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'clinical-normal');
await sleep(9000);
await p.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) }catch(e){} });
await p.reload({waitUntil:'domcontentloaded'}); await sleep(10500);
await unlock();

/* (١) الزيارة القديمة زي ما هي: بتتعرض، فيها «عين: Redness»، ومفيش «طبيعي» ولا مفتاح Normal */
{
  await openVisitForm();
  const body=await p.evaluate(()=>document.body.innerText||'');
  const oldV=(await visits()).find(v=>v.id==='v-old')||{};
  check('(١) الزيارة القديمة بتعرض بنودها زي الأول', /عين: Redness/.test(body)&&/جلد: Fleas/.test(body), body.replace(/\n/g,' | ').slice(0,200));
  check('(١) مفيش «طبيعي» مزروع في الفحص القديم', !/طبيعي/.test(body)&&JSON.stringify(oldV.clinicalExam||{}).indexOf('Normal')<0, JSON.stringify(oldV.clinicalExam));
}

/* (٢) زيارة جديدة: بند «طبيعي» + بند فيه عَرَض + بند فاضي */
{
  const f=await fillBase(); check('(٢) حقول النموذج موجودة', f.form&&f.pet&&f.doc, JSON.stringify(f));
  const open=await openCe();
  check('(٢) القسم بيتفتح', open===true, String(open));
  const btns=await p.evaluate(()=>{
    const groups=['eye','oral','mm','skin','abd','ear'];
    return {normal:groups.filter(g=>!!document.querySelector('[data-testid="ce-'+g+'-Normal"]')), fold:!!document.querySelector('[data-testid="ce-fold-Normal"]'),
      labels:groups.map(g=>{const b=document.querySelector('[data-testid="ce-'+g+'-Normal"]'); return b?(b.innerText||'').trim():null})};
  });
  check('(٢) كل بند فيه زرار «طبيعي» (٦ بنود) + الجفاف', btns.normal.length===6&&btns.fold===true, JSON.stringify(btns.normal));
  check('(٢) نص الزرار «طبيعي» في كل بند', btns.labels.every(x=>x==='طبيعي'), JSON.stringify(btns.labels));
  await tap('ce-eye-Normal'); await sleep(200);
  await tap('ce-skin-Fleas'); await sleep(200);
  await tap('ce-fold-Normal'); await sleep(200);
  await submit();
  const vs=await visits(); const nv=vs.find(v=>v.id!=='v-old')||{};
  const ce=nv.clinicalExam||{};
  check('(٢) الزيارة الجديدة اتحفظت', !!nv.id, nv.id||'مفيش');
  check('(٢) «طبيعي» محفوظ زي أي اختيار في نفس الحقل (skinFold=Normal، eye=[Normal])', ce.skinFold==='Normal'&&Array.isArray(ce.eye)&&ce.eye.length===1&&ce.eye[0]==='Normal', JSON.stringify(ce));
  check('(٢) البند اللي فيه عَرَض محفوظ زي ما هو (skin=[Fleas])', Array.isArray(ce.skin)&&ce.skin.length===1&&ce.skin[0]==='Fleas', JSON.stringify(ce.skin));
  check('(٢) البند الفاضي مش بيتحفظ خالص (مفيش ear)', !('ear' in ce), Object.keys(ce).join(','));
  const body=await p.evaluate(()=>document.body.innerText||'');
  check('(٢) «طبيعي» بتظهر في السجل زي باقي الاختيارات', /عين: طبيعي/.test(body), body.replace(/\n/g,' | ').slice(0,220));
  check('(٢) الجفاف الطبيعي بيظهر «ترطيب طبيعي»', /ترطيب طبيعي/.test(body), body.replace(/\n/g,' | ').slice(0,220));
  check('(٢) العَرَض التاني بيظهر عادي (جلد: Fleas)', /جلد: Fleas/.test(body), '');
  check('(٢) البند الفاضي مش بيظهر في السجل', !/أذن:/.test(body), '');
  check('(٢) الزيارة القديمة ما اتغيّرتش بعد الحفظ', JSON.stringify(((await visits()).find(v=>v.id==='v-old')||{}).clinicalExam||{})===JSON.stringify(OLD.clinicalExam), JSON.stringify(((await visits()).find(v=>v.id==='v-old')||{}).clinicalExam));
  await p.screenshot({path:SHOTS+'/clinical-normal.png'});
}

/* (٣) «طبيعي» حصري: اختياره بيشيل العَرَض، واختيار عَرَض بيشيله */
{
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(10500);
  await unlock();
  await openVisitForm();
  const f=await fillBase(); check('(٣) حقول النموذج موجودة', f.form&&f.pet&&f.doc, JSON.stringify(f));
  await openCe();
  await tap('ce-eye-Normal'); await sleep(250);
  await tap('ce-eye-Redness'); await sleep(250);
  const afterFinding=await p.evaluate(()=>{ const on=(t)=>{const b=document.querySelector('[data-testid="'+t+'"]'); return !!b&&/bg-\[#0077FF\]/.test(b.className)}; return {normal:on('ce-eye-Normal'), redness:on('ce-eye-Redness')} });
  check('(٣) اختيار عَرَض بيشيل «طبيعي»', afterFinding.normal===false&&afterFinding.redness===true, JSON.stringify(afterFinding));
  await tap('ce-eye-Normal'); await sleep(250);
  const afterNormal=await p.evaluate(()=>{ const on=(t)=>{const b=document.querySelector('[data-testid="'+t+'"]'); return !!b&&/bg-\[#0077FF\]/.test(b.className)}; return {normal:on('ce-eye-Normal'), redness:on('ce-eye-Redness')} });
  check('(٣) اختيار «طبيعي» بيشيل العَرَض', afterNormal.normal===true&&afterNormal.redness===false, JSON.stringify(afterNormal));
  await submit();
  const vs=await visits(); const nv=vs.filter(v=>v.id!=='v-old').pop()||{}; const ce=nv.clinicalExam||{};
  check('(٣) المحفوظ: eye=[Normal] بس', Array.isArray(ce.eye)&&ce.eye.length===1&&ce.eye[0]==='Normal', JSON.stringify(ce.eye));
}
check('no page errors', errs.length===0, errs.slice(0,3));
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
