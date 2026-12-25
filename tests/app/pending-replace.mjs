import { todayLocal } from './lib/today.mjs';
/* استعادة معلّقة مش مؤكدة ما تتنفذش لوحدها.
 * الشغل ده بيحط pendingReplace في مسارين (الاستعادة من ملف، والمسح). لو الفلاج اتكتب من غير
 * تأكيد صاحب الجهاز، التطبيق ما بيناديش vetora_restore خالص: بيسأل بكارت، والزرار «الغِها»
 * بيشيل الفلاج ويرفع بيانات الجهاز زي ما هي. */
import fs from 'fs'; import http from 'http'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8803);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:800}});
async function open(confirmed){
  const p=await br.newPage();
  await p.evaluateOnNewDocument((TODAY,CONF)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-badge'));
    localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
    localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
    localStorage.setItem('vetora_role_v1','owner');
    localStorage.setItem('vetora_clinic_profile_v5',JSON.stringify({branchName:'عيادة النور',ownerName:'عصام',phone1:'01111111111'}));
    localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
    localStorage.setItem('vetora_shift_v5',JSON.stringify({isOpen:true,date:TODAY,openedAtMs:Date.now()-3600e3,openingCash:500,history:[]}));
    var pr={at:Date.now()-60000,backupAt:Date.now()-3600000,src:'restore'};
    if(CONF){ pr.confirmed=true; pr.force=true; pr.forceAt=Date.now(); }
    localStorage.setItem('vetora_offline_sync_v1',JSON.stringify({ws:'vtr-qa-badge',pendingReplace:pr,lastSync:new Date().toISOString()}));
    window.__rpc=[];
    const native=window.fetch;
    window.fetch=function(u,o){ var s=String(u); if(s.indexOf('vetora_restore')>=0) window.__rpc.push('rpc');
      if(s.indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{},updated_at:new Date().toISOString(),version:1}]),{status:200,headers:{'Content-Type':'application/json'}}));
      return native.apply(this,arguments) };
  }, todayLocal(), confirmed);
  await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'pending-replace');
  await new Promise(r=>setTimeout(r,4000));
  return p;
}
const p=await open(false);
const a=await p.evaluate(()=>({rpc:window.__rpc.length, st:(()=>{try{return window.__vetoraOffline.state()}catch(e){return null}})(), pr:(()=>{try{return window.__vetoraOffline.pendingReplace()}catch(e){return null}})(), err:(()=>{try{return window.__vetoraOffline.meta().lastError}catch(e){return null}})(), card:[...document.querySelectorAll('button')].some(b=>(b.textContent||'').indexOf('الغِها')>=0)}));
check('مفيش نداء لـ vetora_restore من غير تأكيد', a.rpc===0, 'rpc='+a.rpc);
check('الفلاج لسه موجود (مش اتمسح لوحده)', !!a.pr, JSON.stringify(a.pr));
check('الرسالة بتقول إنها مش مؤكدة', /من غير تأكيد/.test(a.err||''), a.err);
check('الكارت ظهر', a.card===true, 'card='+a.card);
const b=await p.evaluate(()=>{ const t=[...document.querySelectorAll('button')].filter(b=>(b.textContent||'').indexOf('الغِها')>=0)[0]; if(t){t.click(); return true} return false });
await new Promise(r=>setTimeout(r,1500));
const c=await p.evaluate(()=>({pr:(()=>{try{return window.__vetoraOffline.pendingReplace()}catch(e){return null}})()}));
check('زرار «الغِها» موجود', b, '');
check('بعد «الغِها» الفلاج اتشال', c.pr===null, JSON.stringify(c.pr));
await p.close();
const p2=await open(true);
const d=await p2.evaluate(()=>({rpc:window.__rpc.length}));
check('استعادة مؤكدة بتتنفذ (بتنادي الدالة)', d.rpc>0, 'rpc='+d.rpc);
await p2.close();
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
