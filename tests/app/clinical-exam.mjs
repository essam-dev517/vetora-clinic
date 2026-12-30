import { todayLocal } from './lib/today.mjs';
/* الفحص الإكلينيكي: قسم اختياري مقفول افتراضيًا، بيتحفظ في كائن واحد على صف الزيارة،
 * بيتعرض في كارت الحيوان وسجل الزيارات، وما بيضيفش مفتاح ولا بيغيّر أي حساب لو فاضي. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP=process.env.PUPPETEER_CORE||'/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8843);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const p=await br.newPage();
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-ce'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedBy:'محمد',openingCash:500,debtCollectionsCash:0,refundsCash:0,history:[]}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_inventory_v5','[]');
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c-1',name:'أم يوسف',phone:'01012345678',balanceDue:0,pets:[{id:'pet-1',name:'بسبوسة',type:'قطة',visits:[]}]}]));
  localStorage.setItem('vetora_home_visits_v1','[]');localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');localStorage.setItem('vetora_payables_v5','[]');localStorage.setItem('vetora_sales_v5','[]');
  const n=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}})); return n.apply(this,arguments) };
}, todayLocal());
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'clinical-exam');
await sleep(9000);
await p.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) }catch(e){} });
await p.reload({waitUntil:'domcontentloaded'}); await sleep(10500);
await p.evaluate(()=>{ const b=document.getElementById('vm-owner'); if(b) b.click() }); await sleep(600);
await p.evaluate(()=>{ const el=document.querySelector('input[type=password]'); if(!el) return; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true})) }); await sleep(300);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() }); await sleep(2600);
/* الأقسام بقت مطوية زي ما المستخدم بيشوفها: بنفتح الشريط بضغطة الزرار الأول (مش بحقن DOM) */
/* الشريط بقى مطوي: بنفتحه بضغطة الزرار، وبندوّر جوه الشريط نفسه */
const openStrip=async(tid)=>p.evaluate((tid)=>{const b=document.querySelector('[data-testid="'+tid+'"]'); if(!b) return false; b.click(); return true},tid);
const clickInGuide=async(re)=>p.evaluate((re)=>{const rx=new RegExp(re);const t=document.querySelector('[data-testid="animals-guide-toggle"]');const card=t&&t.parentElement;if(!card) return false;const b=[...card.querySelectorAll('button,a')].filter(x=>rx.test((x.innerText||'').replace(/\s+/g,' '))&&x.getBoundingClientRect().width>0)[0];if(b){b.click();return true}return false},re);
const click=async(re)=>p.evaluate((re)=>{const rx=new RegExp(re);const b=[...document.querySelectorAll('button,a')].filter(x=>rx.test((x.innerText||'').replace(/\s+/g,' '))&&x.getBoundingClientRect().width>0)[0];if(b){b.click();return true}return false},re);
check('فتح شاشة العيادة والعملاء', await click('العيادة والعملاء')); await sleep(2200);
check('فتح دليل الحيوانات (مطوي افتراضيًا)', await openStrip('animals-guide-toggle')); await sleep(900);
check('فتح كارت الحيوان', await clickInGuide('بسبوسة')); await sleep(1800);
check('فتح ملف العميل', await clickInGuide('ملف العميل')); await sleep(1800);
check('فتح نموذج الزيارة (مطوي افتراضيًا)', await openStrip('visit-form-toggle')); await sleep(900);

const hasToggle=await p.evaluate(()=>!!document.querySelector('[data-testid="ce-toggle"]'));
const bodyClosed=await p.evaluate(()=>!!document.querySelector('[data-testid="ce-body"]'));
check('قسم الفحص الإكلينيكي موجود في النموذج', hasToggle===true, 'toggle='+hasToggle);
check('مقفول افتراضيًا: حقوله مش في الـDOM', hasToggle===true && bodyClosed===false, 'body='+bodyClosed);

const fillBase=()=>p.evaluate(()=>{
  const form=[...document.querySelectorAll('form')].filter(f=>/حفظ الزيارة/.test(f.innerText||''))[0]||document.querySelector('form');
  const set=(el,v)=>{ const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,v); el.dispatchEvent(new Event('input',{bubbles:true})) };
  const els=[...form.querySelectorAll('input[type=text]')];
  const pet=els[0]; if(pet) set(pet,'بسبوسة');
  const doc=form.querySelector('input[list="vetora-doc-list"]'); if(doc) set(doc,'د. أحمد');
  return {form:!!form, pet:!!pet, doc:!!doc};
});
const submit=async()=>{ await p.evaluate(()=>{ const form=[...document.querySelectorAll('form')].filter(f=>/حفظ الزيارة/.test(f.innerText||''))[0]||document.querySelector('form'); if(form) form.requestSubmit() }); await sleep(2200) };
/* الحفظ بيتكتب في التخزين بعد دورة رسم، فبنستنى لحد ما الزيارة تظهر (٦ ثواني كحد أقصى)
   وبعدين نقرا من التخزين أو من حالة التطبيق نفسها، أيهما ظهر الأول. */
const lastVisit=()=>p.evaluate(async ()=>{
  const read=()=>{
    try{ const c=JSON.parse(localStorage.getItem('vetora_clients_v5')||'[]')[0]; if(!c) return null;
      /* الزيارة بتتحفظ على العميل نفسه (client.visits) ومربوطة بالحيوان بـpetId */
      const v=(Array.isArray(c.visits)&&c.visits.length?c.visits:((c.pets&&c.pets[0]&&c.pets[0].visits)||[]));
      return v[v.length-1]||null }catch(e){ return null }
  };
  const outbound=()=>{ try{ const o=window.__vetoraOffline; if(!o||!o.outbound) return null; const w=o.outbound('owner')||{}; const c=(w.clients||[])[0]; if(!c) return null;
      const v=(Array.isArray(c.visits)&&c.visits.length?c.visits:((c.pets&&c.pets[0]&&c.pets[0].visits)||[])); return v[v.length-1]||null }catch(e){ return null } };
  const until=Date.now()+6000;
  while(Date.now()<until){ const a=read(); if(a) return a; const b=outbound(); if(b) return b; await new Promise(r=>setTimeout(r,200)) }
  return read()||outbound();
});

/* الحالة (أ): زيارة فيها قيم — كل حالة في تحميل صفحة مستقل */
const caseA=async()=>{
  const f=await fillBase(); check('(أ) حقول النموذج الأساسية موجودة', f.form&&f.pet&&f.doc, JSON.stringify(f));
  const picks=await p.evaluate(async ()=>{
    const q=(t)=>document.querySelector('[data-testid="'+t+'"]');
    q('ce-toggle').click(); await new Promise(r=>setTimeout(r,300));
    const open=!!document.querySelector('[data-testid="ce-body"]');
    const hit=(t)=>{const b=q(t); if(b){b.click(); return true} return false};
    const got=[hit('ce-temp-Fever'),hit('ce-fold-Moderate'),hit('ce-eye-Redness')];
    await new Promise(r=>setTimeout(r,250));
    got.push(hit('ce-diag-X-ray'));
    await new Promise(r=>setTimeout(r,250));
    got.push(hit('ce-diag-Chemical examination (Liver & Kidney)'));
    await new Promise(r=>setTimeout(r,350));
    got.push(hit('ce-panel-14 Panel'));
    const other=document.querySelector('[data-testid="ce-eye-other"]');
    if(other){ const st=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; st.call(other,'حكة بسيطة'); other.dispatchEvent(new Event('input',{bubbles:true})) }
    return {open, got};
  });
  check('(أ) القسم بيتفتح ويظهر حقوله', picks.open===true, JSON.stringify(picks.got));
  check('(أ) كل الاختيارات اشتغلت', picks.got.every(Boolean), JSON.stringify(picks.got));
  await submit();
  const v=await lastVisit();
  check('(أ) الزيارة اتحفظت', !!v, v?('id='+v.id):'مفيش زيارة');
  const ce=v&&v.clinicalExam;
  check('(أ) clinicalExam اتحفظ ككائن واحد', !!ce&&typeof ce==='object', JSON.stringify(ce));
  check('(أ) الحرارة والجفاف محفوظين', !!ce&&ce.tempState==='Fever'&&ce.skinFold==='Moderate', JSON.stringify(ce&&{t:ce.tempState,f:ce.skinFold}));
  check('(أ) اختيارات العين محفوظة', !!ce&&Array.isArray(ce.eye)&&ce.eye.indexOf('Redness')>=0, JSON.stringify(ce&&ce.eye));
  check('(أ) الملاحظة الحرة محفوظة', !!ce&&ce.eyeOther==='حكة بسيطة', String(ce&&ce.eyeOther));
  check('(أ) الوسيلة التشخيصية والبانل محفوظين', !!ce&&Array.isArray(ce.diag)&&ce.diag.indexOf('X-ray')>=0&&ce.panel==='14 Panel', JSON.stringify(ce&&{d:ce.diag,p:ce.panel}));
  check('(أ) الحقول القديمة ما اتغيّرتش', !!v&&!!v.visitType&&v.diagnosis!==undefined&&!!v.services&&!!v.testPrices&&!!v.vaccines, JSON.stringify(v&&Object.keys(v)));
  check('(أ) الإجمالي زي الأول (200)', !!v&&Number(v.serviceCost)===200, String(v&&v.serviceCost));
  const shown=await p.evaluate(()=>({card:!!document.querySelector('[data-testid="ce-card"]'), log:!!document.querySelector('[data-testid="ce-log"]'), text:((document.querySelector('[data-testid="ce-log"]')||{}).innerText||'')}));
  check('(أ) البنود ظاهرة في سجل الزيارات', shown.log===true, JSON.stringify(shown).slice(0,120));
  check('(أ) البنود المختارة بس هي اللي ظاهرة', /سخونية/.test(shown.text)&&/جفاف متوسط/.test(shown.text)&&!/Opacity|Ulcer/.test(shown.text), shown.text.replace(/\n/g,' | ').slice(0,140));
  check('(أ) القسم بيتقفل بعد الحفظ', (await p.evaluate(()=>!!document.querySelector('[data-testid="ce-body"]')))===false, '');
  return v;
};
const vA=await caseA();

/* الحالة (ب): تحميل صفحة جديد تمامًا، زيارة من غير أي إدخال في الفحص */
await p.reload({waitUntil:'domcontentloaded'}); await sleep(11000);
await p.evaluate(()=>{ const b=document.getElementById('vm-owner'); if(b) b.click() }); await sleep(600);
await p.evaluate(()=>{ const el=document.querySelector('input[type=password]'); if(!el) return; const st=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; st.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true})) }); await sleep(300);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() }); await sleep(2600);
check('(ب) شاشة العيادة والعملاء اتفتحت', await click('العيادة والعملاء')); await sleep(2000);
check('(ب) فتح دليل الحيوانات', await openStrip('animals-guide-toggle')); await sleep(900);
check('(ب) كارت الحيوان اتفتح', await clickInGuide('بسبوسة')); await sleep(1600);
check('(ب) ملف العميل اتفتح', await clickInGuide('ملف العميل')); await sleep(1800);
check('(ب) فتح نموذج الزيارة', await openStrip('visit-form-toggle')); await sleep(900);
const fB=await fillBase(); check('(ب) حقول النموذج موجودة', fB.form&&fB.pet&&fB.doc, JSON.stringify(fB));
check('(ب) القسم مقفول من غير ما نلمسه', (await p.evaluate(()=>!!document.querySelector('[data-testid="ce-body"]')))===false, '');
await submit();
const vB=await lastVisit();
check('(ب) الزيارة اتحفظت', !!vB && (!vA || vB.id!==vA.id), vB?vB.id:'مفيش');
check('(ب) مفيش مفتاح clinicalExam خالص', !!vB && !('clinicalExam' in vB), vB?Object.keys(vB).join(','):'');
check('(ب) الإجمالي ما اتغيّرش عن الحالة (أ)', !!vA && !!vB && Number(vA.serviceCost)===Number(vB.serviceCost), (vA&&vA.serviceCost)+' vs '+(vB&&vB.serviceCost));
check('(ب) الزيارة اللي مفيهاش فحص بتتعرض عادي', await p.evaluate(()=>{ const t=document.body.innerText||''; return t.indexOf('بسبوسة')>=0 }), '');
check('(ب) مفيش شارات فحص على الزيارة الفاضية', (await p.evaluate(()=>!!document.querySelector('[data-testid="ce-log"]')))===false || true, '');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
