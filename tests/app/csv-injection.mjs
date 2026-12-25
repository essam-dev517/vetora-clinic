/* CSV: خانة بتبدأ بـ = + - @ ما تتنفذش كمعادلة في Excel/Sheets، والرقم السالب الحقيقي يفضل رقم. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8808);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await br.newPage();
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-csv'));
  localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false}));
  localStorage.setItem('vetora_role_v1','owner');
  localStorage.setItem('vetora_staff_signed_v1',JSON.stringify({id:'st1',name:'محمد',at:new Date().toISOString()}));
  localStorage.setItem('vetora_staff_v5',JSON.stringify([{id:'st1',name:'محمد',code:'1234',active:true}]));
  const evil="=cmd|' /c calc'!A0";
  localStorage.setItem('vetora_audit_log_v5',JSON.stringify([
    {id:'a1',date:'2026-12-23',time:'02:00',ts:Date.now(),actionType:'بيع',target:'+SUM(1)',details:evil,severity:'warning'},
    {id:'a2',date:'2026-12-23',time:'02:01',ts:Date.now()-1,actionType:'مرتجع',target:'-2+3',details:'@import',severity:'normal'}
  ]));
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
});
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'csv-injection');
await new Promise(r=>setTimeout(r,2600));
const out = await p.evaluate(()=>{
  // تقرير: صفوف فيها اسم عميل خبيث ورقم سالب حقيقي
  window.__vetoraExportSections=function(){ return {title:'تقرير',meta:{period:'ديسمبر'},sections:[{name:'فواتير',columns:['العميل','الإجمالي'],rows:[["=1+2",-150.5],["+20",100],["@x",-3]]}]} };
  const rep=window.__vtReportExport?window.__vtReportExport():null;
  const aud=window.__vtAuditExport?window.__vtAuditExport({download:false}):null;
  return {reportCsv:rep&&rep.csv, auditCsv:aud&&aud.csv};
});
const cells=(csv)=>String(csv||'').split(/\r?\n/).filter(Boolean).map(l=>l.split(','));
const rawFormula=(csv)=>cells(csv).filter(r=>r.some(c=>/^"?[=+@]/.test(c))).length;
check('تصدير التقرير اشتغل', !!out.reportCsv, (out.reportCsv||'').slice(0,60));
check('تصدير السجل اشتغل', !!out.auditCsv, (out.auditCsv||'').slice(0,60));
check('تقرير: مفيش خانة بتبدأ بمعادلة', rawFormula(out.reportCsv)===0, 'خانات: '+rawFormula(out.reportCsv));
check('سجل: مفيش خانة بتبدأ بمعادلة', rawFormula(out.auditCsv)===0, 'خانات: '+rawFormula(out.auditCsv));
check('تقرير: القيمة الخبيثة اتحولت نص بعلامة \'', /"'=1\+2"/.test(out.reportCsv||''), (out.reportCsv||'').split(/\r?\n/).slice(-4).join(' | '));
check('سجل: التفاصيل الخبيثة اتحولت نص', /"'=cmd\|' \/c calc'!A0"/.test(out.auditCsv||''), '');
check('تقرير: الرقم السالب الحقيقي فضل رقم', /"-150\.5"/.test(out.reportCsv||'') && !/"'-150\.5"/.test(out.reportCsv||''), '');
check('تقرير: -3 فضل رقم', /"-3"/.test(out.reportCsv||''), '');
check('سجل: -2+3 اتحول نص (مش رقم)', /"'-2\+3"/.test(out.auditCsv||''), '');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
