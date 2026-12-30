import { todayLocal } from './lib/today.mjs';
/* الركن الشمال تحت: أي عنصر ثابت تحت (شيب الجهاز، شيب النسخ، أزرار الطباعة/CSV، شيب وضع
 * المالك، التوستات) ما يركبش على التاني — والقياس بين الحدود مش بالعين، وعلى 1280 و430.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8810), SHOTS=process.env.SHOTS||'/downloads';
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));

const seed=async(page,TODAY)=>{
  await page.evaluateOnNewDocument((TODAY)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-bs'));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedBy:'محمد',history:[]}));
    localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'p1',name:'دراي فود',category:'أكل',packagingType:'unit',quantity:5,sellPrice:100,buyPrice:60,unitName:'كيس'}]));
    localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s1',invoiceNum:'V-1',date:TODAY,time:'10:00',total:250,paid:250,remaining:0,status:'مكتمل',clientName:'عميل نقدي مباشر',items:[{name:'دراي فود',qty:1,price:250}],paymentMethod:'كاش',payments:[{method:'كاش',amount:250}]}]));
    localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'أحمد'}]));
    localStorage.setItem('vetora_audit_log_v5',JSON.stringify([]));
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',brandName:'عيادة الاختبار'}));
    /* شيب النسخ الاحتياطية بيظهر لما يكون فيه نسخ */
    localStorage.setItem('vetora_backups_v1',JSON.stringify([{id:'bk1',day:TODAY,at:new Date().toISOString(),bytes:2048,reason:'تلقائي'}]));
    const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  },TODAY);
};

const measure=async(page)=>page.evaluate(()=>{
  const out=[];
  const put=(name,el)=>{
    if(!el) return;
    const st=window.getComputedStyle(el);
    if(st.display==='none'||st.visibility==='hidden'||Number(st.opacity)===0) return;
    const r=el.getBoundingClientRect();
    if(r.width<1||r.height<1) return;
    out.push({name:name,left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height)});
  };
  put('شيب وضع العرض', document.getElementById('ro-on'));
  put('شيب وضع المالك', document.getElementById('vm-owner')||document.getElementById('vm-chip'));
  put('شيب النسخ', document.getElementById('vt-backup-status'));
  put('أزرار التصدير', document.getElementById('vt-export-bar'));
  put('توست التصدير', document.getElementById('vt-exp-toast'));
  put('شيب جهاز الموظف', document.getElementById('role-chip'));
  /* بالمعرّف مش برقم الطبقة: الرقم اتغيّر مع سلّم الطبقات (التوست بقى 300000) */
  const toast=document.getElementById('vt-app-toast');
  put('توست التطبيق', toast);
  const above=(window.__vetoraBottom&&window.__vetoraBottom.above)?Math.round(window.__vetoraBottom.above()):null;
  return {items:out, above:above, vw:window.innerWidth, vh:window.innerHeight};
});

const overlaps=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
const gapOf=(a,b)=>{ /* موجب = مسافة، سالب = تراكب */
  const dx=Math.max(b.left-a.right, a.left-b.right);
  const dy=Math.max(b.top-a.bottom, a.top-b.bottom);
  if(dx>0&&dy>0) return Math.max(dx,dy);           /* مش متقابلين أصلًا */
  return Math.max(dy,dx);
};

const runOne=async(w,h,label)=>{
  const page=await br.newPage();
  await page.setViewport({width:w,height:h});
  await seed(page,todayLocal());
  await page.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(page, R, 'bottom-stack');
  await sleep(2800);
  /* كلمة مرور إدارة عشان شاشات المالك تفتح */
  await page.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) }catch(e){} });
  /* على 430 الأثاث مخفي ورا أيقونة واحدة — بنفتحها عشان نقيس اللي جواها */
  if(w<=600){
    await page.evaluate(()=>{ const b=document.getElementById('vt-bottom-toggle'); if(b) b.click() });
    await sleep(600);
  }
  /* شاشة الكاشير */
  await page.evaluate(()=>{ const b=[...document.querySelectorAll('button,a')].filter(x=>/الكاشير/.test(x.textContent||''))[0]; b&&b.click() });
  await sleep(1000);
  /* توست التطبيق: بند مخصص بسعر صفر */
  await page.evaluate(()=>{
    const set=(ph,v)=>{ const el=[...document.querySelectorAll('input')].filter(i=>String(i.placeholder||'').indexOf(ph)>=0)[0]; if(!el) return false; const d=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; d.call(el,String(v)); el.dispatchEvent(new Event('input',{bubbles:true})); return true };
    set('خدمة مخصصة','سونار'); set('السعر','0');
    const b=[...document.querySelectorAll('button')].filter(x=>/^\s*\+\s*أضف\s*$/.test(x.textContent||''))[0]; b&&b.click();
  });
  await sleep(400);
  /* توست التصدير: زرار نسخ */
  const hasBar=await page.evaluate(()=>{ const b=document.getElementById('vt-exp-copy'); if(!b) return false; b.click(); return true });
  await sleep(400);
  /* الأثاث بيطوى لوحده بعد سكون — بنتأكد إنه مفتوح قبل القياس، وإلا هنقيس حاجة مخفية */
  const openNow=async()=>page.evaluate(()=>{ const el=document.getElementById('vt-export-bar'); if(!el) return false; const r=el.getBoundingClientRect(); const st=getComputedStyle(el); return r.width>1&&r.height>1&&st.display!=='none'&&st.visibility!=='hidden' });
  if(!(await openNow())){ await page.evaluate(()=>{ const b=document.getElementById('vt-bottom-toggle'); if(b) b.click() }); await sleep(700) }
  const m=await measure(page);
  const names=m.items.map(x=>x.name).join(' • ');
  check(label+': الأزرار والشيب موجودين فعلًا', m.items.length>=3, names);
  check(label+': أزرار التصدير ظاهرة', m.items.some(x=>x.name==='أزرار التصدير'), names);
  check(label+': توست التطبيق ظاهر', m.items.some(x=>x.name==='توست التطبيق'), names);
  check(label+': توست التصدير ظاهر', hasBar&&m.items.some(x=>x.name==='توست التصدير'), 'hasBar='+hasBar+' | '+names);
  /* مفيش تراكب بين أي اتنين */
  const pairs=[];
  for(let i=0;i<m.items.length;i++) for(let j=i+1;j<m.items.length;j++){
    const a=m.items[i],b=m.items[j];
    if(overlaps(a,b)) pairs.push(a.name+' × '+b.name+' (تراكب)');
  }
  check(label+': مفيش أي عنصرين متراكبين', pairs.length===0, pairs.join(' • ')||'كل العناصر منفصلة');
  /* كل عنصر جوه الشاشة أفقيًا */
  const outside=m.items.filter(x=>x.left<-1||x.right>m.vw+1).map(x=>x.name+' ['+x.left+','+x.right+'] من '+m.vw);
  check(label+': مفيش عنصر خارج الشاشة', outside.length===0, outside.join(' • ')||'كله جوه');
  /* فوق المكدّس فيه مكان للتوست */
  /* التوست مش جزء من المكدّس — بنقيس آخره من العناصر الثابتة بس */
  const stacked=m.items.filter(x=>!/^توست/.test(x.name));
  const topMost=Math.min(...stacked.map(x=>x.top));
  const stackTopOffset=m.vh-topMost;
  check(label+': التوست بيبدأ فوق آخر عنصر مكدّس', m.above!==null && m.above>=stackTopOffset+2, 'above='+m.above+' stackTop='+stackTopOffset);
  /* الشيب فوق أزرار التصدير مش راكب عليها: مسافة موجبة */
  const bar=m.items.filter(x=>x.name==='أزرار التصدير')[0];
  const chips=m.items.filter(x=>/شيب/.test(x.name));
  if(bar&&chips.length){
    const bad=chips.filter(c=>overlaps(c,bar)).map(c=>c.name);
    check(label+': الشيب مش راكب على أزرار التصدير', bad.length===0, bad.join(' • ')||'منفصلين');
  }
  await page.screenshot({path:SHOTS+'/bottom-stack-'+w+'.png'});
  await page.close();
};

await runOne(1280,1000,'1280');
await runOne(430,900,'430');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
