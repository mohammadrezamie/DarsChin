import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const engine=process.env.BROWSER_ENGINE||'chromium';
const viewportName=process.env.BROWSER_VIEWPORT||'desktop';
const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set BROWSER_QA_ROOT to an isolated Playwright installation.');
assert(['chromium','firefox','webkit'].includes(engine),'Unknown browser engine.');
assert(['mobile','desktop'].includes(viewportName),'Unknown viewport.');
const requireBrowser=createRequire(path.join(path.resolve(runtime),'package.json'));
const playwright=requireBrowser('playwright');
const mobile=viewportName==='mobile';
const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
const origin='http://127.0.0.1:4173';
const base=origin+'/DarsChin/';
const artifacts=path.resolve('browser-artifacts');
await mkdir(artifacts,{recursive:true});
const report={engine,viewport,checks:[],pageErrors:[],unexpectedApiRequests:[],blockedExternalRequests:[]};
let server,browser,context,page;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function visible(locator,label){
  await locator.waitFor({state:'visible',timeout:20000});
  report.checks.push(label);
  console.log('PASS: '+label);
}
async function layout(label){
  const metrics=await page.evaluate(()=>({
    viewport:document.documentElement.clientWidth,
    documentWidth:document.documentElement.scrollWidth,
    direction:getComputedStyle(document.querySelector('.darschin-app-shell')||document.documentElement).direction,
  }));
  assert(metrics.documentWidth<=metrics.viewport+2,label+' has page-level horizontal overflow: '+JSON.stringify(metrics));
  assert.equal(metrics.direction,'rtl',label+' is not RTL');
  report.checks.push(label+' RTL and viewport fit');
}
async function screenshot(name){
  await page.screenshot({path:path.join(artifacts,name+'.png'),animations:'disabled',timeout:15000});
}
try{
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1',
    '--port','4173','--strictPort','--base','/DarsChin/'],{stdio:'inherit'});
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error('Local preview exited early.');
    try{const response=await fetch(base,{signal:AbortSignal.timeout(1000)});if(response.ok){ready=true;break;}}catch{}
    await delay(500);
  }
  assert(ready,'Local static preview did not start.');
  browser=await playwright[engine].launch({headless:true});
  context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',
    reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
  // This suite must never contact live providers or production endpoints.
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){
      report.blockedExternalRequests.push(url.origin);
      return route.abort();
    }
    if(/^\/(?:DarsChin\/)?api(?:\/|$)/.test(url.pathname)){
      report.unexpectedApiRequests.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>report.pageErrors.push(error.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}),'Public demo entry');
  await layout('Landing');
  await screenshot('01-landing');
  // Exercise explicit theme selection, storage persistence and reset.
  const selectTheme=async(mode)=>{
    if(mobile)await page.getByRole('combobox',{name:'انتخاب حالت نمایش'}).selectOption(mode);
    else await page.getByRole('button',{name:mode==='dark'?'حالت شب':'حالت روز',exact:true}).click();
    await page.waitForFunction(value=>document.documentElement.classList.contains('dark')===(value==='dark'),mode);
  };
  await selectTheme('dark');
  await layout('Dark landing');
  await screenshot('01b-landing-dark');
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}),'Landing after reload');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark')&&localStorage.getItem('darschyn_theme_mode')==='dark');
  report.checks.push('Dark theme persists after reload');
  await selectTheme('light');
  report.checks.push('Explicit light theme restored');
  if(mobile){
    await page.getByRole('button',{name:'بازکردن منوی اصلی',exact:true}).click();
    await visible(page.getByRole('dialog',{name:'منوی اصلی صفحه'}),'Mobile landing navigation opens');
    await page.getByRole('button',{name:'بستن منوی اصلی',exact:true}).click();
    await page.getByRole('dialog',{name:'منوی اصلی صفحه'}).waitFor({state:'hidden'});
    report.checks.push('Mobile landing navigation closes');
  }
  await page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}).click();
  await page.waitForURL(/#\/demo\/student(?:\?|$)/);
  await visible(page.getByText('دموی پایلوت برق علوم و تحقیقات — دانشجوی آزمایشی',{exact:true}),'Synthetic student workspace');
  if(mobile){
    await visible(page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}),'Student mobile dock');
    await page.getByRole('button',{name:'بخش‌های بیشتر میز کار'}).click();
    const sheet=page.getByRole('dialog',{name:'سایر بخش‌های میز کار دانشجو'});
    await visible(sheet,'Student mobile navigation sheet');
    await screenshot('02-student-navigation');
    await sheet.getByRole('button',{name:'بستن فهرست بخش‌ها'}).click();
    await sheet.waitFor({state:'hidden'});
    report.checks.push('Student mobile navigation closes');
  }else await visible(page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'}),'Student desktop navigation');
  await layout('Student workspace');
  await screenshot('03-student');
  await page.getByRole('button',{name:'بازنشانی دمو',exact:true}).click();
  const confirm=page.getByRole('alertdialog',{name:'تأیید بازنشانی'});
  await visible(confirm,'Demo reset requires confirmation');
  await confirm.getByRole('button',{name:'انصراف',exact:true}).click();
  await confirm.waitFor({state:'hidden'});
  report.checks.push('Demo reset can be cancelled');
  await page.goto(base+'#/demo/admin',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'مرکز مدیریت درس‌چین'}),'Synthetic admin workspace');
  if(mobile){
    await page.getByRole('button',{name:'بازکردن فهرست بخش‌های مدیریت'}).click();
    const menu=page.getByRole('dialog',{name:'فهرست بخش‌های مدیریت'});
    await visible(menu,'Admin mobile navigation opens');
    await screenshot('04-admin-navigation');
    await menu.getByRole('button',{name:'بستن فهرست مدیریت'}).click();
    await menu.waitFor({state:'hidden'});
    report.checks.push('Admin mobile navigation closes');
  }else await visible(page.getByRole('complementary',{name:'ناوبری دسکتاپ مدیریت'}),'Admin desktop navigation');
  await layout('Admin workspace');
  await screenshot('05-admin');
  // Open the two synthetic common surveys through the real admin UI.
  await page.goto(base+'#/demo/admin?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}),'Admin demand workspace');
  for(const year of ['۱۴۰۳','۱۴۰۲']){
    await page.getByRole('button',{name:new RegExp('نیازسنجی آزمایشی برق ورودی '+year)}).click();
    await page.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true}).click();
    await visible(page.getByRole('button',{name:'بستن نیازسنجی',exact:true}),'Opened synthetic common survey '+year);
  }
  await screenshot('05b-admin-demand');
  await page.goto(base+'#/demo/student?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}),'Student demand workspace');
  const cohort=page.getByRole('combobox',{name:'انتخاب ورودی آزمایشی'});
  await visible(cohort,'Static preview cohort selector');
  await visible(page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۳/}),'Student sees matching 1403 survey');
  assert.equal(await page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۲/}).count(),0,'Foreign cohort survey visible');
  await cohort.selectOption('demo-entry-1402');
  await visible(page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۲/}),'Student sees matching 1402 survey after switch');
  await page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۳/}).waitFor({state:'detached'});
  report.checks.push('Foreign cohort survey excluded on both versions');
  await layout('Student demand workspace');
  await screenshot('05c-student-demand');
  await page.goto(base+'#/admin',{waitUntil:'domcontentloaded'});
  await page.waitForURL(/#\/login(?:\?|$)/);
  await visible(page.getByRole('heading',{name:'فقط می‌خواهی سایت را امتحان کنی؟'}),'Anonymous real admin route redirects to login');
  await layout('Login');
  await screenshot('06-login');
  assert.deepEqual(report.pageErrors,[],'Uncaught browser errors');
  assert.deepEqual(report.unexpectedApiRequests,[],'Static preview attempted a live API request');
  console.log('PASS: '+report.checks.length+' browser checks; '+engine+' '+viewportName+'; isolated static preview.');
}catch(error){
  report.failure=error instanceof Error?error.message:String(error);
  if(page)await screenshot('failure').catch(()=>{});
  throw error;
}finally{
  await writeFile(path.join(artifacts,'report.json'),JSON.stringify(report,null,2)+'\n');
  await context?.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  server?.kill('SIGTERM');
}
