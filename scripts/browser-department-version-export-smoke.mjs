import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {buildPagesPreview,pagesBase} from './build-pages-preview.mjs';

const engine=process.env.BROWSER_ENGINE||'chromium';
const mobile=process.env.BROWSER_VIEWPORT==='mobile';
assert(['chromium','webkit','firefox'].includes(engine)&&process.env.BROWSER_QA_ROOT);
const browserTool=createRequire(path.join(path.resolve(process.env.BROWSER_QA_ROOT),'package.json'))('playwright');
const origin='http://127.0.0.1:4189',base=origin+pagesBase;
const directory=await mkdtemp(path.join(os.tmpdir(),'vahedchi-department-export-'));
const errors=[],requests=[];
let server,browser;
try{
 buildPagesPreview({brand:'vahedchi',output:directory});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4189','--strictPort','--base='+pagesBase,'--outDir',directory],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<80;i++){if(server.exitCode!==null)break;try{if((await fetch(base)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}
 assert(ready,'Disposable department preview did not start.');
 browser=await browserTool[engine].launch({headless:true});
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},locale:'fa-IR',hasTouch:mobile,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'});
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin||/^(?:\/DarsChin)?\/api(?:\/|$)/.test(u.pathname)){requests.push(u.pathname);return route.abort();}
  return route.continue();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'#/demo/admin?tab=offerings',{waitUntil:'domcontentloaded'});
 const preview=page.locator('[data-department-preview]');
 await preview.waitFor();
 await preview.locator('summary').first().press('Enter');
 const department=preview.getByRole('region',{name:'آزمایشگاه برنامه‌ریزی ارائه ترم آینده',exact:true});
 await department.waitFor();
 const draft=department.getByRole('region',{name:'نسخه‌بندی و تأیید نمونه',exact:true});
 const get=(name)=>draft.getByRole('button',{name,exact:true});
 const csv='دریافت CSV برنامه نمونه', html='دریافت جدول HTML نمونه';
 const capacity=department.getByRole('article',{name:'گروه نمونه ۱',exact:true}).getByRole('spinbutton',{name:'ظرفیت',exact:true});
 const teacher=department.getByRole('combobox',{name:'فیلتر استاد جدول'});
 async function download(label,revision,ext){
  const button=get(label);
  assert(await button.isVisible(), 'A frozen valid revision must remain downloadable independently of the scratch timetable.');
  const event=page.waitForEvent('download');
  await button.press('Enter');
  const file=await event;
  assert.equal(file.suggestedFilename(),`vahedchi-synthetic-department-v${revision}.${ext}`);
  return await readFile(await file.path());
 }
 assert.equal(await get(csv).count(),0);
 await get('ثبت نسخه نمونه').press('Enter');
 const draftCsv=await download(csv,1,'csv');
 await capacity.fill('99');assert.equal(await get(csv).count(),0,'Dirty editable drafts must not silently export the earlier version.');
 await capacity.fill('30');
 await get('ارسال نمونه برای بررسی').press('Enter');
 const submittedCsv=await download(csv,2,'csv'),submittedHtml=await download(html,2,'html');
 await draft.getByRole('textbox',{name:'دلیل برگشت',exact:true}).fill('بازبینی دادهٔ ساختگی');
 await get('برگشت برای اصلاح نمونه').press('Enter');
 const returnedCsv=await download(csv,3,'csv');
 await get('ثبت نسخه نمونه').press('Enter');
 await get('ارسال نمونه برای بررسی').press('Enter');
 await get('تأیید نسخه نمونه توسط آموزش').press('Enter');
 const approvedCsv=await download(csv,6,'csv'),approvedHtml=await download(html,6,'html');
 const catalog=department.locator('[data-department-week]');
 await teacher.selectOption('a');assert.equal(await catalog.locator('[data-department-session]').count(),1);
 await capacity.fill('99');
 const unchangedCsv=await download(csv,6,'csv'),unchangedHtml=await download(html,6,'html');
 assert.deepEqual(unchangedCsv,approvedCsv,'Dirty input and active teacher filter cannot leak into immutable CSV.');
 assert.deepEqual(unchangedHtml,approvedHtml,'Both artifact formats must use the identical saved revision.');
 for(const [text,revision,status] of [[draftCsv,1,'پیش‌نویس آزمایشی'],[submittedCsv,2,'در انتظار بررسی آزمایشی'],[returnedCsv,3,'برگشت آزمایشی برای اصلاح'],[approvedCsv,6,'تأیید آزمایشی']]){
  const lines=String(text).replace(/^\uFEFF/,'').trimEnd().split('\r\n');
  assert.equal(lines.length,3,'Both simultaneous saved teaching assignments must be exported.');
  for(const [i,name,teacher,cap] of [[1,'مدارهای الکتریکی','استاد نمونه الف',30],[2,'سیگنال‌ها و سیستم‌ها','استاد نمونه ب',35]]){
   assert(lines[i].startsWith(`"${status}؛ غیررسمی","${revision}",`));
   assert(lines[i].includes(`"${name}","s${i}","1","${teacher}","شنبه","08:00","10:00","3","${cap}"`));
  }
  assert(!String(text).includes('بازبینی دادهٔ ساختگی'));
 }
 const rows=await page.evaluate(source=>{
  const parsed=new DOMParser().parseFromString(source,'text/html');
  return {articles:parsed.querySelectorAll('article').length,header:parsed.querySelector('p')?.textContent,
   rows:[...parsed.querySelectorAll('tbody tr')].map(tr=>[...tr.querySelectorAll('td')].map(td=>td.textContent))};
 },String(approvedHtml));
 assert.equal(rows.articles,2);
 assert.match(rows.header,/تأیید آزمایشی؛ غیررسمی.*نسخه 6/);
 assert.deepEqual(rows.rows.map(x=>[x[0],x[3],x[5],x[6],x[8]]),[
  ['مدارهای الکتریکی','استاد نمونه الف','08:00','10:00','30'],
  ['سیگنال‌ها و سیستم‌ها','استاد نمونه ب','08:00','10:00','35'],
 ]);
 await draft.getByText('تاریخچه نسخه‌های نمونه',{exact:true}).press('Enter');
 const history=draft.getByRole('region',{name:'دریافت نسخه قبلی',exact:true});
 await history.waitFor({timeout:3000});
 const past=history.getByRole('combobox',{name:'نسخهٔ قبلی برای دریافت',exact:true});
 const pastCsv='دریافت CSV نسخهٔ انتخاب‌شده',pastHtml='دریافت HTML نسخهٔ انتخاب‌شده';
 assert(await get(pastCsv).isDisabled(),'Historical downloads require an explicit choice.');
 assert(await get(pastHtml).isDisabled());
 assert.deepEqual(await past.locator('option').evaluateAll(options=>options.map(option=>option.value)),['','5','2'],
  'Only earlier submitted or approved, reviewable revisions should be available.');
 await past.selectOption('2');
 assert.deepEqual(await download(pastCsv,2,'csv'),submittedCsv,'The historical CSV must be byte-identical to the originally submitted export.');
 assert.deepEqual(await download(pastHtml,2,'html'),submittedHtml,'The historical timetable must be byte-identical to the originally submitted export.');
 assert.equal(await capacity.inputValue(),'99','Downloading history must not restore or mutate the editor.');
 assert.equal(await teacher.inputValue(),'a','Downloading history must not change the live filter.');
 assert.deepEqual(await download(csv,6,'csv'),approvedCsv,'Historical selection must not replace the current approved revision.');
 await past.selectOption('');
 assert(await get(pastCsv).isDisabled(),'Clearing history choice must disable download again.');
 assert(await get(pastHtml).isDisabled());
 await past.selectOption('5');
 const laterSubmission=String(await download(pastCsv,5,'csv'));
 assert(laterSubmission.includes('"در انتظار بررسی آزمایشی؛ غیررسمی","5",'));
 assert(!laterSubmission.includes('بازبینی دادهٔ ساختگی'),'Historical exports must exclude private reviewer notes.');
 if(process.env.DEPARTMENT_HISTORY_SCREENSHOT)await history.screenshot({path:process.env.DEPARTMENT_HISTORY_SCREENSHOT});
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log(`PASS: ${engine} ${mobile?'mobile':'desktop'}; 4 labelled revisions, both safe downloads, historical submission reproduced byte-for-byte; current approval, scratch editor and filters preserved.`);
}finally{
 await browser?.close();
 server?.kill('SIGTERM');
 await rm(directory,{recursive:true,force:true});
}
