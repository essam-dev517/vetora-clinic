/* لينك العميل: الجهاز بيزامن عادي (الرابط الافتراضي) لكن إعداد السحابة المحفوظ ناقص الـurl.
 * الفحص بيأكد إن الدوسة على «لينك» بتوصل للسيرفر فعلًا (طلب اتبعت ورجع توكن)،
 * وإن حالة الفشل الحقيقية لسه بترجّع رسالة واضحة. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
import { todayLocal } from './lib/today.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8837), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const TODAY=todayLocal();
const openApp=async(w,h)=>{
  const p=await br.newPage(); await p.setViewport({width:w||1280,height:h||1000});
  await p.evaluateOnNewDocument((TODAY)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-clink'));
    /* الحالة اللي عند العميل: إعداد سحابة محفوظ بس من غير url */
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:true}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'jwt-test',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedAt:'10:00',openedBy:'محمد',openingCash:500,history:[]}));
    localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أم يوسف عبد الرحمن الطويلة',phone:'01012345678',balanceDue:0,pets:[]},{id:'c2',name:'عميل تاني',phone:'01000000000',balanceDue:0,pets:[]}]));
    localStorage.setItem('vetora_inventory_v5','[]');localStorage.setItem('vetora_sales_v5','[]');localStorage.setItem('vetora_movements_v1','[]');localStorage.setItem('vetora_expenses_v5','[]');localStorage.setItem('vetora_payables_v5','[]');localStorage.setItem('vetora_home_visits_v1','[]');
    const native=window.fetch;
    window.__clinkCalls=[];
    window.fetch=function(u,o){
      var url=String(u||'');
      if(url.indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));
      if(url.indexOf('/functions/v1/client-page')>=0){
        window.__clinkCalls.push(url);
        if(localStorage.getItem('vt_mint_fail')==='1') return Promise.reject(new Error('offline-test'));
        return Promise.resolve(new Response(JSON.stringify({token:'tok-test'}),{status:200,headers:{'Content-Type':'application/json'}}));
      }
      return native.apply(this,arguments);
    };
  },TODAY);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'}); await sleep(4500);
  await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(4500);
  /* وضع المالك */
  await p.evaluate(()=>{const b=document.getElementById('vm-owner');if(b)b.click()}); await sleep(500);
  await p.evaluate(()=>{const el=document.querySelector('input[type=password]');if(!el)return;const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;s.call(el,'123456');el.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(250);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0];if(b)b.click()}); await sleep(2500);
  /* شاشة العملاء */
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a')].filter(x=>/العيادة والعملاء/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0];if(b)b.click()}); await sleep(2500);
/* بانل «صفحة العميل» بقى مطوي افتراضيًا — بنفتحه بضغطة الزرار زي المستخدم */
await p.evaluate(() => { const b = document.querySelector('[data-testid="client-link-toggle"]'); if (b) b.click() }); await sleep(600);
  return p;
};

/* ===== ١) الإعداد ناقص الـurl: الدوسة على «لينك» لازم توصل للسيرفر ===== */
const p=await openApp(1280,1000);
await fixtureCheck(p, R, 'review-fixes-clientlink');
const hasCard=await p.evaluate(()=>!!document.getElementById('vt-client-link-mount'));
check('لينك العميل: الكارت ظاهر في وضع المالك', hasCard, 'mount=' + hasCard);
await p.evaluate(()=>{const b=document.querySelector('[data-link-client]'); if(b) b.click()});
await sleep(2500);
const after=await p.evaluate(()=>{
  const out=document.querySelector('#vt-client-link-mount div[style*="word-break"]');
  return {calls:(window.__clinkCalls||[]).length, out:out?out.textContent:null,
          note:(document.getElementById('vt-cl-note')||{}).textContent||null};
});
check('لينك العميل: الطلب وصل للسيرفر رغم إن الإعداد المحفوظ ناقص الـurl',
  after.calls>=1, JSON.stringify({calls:after.calls}));
check('لينك العميل: اللينك اتعرض بعد الرد (مفيش رفض «مش متوصل بالسحابة»)',
  !!after.out && /client\.html\?t=tok-test/.test(after.out) && !/مش متوصل|مفيش رابط سحابة/.test(String(after.out)+String(after.note)),
  JSON.stringify(after));
await p.screenshot({path:SHOTS+'/clientlink-mint.png'});

/* ===== ٢) فشل حقيقي (الشبكة واقعة): رسالة واضحة مش نجاح صامت ===== */
await p.evaluate(()=>{ localStorage.setItem('vt_mint_fail','1') });
await p.evaluate(()=>{ const bs=[...document.querySelectorAll('[data-link-client]')]; if(bs[1]) bs[1].click() });
await sleep(2500);
const failRes=await p.evaluate(()=>{
  const out=document.querySelector('#vt-client-link-mount div[style*="word-break"]');
  return {out:out?out.textContent:null, calls:(window.__clinkCalls||[]).length};
});
check('لينك العميل: لما الشبكة تفشل الرسالة واضحة ومفيش لينك بيتعرض',
  !!failRes.out && /مفيش اتصال بالإنترنت/.test(failRes.out) && !/client\.html/.test(failRes.out),
  JSON.stringify(failRes));
await p.close();

/* ===== ٣) على شاشة ضيقة: أزرار الصف جوه الكادر ===== */
const p2=await openApp(430,900);
await sleep(1500);
const layout=await p2.evaluate(()=>{
  const card=document.getElementById('vt-client-link-mount');
  if(!card) return {err:'no card'};
  const cr=card.getBoundingClientRect();
  const btn=document.querySelector('[data-link-client]');
  if(!btn) return {err:'no button'};
  const br=btn.getBoundingClientRect();
  const name=btn.parentElement.querySelector('div');
  const nr=name?name.getBoundingClientRect():null;
  return {cardRight:Math.round(cr.right), btnRight:Math.round(br.right), btnLeft:Math.round(br.left),
          inside: br.right<=cr.right+1 && br.left>=cr.left-1, nameW:nr?Math.round(nr.width):null};
});
check('لينك العميل: زرار «لينك» جوه الكادر على 430', layout.inside===true, JSON.stringify(layout));
await p2.screenshot({path:SHOTS+'/clientlink-430.png'});
await p2.close();

await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
