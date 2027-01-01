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
const origin='http://127.0.0.1:4201', base=origin+pagesBase;
const directory=await mkdtemp(path.join(os.tmpdir(),'vahedchi-basket-repair-'));
const key='darschin_browser_mock_pilot_v4';
const errors=[],unexpected=[];
let server,browser;
try{
 buildPagesPreview({brand:'vahedchi',output:directory});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4201','--strictPort','--base='+pagesBase,'--outDir',directory],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<80;i++){
  if(server.exitCode!==null)break;
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(ready,'Disposable basket preview did not start.');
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
  Object.assign(data.plan,{journeyStep:4,selectedOfferingIds:['off-math2','off-physics'],wishlistCourseIds:['physics','missing-fixture-course','math2']});
  localStorage.setItem(k,JSON.stringify(data));
 },key);
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
 const before=await saved();
 await page.goto(base+'#/demo/student?tab=wishlist',{waitUntil:'domcontentloaded'});
 // A hash-only navigation can reuse the mounted dashboard and its old fixture.
 await page.reload({waitUntil:'domcontentloaded'});
 const repair=page.locator('[data-wishlist-repair]');
 const inspect=repair.getByRole('button',{name:'بررسی اصلاح سبد',exact:true});
 const explicit=repair.getByRole('button',{name:'تأیید حذف موارد خارج از فهرست',exact:true});
 await inspect.waitFor({timeout:15000});
 assert.equal(await explicit.count(),0);
 assert.deepEqual(await saved(),before);
 await inspect.press('Enter');
 assert.match(await repair.innerText(),/۱ مورد خارج از فهرست.*۲ درس فعلی/s);
 assert.deepEqual(await saved(),before);
 const cancel=repair.getByRole('button',{name:'حفظ سبد فعلی',exact:true});
 await cancel.press('Enter');
 assert.equal(await inspect.evaluate(el=>document.activeElement===el),true);
 assert.equal(await explicit.count(),0);
 assert.deepEqual(await saved(),before);
 await inspect.press('Enter');
 await page.getByRole('button',{name:'به‌روزرسانی فهرست چارت',exact:true}).click();
 await explicit.waitFor();
 assert.equal(await explicit.isDisabled(),true,'Review from an older catalog must not save');
 assert.deepEqual(await saved(),before);
 await repair.getByRole('button',{name:'حفظ سبد فعلی',exact:true}).press('Enter');
 await inspect.press('Enter');
 await explicit.press('Enter');
 await repair.waitFor({state:'detached'});
 const after=await saved();
 const {wishlistCourseIds:actual,...rest}=after;
 const {wishlistCourseIds:original,...prior}=before;
 assert.deepEqual(original,['physics','missing-fixture-course','math2']);
 assert.deepEqual(actual,['physics','math2']);
 assert.deepEqual(rest,prior,'No other saved plan fields may change');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'حذف ریاضی عمومی ۲ از سبد',exact:true}).waitFor();
 assert.deepEqual(await saved(),after);
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
 console.log('PASS: '+engine+' '+(mobile?'mobile':'desktop')+' review/cancel/stale refresh/confirmed basket repair with unchanged groups.');
}finally{
 await browser?.close();
 if(server){server.kill();await new Promise(resolve=>{if(server.exitCode!==null)resolve();else{server.once('exit',resolve);setTimeout(resolve,1500).unref();}});}
 await rm(directory,{force:true,recursive:true});
}
