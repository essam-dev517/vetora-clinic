/* «ورديتين من جهازين»: النص لازم يقول اللي الكود عارفه بس.
 * الوردية بقالها openedOn من v113. لو الطرفين شايلينه، النص يقول نفس الجهاز أو جهازين؛
 * لو مش موجود (وردية قديمة) النص يبقى محايد وما يدّعيش إن فيه جهاز تاني. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8804);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:800}});
const p=await br.newPage();
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-clash'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
  localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'}));
  localStorage.setItem('vetora_role_v1','owner');
  const native=window.fetch;
  window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
});
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'clash-wording', { pure: true, why: 'بتقيس نص التحذير من deviceId، دوال بحتة على مدخلات ثابتة' });
await new Promise(r=>setTimeout(r,2500));
const run=(a,b)=>p.evaluate((onA,onB)=>{
  const off=window.__vetoraOffline;
  const T1=1700000000000, T2=T1+3600000;
  const mk=(ms,on,name)=>{ const s={isOpen:true,date:'2026-12-23',openedAt:'02:03',openedAtMs:ms,openingCash:500,history:[],staffName:name}; if(on) s.openedOn=on; return s };
  const local={shift:mk(T2,onA,'محمد'), sales:[], clients:[], inventory:[]};
  const remote={shift:mk(T1,onB,'عصام'), sales:[], clients:[], inventory:[]};
  /* الأساس اللي التطبيق نفسه بيحتفظ بيه (baseOf) لآخر حالة شافها على السحابة: كده الدمج
     بيعتبر الوردية المحلية هي اللي اتغيرت، وهي اللي بتفوز، والتعارض بيظهر فعلاً. */
  const base=off.baseOf(remote);
  const out=off.merge(remote,local,base);
  const logs=(out&&out.payload&&out.payload.auditLogs)||[];
  const e=logs.filter(x=>x&&x.actionType==='تعارض وردية')[0];
  return e?String(e.details):null;
},a,b);
const same=await run('off-aaaa','off-aaaa');
check('نفس الـ deviceId → النص يقول «نفس الجهاز»', /نفس الجهاز/.test(same||''), same);
check('نفس الـ deviceId → مفيش «جهازين» في النص', !/جهازين/.test(same||''), same);
const diff=await run('off-aaaa','off-bbbb');
check('deviceId مختلف → النص يقول «جهازين مختلفين»', /جهازين مختلفين/.test(diff||''), diff);
const unknown=await run('','');
check('وردية قديمة بلا openedOn → نص محايد', /مش مسجل/.test(unknown||''), unknown);
check('وردية قديمة بلا openedOn → مفيش «جهازين»', !/جهازين/.test(unknown||''), unknown);
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
