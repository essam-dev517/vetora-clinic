import { todayLocal } from './lib/today.mjs';
/* على الموبايل: الشيبس وأزرار التصدير كانت بتاخد تلت الشاشة وتغطي المحتوى. تحت 600px
 * بتبقى أيقونة واحدة، والضغط عليها بيفتحها/بيقفلها — والقياس على 430 و1280.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8813), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const seed=async(page)=>{
  await page.evaluateOnNewDocument((TODAY)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-mc'));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',history:[]}));
    localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:5,sellPrice:100,buyPrice:60,unitName:'كيس'}]));
    localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:00',total:250,paid:250,remaining:0,status:'مكتمل',clientName:'عميل نقدي مباشر',items:[{name:'دراي فود',qty:1,price:250}],paymentMethod:'كاش',payments:[{method:'كاش',amount:250}]}]));
    localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أحمد'}]));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',brandName:'عيادة الاختبار'}));
    localStorage.setItem('vetora_backups_v1',JSON.stringify([{id:'bk1',day:TODAY,at:new Date().toISOString(),bytes:2048,reason:'تلقائي'}]));
    localStorage.setItem('vetora_last_manual_backup_v1',JSON.stringify({at:new Date().toISOString()}));
    const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  },TODAY);
};
const state=(page)=>page.evaluate(()=>{
  const vis=(el)=>{ if(!el) return null; const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden') return null; const r=el.getBoundingClientRect(); return {left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top),bottom:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height)} };
  const chips=[['شيب وضع العرض',document.getElementById('ro-on')],['شيب وضع المالك',document.getElementById('vm-owner')],['شيب النسخ',document.getElementById('vt-backup-status')],['أزرار التصدير',document.getElementById('vt-export-bar')]]
    .map(([name,el])=>({name,box:vis(el)})).filter(x=>x.box);
  return {toggle:vis(document.getElementById('vt-bottom-toggle')), chips, vh:window.innerHeight};
});
const covered=(st)=>{ /* أعلى نقطة بيوصلها الأثاث الثابت: كل ما فوقها محجوز */
  const tops=[...(st.chips.map(c=>c.box.top)), ...(st.toggle?[st.toggle.top]:[])];
  return tops.length?st.vh-Math.min(...tops):0;
};
const overlaps=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);

/* نص الأيقونة: لازم يقول الوضع (مالك/عرض) عشان الطي ما يضيّعش المعلومة */
const modeOf=(page)=>page.evaluate(()=>{ const t=document.getElementById('vt-bottom-toggle'); if(!t) return ''; return ((t.textContent||'')+' | '+(t.getAttribute('aria-label')||'')).trim() });
const docH=(page)=>page.evaluate(()=>document.documentElement.scrollHeight);
/* الحجز اللي الأب طلبه ثابت 152px: مساحة تحت main + هامش الفوتر */
const reserve=(page)=>page.evaluate(()=>{
  const m=document.querySelector('main'); const f=document.getElementById('vt-credit-footer');
  return {mainPb:m?parseFloat(getComputedStyle(m).paddingBottom)||0:null,
          footMb:f?parseFloat(getComputedStyle(f).marginBottom)||0:null,
          footTop:f?Math.round(f.getBoundingClientRect().top):null};
});

/* ===== 430: أيقونة واحدة، والشيبس بتطوى لوحدها بعد سكون ===== */
const p1=await br.newPage(); await p1.setViewport({width:430,height:900}); await seed(p1);
await p1.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p1, R, 'mobile-chips');
await sleep(4000);
const closed=await state(p1);
check('430: أيقونة واحدة ظاهرة', !!closed.toggle, JSON.stringify(closed.toggle));
check('430: الشيبس مخفية بعد السكون ورا الأيقونة', closed.chips.length===0, JSON.stringify(closed.chips.map(c=>c.name)));
const modeClosed=await modeOf(p1);
check('430: الأيقونة وهي مطوية بتقول الوضع (مالك/عرض)', /وضع المالك|عرض فقط/.test(modeClosed), modeClosed);
const coveredClosed=covered(closed);
check('430: المساحة المغطاة صغيرة (أقل من 80px)', coveredClosed<=80, 'covered='+coveredClosed+'px من '+closed.vh);
const rClosed=await reserve(p1);
check('430: الحجز تحت الصفحة 152px على الأقل وهو مطوي', rClosed.footMb>=152, JSON.stringify(rClosed));
await p1.screenshot({path:SHOTS+'/chips-430-collapsed.png'});

/* الضغط بيفتحها */
await p1.evaluate(()=>{ const b=document.getElementById('vt-bottom-toggle'); b&&b.click() });
await sleep(700);
const open=await state(p1);
check('430: الضغط بيفتح الشيبس', open.chips.length>=3, JSON.stringify(open.chips.map(c=>c.name)));
check('430: مفيش تراكب بينها وبين الأيقونة', open.chips.every(c=>!overlaps(c.box,open.toggle)), open.chips.filter(c=>overlaps(c.box,open.toggle)).map(c=>c.name).join(' • ')||'كله منفصل');
await p1.screenshot({path:SHOTS+'/chips-430-open.png'});   /* قبل أي سكون: لازم تتصوّر وهي مفتوحة */
await sleep(1500);
const rOpen=await reserve(p1);
check('430: الحجز تحت الصفحة 152px على الأقل وهو مفتوح', rOpen.footMb>=152, JSON.stringify(rOpen));
check('430: الفتح ما بيزحلقش المحتوى', Math.abs(rOpen.footTop-rClosed.footTop)<=1, 'مطوي='+rClosed.footTop+' مفتوح='+rOpen.footTop);

/* سكون ٢.٦ ثانية → تطوى لوحدها */
await sleep(2600);
const auto=await state(p1);
check('430: الشيبس بتطوى لوحدها بعد سكون', auto.chips.length===0, JSON.stringify(auto.chips.map(c=>c.name)));
await p1.screenshot({path:SHOTS+'/chips-430-refolded.png'});

/* والضغط تاني بيفتح تاني */
await p1.evaluate(()=>{ const b=document.getElementById('vt-bottom-toggle'); b&&b.click() });
await sleep(700);
const again=await state(p1);
check('430: الضغط بعد الطي بيفتح تاني', again.chips.length>=3, JSON.stringify(again.chips.map(c=>c.name)));
await p1.close();

/* ===== 1280: نفس السلوك — بتطوى لوحدها، والأيقونة بتفضل تقول الوضع ===== */
const p2=await br.newPage(); await p2.setViewport({width:1280,height:1000}); await seed(p2);
await p2.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p2, R, 'mobile-chips');
await sleep(4000);
const wide=await state(p2);
check('1280: فيه أيقونة واحدة للطوي', !!wide.toggle, JSON.stringify(wide.toggle));
check('1280: الشيبس مطوية بعد السكون', wide.chips.length===0, JSON.stringify(wide.chips.map(c=>c.name)));
const modeWide=await modeOf(p2);
check('1280: الأيقونة وهي مطوية بتقول الوضع (مالك/عرض)', /وضع المالك|عرض فقط/.test(modeWide), modeWide);
const rWideFolded=await reserve(p2);
check('1280: الحجز تحت الصفحة 152px على الأقل وهو مطوي', rWideFolded.footMb>=152, JSON.stringify(rWideFolded));
await p2.screenshot({path:SHOTS+'/chips-1280.png'});

await p2.evaluate(()=>{ const b=document.getElementById('vt-bottom-toggle'); b&&b.click() });
await sleep(700);
const wideOpen=await state(p2);
check('1280: الضغط بيفتح الشيبس', wideOpen.chips.length>=3, JSON.stringify(wideOpen.chips.map(c=>c.name)));
const bad=[]; for(let i=0;i<wideOpen.chips.length;i++) for(let j=i+1;j<wideOpen.chips.length;j++) if(overlaps(wideOpen.chips[i].box,wideOpen.chips[j].box)) bad.push(wideOpen.chips[i].name+' × '+wideOpen.chips[j].name);
check('1280: مفيش تراكب بين الشيبس', bad.length===0, bad.join(' • ')||'منفصلين');
await p2.screenshot({path:SHOTS+'/chips-1280-open.png'});   /* قبل أي سكون */
await sleep(1500);
const rWideOpen=await reserve(p2);
check('1280: الحجز تحت الصفحة 152px على الأقل وهو مفتوح', rWideOpen.footMb>=152, JSON.stringify(rWideOpen));
check('1280: الفتح ما بيزحلقش المحتوى', Math.abs(rWideOpen.footTop-rWideFolded.footTop)<=1, 'مطوي='+rWideFolded.footTop+' مفتوح='+rWideOpen.footTop);
await p2.close();

R.measure={coveredClosed430:coveredClosed};
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
