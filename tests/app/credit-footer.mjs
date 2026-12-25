/* توقيع آخر الصفحة: ظاهر كامل على 1280 و430، جوه مسار الصفحة (مش عائم)،
 * مش بيركب على الشيبس وأزرار التصدير، مش بيزحّ الكاشير، ومش بيطلع في الطباعة ولا في أي تصدير.
 */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fixtureCheck } from './lib/fixture.mjs';
const PUP='/home/sandbox/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
const puppeteer=(await import(PUP)).default;
const REPO=process.env.REPO||'/downloads/repo', PORT=Number(process.env.PORT||8811), SHOTS=process.env.SHOTS||'/downloads';
const VAR=process.env.CREDIT_EXPECT||'en';
const EXPECT={
  ar:{dir:'rtl',name:'محمد عصام إبراهيم',line:'كلية الحاسبات وعلوم البيانات',lineDir:'rtl',tag:'ar'},
  en:{dir:'ltr',name:'Mohamed Essam Ibrahim',line:'Faculty of Computers and Data Science',lineDir:'ltr',tag:'en'},
  mix:{dir:'rtl',name:'محمد عصام إبراهيم',line:'Faculty of Computers and Data Science',lineDir:'ltr',tag:'mix'}
}[VAR];
const R={checks:[],pass:true}; const check=(n,ok,d)=>{R.checks.push({name:n,ok:!!ok,detail:d}); if(!ok)R.pass=false};
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent((q.url||'/').split('?')[0]); if(u==='/')u='/index.html'; const f=path.join(REPO,u); if(!f.startsWith(REPO)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no')} r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(PORT,'127.0.0.1',r));
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox'],defaultViewport:{width:1280,height:1000}});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
/* التاريخ المحلي مش UTC: بين ١٢ بالليل و٢ الصبح UTC بيفرق يوم، فالوردية تبقى «بتاعة امبارح»
   والكاشير يرفض يفتح — وده اللي خلّى الفحص يفشل بعد نص الليل ومش قبلها. */
const __d=new Date();
const TODAY=__d.getFullYear()+'-'+('0'+(__d.getMonth()+1)).slice(-2)+'-'+('0'+__d.getDate()).slice(-2);
const seed=async(page)=>{
  await page.evaluateOnNewDocument((TODAY)=>{
    localStorage.setItem('vetora_workspace_code',JSON.stringify('vtr-qa-cf'));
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
    localStorage.setItem('vetora_backups_v1',JSON.stringify([{id:'bk1',day:TODAY,at:new Date().toISOString(),bytes:2048,reason:'تلقائي'}]));
    const native=window.fetch; window.fetch=function(u){ if(String(u).indexOf('/rest/v1/vetora_state')>=0) return Promise.resolve(new Response(JSON.stringify([{payload:{}}]),{status:200,headers:{'Content-Type':'application/json'}})); return native.apply(this,arguments) };
  },TODAY);
};

const overlap=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);

const runOne=async(w,h,label)=>{
  const page=await br.newPage();
  await page.setViewport({width:w,height:h});
  await seed(page);
  await page.goto('http://127.0.0.1:'+PORT+'/index.html',{waitUntil:'domcontentloaded'});
await fixtureCheck(page, R, 'credit-footer');
  await sleep(3000);

  /* ١) موجود، ونصه صح، وجوه مسار الصفحة */
  const base=await page.evaluate(()=>{
    const f=document.getElementById('vt-credit-footer');
    if(!f) return {found:false};
    const st=getComputedStyle(f), r=f.getBoundingClientRect();
    const lineEl=f.querySelector('.vt-credit-line');
    return {found:true, text:(f.innerText||'').replace(/\s+/g,' ').trim(), position:st.position,
      dir:f.getAttribute('dir'), lineDir:lineEl?getComputedStyle(lineEl).direction:'',
      left:Math.round(r.left), right:Math.round(r.right), w:Math.round(r.width), count:document.querySelectorAll('#vt-credit-footer').length};
  });
  check(label+' ['+VAR+']: التوقيع موجود مرة واحدة', base.found&&base.count===1, JSON.stringify(base).slice(0,160));
  check(label+' ['+VAR+']: النص مكتوب صح', (base.text||'').indexOf(EXPECT.name)>=0&&(base.text||'').indexOf(EXPECT.line)>=0, base.text);
  check(label+' ['+VAR+']: اتجاه البلوك '+EXPECT.dir, base.dir===EXPECT.dir, base.dir);
  check(label+' ['+VAR+']: سطر الكلية اتجاهه '+EXPECT.lineDir, base.lineDir===EXPECT.lineDir, base.lineDir);
  check(label+' ['+VAR+']: جوه مسار الصفحة مش عائم', base.position==='static', base.position);
  check(label+': مش طالع بره الشاشة أفقيًا', base.left>=-1&&base.right<=w+1, base.left+'..'+base.right+' من '+w);

  /* ٢) عند آخر الصفحة: باين كامل ومش راكب على أي عنصر ثابت */
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await sleep(600);
  const atBottom=await page.evaluate(()=>{
    const r=(el)=>{ if(!el) return null; const s=getComputedStyle(el); if(s.display==='none'||s.visibility==='hidden') return null; const b=el.getBoundingClientRect(); return b.width>1&&b.height>1?{left:Math.round(b.left),right:Math.round(b.right),top:Math.round(b.top),bottom:Math.round(b.bottom)}:null };
    const f=document.getElementById('vt-credit-footer');
    return {
      footer:r(f),
      margin:parseFloat(getComputedStyle(f).marginBottom)||0,
      fixed:[['شيب وضع العرض',r(document.getElementById('ro-on'))],['شيب وضع المالك',r(document.getElementById('vm-owner'))],
             ['شيب النسخ',r(document.getElementById('vt-backup-status'))],['أزرار التصدير',r(document.getElementById('vt-export-bar'))],
             ['أيقونة الأدوات',r(document.getElementById('vt-bottom-toggle'))]]
             .filter(x=>x[1]).map(x=>({name:x[0],...x[1]})),
      vh:window.innerHeight
    };
  });
  check(label+': التوقيع باين كامل في آخر الصفحة', !!atBottom.footer&&atBottom.footer.top>=0&&atBottom.footer.bottom<=atBottom.vh+1, JSON.stringify(atBottom.footer)+' vh='+atBottom.vh);
  const hits=atBottom.fixed.filter(x=>overlap(atBottom.footer,x)).map(x=>x.name);
  check(label+': مش راكب على أي عنصر ثابت تحت', hits.length===0, hits.join(' • ')||'منفصل عن: '+atBottom.fixed.map(x=>x.name).join(', '));
  check(label+': مساحة محجوزة بقدر المكدّس مش رقم ثابت', atBottom.margin>0&&atBottom.fixed.length>0&&atBottom.margin>=(atBottom.vh-Math.min(...atBottom.fixed.map(x=>x.top))), 'margin='+atBottom.margin+' stackTop='+(atBottom.fixed.length?atBottom.vh-Math.min(...atBottom.fixed.map(x=>x.top)):0));
  await page.screenshot({path:SHOTS+'/credit-footer-'+w+'.png'});

  /* ٣) مش بيزحّ الكاشير */
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.evaluate(()=>{ const b=[...document.querySelectorAll('button,a')].filter(x=>/الكاشير/.test(x.textContent||''))[0]; b&&b.click() });
  await sleep(900);
  const measure=()=>page.evaluate(()=>{
    const pick=(re)=>{ const b=[...document.querySelectorAll('button')].filter(x=>re.test(x.textContent||''))[0]; if(!b) return null; const r=b.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)] };
    return {issue:pick(/إتمام الفاتورة/), total:(()=>{ const s=[...document.querySelectorAll('span')].filter(x=>/إجمالي الفاتورة/.test(x.textContent||''))[0]; if(!s) return null; const r=s.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top)] })()};
  });
  const withFooter=await measure();
  await page.evaluate(()=>{ const f=document.getElementById('vt-credit-footer'); if(f) f.style.display='none'; window.dispatchEvent(new Event('resize')); });
  await sleep(400);
  const without=await measure();
  await page.evaluate(()=>{ const f=document.getElementById('vt-credit-footer'); if(f) f.style.display=''; window.dispatchEvent(new Event('resize')); });
  check(label+': الكاشير ما اتزحش', JSON.stringify(withFooter)===JSON.stringify(without)&&!!withFooter.issue, JSON.stringify(withFooter)+' | '+JSON.stringify(without));

  /* ٤) مش بيطلع في الطباعة */
  await page.emulateMediaType('print');
  const printed=await page.evaluate(()=>{ const f=document.getElementById('vt-credit-footer'); return f?getComputedStyle(f).display:'missing' });
  await page.emulateMediaType('screen');
  check(label+': مختفي في الطباعة', printed==='none', printed);

  /* ٥) مش بيتسرّب في أي تصدير: مسار البيانات (اللي بيستخدم في الشغل) ومسار قراءة الشاشة */
  const exp=await page.evaluate(()=>{
    const out={};
    try{
      window.__vetoraExportSections=function(){ return {title:'تقرير',meta:{period:'ديسمبر'},sections:[{name:'فواتير',columns:['العميل','الإجمالي'],rows:[['أحمد',250]]}]} };
      const r=window.__vtReportExport?window.__vtReportExport({download:false}):null;
      out.report=r&&r.csv||'';
      const a=window.__vtAuditExport?window.__vtAuditExport({download:false}):null;
      out.audit=a&&a.csv||'';
    }catch(e){ out.err=String(e) }
    const f=document.getElementById('vt-credit-footer'), root=document.getElementById('root');
    out.footerOutsideRoot = !!(f&&root&&f.parentElement===document.body&&!root.contains(f));
    return out;
  });
  check(label+': تصدير التقرير اشتغل فعلًا', !!exp.report&&/أحمد/.test(exp.report), 'len='+String(exp.report||'').length);
  const WORDS=/عصام|الإسكندرية|الحاسبات|Essam|Alexandria|Faculty/;
  check(label+' ['+VAR+']: التوقيع مش في تصدير التقرير', !WORDS.test(exp.report||''), String(exp.report||'').slice(0,90));
  check(label+' ['+VAR+']: التوقيع مش في تصدير السجل', !WORDS.test(exp.audit||''), String(exp.audit||'').slice(0,60));
  check(label+': التوقيع بره حاوية البرنامج (فقراءة الشاشة مش هتشوفه)', exp.footerOutsideRoot===true, String(exp.footerOutsideRoot));
  await page.close();
};

await runOne(1280,1000,'1280');
await runOne(430,900,'430');
await br.close(); srv.close();
console.log(JSON.stringify(R,null,1)); process.exit(R.pass?0:1);
