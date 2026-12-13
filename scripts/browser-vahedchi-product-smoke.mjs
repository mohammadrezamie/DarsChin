import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {buildPagesPreview,pagesBase} from './build-pages-preview.mjs';
const engine=process.env.BROWSER_ENGINE||'chromium',mobile=process.env.BROWSER_VIEWPORT==='mobile';
assert(['chromium','firefox','webkit'].includes(engine));assert(process.env.BROWSER_QA_ROOT);
const playwright=createRequire(path.join(path.resolve(process.env.BROWSER_QA_ROOT),'package.json'))('playwright');
const origin='http://127.0.0.1:4175',base=origin+pagesBase,viewport=mobile?{width:390,height:844}:{width:1440,height:900};
const output=await mkdtemp(path.join(os.tmpdir(),'vahedchi-product-')),artifacts=path.resolve('browser-artifacts');
await mkdir(artifacts,{recursive:true});
const report={engine,viewport,checks:[],pageErrors:[],unexpectedApiRequests:[],blockedExternalRequests:[]};
let server,browser,context,page;
const record=name=>{report.checks.push(name);console.log('VAHEDCHI PRODUCT PASS: '+name);};
const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('VITE_'))),NODE_ENV:'production'};
async function fit(label){const geometry=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dir:getComputedStyle(document.querySelector('.darschin-app-shell')).direction}));assert(geometry.scroll<=geometry.w+2,label+' '+JSON.stringify(geometry));assert.equal(geometry.dir,'rtl');}
try{
  buildPagesPreview({brand:'vahedchi',output,env});
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4175','--strictPort','--base='+pagesBase,'--outDir',output],{env,stdio:'inherit'});
  let ready=false;for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error('Product server exited');try{if((await fetch(base)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready);
  browser=await playwright[engine].launch({headless:true});context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){report.blockedExternalRequests.push(u.origin);return route.abort();}if(/^(?:\/DarsChin)?\/api(?:\/|$)/.test(u.pathname)){report.unexpectedApiRequests.push(u.pathname);return route.abort();}return route.continue();});
  page=await context.newPage();page.on('pageerror',e=>report.pageErrors.push(e.message));
  await page.goto(base+'#/',{waitUntil:'domcontentloaded'});await page.locator('[data-product-design="vahedchi"]').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-design-system'),'vahedchi');
  assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('.vc-welcome,.pasho-companion,.pasho-orbit,.pasho-studio-controls').count(),0);
  assert.equal(await page.locator('link[rel="manifest"]').count(),0);assert.match(await page.locator('link[rel="icon"]').getAttribute('href'),/vahedchi-icon\.svg$/);
  const marker=await (await fetch(base+'preview-version.json')).json();assert.equal(marker.brand,'vahedchi');assert.equal(marker.synthetic,true);
  assert.equal(await page.locator('.vh-preview-course').count(),3);assert.equal(await page.locator('.vh-hero .vh-primary').count(),1);
  await fit('product home');await page.screenshot({path:path.join(artifacts,'vahedchi-product-home-light.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('link',{name:'آشنایی با واحدچی',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#/');assert.equal(await page.locator('#product').evaluate(el=>document.activeElement===el),true);
  record('default Pages product: coherent identity, real sample, one primary action, no engineering controls, hash-safe anchor');
  await page.locator('select[aria-label="انتخاب حالت نمایش"]:visible').selectOption('dark');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));await page.evaluate(()=>window.scrollTo(0,0));await fit('dark product');await page.screenshot({path:path.join(artifacts,'vahedchi-product-home-dark.png'),fullPage:true,animations:'disabled'});
  await page.locator('.vh-hero .vh-primary').click();await page.locator('[data-product-workspace="student"]').waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('.pasho-companion,.pasho-orbit,.vc-cockpit-orbit').count(),0);await fit('student shell');
  assert.equal(await page.locator('.vc-cockpit,.darschin-mobile-home').count(),0);
  if(mobile)await page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}).getByRole('button',{name:'برنامه',exact:true}).click();
  else await page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'}).getByRole('button',{name:'برنامه من',exact:true}).click();
  await page.locator('[data-student-section="schedule"]').waitFor({state:'visible'});assert(new URL(page.url()).hash.includes('tab=schedule'));
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-student.png'),animations:'disabled'});record('student task navigation retains working workspace without rejected mascot');
  await page.goto(base+'#/demo/admin',{waitUntil:'domcontentloaded'});await page.locator('[data-product-workspace="management"]').waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('.pasho-companion,.pasho-orbit,[data-student-motion],.vc-cockpit').count(),0);await fit('management shell');
  await page.getByRole('button',{name:'جست‌وجوی سریع بخش‌های مدیریت',exact:true}).click();
  const search=page.getByRole('searchbox',{name:'جست‌وجوی بخش‌های مدیریت',exact:true});await search.waitFor();
  await search.fill('نیازسنجی');
  await page.getByRole('button',{name:'نیازسنجی و گزارش مدیر گروه',exact:true}).filter({visible:true}).click();
  await page.locator('.dc-workspace-section h2').filter({hasText:/^نیازسنجی و گزارش مدیر گروه$/}).waitFor();
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-management.png'),animations:'disabled'});record('professional workspace uses same product shell and no student effects');
  for(const route of ['/login','/register','/forgot-password']){await page.goto(base+'#'+route,{waitUntil:'domcontentloaded'});await page.locator('[data-product-auth]').waitFor();await page.locator('form').first().waitFor();await fit(route);assert.equal(await page.locator('.pasho-companion,.pasho-orbit').count(),0);await page.screenshot({path:path.join(artifacts,'vahedchi-product-'+route.slice(1)+'.png'),animations:'disabled'});}
  await page.goto(base+'#/help',{waitUntil:'domcontentloaded'});await page.locator('h1').first().waitFor();assert.equal(await page.locator('.pasho-companion,.pasho-orbit').count(),0);
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.unexpectedApiRequests,[]);record('shared identity and static boundary across access/help routes');
}catch(error){report.failure=error instanceof Error?error.message:String(error);if(page)await page.screenshot({path:path.join(artifacts,'vahedchi-product-failure.png')}).catch(()=>{});throw error;}
finally{await writeFile(path.join(artifacts,'vahedchi-product-report.json'),JSON.stringify(report,null,2)+'\n');await context?.close().catch(()=>{});await browser?.close().catch(()=>{});server?.kill('SIGTERM');await rm(output,{recursive:true,force:true});}
