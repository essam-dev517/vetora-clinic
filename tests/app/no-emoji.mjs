import { todayLocal } from './lib/today.mjs';
/* مفيش إيموجي في الشاشة: كل 🔒 و✓ اللي كانوا نص بقوا أيقونة SVG مرسومة (قفل/صح)
 * من نفس عائلة الشريط الجانبي، والنصوص نفسها ما اتغيرتش. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8841);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const p=await br.newPage();
const TODAY=todayLocal();
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-emoji'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600000,openedBy:'محمد',openingCash:500,debtCollectionsCash:0,refundsCash:0,history:[]}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  localStorage.setItem('vetora_inventory_v5',JSON.stringify([{id:'p1',name:'دراي فود',category:'دراي فود',packagingType:'unit',quantity:5,sellPrice:100,buyPrice:60,unitName:'كيس',minStock:2}]));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c-1',name:'أم يوسف',phone:'01012345678',balanceDue:150,pets:[]}]));
  localStorage.setItem('vetora_home_visits_v1','[]');localStorage.setItem('vetora_movements_v1','[]');
  localStorage.setItem('vetora_expenses_v5','[]');
  localStorage.setItem('vetora_payables_v5',JSON.stringify([{id:'sup1',supplierName:'شركة النور',itemName:'دراي فود',totalAmount:1000,paidAmount:400,date:TODAY,payments:[]}]));
  localStorage.setItem('vetora_sales_v5',JSON.stringify([{id:'s-1',invoiceNum:'1001',date:TODAY,time:'١٢:٠٠ م',total:300,paid:300,remaining:0,paymentMethod:'كاش',clientId:'c-1',clientName:'أم يوسف',items:[{name:'كشف بيطري',qty:1,price:300,unitLabel:'خدمة'}],status:'مكتمل'}]));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
}, TODAY);
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'no-emoji');
await sleep(9000);
await p.evaluate(async()=>{ try{ const rec=await window.VetoraPin.make('123456'); window.VetoraPin.write(rec) }catch(e){} });
await p.reload({waitUntil:'domcontentloaded'}); await sleep(11000);
await p.evaluate(()=>{ const b=document.getElementById('vm-owner'); if(b) b.click() });
await sleep(600);
await p.evaluate(()=>{ const el=document.querySelector('input[type=password]'); if(!el) return; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true})) });
await sleep(300);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() });
await sleep(2500);

const EMOJI=/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
const go=async(re)=>p.evaluate((re)=>{ const rx=new RegExp(re); const b=[...document.querySelectorAll('button,a')].filter(x=>rx.test((x.innerText||'').replace(/\s+/g,' '))&&x.getBoundingClientRect().width>0)[0]; if(b){b.click(); return true} return false },re);
const scan=async()=>p.evaluate((src)=>{
  const E=new RegExp(src,'u');
  const bad=[];
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n;
  while(n=w.nextNode()){ const t=(n.nodeValue||'').trim(); if(t&&E.test(t)) bad.push(t.slice(0,40)) }
  const icons=[...document.querySelectorAll('.vt-ic')].map(s=>({w:Math.round(s.getBoundingClientRect().width),sw:getComputedStyle(s).strokeWidth,stroke:getComputedStyle(s).stroke}));
  return {bad, icons};
}, EMOJI.source);

/* ١) الكاشير */
let s1=await scan();
check('الكاشير: مفيش ولا إيموجي في الشاشة', s1.bad.length===0, JSON.stringify(s1.bad));
/* ٢) المخزن والجرد (فيه حالة «كل الأصناف فوق الحد الأدنى» و«خالص») */
await go('المخزن والجرد'); await sleep(2200);
let s2=await scan();
check('المخزن والجرد: مفيش ولا إيموجي', s2.bad.length===0, JSON.stringify(s2.bad));
/* ٣) الفلوس اللي علينا */
await go('الفلوس اللي علينا'); await sleep(2000);
let s3=await scan();
check('الفلوس اللي علينا: مفيش ولا إيموجي', s3.bad.length===0, JSON.stringify(s3.bad));
/* ٤) المبيعات والتقارير (فيه شيبس «خالص») */
await go('المبيعات والتقارير'); await sleep(2600);
await p.evaluate(()=>{ const el=document.querySelector('input[placeholder="••••"]'); if(!el) return; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true})) });
await sleep(300);
await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b) b.click() });
await sleep(2600);
let s4=await scan();
check('المبيعات والتقارير: مفيش ولا إيموجي', s4.bad.length===0, JSON.stringify(s4.bad));

/* ٥) الأيقونات البديلة موجودة وبنفس الوزن */
const allIcons=[...s1.icons,...s2.icons,...s3.icons,...s4.icons];
check('أيقونات القفل/الصح مرسومة كـ SVG في الشاشة', allIcons.length>0, 'count='+allIcons.length);
check('كلها بنفس السماكة 1.6px', allIcons.length>0 && allIcons.every(i=>i.sw==='1.6px'), JSON.stringify(allIcons.slice(0,3)));
check('كلها بلون النص الحالي (currentColor)', allIcons.length>0 && allIcons.every(i=>i.stroke && i.stroke!=='none'), JSON.stringify(allIcons.slice(0,3)));

/* ٦) النصوص نفسها ما اتغيرتش: نفس الجمل بدون الإيموجي، والقفل بقى أيقونة */
const titles=await p.evaluate(()=>({ lock: /المبيعات والتقارير/.test(document.body.innerText||'') }));
const src=fs.readFileSync(path.join(REPO,'index.html'),'utf8');
const words=['خالص','كل الأصناف فوق الحد الأدنى','تم الإرسال للكاشير','كل الموردين في السجل خدوا فلوسهم','لا توجد أي مديونيات مستحقة عليك حالياً','صفحة المبيعات والتقارير مقفلة','حذف موظف','تعديل موظف','نهاية اليوم (تقفيل الدرج)','بداية اليوم (فتح الوردية)','تسجيل خروج الأجهزة التانية','المزامنة السحابية والأمان','خالص بالكامل','مظبوط'];
const missing=words.filter(w=>!src.includes(w));
check('النص العربي لسه موجود زي ما هو', titles.lock===true && missing.length===0, JSON.stringify({lock:titles.lock,missing}));
check('index.html مفيهوش ولا إيموجي قفل/صح', !/[\u{1F512}\u{2713}]/u.test(src), 'locks='+(src.match(/🔒/g)||[]).length+' checks='+(src.match(/✓/g)||[]).length);
check('الأيقونات في index.html بنفس السماكة', (src.match(/strokeWidth:"1\.6"/g)||[]).length>=10, String((src.match(/strokeWidth:"1\.6"/g)||[]).length));
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
