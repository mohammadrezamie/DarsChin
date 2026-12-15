import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set isolated Playwright root.');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const origin='http://127.0.0.1:4174';
const viewport=process.env.BROWSER_VIEWPORT==='mobile'?{width:390,height:844}:{width:1440,height:900};
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'ignore'});
const artifacts=path.resolve('browser-artifacts');
mkdirSync(artifacts,{recursive:true});
let browser,context,page,stage='startup';
const apiAttempts=[],pageErrors=[];
try{
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)break;
    try{if((await fetch(origin,{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert(ready,'Root preview unavailable');
  assert(!existsSync('dist/server.cjs'),'Express runtime must not appear in root preview');
  const manifest=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'));
  assert.equal(manifest.start_url,'/demo/student');
  assert.deepEqual(manifest.shortcuts,[]);
  browser=await chromium.launch();
  context=await browser.newContext({viewport,locale:'fa-IR',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname.startsWith('/api/')){apiAttempts.push(url.pathname);return route.abort();}
    return route.continue();
  });
  page=await context.newPage();
  page.on('pageerror',()=>pageErrors.push('BROWSER_ERROR'));
  // A stale local claim must not enable private content or be modified in preview.
  await page.addInitScript(()=>{
    if(!localStorage.getItem('darschyn_auth_token')){
      const claim=btoa(JSON.stringify({id:'synthetic-preview-claim',roles:['super-admin'],permissions:['admin.panel.access']}));
      localStorage.setItem('darschyn_auth_token','fixture.'+claim+'.fixture');
    }
  });
  const notice=page.getByRole('region',{name:'محدودیت ورود در پیش‌نمایش'});
  for(const route of ['/login','/register','/forgot-password','/admin','/dashboard','/demo/admin']){
    stage='private-route denial: '+route;
    await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    await notice.waitFor({state:'visible'});
    assert.equal(await page.locator('input[type="password"],input[type="tel"]').count(),0);
    assert.equal(await page.getByRole('img',{name:/تصویر کد امنیتی/}).count(),0);
    assert.equal(await page.getByRole('link',{name:'ورود دمو مدیر',exact:true}).count(),0);
    if(['/admin','/dashboard','/demo/admin'].includes(route))assert.equal(new URL(page.url()).pathname,'/login');
  }
  const studentTitle=page.getByText('دموی پایلوت برق علوم و تحقیقات — دانشجوی آزمایشی',{exact:true});
  const readyWorkspace=page.locator('.dc-student-workspace .dc-stepper');
  stage='cold synthetic student workspace';
  await page.goto(origin+'/demo/student',{waitUntil:'domcontentloaded'});
  await studentTitle.waitFor({state:'visible'});
  await readyWorkspace.waitFor({state:'visible'});
  assert.equal(new URL(page.url()).pathname,'/demo/student');
  stage='reload synthetic student workspace';
  await page.reload({waitUntil:'domcontentloaded'});
  await studentTitle.waitFor({state:'visible'});
  await readyWorkspace.waitFor({state:'visible'});
  assert.equal(new URL(page.url()).pathname,'/demo/student');
  stage='offline manual import';
  await page.getByRole('button',{name:'دریافت دروس',exact:true}).filter({visible:true}).click();
  const importer=page.getByRole('dialog',{name:'ورود دروس ارائه‌شده'});
  await importer.waitFor({state:'visible'});
  await importer.getByText('دانلود افزونه در این نسخه در دسترس نیست.',{exact:false}).waitFor();
  assert.equal(await importer.getByRole('button',{name:'دانلود افزونه (ZIP)',exact:true}).count(),0);
  const manualText=importer.getByRole('textbox',{name:'یا جای‌گذاری متن خروجی افزونه:'});
  await manualText.waitFor({state:'visible'});
  const filePicker=importer.getByRole('button',{name:'انتخاب فایل دروس',exact:true});
  await filePicker.focus();
  const chooser=page.waitForEvent('filechooser');
  await filePicker.press('Enter');
  await (await chooser).setFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await page.waitForFunction(()=>document.querySelector('#textareaImportJson')?.value==='{}');
  await manualText.fill('{"synthetic":true}');
  assert.equal(await manualText.inputValue(),'{"synthetic":true}');
  await importer.getByRole('button',{name:'بستن پنجره واردکردن فایل'}).click();
  await importer.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('darschyn_auth_token')?.endsWith('.fixture')),true);
  stage='verify offline isolation';
  assert.deepEqual(apiAttempts,[]);
  assert.deepEqual(pageErrors,[]);
  console.log('PASS: root preview direct paths, denied private/hosted admin routes, synthetic student reload, no real API or session mutation.');
}catch(error){
  // Synthetic browser only; never dump storage, credentials, response bodies or arbitrary error text.
  writeFileSync(path.join(artifacts,'root-preview-failure.json'),JSON.stringify({stage,apiAttemptCount:apiAttempts.length,pageErrorCount:pageErrors.length},null,2));
  await page?.screenshot({path:path.join(artifacts,'root-preview-failure.png'),animations:'disabled',timeout:5000}).catch(()=>{});
  console.error('Root preview failed at: '+stage);
  process.exitCode=1;
}finally{
  await context?.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  server.kill('SIGTERM');
}
