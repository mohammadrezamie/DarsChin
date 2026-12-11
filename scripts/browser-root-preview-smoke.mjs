import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
import {readFileSync,existsSync} from 'node:fs';
const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Set isolated Playwright root.');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const origin='http://127.0.0.1:4174';
const viewport=process.env.BROWSER_VIEWPORT==='mobile'?{width:390,height:844}:{width:1440,height:900};
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'ignore'});
let browser,context;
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
  const apiAttempts=[],pageErrors=[];
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname.startsWith('/api/')){apiAttempts.push(url.pathname);return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();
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
    await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    await notice.waitFor({state:'visible'});
    assert.equal(await page.locator('input[type="password"],input[type="tel"]').count(),0);
    assert.equal(await page.getByRole('img',{name:/تصویر کد امنیتی/}).count(),0);
    assert.equal(await page.getByRole('link',{name:'ورود دمو مدیر',exact:true}).count(),0);
    if(['/admin','/dashboard','/demo/admin'].includes(route))assert.equal(new URL(page.url()).pathname,'/login');
  }
  await page.goto(origin+'/demo/student',{waitUntil:'domcontentloaded'});
  await page.getByText('دانشجوی آزمایشی',{exact:true}).first().waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('دانشجوی آزمایشی',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'دریافت دروس',exact:true}).filter({visible:true}).click();
  const importer=page.getByRole('dialog',{name:'ورود دروس ارائه‌شده'});
  await importer.waitFor({state:'visible'});
  await importer.getByText('دانلود افزونه در این نسخه در دسترس نیست.',{exact:false}).waitFor();
  assert.equal(await importer.getByRole('button',{name:'دانلود افزونه (ZIP)',exact:true}).count(),0);
  assert.equal(await importer.locator('textarea').count(),1);
  await importer.getByRole('button',{name:'بستن پنجره واردکردن فایل'}).click();
  await importer.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('darschyn_auth_token')?.endsWith('.fixture')),true);
  assert.deepEqual(apiAttempts,[]);
  assert.deepEqual(pageErrors,[]);
  console.log('PASS: root preview direct paths, denied private/hosted admin routes, synthetic student reload, no real API or session mutation.');
}finally{
  await context?.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  server.kill('SIGTERM');
}
