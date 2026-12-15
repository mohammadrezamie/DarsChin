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
const origin='http://127.0.0.1:4196', base=origin+pagesBase;
const directory=await mkdtemp(path.join(os.tmpdir(),'vahedchi-off-grid-print-'));
const key='darschin_browser_mock_pilot_v4';
const errors=[],unexpected=[];
let server,browser;
try{
 buildPagesPreview({brand:'vahedchi',output:directory});
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4196','--strictPort','--base='+pagesBase,'--outDir',directory],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<80;i++){
  if(server.exitCode!==null)break;
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 assert(ready,'Disposable timetable preview did not start.');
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
 const title='روش‌های پیشرفتهٔ تحلیل سامانه‌های مخابراتی و طراحی مدارهای یکپارچهٔ کم‌مصرف برای شبکه‌های ارتباطی';
 const keyToken='ABCDEFGHIJKLMN0123456789'.repeat(4);
 await page.evaluate(({key,title,keyToken})=>{
  const data=JSON.parse(localStorage.getItem(key));
  if(data.profile.userId!=='demo-student')throw Error('Not the isolated synthetic account');
  const offerings=data.collections['/api/offerings'];
  Object.assign(offerings.find(x=>x.id==='off-math2'),{dayOfWeek:'شنبه',startTime:'۰۸:۱۰',endTime:'۰۹:۱۰'});
  Object.assign(offerings.find(x=>x.id==='off-physics'),{rawCourseName:title,dayOfWeek:'یکشنبه',startTime:'۱۹:۴۵',endTime:'۲۰:۳۰'});
  Object.assign(offerings.find(x=>x.id==='off-english'),{rawCourseName:keyToken,dayOfWeek:'',startTime:'',endTime:''});
  Object.assign(data.plan,{journeyStep:6,selectedOfferingIds:['off-math2','off-physics','off-english'],wishlistCourseIds:['math2','physics','english']});
  localStorage.setItem(key,JSON.stringify(data));
 },{key,title,keyToken});
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).plan,key);
 const before=await saved();
 await page.goto(base+'?plannerPrint=1#/demo/student?tab=schedule',{waitUntil:'domcontentloaded'});
 await page.reload({waitUntil:'domcontentloaded'});
 const planner=page.locator('#schedule-planner-container');
 const offGrid=planner.getByRole('region',{name:'کلاس‌های بدون زمان یا خارج از محدوده',exact:true});
 await offGrid.waitFor();
 const readable=async text=>{
  const label=offGrid.getByText(text,{exact:true});
  await label.waitFor();
  const metrics=await label.evaluate(node=>{
   const style=getComputedStyle(node);
   return {scroll:node.scrollWidth,client:node.clientWidth,whiteSpace:style.whiteSpace};
  });
  assert.notEqual(metrics.whiteSpace,'nowrap','Course name is not allowed to become a one-line ellipsis');
  assert.ok(metrics.scroll<=metrics.client+1,'Full course label remains inside the card');
 };
 await readable(title);
 await readable(keyToken);
 assert.match(await offGrid.innerText(),/۱۹:۴۵.*۲۰:۳۰/);
 assert.match(await offGrid.innerText(),/روز نامشخص/);
 assert.equal(await offGrid.getByRole('button',{name:/حذف/}).count(),2);
 await page.emulateMedia({media:'print'});
 const print=planner.getByRole('region',{name:'برنامهٔ هفتگی چاپی',exact:true});
 await print.waitFor();
 assert.equal(await print.locator('time[datetime="08:10"]').count(),1);
 assert.equal(await offGrid.locator('time[datetime="19:45"]').count(),1);
 assert.equal(await offGrid.locator('time[datetime="20:30"]').count(),1);
 await readable(title);
 await readable(keyToken);
 assert.equal(await offGrid.getByRole('button',{name:/حذف/}).count(),0);
 await page.evaluate(()=>localStorage.setItem('darschyn_theme_mode','dark'));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
 await page.emulateMedia({media:'screen'});
 const darkName=offGrid.getByText(title,{exact:true});
 await darkName.waitFor();
 assert.notEqual(await darkName.evaluate(node=>getComputedStyle(node).color),'rgb(17, 17, 17)','Screen dark theme must remain intact');
 await page.emulateMedia({media:'print'});
 await print.waitFor();
 for(const target of [offGrid.getByText(title,{exact:true}),offGrid.getByText(keyToken,{exact:true}),offGrid.getByRole('heading')]){
  assert.equal(await target.evaluate(node=>getComputedStyle(node).color),'rgb(17, 17, 17)','Dark mode must print dark ink on paper');
 }
 assert.deepEqual(await saved(),before);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS: '+engine+' '+(mobile?'mobile':'desktop')+'; complete off-grid labels on screen and in print, exact clocks, no print controls or plan mutation.');
}finally{
 await browser?.close();
 server?.kill('SIGTERM');
 await rm(directory,{recursive:true,force:true});
}
