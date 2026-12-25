/* الاستعادة من ملف: التحذير لازم يقف عند الفارق الحقيقي (صفوف مش في الملف)، معدود لكل قسم،
 * مش عند عمر الملف ومش عند الأعداد لوحدها. والملف اللي فيه كل اللي على الجهاز يعدّي من غير
 * أي تحذير — عشان ما يبقاش بيخوّف على الفاضي.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8806);
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:800}});
const p=await br.newPage();
await p.evaluateOnNewDocument(()=>{ localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-rd')); localStorage.setItem('vetora_cloud_cfg_v5',JSON.stringify({url:'http://127.0.0.1:8791',key:'qa',enabled:false})); localStorage.setItem('vetora_auth_session_v1',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:Date.now()+7200000,email:'q@q'})); localStorage.setItem('vetora_role_v1','owner');
  const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) }; });
await p.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(p, R, 'restore-diff', { pure: true, why: 'بتقيس restoreDiff على كائنات ثابتة جوّه الصفحة، مفيش ورشة' });
await new Promise(r=>setTimeout(r,2500));

const res = await p.evaluate(()=>{
  const D=window.__vetoraRestoreDiff, W=window.__vetoraRestoreWarnRows, A=window.__vetoraRestoreAge;
  if(!D||!W||!A) return {err:'helpers missing'};
  const sale=(id)=>({id:id,invoiceNum:'V-'+id,date:'2026-12-22',total:100});
  const cli=(id)=>({id:id,name:'عميل '+id});
  const cur={sales:[sale('s1'),sale('s2'),sale('s3')],clients:[cli('c1'),cli('c2')],inventory:[{id:'i1'}],shift:{isOpen:false}};
  // ١) الملف فيه s1,s2,c1 بس
  const fileOld={sales:[sale('s1'),sale('s2')],clients:[cli('c1')],inventory:[{id:'i1'}],shift:{isOpen:false}};
  const d1=D(fileOld,cur,{});
  // ٢) نفس الملف بالظبط
  const d2=D(cur,cur,{});
  // ٣) نفس عدد الفواتير لكن صفوف مختلفة
  const fileSame3={sales:[sale('s1'),sale('s2'),sale('s9')],clients:[cli('c1'),cli('c2')],inventory:[{id:'i1'}],shift:{isOpen:false}};
  const d3=D(fileSame3,cur,{});
  // ٤) صف اتشال على الجهاز وراجع في الملف
  const d4=D({sales:[sale('s1'),sale('s2'),sale('s3'),sale('s7')],clients:[cli('c1'),cli('c2')],inventory:[{id:'i1'}],shift:{isOpen:false}},cur,{sales:['s7']});
  const at=Date.now()-((3*24+4)*3600*1000);
  return {
    d1:{miss:d1.missingTotal,rows:d1.rows.map(r=>r.label+':'+r.missing.length+'/'+r.devN+'/'+r.fileN)},
    d2:{miss:d2.missingTotal,rows:d2.rows.length},
    d3:{miss:d3.missingTotal,rows:d3.rows.map(r=>r.label+':'+r.missing.length)},
    d4:{miss:d4.missingTotal,back:d4.backTotal},
    warn:W(d1,[],at).map(r=>r[0]+' = '+r[1]),
    age:A(at), ageNone:A(0),
    warnNone:W(d2,[],at).length
  };
});
if(res.err){ check('helpers موجودة',false,res.err) } else {
  check('ملف ناقص صف: الفواتير ١ مش في الملف والعملاء ١', res.d1.miss===2 && /الفواتير:1\/3\/2/.test(res.d1.rows.join(' ')) && /العملاء:1\/2\/1/.test(res.d1.rows.join(' ')), JSON.stringify(res.d1));
  check('ملف مطابق: صفر فارق ومفيش تحذير', res.d2.miss===0 && res.d2.rows===0 && res.warnNone===2, JSON.stringify(res.d2)+' warnRows='+res.warnNone);
  check('نفس العدد وصفوف مختلفة: الفارق بيظهر', res.d3.miss===1 && /الفواتير:1/.test(res.d3.rows.join(' ')), JSON.stringify(res.d3));
  check('صف اتشال ورجع في الملف: بيتعد كرجوع', res.d4.back===1, JSON.stringify(res.d4));
  check('صفوف التحذير فيها الفارق لكل قسم', res.warn.some(w=>/الفواتير = عندك 3 • الملف فيه 2 • 1 مش في الملف/.test(w)) && res.warn.some(w=>/العملاء = عندك 2 • الملف فيه 1 • 1 مش في الملف/.test(w)), JSON.stringify(res.warn));
  check('التحذير بيقول إن فيه نسخة أمان وإزاي يرجعها', res.warn.some(w=>/نسخة أمان من الوضع الحالي = اتحفظت على الجهاز — الإعدادات ← النسخ التلقائية/.test(w)), JSON.stringify(res.warn));
  check('عمر الملف مكتوب بالأيام والساعات', /قبل 3 أيام و4 ساعة/.test(res.age||''), res.age);
  check('ملف من غير تاريخ: بيقول كده صريح', /مش مكتوب فيه تاريخ/.test(res.ageNone||''), res.ageNone);
}
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
