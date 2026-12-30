/* «فتح وردية (بداية اليوم)» والوردية لسه مفتوحة: بدل ما يرفض برسالة حمراء، بيفتح بوابة عدّ الدرج
 * اللي بتقفل القديمة بفرقها وتفتح جديدة — مفيش ورديتين مفتوحتين في أي لحظة. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP=process.env.PUPPETEER_CORE||'/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8853);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1400,height:1000}});
const p=await br.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String((e&&e.message)||e).slice(0,160)));
const today=(()=>{const d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)})();
await p.evaluateOnNewDocument((TODAY)=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-shiftclose'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'',anonKey:'',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true,access:'owner'}]));
  localStorage.setItem('vetora_staff_roster_v1',JSON.stringify([{id:'st1',name:'محمد',code:'1234'}]));
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({name:'عيادة الاختبار',ownerName:'محمد',branchName:'عيادة الاختبار'}));
  /* وردية النهاردة بس فاتحة ١٤ ساعة: مفيش بوابة عند الإقلاع، والعلامة الحمراء ظاهرة */
  localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-14*3600000,openedAt:'08:00',openedBy:'محمد',openingCash:500,history:[]}));
  localStorage.setItem('vetora_clients_v5',JSON.stringify([{id:'c1',name:'عميل الاختبار',phone:'01000000000',balanceDue:0,pets:[],visits:[]}]));
  ['vetora_inventory_v5','vetora_sales_v5','vetora_movements_v1','vetora_expenses_v5','vetora_payables_v5','vetora_home_visits_v1'].forEach(k=>localStorage.setItem(k,'[]'));
  const n=window.fetch;window.fetch=function(u){if(String(u).indexOf('/rest/v1/vetora_state')>=0)return Promise.resolve(new Response('[]',{status:200,headers:{'Content-Type':'application/json'}}));return n.apply(this,arguments)};
}, today);
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'shift-close-dashboard');
await sleep(9000);
await p.evaluate(async()=>{try{const rec=await window.VetoraPin.make('123456');window.VetoraPin.write(rec)}catch(e){}});
await p.reload({waitUntil:'domcontentloaded'}); await sleep(10500);
await p.evaluate(()=>{try{window.__vetoraMode.unlock()}catch(e){}}); await sleep(1200);
await p.evaluate(()=>{const el=[...document.querySelectorAll('input')].filter(i=>i.type==='password'&&i.getBoundingClientRect().width>0)[0]; if(!el||el.tagName!=='INPUT')return; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(el,'123456'); el.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(400);
await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='تأكيد ودخول'&&x.getBoundingClientRect().width>0)[0]; if(b)b.click()}); await sleep(3000);
check('وضع المالك مفتوح', await p.evaluate(()=>{try{return !!window.__vetoraMode.isOwner()}catch(e){return false}}), '');

const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}'));
const badge=await p.evaluate(()=>{const t=document.body.innerText||''; return {long:/الوردية فاتحة بقالها|الوردية لسه مفتوحة/.test(t)}});
check('العلامة ظاهرة قبل التقفيل (وردية فاتحة ١٤ ساعة)', badge.long===true, JSON.stringify(badge));

/* زرار «فتح وردية (بداية اليوم)» من الداشبورد */
const clicked=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>/فتح وردية|بداية اليوم/.test(x.innerText||'')&&x.getBoundingClientRect().width>0)[0]; if(!b) return false; b.click(); return true});
await sleep(1500);
const gate=await p.evaluate(()=>({gate:!!document.getElementById('vm-cash'), title:(document.getElementById('vm-gate')||{}).innerText||''}));
check('الزرار بيفتح بوابة عدّ الدرج بدل الرسالة الحمراء', clicked===true && gate.gate===true, JSON.stringify(gate).slice(0,200));

/* عدّ الدرج: ٥٠٠ + ٣٠٠ بيع كاش = المتوقع ٨٠٠، والعدّ ٧٩٠ → فرق ١٠ */
await p.evaluate(()=>{
  const inp=document.getElementById('vm-cash');
  const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  set.call(inp,'790'); inp.dispatchEvent(new Event('input',{bubbles:true}));
});
await sleep(300);
const confirmed=await p.evaluate(()=>{const b=document.getElementById('vm-cgo'); if(!b) return false; b.click(); return true});
await sleep(6000);
await p.evaluate(()=>{try{location.reload()}catch(e){}}).catch(()=>{});
await sleep(9000);
const after=await p.evaluate(()=>JSON.parse(localStorage.getItem('vetora_shift_v5')||'{}'));
check('التقفيل اتنفذ والوردية القديمة اتقفلت', confirmed===true && after.isOpen===true && Number(after.openedAtMs)!==Number(before.openedAtMs), JSON.stringify({confirmed, openedAtMs:after.openedAtMs, was:before.openedAtMs}));
check('الوردية الجديدة بتاريخ اليوم وبرصيد العدّ', String(after.date)===today && Number(after.openingCash)===790, JSON.stringify({date:after.date, cash:after.openingCash}));
const hist=(after.history||[])[0]||{};
check('الوردية القديمة في السجل: مقفولة وبفرق الدرج محسوب', hist.isOpen===false && !!hist.closedAt && Number(hist.actualCash)===790, JSON.stringify({isOpen:hist.isOpen, closedAt:hist.closedAt, actualCash:hist.actualCash}));
check('مفيش ورديتين مفتوحتين', (after.history||[]).filter(h=>h&&h.isOpen).length===0, JSON.stringify((after.history||[]).map(h=>h&&h.isOpen)));
const badgeAfter=await p.evaluate(()=>{const t=document.body.innerText||''; return /الوردية فاتحة بقالها|الوردية لسه مفتوحة/.test(t)});
check('العلامة الحمراء اختفت بعد التقفيل', badgeAfter===false, String(badgeAfter));
check('no page errors', errs.length===0, errs.slice(0,3));
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
