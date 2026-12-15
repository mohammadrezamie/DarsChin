import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {buildPagesPreview,pagesBase} from './build-pages-preview.mjs';

const engine=process.env.BROWSER_ENGINE||'chromium';
const mobile=process.env.BROWSER_VIEWPORT==='mobile';
assert(['chromium','webkit','firefox'].includes(engine)&&process.env.BROWSER_QA_ROOT);
const browserTool=createRequire(path.join(path.resolve(process.env.BROWSER_QA_ROOT),'package.json'))('playwright');
const origin='http://127.0.0.1:4197', base=origin+pagesBase;
const directory=await mkdtemp(path.join(os.tmpdir(),'vahedchi-exam-group-review-'));
const key='darschin_browser_mock_pilot_v4';
const errors=[],unexpected=[];
let server,browser;
try{
 buildPagesPreview({brand:'vahedchi',output:directory});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4197','--strictPort','--base='+pagesBase,'--outDir',directory],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<80;i++){
  if(server.exitCode!==null)break;
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(ready,'Disposable exam preview did not start.');
 browser=await browserTool[engine].launch({headless:true});
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,locale:'fa-IR',acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'});
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin||/^(?:\/DarsChin)?\/api(?:\/|$)/.test(u.pathname)){unexpected.push(u.pathname);return route.abort();}
  return route.continue();
 });
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'#/demo/student',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'پرونده‌ام را بررسی و تأیید کردم',exact:true}).click();
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.profile?.userId==='demo-student',key);
 const setPlan=async selected=>page.evaluate(({key,selected})=>{
  const data=JSON.parse(localStorage.getItem(key));
  if(data.profile.userId!=='demo-student')throw Error('Not the isolated synthetic account');
  const offerings=data.collections['/api/offerings'];
  for(const [id,date] of [
   ['off-math2','2026-04-10 09:00 - 10:00'],
   ['off-math2-alt','2026-04-12 11:00 - 12:00'],
   ['off-physics','2026-04-11 08:15 - 09:00'],
  ])offerings.find(x=>x.id===id).examDate=date;
  Object.assign(data.plan,{journeyStep:6,selectedOfferingIds:selected,wishlistCourseIds:['math2','physics']});
  localStorage.setItem(key,JSON.stringify(data));
 },{key,selected});
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
 const planner=page.locator('#schedule-planner-container');
 const button=planner.getByRole('button',{name:'دانلود تقویم امتحانات (ICS)',exact:true});
 const review=planner.getByTestId('exam-export-group-review');
 const open=async()=>{
  await page.goto(base+'#/demo/student?tab=schedule',{waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  await button.waitFor();
 };
 const download=async()=>{
  const output=page.waitForEvent('download');
  await button.press('Enter');
  const file=await output;
  assert.match(file.suggestedFilename(),/\.ics$/i);
  return String(await readFile(await file.path())).replace(/\r\n[ \t]/g,'');
 };
 await setPlan(['off-math2-alt','off-physics','off-math2']);
 await open();
 await review.waitFor({timeout:4000});
 assert.match(await review.innerText(),/ریاضی عمومی ۲/);
 assert.doesNotMatch(await review.innerText(),/فیزیک ۲/);
 assert.match(await button.getAttribute('aria-describedby'),/\bexam-export-coverage\b/);
 const mixedPlan=await saved(),mixed=await download();
 assert.equal(mixed.match(/BEGIN:VEVENT/g)?.length,1);
 assert.match(mixed,/UID:off-physics-20260411@darschyn\.local/);
 assert.doesNotMatch(mixed,/UID:off-math2/);
 assert.deepEqual(await saved(),mixedPlan);
 await setPlan(['off-math2','off-math2-alt']);
 await open();
 assert.equal(await button.isDisabled(),true);
 assert.equal(await review.isVisible(),true);
 await setPlan(['off-math2-alt','off-physics']);
 await open();
 assert.equal(await review.count(),0);
 const explicit=await saved(),resolved=await download();
 assert.equal(resolved.match(/BEGIN:VEVENT/g)?.length,2);
 assert.match(resolved,/UID:off-math2-alt-20260412@darschyn\.local/);
 assert.doesNotMatch(resolved,/UID:off-math2-20260410/);
 assert.deepEqual(await saved(),explicit);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS: '+engine+' '+(mobile?'mobile':'desktop')+'; mixed, ambiguous-only and explicit-group exports with exact calendar bytes and no plan mutation.');
}finally{
 await browser?.close();
 server?.kill('SIGTERM');
 await rm(directory,{recursive:true,force:true});
}
