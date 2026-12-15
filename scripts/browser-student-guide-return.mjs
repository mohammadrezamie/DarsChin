import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {buildPagesPreview,pagesBase} from './build-pages-preview.mjs';

const engine=process.env.BROWSER_ENGINE||'chromium';
const mobile=process.env.BROWSER_VIEWPORT==='mobile';
assert(['chromium','webkit','firefox'].includes(engine)&&process.env.BROWSER_QA_ROOT);
const browserTool=createRequire(path.join(path.resolve(process.env.BROWSER_QA_ROOT),'package.json'))('playwright');
const origin='http://127.0.0.1:4199', base=origin+pagesBase;
const directory=await mkdtemp(path.join(os.tmpdir(),'vahedchi-guide-return-'));
const key='darschin_browser_mock_pilot_v4';
const errors=[],unexpected=[];
let server,browser;
try{
 buildPagesPreview({brand:'vahedchi',output:directory});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4199','--strictPort','--base='+pagesBase,'--outDir',directory],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<80;i++){
  if(server.exitCode!==null)break;
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(ready,'Disposable guide preview did not start.');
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
 await page.evaluate(k=>{
  const data=JSON.parse(localStorage.getItem(k));
  if(data.profile.userId!=='demo-student')throw Error('Not the isolated synthetic account');
  Object.assign(data.plan,{journeyStep:6,selectedOfferingIds:['off-math2'],wishlistCourseIds:['math2']});
  localStorage.setItem(k,JSON.stringify(data));
 },key);
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
 const before=await saved();
 const pathToReview='#/demo/student?tab=registration&review=confirmed-week';
 const review = page.getByRole('region',{name:'جدول هفتگی گروه‌های ذخیره‌شده',exact:true});
 await page.goto(base+pathToReview,{waitUntil:'domcontentloaded'});
 await page.getByRole('navigation',{name:mobile?'دسترسی سریع میز کار دانشجو':'بخش‌های میز کار دانشجو'}).waitFor();
 await review.waitFor();
 if(mobile){
  await page.getByRole('button',{name:'بخش‌های بیشتر میز کار'}).click();
  const sheet=page.getByRole('dialog',{name:'سایر بخش‌های میز کار دانشجو'});
  await sheet.getByRole('link',{name:/راهنمای استفاده/}).press('Enter');
 }else{
  await page.locator('.vc-workspace-help').press('Enter');
 }
 const guide=page.locator('[data-public-product-page="/help"]');
 await guide.waitFor();
 const back=guide.getByRole('link',{name:'بازگشت به بخش قبلی میز کار',exact:true});
 await back.waitFor({timeout:5000});
 assert.match(await back.getAttribute('href'),/#\/demo\/student\?tab=registration&review=confirmed-week$/);
 assert.equal(await back.evaluate(el=>el.getBoundingClientRect().height>=44),true);
 await back.press('Enter');
 await page.waitForURL(url=>url.hash===pathToReview);
 await page.getByRole('navigation',{name:mobile?'دسترسی سریع میز کار دانشجو':'بخش‌های میز کار دانشجو'}).waitFor();
 await review.waitFor();
 assert.deepEqual(await saved(),before,'Guide navigation changed the synthetic saved plan');
 await page.goto(base+'#/help?return=https%3A%2F%2Fexample.invalid%2Fdashboard',{waitUntil:'domcontentloaded'});
 await guide.waitFor();
 assert.equal(await back.count(),0,'A public link must not create contextual workspace navigation');
 assert.match(await guide.locator('.vh-guide-task').allTextContents().then(x=>x.join(' ')),/رفتن به این بخش/);
 await guide.locator('.vh-guide-task[href$="tab=wishlist"]').waitFor({state:'attached'});
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
 console.log('PASS: '+engine+' '+(mobile?'mobile':'desktop')+' contextual guide round trip with unchanged synthetic state.');
}finally{
 await browser?.close();
 if(server){server.kill();await new Promise(resolve=>{if(server.exitCode!==null)resolve();else{server.once('exit',resolve);setTimeout(resolve,1500).unref();}});}
 await rm(directory,{force:true,recursive:true});
}
