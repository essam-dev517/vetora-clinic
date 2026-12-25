import { todayLocal } from './lib/today.mjs';
/* شريط «مفيش نسخة احتياطية على ملف»: كان بار ثابت بعرض الشاشة قاعد فوق الكارت وفوق الشيبس
 * ومش بيختفي. دلوقتي توست حقيقي: عرض محدود، فوق المكدّس، بيختفي في ١٢ ثانية أو بضغطة،
 * ومرة واحدة في الجلسة — والقياس بين الحدود على 1280 و430.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8812), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const seed=async(page,withBackup)=>{
  await page.evaluateOnNewDocument((TODAY,withBackup)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-bn'));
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
    if(withBackup) localStorage.setItem('vetora_last_manual_backup_v1',JSON.stringify({at:new Date().toISOString()}));
    else localStorage.removeItem('vetora_last_manual_backup_v1');
    const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  },TODAY,withBackup);
};
const rectOf=(page)=>page.evaluate(()=>{
  const n=document.getElementById('vt-backup-note');
  if(!n) return null;
  const st=getComputedStyle(n); if(st.display==='none') return null;
  const r=n.getBoundingClientRect();
  const fixed=[['شيب وضع العرض',document.getElementById('ro-on')],['شيب وضع المالك',document.getElementById('vm-owner')],['شيب النسخ',document.getElementById('vt-backup-status')],['أزرار التصدير',document.getElementById('vt-export-bar')]]
    .map(([name,el])=>{ if(!el) return null; const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden') return null; const b=el.getBoundingClientRect(); return {name,left:Math.round(b.left),right:Math.round(b.right),top:Math.round(b.top),bottom:Math.round(b.bottom)} }).filter(Boolean);
  return {pos:st.position,left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top),bottom:Math.round(r.bottom),w:Math.round(r.width),h:Math.round(r.height),fixed,vw:window.innerWidth};
});
const overlaps=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);

const runOne=async(w,h,label)=>{
  const page=await br.newPage();
  await page.setViewport({width:w,height:h});
  await seed(page,false);
  await page.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(page, R, 'backup-note');
  await sleep(8500);   /* التنبيه بيتحط بعد ٧ ثواني */

  const first=await rectOf(page);
  check(label+': التنبيه ظهر', !!first, JSON.stringify(first&&{top:first.top,bottom:first.bottom}));
  if(first){
    check(label+': عرض محدود مش بعرض الشاشة', first.w<=Math.min(560,w*0.92)+2, 'w='+first.w+' من '+w);
    check(label+': مش راكب على أي عنصر ثابت تحت', first.fixed.filter(f=>overlaps(first,f)).length===0, first.fixed.filter(f=>overlaps(first,f)).map(f=>f.name).join(' • ')||'منفصل عن: '+first.fixed.map(f=>f.name).join(', '));
    check(label+': مش بعرض الشاشة الكامل (مش بار)', first.w < w-40 || w<600, 'w='+first.w);
  }
  await page.screenshot({path:SHOTS+'/backup-note-'+w+'.png'});

  /* بيختفي لوحده: بيظهر عند ٧ ثواني وبيقعد ١٢ → بنستنى لـ٢١ */
  await sleep(13000);
  const gone=await rectOf(page);
  check(label+': اختفى لوحده بعد ~١٢ ثانية', gone===null, JSON.stringify(gone&&{top:gone.top}));

  /* ومش بيرجع تاني في نفس الجلسة (الدورة كل ٦٠ ثانية) */
  await page.evaluate(()=>{ try{ window.__vetoraBackupNotice() }catch(e){} });
  await sleep(800);
  const again=await rectOf(page);
  check(label+': مش بيرجع في نفس الجلسة', again===null, JSON.stringify(again&&{top:again.top}));
  await page.close();

  /* ملاحظة: لو فيه نسخة يدوية حديثة، مش بيظهر خالص */
  const p2=await br.newPage();
  await p2.setViewport({width:w,height:h});
  await seed(p2,true);
  await p2.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
  await sleep(8500);
  const none=await rectOf(p2);
  check(label+': مفيش تنبيه لما فيه نسخة حديثة', none===null, JSON.stringify(none&&{top:none.top}));
  await p2.close();
};

await runOne(1280,1000,'1280');
await runOne(430,900,'430');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
