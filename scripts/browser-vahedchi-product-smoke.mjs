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
  const compactHeader=page.locator('[data-product-workspace="student"]');
  assert.equal(await compactHeader.getAttribute('data-header-density'),'compact');
  const summary=compactHeader.locator('[data-student-summary]');
  assert.equal(await summary.evaluate(el=>el.open),false);
  await summary.locator('summary').click();
  assert.equal(await summary.evaluate(el=>el.open),true);
  await summary.locator('summary').click();
  const auxiliaryGuide=page.locator('[data-auxiliary-journey]');
  assert.equal(await auxiliaryGuide.evaluate(el=>el.open),false);
  await auxiliaryGuide.locator('summary').click();
  assert.equal(await auxiliaryGuide.evaluate(el=>el.open),true);
  await auxiliaryGuide.locator('summary').click();
  record('auxiliary student tasks open with compact header and accessible expandable guide');
  const planner=page.locator('#schedule-planner-container');
  await planner.waitFor({state:'visible',timeout:30000});
  assert.equal(await planner.getAttribute('data-planner-view'),'timetable');
  assert.equal(await planner.locator('#btnPrintSchedule').getAttribute('aria-label'),'چاپ جدول هفتگی');
  await fit('weekly planner');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-weekly-planner.png'),fullPage:true,animations:'disabled'});
  await planner.locator('#tabPlannerExams').click();
  assert.equal(await planner.getAttribute('data-planner-view'),'exams');
  assert.equal(await planner.locator('#tabPlannerExams').getAttribute('aria-pressed'),'true');
  assert.equal(await planner.locator('#btnPrintSchedule').getAttribute('aria-label'),'چاپ تقویم امتحانات');
  await planner.getByRole('button',{name:'دانلود تقویم امتحانات (ICS)',exact:true}).waitFor();
  await fit('exam planner');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-exam-planner.png'),fullPage:true,animations:'disabled'});
  await planner.locator('#tabPlannerTimetable').click();
  assert.equal(await planner.getAttribute('data-planner-view'),'timetable');
  record('weekly and exam navigation retains correct print/export scope and accessible controls');
  await page.goto(base+'#/demo/student?tab=passed',{waitUntil:'domcontentloaded'});
  const records=page.locator('[data-student-records]');
  await records.locator('[data-record-course-id]').first().waitFor({state:'visible',timeout:30000});
  const allCount=await records.locator('[data-record-course-id]').count();assert(allCount>0);
  const completion=records.getByRole('combobox',{name:'وضعیت ثبت قبولی',exact:true});
  await completion.selectOption('passed');
  assert.equal(await records.locator('[data-record-course-id][aria-pressed=false]').count(),0);
  await completion.selectOption('unmarked');
  assert.equal(await records.locator('[data-record-course-id][aria-pressed=true]').count(),0);
  await records.getByRole('button',{name:'پاک کردن فیلترها',exact:true}).click();
  assert.equal(await records.locator('[data-record-course-id]').count(),allCount);
  await records.getByRole('textbox',{name:'جست‌وجو در سوابق تحصیلی',exact:true}).fill('VAHEDCHI-NO-RECORD-TEST');
  assert.equal(await records.locator('[data-record-course-id]').count(),0);
  await records.getByRole('button',{name:'پاک کردن فیلترها',exact:true}).click();
  assert.equal(await records.locator('[data-record-course-id]').count(),allCount);
  await fit('student academic records checklist');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-records-checklist.png'),fullPage:true,animations:'disabled'});
  await records.getByRole('button',{name:/لیست ثبت‌شده‌ها/}).click();
  await records.getByRole('region',{name:'جدول سوابق ثبت‌شده',exact:true}).waitFor();
  await fit('student academic records history');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-records-history.png'),fullPage:true,animations:'disabled'});
  record('academic records: completion and search filters, reset, accessible history region and contained RTL layout');
  await page.goto(base+'#/demo/student?tab=recommendations',{waitUntil:'domcontentloaded'});
  const recs=page.locator('[data-student-recommendations]');
  await recs.locator('[data-recommendation-row]').first().waitFor({state:'visible',timeout:30000});
  const recCount=await recs.locator('[data-recommendation-row]').count();assert(recCount>0);
  await recs.getByRole('combobox',{name:'وضعیت در برنامه',exact:true}).selectOption('selected');
  assert.equal(await recs.locator('[data-recommendation-row][data-selected=false]').count(),0);
  await recs.getByRole('combobox',{name:'وضعیت در برنامه',exact:true}).selectOption('unselected');
  assert.equal(await recs.locator('[data-recommendation-row][data-selected=true]').count(),0);
  await recs.getByRole('button',{name:'پاک کردن فیلترهای پیشنهاد',exact:true}).click();
  assert.equal(await recs.locator('[data-recommendation-row]').count(),recCount);
  await recs.getByRole('searchbox',{name:'جست‌وجوی پیشنهادها',exact:true}).fill('VAHEDCHI-NO-RECOMMENDATION-TEST');
  assert.equal(await recs.locator('[data-recommendation-row]').count(),0);
  await recs.getByRole('button',{name:'پاک کردن فیلترهای پیشنهاد',exact:true}).click();
  assert.equal(await recs.locator('[data-recommendation-row]').count(),recCount);
  await fit('student recommendations');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-recommendations.png'),fullPage:true,animations:'disabled'});
  record('recommendations: selection filters, search, reset and no change to academic ranking');
  await page.goto(base+'#/demo/student?tab=offerings',{waitUntil:'domcontentloaded'});
  // Complete the real synthetic onboarding controls before expecting catalogue access.
  const journey=page.locator('.dc-stepper');
  await journey.getByRole('button',{name:'پرونده‌ام را بررسی و تأیید کردم',exact:true}).click();
  await journey.getByRole('button',{name:'سوابق ثبت‌شده را بررسی کردم',exact:true}).click();
  await journey.getByRole('button',{name:'انتخاب درس‌ها و پیشنهادها',exact:true}).click();
  // A URL change alone is not evidence that the confirmed step has rendered.
  const currentStep=journey.locator('button[aria-current="step"]');
  await page.waitForURL(url=>new URLSearchParams(url.hash.split('?')[1]||'').get('tab')==='registration');
  await page.locator('[data-student-section="registration"]').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.dc-stepper button[aria-current="step"]')?.getAttribute('aria-label')==='مرحلهٔ ۴: انتخاب درس‌ها');
  assert.equal(await currentStep.getAttribute('aria-label'),'مرحلهٔ ۴: انتخاب درس‌ها');
  const readDemoPlan=()=>page.evaluate(()=>{
    const fixture=JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')||'null');
    if(fixture?.profile?.userId!=='demo-student')throw Error('Expected only the isolated student demo');
    return {journeyStep:fixture.plan.journeyStep,selectedOfferingIds:fixture.plan.selectedOfferingIds,wishlistCourseIds:fixture.plan.wishlistCourseIds};
  });
  const confirmedPlan=await readDemoPlan();
  assert.equal(confirmedPlan.journeyStep,4,'The course step must be confirmed before leaving it');
  // Exercise the product's actual navigation; fragment-only goto can race the
  // just-completed HashRouter transition on Chromium and Firefox.
  const catalogueNav=mobile
    ? page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}).getByRole('button',{name:'دروس',exact:true})
    : page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'}).getByRole('button',{name:'گروه‌های ارائه‌شده',exact:true});
  await catalogueNav.click();
  await page.waitForURL(url=>new URLSearchParams(url.hash.split('?')[1]||'').get('tab')==='offerings');
  await page.locator('[data-student-section="offerings"]').waitFor({state:'visible'});
  assert.equal(await catalogueNav.getAttribute('aria-current'),'page');
  const offerings=page.locator('[data-student-offerings]');
  await offerings.locator('[data-offering-course]').first().waitFor({state:'visible',timeout:30000});
  const courseCount=await offerings.locator('[data-offering-course]').count();
  const firstCourse=offerings.locator('[data-offering-course]').first();
  const expand=firstCourse.locator('button[aria-expanded]');
  assert.equal(await expand.getAttribute('aria-expanded'),'true');
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.equal(await firstCourse.locator('[data-offering-group]').count(),0);
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'true');
  assert((await firstCourse.locator('[data-offering-group]').count())>0);
  await offerings.getByRole('textbox',{name:'جست‌وجوی درس و استاد',exact:true}).fill('VAHEDCHI-NO-OFFERING-TEST');
  assert.equal(await offerings.locator('[data-offering-course]').count(),0);
  await offerings.getByRole('button',{name:'پاک کردن فیلترهای ارائه',exact:true}).click();
  assert.equal(await offerings.locator('[data-offering-course]').count(),courseCount);
  const categories=offerings.getByRole('combobox',{name:'نوع درس',exact:true});
  await categories.selectOption('ALL');
  assert.equal(await offerings.locator('[data-offering-course]').count(),courseCount);
  await fit('student course catalogue');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-offerings.png'),fullPage:true,animations:'disabled'});
  assert.deepEqual(await readDemoPlan(),confirmedPlan,'Navigation and catalogue filters must not modify the confirmed plan');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('[data-student-section="offerings"]').waitFor({state:'visible'});
  await offerings.locator('[data-offering-course]').first().waitFor({state:'visible',timeout:30000});
  assert.equal(await offerings.locator('[data-offering-course]').count(),courseCount);
  assert.deepEqual(await readDemoPlan(),confirmedPlan,'Reloading the catalogue must preserve the confirmed plan');
  record('course catalogue: confirmed onboarding, real navigation, first-click collapse, restore, search/reset, reload and RTL fit');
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
 }catch(error){
  report.failure=error instanceof Error?error.message:String(error);
  if(page){
    report.failureContext=await page.evaluate(()=>({
      // Static synthetic preview only: record route and stable markers, never form values or student records.
      hash:location.hash,
      section:document.querySelector('[data-student-section]')?.getAttribute('data-student-section')||null,
      step:document.querySelector('.dc-stepper button[aria-current="step"]')?.getAttribute('aria-label')||null,
      catalogueMounted:Boolean(document.querySelector('[data-student-offerings]')),
      visibleCourseCount:document.querySelectorAll('[data-offering-course]').length,
    })).catch(()=>null);
    await page.screenshot({path:path.join(artifacts,'vahedchi-product-failure.png')}).catch(()=>{});
  }
  throw error;
}
finally{await writeFile(path.join(artifacts,'vahedchi-product-report.json'),JSON.stringify(report,null,2)+'\n');await context?.close().catch(()=>{});await browser?.close().catch(()=>{});server?.kill('SIGTERM');await rm(output,{recursive:true,force:true});}
