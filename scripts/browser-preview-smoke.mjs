import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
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
  if(metrics.documentWidth>metrics.viewport+2){
    report.overflowReportBoxes=await page.locator('[data-testid="demand-baseline-picker"]').evaluateAll(nodes=>nodes.map(el=>{
      const rect=el.getBoundingClientRect();
      return {width:Math.round(rect.width),left:Math.round(rect.left),right:Math.round(rect.right),
        clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,overflow:getComputedStyle(el).overflowX};
    }));
    report.overflowGeometry=await page.evaluate(()=>{
      const view=document.documentElement.clientWidth;
      const round=Math.round;
      const candidates=[...document.querySelectorAll('body *')].flatMap(el=>{
        const box=el.getBoundingClientRect();
        if(!box.width||!box.height)return [];
        const style=getComputedStyle(el);
        const overflowX=style.overflowX;
        const outside=Math.max(0,-box.left,box.right-view);
        const extra=overflowX==='visible'?el.scrollWidth-el.clientWidth:0;
        if(Math.max(outside,extra)<=2)return [];
        const clippingAncestor=(()=>{let parent=el.parentElement;while(parent){
          if(['auto','scroll','hidden','clip'].includes(getComputedStyle(parent).overflowX))return parent.tagName;
          parent=parent.parentElement;
        }return null;})();
        return [{tag:el.tagName,classes:[...el.classList].slice(0,12),left:round(box.left),right:round(box.right),
          width:round(box.width),clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,overflowX,clippingAncestor,
          score:round(Math.max(outside,extra))}];
      }).sort((a,b)=>b.score-a.score).slice(0,30);
      return {scrollX:window.scrollX,bodyWidth:document.body.scrollWidth,viewportWidth:window.visualViewport?.width??null,candidates};
    });
  }
  assert(metrics.documentWidth<=metrics.viewport+2,label+' has page-level horizontal overflow: '+JSON.stringify(metrics));
  assert.equal(metrics.direction,'rtl',label+' is not RTL');
  report.checks.push(label+' RTL and viewport fit');
}
async function screenshot(name){
  await page.screenshot({path:path.join(artifacts,name+'.png'),animations:'disabled',timeout:15000});
}
async function newOfflinePreviewContext(){
  const isolated=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',
    reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
  // This suite must never contact live providers or production endpoints.
  await isolated.route('**/*',route=>{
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
  return isolated;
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
  for(const [role,label] of [['Student','دانشجوی آزمایشی'],['Admin','مدیر آزمایشی']]){
    const isolated=await newOfflinePreviewContext();
    try{
      const view=await isolated.newPage();
      if(role==='Student'){
        await view.addInitScript(()=>{
          // Observe the first mounted data workspace, not a later settled frame.
          window.firstStudentWorkspaceHasJourney=null;
          const observer=new MutationObserver(()=>{
            const workspace=document.querySelector('.dc-student-workspace');
            if(!workspace)return;
            window.firstStudentWorkspaceHasJourney=Boolean(workspace.querySelector('.dc-stepper'));
            observer.disconnect();
          });
          observer.observe(document,{subtree:true,childList:true});
        });
      }
      const assets=new Set();
      view.on('request',req=>{
        const url=new URL(req.url());
        if(url.origin===origin&&url.pathname.endsWith('.js'))assets.add(path.basename(url.pathname));
      });
      view.on('pageerror',error=>report.pageErrors.push(error.message));
      // Hold the real role entry long enough to inspect the cold loading state.
      let finishLoading;
      const resume = new Promise(resolve=>{finishLoading=resolve;});
      await view.route(new RegExp('/'+role+'DemoWorkspace-[^/]+\\.js$'),async route=>{
        await resume;
        await route.fallback();
      });
      try{
        await view.goto(base+'#/demo/'+role.toLowerCase(),{waitUntil:'commit'});
        const loading=view.getByRole('status').filter({hasText:'در حال آماده‌سازی فضای درس‌چین…'});
        await visible(loading,role+' cold demo exposes a loading status');
        const footerTop=await view.locator('footer').evaluate(el=>el.getBoundingClientRect().top);
        assert(footerTop>=viewport.height-1,role+' loading state must keep the footer below the viewport');
        report.checks.push(role+' cold loading keeps the footer below the fold');
      }finally{
        finishLoading();
      }
      await visible(view.getByText('دموی پایلوت برق علوم و تحقیقات — '+label,{exact:true}),role+' cold demo');
      if(role==='Student'){
        await view.locator('.dc-student-workspace .dc-stepper').waitFor();
        assert.equal(await view.evaluate(()=>window.firstStudentWorkspaceHasJourney),true,
          'The student demo must not mount an empty plan before its guided journey is ready');
        report.checks.push('Student cold demo first workspace includes its loaded guided journey');
        const journey=view.locator('.dc-stepper');
        const confirm=journey.getByRole('button',{name:'پرونده‌ام را بررسی و تأیید کردم',exact:true});
        await confirm.focus();
        await view.keyboard.press('Enter');
        await view.waitForFunction(()=>document.activeElement?.matches('.dc-stepper h2')&&
          document.activeElement.textContent?.includes('سوابق درس‌ها'));
        const targets=await journey.locator('button[aria-label^="مرحلهٔ"]:not(:disabled)').evaluateAll(buttons=>
          buttons.map(button=>{const box=button.getBoundingClientRect();return Math.min(box.width,box.height);}));
        assert(targets.length>=2&&targets.every(size=>size>=24),'Enabled journey progress buttons must have a usable pointer target');
        report.checks.push('Student journey keeps keyboard focus and usable progress targets after a confirmed step');
        const seedCoursePicker = step => view.evaluate(step => {
          const key = 'darschin_browser_mock_pilot_v4';
          const demo = JSON.parse(localStorage.getItem(key));
          if (!demo || demo.profile?.userId !== 'demo-student') throw new Error('Expected only the browser demo fixture');
          demo.plan.journeyStep = step;
          demo.plan.wishlistCourseIds = ['math2'];
          localStorage.setItem(key, JSON.stringify(demo));
        }, step);
        await seedCoursePicker(4);
        // Force a new document rather than racing a same-document hash navigation
        // with reload; the fixture must be read before the first workspace render.
        const courseEntry=new URL(base);
        courseEntry.searchParams.set('coldCourseEntry','4');
        courseEntry.hash='/demo/student?tab=registration';
        await view.goto(courseEntry.href,{waitUntil:'domcontentloaded'});
        const flow = view.getByRole('region',{name:'انتخاب درس و صف ثبت یکپارچه',exact:true});
        const stages = flow.getByRole('group',{name:'مراحل انتخاب واحد',exact:true});
        const nextTeacher = flow.getByRole('button',{name:'مرحله بعد: اولویت استاد',exact:true});
        const editCourses = flow.getByRole('button',{name:'ویرایش درس‌ها',exact:true}).first();
        await nextTeacher.waitFor({state:'visible'});
        assert.equal(await stages.count(),0,'The guided course picker must not render a second progress strip');
        assert.equal(await journey.getByRole('button',{name:'مرحلهٔ ۴: انتخاب درس‌ها',exact:true}).getAttribute('aria-current'),'step');
        const overview=flow.getByRole('region',{name:'خلاصه انتخاب درس',exact:true});
        const reviewSelected=overview.getByRole('button',{name:'مشاهده درس‌های منتخب',exact:true});
        await reviewSelected.waitFor({state:'visible'});
        const beforeReview=await view.evaluate(()=>JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')).plan);
        await reviewSelected.focus();await view.keyboard.press('Enter');
        await view.waitForFunction(()=>document.activeElement?.textContent==='درس‌های انتخاب‌شده');
        await flow.getByRole('button',{name:'بازگشت به فهرست دروس',exact:true}).click();
        await view.waitForFunction(()=>document.activeElement?.textContent==='درس‌های قابل افزودن به سبد');
        assert.deepEqual(await view.evaluate(()=>JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')).plan),beforeReview,'Moving between course panels cannot change the saved plan');
        assert.equal(await flow.locator('.dc-course-card').count()>0,true);
        await nextTeacher.focus();
        await view.keyboard.press('Enter');
        await view.waitForFunction(()=>document.activeElement?.matches('.dc-stepper h2')&&
          document.activeElement.textContent?.includes('اولویت استاد'));
        const demoPlan = () => view.evaluate(()=>JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')).plan);
        const saved = await demoPlan();
        assert.equal(saved.journeyStep,5);
        const teacherSearch=flow.getByRole('textbox',{name:'جست‌وجوی استاد یا شماره گروه',exact:true});
        await teacherSearch.waitFor();
        const candidateCards=flow.locator('.dc-teacher-card[data-choice-state="candidate"]:visible');
        const savedCards=flow.locator('.dc-teacher-card[data-choice-state="primary"]:visible,.dc-teacher-card[data-choice-state="alternative"]:visible');
        const savedCount=await savedCards.count();
        await teacherSearch.fill('no-synthetic-match-941');
        await flow.getByRole('button',{name:'پاک‌کردن فیلتر',exact:true}).waitFor();
        assert.equal(await candidateCards.count(),0,'Unmatched unselected groups disappear');
        assert.equal(await savedCards.count(),savedCount,'Saved primary/fallback groups remain visible during search');
        await flow.getByRole('button',{name:'پاک‌کردن فیلتر',exact:true}).click();
        assert.equal(await teacherSearch.inputValue(),'');
        await flow.getByRole('button',{name:'گروه‌های مجاز',exact:true}).click();
        assert.equal(await flow.getByRole('button',{name:'گروه‌های مجاز',exact:true}).getAttribute('aria-pressed'),'true');
        assert.deepEqual(await demoPlan(),saved,'Teacher search and filtering do not mutate the plan');
        assert.deepEqual(saved.wishlistCourseIds,['math2']);
        await view.reload({waitUntil:'domcontentloaded'});
        await editCourses.waitFor();
        assert.equal(await stages.count(),0,'The guided teacher workspace has one progress strip');
        await journey.getByRole('button',{name:'مرحلهٔ ۵: اولویت استاد و جایگزین‌ها',exact:true}).waitFor();
        assert.equal(await journey.getByRole('button',{name:'مرحلهٔ ۵: اولویت استاد و جایگزین‌ها',exact:true}).getAttribute('aria-current'),'step');
        assert.deepEqual(await demoPlan(),saved,'Refreshing must keep the same confirmed step and selected courses');
        await editCourses.click();
        await nextTeacher.waitFor();
        assert.deepEqual(await demoPlan(),saved,'Opening the course editor must not change the confirmed step');
        await nextTeacher.click();
        await editCourses.waitFor();
        assert.deepEqual(await demoPlan(),saved,'Returning to the confirmed teacher step must not save again');
        await seedCoursePicker(0);
        await view.reload({waitUntil:'domcontentloaded'});
        await stages.waitFor();
        await nextTeacher.click();
        await editCourses.waitFor();
        assert.equal((await demoPlan()).journeyStep,0,'Direct registration access must not skip the academic profile review');
        report.checks.push('Guided course and teacher selection share one progress strip, retain edits on refresh and preserve direct entry');

      }
      const other=role==='Student'?'Admin':'Student';
      assert([...assets].some(file=>file.startsWith(role+'Dashboard-')),role+' dashboard module must load');
      assert(![...assets].some(file=>file.startsWith(other+'Dashboard-')||file.startsWith(other+'DemoWorkspace-')),
        role+' demo must not download the other dashboard');
      report.checks.push(role+' cold demo downloads only its dashboard');
    }finally{
      await isolated.close();
    }
  }
  context=await newOfflinePreviewContext();
  page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>report.pageErrors.push(error.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}),'Public demo entry');
  await layout('Landing');
  const typography=await page.locator('#hero h1').evaluate(async el=>{
    await document.fonts.load('760 24px Estedad','درس‌چین');
    const faces=[...document.fonts].filter(f=>f.family.replace(/['\"]/g,'')==='Estedad');
    return {family:getComputedStyle(el).fontFamily,loaded:faces.some(f=>f.status==='loaded')};
  });
  assert.match(typography.family,/Estedad/);
  assert.equal(typography.loaded,true,'Local Persian display font loaded');
  await screenshot('01-landing');
  const conflictExample=page.locator('#hero').getByRole('button',{name:/الکترونیک ۱/});
  await conflictExample.click();
  const heroStatus=page.locator('#hero').getByRole('status');
  await heroStatus.getByText('تداخل زمانی در برنامهٔ نمونه',{exact:true}).waitFor();
  assert.match(await heroStatus.innerText(),/ریاضی عمومی ۲ و الکترونیک ۱/);
  const weekPreview=page.getByRole('region',{name:'برنامه انتخابی نمونه',exact:true});
  assert.equal(await weekPreview.locator('[data-conflict="true"]').count(),2);
  assert.equal(await weekPreview.getByText('تداخل زمانی',{exact:true}).count(),2);
  assert.equal(await weekPreview.locator('[data-preview-course]').count(),3);
  await screenshot('01e-interactive-conflict');
  await conflictExample.click();
  await heroStatus.getByText('بدون تداخل کلاس در دادهٔ نمونه',{exact:true}).waitFor();
  assert.equal(await weekPreview.locator('[data-conflict="true"]').count(),0);
  assert.equal(await weekPreview.locator('[data-preview-course]').count(),2);
  report.checks.push('Landing week preview shares selected courses, actual time intervals and explicit conflict labels');
  await page.evaluate(()=>window.scrollTo(0,0));
  const demandIntro=page.getByRole('region',{name:'ابزار نیازسنجی ترم آینده'});
  await visible(demandIntro,'Demand overview on landing');
  assert.match(await demandIntro.getByRole('link',{name:'آشنایی با نیازسنجی دانشجو'}).getAttribute('href'),/demo\/student\?tab=demand/);
  assert.match(await demandIntro.getByRole('link',{name:'آشنایی با گزارش مدیر گروه'}).getAttribute('href'),/demo\/admin\?tab=demand/);
  await demandIntro.scrollIntoViewIfNeeded();
  await screenshot('01c-demand-overview');
  await page.evaluate(()=>window.scrollTo(0,0));
  // Exercise explicit theme selection, storage persistence and reset.
  const selectTheme=async(mode)=>{
    if(mobile)await page.getByRole('combobox',{name:'انتخاب حالت نمایش'}).selectOption(mode);
    else await page.getByRole('button',{name:({dark:'حالت شب',light:'حالت روز',system:'حالت خودکار'})[mode],exact:true}).click();
    await page.waitForFunction(value=>{
      const expected=value==='dark'||(value==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
      return document.documentElement.classList.contains('dark')===expected&&
        document.documentElement.style.colorScheme===(expected?'dark':'light');
    },mode);
  };
  const checkPalette=async(mode)=>{
    const actual=await page.evaluate(()=>{
      const styles=getComputedStyle(document.documentElement);
      const token=name=>styles.getPropertyValue(name).trim().toLowerCase().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/,'#$1$1$2$2$3$3');
      return {canvas:token('--dc-canvas'),surface:token('--darschin-surface'),text:token('--darschin-text'),
        muted:token('--darschin-muted'),brand:token('--darschin-brand'),
        background:getComputedStyle(document.body).backgroundImage,
        logo:document.querySelector('.dc-landing-header img.dc-brand-mark')?.complete,
        glass: getComputedStyle(document.querySelector('.dc-landing-header')).backdropFilter,
        meta:document.querySelector('meta[name="theme-color"]')?.getAttribute('content')};
    });
    const dark=mode==='dark';
    assert.equal(actual.canvas,dark?'#171c24':'#f5f7fa');
    assert.equal(actual.surface,dark?'#222a36':'#ffffff');
    assert.equal(actual.brand,dark?'#9fbce4':'#2455a6');
    assert.equal(actual.background,'none');
    assert.equal(actual.meta,actual.canvas);
    assert.equal(actual.logo,true);
    const action=await page.locator('#hero .dc-primary-action').first().evaluate(el=>{const s=getComputedStyle(el);return {color:s.color,radius:parseFloat(s.borderTopLeftRadius),height:el.getBoundingClientRect().height,transition:s.transitionDuration};});
    assert.equal(action.color,dark?'rgb(23, 56, 42)':'rgb(255, 255, 255)');
    assert(action.radius===14&&action.height>=44,'Editorial CTA must remain thumb-accessible');
    // Global accessibility fallback uses 0.01ms, serialized differently by engines.
    const durations=action.transition.split(',').map(value=>{const s=value.trim();return parseFloat(s)*(s.endsWith('ms')?1:1000);});
    assert(durations.every(ms=>Number.isFinite(ms)&&ms<=0.1),'Reduced motion must make CTA transition effectively instant');
    assert.equal(actual.glass,'none','Editorial navigation is intentionally opaque');
    report.checks.push(mode+' neutral palette and browser chrome verified');
  };
  await selectTheme('dark');
  await checkPalette('dark');
  await layout('Dark landing');
  await screenshot('01b-landing-dark');
  await demandIntro.scrollIntoViewIfNeeded();
  await screenshot('01d-demand-overview-dark');
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}),'Landing after reload');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark')&&localStorage.getItem('darschyn_theme_mode')==='dark');
  report.checks.push('Dark theme persists after reload');
  await selectTheme('light');
  await checkPalette('light');
  report.checks.push('Explicit light theme restored');
  // Exercise actual browser storage events and live OS preference changes.
  const secondThemePage=await page.context().newPage();
  try {
    await secondThemePage.goto(base+'#/');
    await secondThemePage.getByRole('link',{name:'ورود دمو دانشجو',exact:true}).waitFor();
    await secondThemePage.evaluate(()=>localStorage.setItem('darschyn_theme_mode','dark'));
    await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
    await secondThemePage.evaluate(()=>localStorage.setItem('darschyn_theme_mode','invalid-legacy-value'));
    await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
    await selectTheme('light');
    await secondThemePage.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
    await page.emulateMedia({colorScheme:'light'});
    await selectTheme('system');
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
    await page.emulateMedia({colorScheme:'light'});
    await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
    await selectTheme('light');
    report.checks.push('Theme synchronizes across tabs, normalizes invalid storage and follows OS only in automatic mode');
  } finally { await secondThemePage.close(); }
  if(mobile){
    await page.getByRole('button',{name:'بازکردن منوی اصلی',exact:true}).click();
    await visible(page.getByRole('dialog',{name:'منوی اصلی صفحه'}),'Mobile landing navigation opens');
    await page.getByRole('button',{name:'بستن منوی اصلی',exact:true}).click();
    await page.getByRole('dialog',{name:'منوی اصلی صفحه'}).waitFor({state:'hidden'});
    report.checks.push('Mobile landing navigation closes');
  }
  const landingMenu=page.getByRole('button',{name:'بازکردن منوی اصلی',exact:true});
  const landingDrawer=page.getByRole('dialog',{name:'منوی اصلی صفحه',exact:true});
  const landingNav=page.getByRole('navigation',{name:'ناوبری صفحه',exact:true});
  const landingViewport=page.viewportSize();
  for(const width of [320,768,1279]){
    await page.setViewportSize({width,height:844});
    await landingMenu.click();
    await landingDrawer.waitFor();
    assert.equal(await landingDrawer.evaluate(el=>el.matches(':modal')),true);
    await landingDrawer.getByRole('link',{name:'قوانین آموزشی',exact:true}).click();
    await page.waitForURL(/#\/#eligibility$/);
    await page.waitForFunction(()=>document.activeElement===document.querySelector('#eligibility h2'));
    await landingDrawer.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.body.style.overflow!=='hidden');
    await layout('Landing section navigation '+width);
    await page.goto(base+'#/');
    await visible(page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}),'Landing remains reachable');
  }
  await landingMenu.click();
  await landingDrawer.waitFor();
  await page.setViewportSize({width:1280,height:844});
  await landingDrawer.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.body.style.overflow!=='hidden');
  await landingNav.waitFor();
  await layout('Wide landing navigation');
  await landingNav.getByRole('link',{name:'نیازسنجی',exact:true}).click();
  await page.waitForURL(/#\/#demand-showcase$/);
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#demand-showcase h2'));
  assert.equal(await landingNav.getByRole('link',{name:'نیازسنجی',exact:true}).getAttribute('aria-current'),'location');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#demand-showcase h2'));
  report.checks.push('Landing navigation works across native modal, desktop, hash deep links and reload');
  await page.setViewportSize(landingViewport);
  await page.goto(base+'#/');
  await page.getByRole('link',{name:'ورود دمو دانشجو',exact:true}).click();
  await page.waitForURL(/#\/demo\/student(?:\?|$)/);
  await visible(page.getByText('دموی پایلوت برق علوم و تحقیقات — دانشجوی آزمایشی',{exact:true}),'Synthetic student workspace');
  const studentRoute=page.url();
  await page.getByRole('link',{name:'رفتن به محتوای اصلی',exact:true}).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.activeElement?.id==='darschin-page-content');
  assert.equal(page.url(),studentRoute,'Skip link must preserve the HashRouter demo route');
  report.checks.push('Keyboard skip link retains static student route and focuses content');
  if(mobile){
    await visible(page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}),'Student mobile dock');
    await page.getByRole('button',{name:'بخش‌های بیشتر میز کار'}).click();
    const sheet=page.getByRole('dialog',{name:'سایر بخش‌های میز کار دانشجو'});
    await visible(sheet,'Student mobile navigation sheet');
    await screenshot('02-student-navigation');
    assert.equal(await sheet.evaluate(el=>el.matches(':modal')),true);
    await page.keyboard.press('Escape');
    await sheet.waitFor({state:'hidden'});
    assert.equal(await page.getByRole('button',{name:'بخش‌های بیشتر میز کار'}).evaluate(el=>document.activeElement===el),true);
    await page.getByRole('button',{name:'بخش‌های بیشتر میز کار'}).click();
    await sheet.waitFor();
    await page.setViewportSize({width:768,height:844});
    await sheet.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    await page.setViewportSize(viewport);
    report.checks.push('Student native sheet dismisses, restores focus and releases scroll lock on desktop resize');
  }else await visible(page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'}),'Student desktop navigation');
  await layout('Student workspace');
  await screenshot('03-student');
  await selectTheme('dark');
  await layout('Dark student workspace');
  await screenshot('03b-student-dark');
  await page.getByRole('button',{name:'پروندهٔ تحصیلی',exact:true}).click();
  const profileDialog=page.getByRole('dialog',{name:'تنظیمات پروندهٔ تحصیلی'});
  await visible(profileDialog,'Academic profile opens with optical dialog');
  assert(await profileDialog.evaluate(el=>el.classList.contains('dc-optical-dialog')&&getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'));
  await layout('Dark academic profile');
  await screenshot('03c-profile-dark');
  await profileDialog.getByRole('button',{name:'بستن تنظیمات پروندهٔ تحصیلی'}).click();
  await profileDialog.waitFor({state:'hidden'});
  await selectTheme('light');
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
    assert.equal(await menu.evaluate(el=>el.matches(':modal')),true);
    const search=menu.getByRole('searchbox',{name:'جست‌وجوی بخش‌های مدیریت'});
    await search.fill('بانك دروس');
    await menu.getByRole('button',{name:'بانک دروس',exact:true}).waitFor();
    assert.equal(await menu.getByRole('button',{name:'کاربران و دسترسی‌ها',exact:true}).count(),0);
    await search.fill('');
    await search.press('/');
    assert.equal(await search.inputValue(),'/');
    await search.fill('');
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    assert.equal(await page.getByRole('button',{name:'بازکردن فهرست بخش‌های مدیریت'}).evaluate(el=>document.activeElement===el),true);
    await page.keyboard.press('Control+k');
    await menu.waitFor();
    assert.equal(await search.evaluate(el=>document.activeElement===el),true);
    await page.setViewportSize({width:1024,height:844});
    await menu.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
    await page.setViewportSize(viewport);
    report.checks.push('Admin native drawer supports normalized search, Escape, focus and desktop resize');
  }else await visible(page.getByRole('complementary',{name:'ناوبری دسکتاپ مدیریت'}),'Admin desktop navigation');
  await layout('Admin workspace');
  await screenshot('05-admin');
  await selectTheme('dark');
  await layout('Dark admin workspace');
  await screenshot('05a-admin-dark');
  await selectTheme('light');
  await page.getByRole('button',{name:'بازکردن آزمایشگاه ارائه ترم آینده',exact:true}).click();
  const departmentLab=page.getByRole('region',{name:'آزمایشگاه برنامه‌ریزی ارائه ترم آینده'});
  await visible(departmentLab,'Synthetic department planning lab opens');
  const secondSection=departmentLab.getByRole('article',{name:'گروه نمونه ۲'});
  await visible(departmentLab.getByText('در داده‌های نمونه، مانع منابع یافت نشد؛ این نتیجه تأیید رسمی نیست.',{exact:true}),'Concurrent sections with different instructors are valid');
  assert.equal(await departmentLab.getByRole('option',{name:'درس عمومی نمونه',exact:true}).count(),0);
  await secondSection.getByLabel('استاد',{exact:true}).selectOption('a');
  await visible(secondSection.getByText('هم‌پوشانی زمان تدریس استاد',{exact:true}),'Same instructor collision is detected');
  await departmentLab.getByRole('button',{name:'بازنشانی نمونه',exact:true}).click();
  await departmentLab.getByText('در داده‌های نمونه، مانع منابع یافت نشد؛ این نتیجه تأیید رسمی نیست.',{exact:true}).waitFor();
  await departmentLab.getByRole('button',{name:'افزودن گروه نمونه',exact:true}).click();
  await departmentLab.getByRole('article',{name:'گروه نمونه ۳'}).getByText('استاد نامشخص',{exact:true}).waitFor();
  await departmentLab.getByRole('button',{name:'حذف گروه نمونه ۳',exact:true}).click();
  await departmentLab.getByRole('button',{name:'محاسبه پیشنهاد نمونه',exact:true}).click();
  const proposed=departmentLab.getByRole('region',{name:'نتیجه پیشنهاد گروه‌ها'});
  await visible(proposed.getByText('آزمایشگاه مدار: تقاضا نامشخص',{exact:true}),'Unknown demand is not automatically scheduled');
  assert.equal(await departmentLab.getByRole('article',{name:'گروه نمونه ۳'}).count(),0,'Proposal does not mutate the existing draft');
  await departmentLab.getByRole('button',{name:'بازکردن مدیریت منابع تدریس',exact:true}).click();
  const resourceEditor=departmentLab.getByRole('region',{name:'مدیریت منابع تدریس نمونه'});
  await resourceEditor.getByText('استاد نمونه الف · عضو هیئت علمی · ۱ گروه',{exact:true}).click();
  const firstResource=resourceEditor.getByRole('article',{name:'منبع تدریس ۱'});
  assert.equal(await firstResource.getByRole('button',{name:'حذف منبع تدریس ۱'}).isDisabled(),true);
  await firstResource.getByRole('spinbutton',{name:'سقف دقیقه هفتگی'}).fill('60');
  await proposed.waitFor({state:'hidden'});
  await departmentLab.getByRole('article',{name:'گروه نمونه ۱'}).getByText('بیش از سقف تدریس',{exact:true}).waitFor();
  await firstResource.getByRole('spinbutton',{name:'سقف دقیقه هفتگی'}).fill('360');
  await departmentLab.getByRole('button',{name:'بستن مدیریت منابع تدریس',exact:true}).click();
  await departmentLab.getByRole('button',{name:'محاسبه پیشنهاد نمونه',exact:true}).click();
  await proposed.getByRole('button',{name:'افزودن پیشنهاد به پیش‌نویس نمونه'}).click();
  await departmentLab.getByRole('article',{name:'گروه نمونه ۳'}).waitFor();
  await departmentLab.getByText('در داده‌های نمونه، مانع منابع یافت نشد؛ این نتیجه تأیید رسمی نیست.',{exact:true}).waitFor();
  const draftWorkflow=departmentLab.getByRole('region',{name:'نسخه‌بندی و تأیید نمونه'});
  assert.equal(await draftWorkflow.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).isDisabled(),true);
  await draftWorkflow.getByRole('button',{name:'ثبت نسخه نمونه',exact:true}).click();
  await draftWorkflow.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).click();
  await draftWorkflow.getByRole('button',{name:'تأیید نسخه نمونه توسط آموزش',exact:true}).waitFor();
  await draftWorkflow.getByRole('textbox',{name:'دلیل برگشت',exact:true}).fill('بازبینی نمونه');
  await draftWorkflow.getByRole('button',{name:'برگشت برای اصلاح نمونه',exact:true}).click();
  await draftWorkflow.getByRole('button',{name:'ثبت نسخه نمونه',exact:true}).click();
  await draftWorkflow.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).click();
  await draftWorkflow.getByRole('button',{name:'تأیید نسخه نمونه توسط آموزش',exact:true}).click();
  await visible(draftWorkflow.getByText('نسخه تأییدشده ثابت است. تغییرات جاری در آن اعمال نمی‌شوند.',{exact:true}),'Approved synthetic revision is immutable');
  await layout('Department offering lab');
  await screenshot('05b-department-planner');
  await page.getByRole('button',{name:'بستن آزمایشگاه ارائه ترم آینده',exact:true}).click();
  await departmentLab.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'بازکردن الگوچین ورودی جدید',exact:true}).click();
  const cohortLab=page.getByRole('region',{name:'الگوچین ورودی جدید نمونه'});
  await visible(cohortLab,'New intake pattern allocation lab');
  for(let i=0;i<8;i++)await cohortLab.getByRole('button',{name:'پیشنهاد الگوی بعدی',exact:true}).click();
  const handoff=cohortLab.getByRole('region',{name:'پیش‌نمایش تحویل الگوها به آموزش'});
  await visible(handoff.getByText('۴۰۰ نفر در بسته نمونه؛ ۰ نفر هنوز بدون الگو. این فهرست صرفاً برای بررسی آموزش است.',{exact:true}),'Eight fifty-seat patterns cover 400 synthetic students');
  await cohortLab.getByRole('article',{name:'الگوی ورودی ۱',exact:true}).getByRole('spinbutton',{name:'سهمیه الگو',exact:true}).fill('51');
  await visible(handoff.getByText('برای تهیه بسته، الگوها و ظرفیت‌های مشترک باید بدون هشدار باشند.',{exact:true}),'Over-allocation suppresses handoff');
  await page.getByRole('button',{name:'بستن الگوچین ورودی جدید',exact:true}).click();
  await cohortLab.waitFor({state:'hidden'});
  report.checks.push('Department draft is synthetic, editable, and checks teaching resources rather than student timetable collisions');
  // Open the two synthetic common surveys through the real admin UI.
  await page.goto(base+'#/demo/admin?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}),'Admin demand workspace');
  for(const year of ['۱۴۰۳','۱۴۰۲']){
    await page.getByRole('button',{name:new RegExp('نیازسنجی آزمایشی برق ورودی '+year)}).click();
    if(year==='۱۴۰۲'){
      await page.getByRole('button',{name:'ویرایش سؤال‌ها و زمان‌بندی پیش‌نویس',exact:true}).click();
      const draft=page.getByRole('region',{name:'ویرایش امن فرم پیش‌نویس'});
      await draft.getByLabel('پایان پاسخ‌دهی',{exact:true}).fill('2070-06-15T10:30');
      const builder=draft.getByRole('region',{name:'فرم‌ساز سؤال‌های اختصاصی'});
      await builder.getByRole('button',{name:'الگوی آماده نیازسنجی دانشگاهی'}).click();
      // Scope to the known final starter question, rather than unrelated inputs.
      const lastQuestion=builder.getByRole('article').nth(4);
      await lastQuestion.getByRole('checkbox',{name:'پاسخ اجباری باشد'}).check();
      await builder.getByRole('button',{name:'پیش‌نمایش سؤال‌ها',exact:true}).click();
      const preview=builder.locator('[aria-label="پیش‌نمایش تعاملی فرم"]');
      const reason=preview.getByRole('textbox',{name:'دلیل فوریت را توضیح دهید (اختیاری)',exact:true});
      assert.equal(await reason.count(),0);
      await preview.getByRole('radio',{name:'بله',exact:true}).check();
      await visible(reason,'Draft preview reveals conditional required question');
      await preview.getByRole('radio',{name:'خیر',exact:true}).check();
      await reason.waitFor({state:'detached'});
      report.checks.push('Draft preview hides conditional question when controller changes');
      await builder.getByRole('button',{name:'بازگشت به ویرایش',exact:true}).click();
      await draft.getByRole('button',{name:'ذخیره تغییرات پیش‌نویس',exact:true}).click();
      await visible(page.getByRole('status').filter({hasText:'تغییرات فرم ذخیره شد.'}),'Manager saves conditional questionnaire');
      await draft.waitFor({state:'detached'});
    }
    await page.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true}).click();
    await visible(page.getByRole('button',{name:'بستن نیازسنجی',exact:true}),'Opened synthetic common survey '+year);
    await visible(page.getByRole('button',{name:new RegExp('نیازسنجی آزمایشی برق ورودی '+year+'.*در بازه پاسخ‌دهی$')}),'Manager sees an active response window '+year);
    await visible(page.getByText(/^وضعیت: در بازه پاسخ‌دهی · نیمسال:/),'Manager detail shows the active window '+year);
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
  await page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۲/}).click();
  const responseDeadline=page.getByText('پایان پاسخ‌دهی:',{exact:true}).locator('..').locator('time');
  await visible(responseDeadline,'Student sees the configured response deadline');
  const expectedDeadline=await page.evaluate(()=>new Date('2070-06-15T10:30').toISOString());
  assert.equal(await responseDeadline.getAttribute('datetime'),expectedDeadline);
  report.checks.push('Foreign cohort survey excluded on both versions');
  await layout('Student demand workspace');
  await screenshot('05c-student-demand');
  // Exercise submissions, edits, persistence, cohort-specific historical
  // access, manager totals and closing through the visible UI only.
  const surveyButton=year=>page.getByRole('button',{name:new RegExp('نیازسنجی آزمایشی برق ورودی '+year)});
  const studentForm=year=>page.getByRole('heading',{name:'نیازسنجی آزمایشی برق ورودی '+year,exact:true}).locator('..');
  const saveButton=()=>page.getByRole('button',{name:'ثبت/به‌روزرسانی درخواست‌ها',exact:true});
  async function waitEditable(){
    await page.locator('button:not([disabled])').filter({hasText:'ثبت/به‌روزرسانی درخواست‌ها'}).waitFor({state:'visible'});
  }
  async function saveResponse(){
    await saveButton().click();
    await visible(page.getByRole('status').filter({hasText:'پاسخ نیازسنجی ذخیره شد.'}),'Student response saved');
  }
  await cohort.selectOption('demo-entry');
  await visible(surveyButton('۱۴۰۳'),'Return to initial cohort');
  await surveyButton('۱۴۰۳').click();
  await waitEditable();
  const firstForm=studentForm('۱۴۰۳');
  const number=firstForm.getByPlaceholder('شماره دانشجویی خودت');
  const studentNumber='1403123456';
  await number.fill(studentNumber);
  const firstChoices=firstForm.getByRole('checkbox');
  assert.equal(await firstChoices.count(),6);
  const firstName=await firstChoices.nth(0).locator('..').locator('span.block').innerText();
  const removedName=await firstChoices.nth(1).locator('..').locator('span.block').innerText();
  await firstChoices.nth(0).check();
  await firstChoices.nth(1).check();
  await saveResponse();
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(surveyButton('۱۴۰۳'),'Saved survey survives reload');
  await surveyButton('۱۴۰۳').click();
  await waitEditable();
  assert.equal(await number.inputValue(),studentNumber);
  assert.equal(await firstChoices.nth(0).isChecked(),true);
  assert.equal(await firstChoices.nth(1).isChecked(),true);
  report.checks.push('Saved identifier and both choices restored after reload');
  await firstChoices.nth(1).uncheck();
  await saveResponse();
  await cohort.selectOption('demo-entry-1402');
  await visible(surveyButton('۱۴۰۲'),'Second cohort available after response');
  await surveyButton('۱۴۰۳').click();
  await visible(firstForm.getByRole('status').filter({hasText:'این فرم فقط برای مشاهده سوابق است'}),'Open former-cohort response is read-only');
  assert.equal(await number.isDisabled(),true);
  assert.equal(await firstForm.getByRole('combobox').isDisabled(),true);
  assert.equal(await firstChoices.nth(0).isChecked(),true);
  assert.equal(await firstChoices.nth(1).isChecked(),false);
  for(const choice of await firstChoices.all())assert.equal(await choice.isDisabled(),true);
  assert.equal(await saveButton().isDisabled(),true);
  report.checks.push('Historical response preserves edited choices and disables every control');
  await screenshot('05d-demand-history');
  await surveyButton('۱۴۰۲').click();
  await waitEditable();
  const secondForm=studentForm('۱۴۰۲');
  const secondChoices=secondForm.locator('input[type="checkbox"]:not([value])');
  assert.equal(await secondChoices.count(),4);
  const secondName=await secondChoices.nth(1).locator('..').locator('span.block').innerText();
  await secondForm.getByPlaceholder('شماره دانشجویی خودت').fill(studentNumber);
  await secondChoices.nth(1).check();
  const questionTitle='دلیل فوریت را توضیح دهید (اختیاری)';
  const syntheticText='SYNTHETIC-DEMAND-PRIVATE-TEXT';
  const reason=secondForm.getByRole('textbox',{name:questionTitle,exact:true});
  assert.equal(await reason.count(),0);
  await secondForm.getByRole('radio',{name:'بله',exact:true}).check();
  await visible(reason,'Published conditional question becomes visible');
  await saveButton().click();
  await visible(page.getByRole('alert').filter({hasText:'پاسخ سؤال اجباری'}),'Missing required conditional answer is rejected');
  await reason.fill(syntheticText);
  await saveResponse();
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(surveyButton('۱۴۰۲'),'Conditional survey restored after reload');
  await surveyButton('۱۴۰۲').click();
  await waitEditable();
  assert.equal(await reason.inputValue(),syntheticText);
  report.checks.push('Conditional answer persisted with its controlling choice');
  await page.goto(base+'#/demo/admin?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('heading',{name:'نیازسنجی دروس ترم آینده',exact:true}),'Manager reopens demand reports');
  const courseReport=page.getByRole('region',{name:'تصمیم‌یار عرضهٔ درس'});
  const courseCard=name=>courseReport.getByRole('article').filter({has:page.getByRole('heading',{name,exact:true})});
  async function reportCounts(year,requested,unrequested){
    await surveyButton(year).click();
    const participants=page.getByText('تعداد دانشجویان پاسخ‌دهنده',{exact:true}).locator('..').locator('strong');
    await participants.filter({hasText:/^1$/}).waitFor({state:'visible'});
    await courseCard(requested).waitFor({state:'visible'});
    assert.equal(await courseReport.count(),1,'Duplicate course report after survey switch');
    assert.equal(await courseCard(requested).count(),1,'Duplicate requested course card');
    assert.equal(await courseCard(unrequested).count(),1,'Duplicate unrequested course card');
    assert.equal(await courseCard(requested).getByRole('progressbar').getAttribute('aria-valuenow'),'1');
    assert.equal(await courseCard(unrequested).getByRole('progressbar').getAttribute('aria-valuenow'),'0');
    report.checks.push('Manager sees one participant and exact edited course counts for '+year);
  }
  await reportCounts('۱۴۰۳',firstName,removedName);
  await screenshot('05e-manager-demand-report');
  const dependencyPanel=page.getByRole('region',{name:'تحلیل وابستگی دروس'});
  await visible(dependencyPanel.getByText(/نسخه چارت:.*فقط قوانین و دروس مشترک/),'Manager sees exact shared dependency scope');
  const dependencyTable=dependencyPanel.getByRole('table');
  await visible(dependencyTable,'Manager sees scoped structural dependency rows');
  const dependencyRow=dependencyTable.getByRole('row').filter({has:page.getByRole('rowheader',{name:firstName,exact:true})});
  const dependencyCells=(await dependencyRow.getByRole('cell').allTextContents()).map(s=>s.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)));
  assert.equal(dependencyCells[0],'1');
  assert.deepEqual(dependencyCells.slice(2),['0','0','0']);
  report.checks.push('Synthetic corequisite does not create prerequisite-chain counts');
  await layout('Demand structural dependencies');
  await screenshot('05j-demand-dependencies');
  const planner=page.getByRole('region',{name:'برنامه‌ریزی ظرفیت گروه‌های درسی'});
  await visible(planner,'Manager can plan a capacity scenario');
  const capacityInput=planner.getByRole('textbox',{name:'ظرفیت هر گروه',exact:true});
  const uptakeInput=planner.getByRole('textbox',{name:'درصد تبدیل تقاضا به ثبت‌نام',exact:true});
  const capacityTable=planner.getByRole('table');
  assert.equal(await capacityTable.count(),0);
  await capacityInput.fill('۳۰');
  await uptakeInput.fill('۱۰۰');
  await visible(capacityTable,'Explicit capacity assumptions produce a scenario');
  const scenarioRow=capacityTable.getByRole('row').filter({has:page.getByRole('rowheader',{name:firstName,exact:true})});
  const scenarioNumbers=async()=> (await scenarioRow.getByRole('cell').allTextContents()).slice(0,5).map(s=>s.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)));
  assert.deepEqual(await scenarioNumbers(),['1','1','1','30','29']);
  await planner.locator('summary').click();
  const individual=planner.getByRole('textbox',{name:'ظرفیت اختصاصی '+firstName+' (',exact:false});
  await individual.fill('۱۲');
  assert.deepEqual(await scenarioNumbers(),['1','1','1','12','11']);
  await individual.fill('0');
  await capacityTable.waitFor({state:'detached'});
  await visible(planner.getByRole('alert'),'Invalid per-course capacity blocks the entire scenario');
  await individual.fill('۱۲');
  await visible(capacityTable,'Corrected course capacity restores the scenario');
  await planner.getByRole('button',{name:'حذف ظرفیت‌های اختصاصی',exact:true}).click();
  assert.equal(await individual.inputValue(),'');
  assert.deepEqual(await scenarioNumbers(),['1','1','1','30','29']);
  report.checks.push('Per-course capacity changes only that course and resets to base');
  await uptakeInput.fill('۰');
  assert.deepEqual(await scenarioNumbers(),['1','0','0','0','0']);
  await capacityInput.fill('0');
  await capacityTable.waitFor({state:'detached'});
  await visible(planner.getByRole('alert'),'Invalid capacity rejects the scenario');
  await planner.getByRole('button',{name:'پاک کردن سناریو',exact:true}).click();
  assert.equal(await capacityInput.inputValue(),'');
  assert.equal(await uptakeInput.inputValue(),'');
  report.checks.push('Capacity scenario supports localized inputs zero uptake and reset');
  await capacityInput.fill('30');await uptakeInput.fill('100');
  await visible(capacityTable,'Capacity scenario ready for visual evidence');
  await individual.fill('15');
  assert.deepEqual(await scenarioNumbers(),['1','1','1','15','14']);
  await layout('Demand capacity planning');
  if(mobile){
    const viewport=await capacityTable.locator('..').evaluate(el=>{
      el.scrollLeft=-64;
      if(el.scrollLeft===0)el.scrollLeft=64;
      const moved=el.scrollLeft!==0;
      el.scrollLeft=0;
      return {moved,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth};
    });
    assert(viewport.moved&&viewport.scrollWidth>viewport.clientWidth,
      'Mobile capacity columns are not reachable within the table');
    report.checks.push('Wide capacity columns can be reached without moving the page');
  }
  await screenshot('05i-demand-capacity');
  await reportCounts('۱۴۰۲',secondName,firstName);
  assert.equal(await capacityInput.inputValue(),'');
  assert.equal(await uptakeInput.inputValue(),'');
  assert.match(await planner.locator('summary').innerText(),/\(۰\)/);
  report.checks.push('Switching surveys resets all capacity assumptions and overrides');
  const comparison=page.getByRole('region',{name:'مقایسه نیازسنجی‌ها'});
  await visible(comparison,'Manager can compare published surveys');
  const baselineChoice=comparison.getByRole('combobox',{name:'فرم مبنای مقایسه'});
  await baselineChoice.selectOption('demo-demand-fall');
  const comparisonTable=comparison.getByRole('table');
  await visible(comparisonTable,'Comparison table renders separate aggregate reports');
  const firstComparison=comparisonTable.getByRole('row').filter({has:page.getByRole('rowheader',{name:firstName,exact:true})});
  const secondComparison=comparisonTable.getByRole('row').filter({has:page.getByRole('rowheader',{name:secondName,exact:true})});
  const numbers=async row=>(await row.getByRole('cell').allTextContents()).map(s=>s.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[\u200e\u200f\u061c]/g,'').replace(/−/g,'-').trim());
  assert.deepEqual(await numbers(firstComparison),['0','1','0','100','-100']);
  assert.deepEqual(await numbers(secondComparison),['1','0','100','0','100']);
  report.checks.push('Survey comparison calculates independent demand shares and differences');
  assert.equal(await comparison.getByText(studentNumber,{exact:true}).count(),0);
  await layout('Demand survey comparison');
  if(mobile){
    const picker=await comparison.getByTestId('demand-baseline-picker').evaluate(el=>{
      const control=el.querySelector('select');
      const outer=el.getBoundingClientRect(),inner=control.getBoundingClientRect();
      return {bounds:inner.left>=outer.left-1&&inner.right<=outer.right+1,
        overflow:getComputedStyle(el).overflowX,tabIndex:control.tabIndex};
    });
    assert(picker.bounds&&picker.overflow==='hidden'&&picker.tabIndex>=0,
      'Mobile comparison picker must clip painted text without hiding the select');
    report.checks.push('Long native option text cannot widen the report or remove keyboard access');
  }
  if(mobile){
    const comparisonWidth=await comparison.getByLabel('جدول مقایسه تقاضای دروس',{exact:true})
      .evaluate(el=>({width:el.clientWidth,content:el.scrollWidth}));
    assert(comparisonWidth.content<=comparisonWidth.width+2,
      'Mobile comparison requires horizontal scrolling: '+JSON.stringify(comparisonWidth));
    report.checks.push('Mobile comparison fits all columns without side scrolling');
  }
  await screenshot('05h-demand-comparison');
  await baselineChoice.selectOption('');
  await comparisonTable.waitFor({state:'detached'});
  report.checks.push('Clearing baseline removes old comparison');
  const termAggregate=page.getByRole('region',{name:'گزارش تجمیعی نیازسنجی‌های هم‌نیمسال'});
  await visible(termAggregate,'Same-term aggregate panel is available to manager');
  const includeFirst=termAggregate.getByRole('checkbox',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۳/});
  await includeFirst.check();
  await termAggregate.getByRole('button',{name:'محاسبه گزارش تجمیعی',exact:true}).click();
  const termResult=termAggregate.getByTestId('demand-term-aggregate-result');
  await visible(termResult,'Selected forms are aggregated');
  const uniqueMetric=termResult.getByText('دانشجوی یکتا',{exact:true}).locator('..').locator('strong');
  const responsesMetric=termResult.getByText('پاسخ فرم‌ها',{exact:true}).locator('..').locator('strong');
  // The isolated demo uses one synthetic account across both historical cohorts.
  assert.equal(await uniqueMetric.innerText(),'۱');
  assert.equal(await responsesMetric.innerText(),'۲');
  await visible(termResult.getByText('ورودی نامشخص یا متعارض · ۱ نفر',{exact:true}),'Conflicting historical cohort is separate');
  assert.equal(await termResult.getByText(studentNumber,{exact:true}).count(),0);
  const termDownload=page.waitForEvent('download');
  await termResult.getByRole('button',{name:'دریافت اکسل گزارش تجمیعی',exact:true}).click();
  const termFile=await termDownload;
  assert.equal(termFile.suggestedFilename(),'darschin-term-demand.xlsx');
  const termBytes=await readFile(await termFile.path());
  assert.equal(termBytes.readUInt32LE(0),0x04034b50);
  const termText=termBytes.toString('utf8');
  assert(termText.includes('xl/worksheets/sheet2.xml')&&termText.includes('تقاضای یکتای دروس')&&termText.includes(firstName)&&termText.includes(secondName));
  assert(!termText.includes(studentNumber)&&!termText.includes(syntheticText),'Private data leaked into term aggregate');
  await layout('Same-term demand aggregate');
  await termResult.scrollIntoViewIfNeeded();
  await screenshot('05j-demand-term-aggregate');
  await includeFirst.uncheck();
  await termResult.waitFor({state:'detached'});
  report.checks.push('Same-term aggregation deduplicates accounts, downloads real XLSX and clears stale results');
  const questionReport=page.getByRole('region',{name:'آمار سؤال‌های فرم'});
  await visible(questionReport,'Manager sees aggregate questionnaire statistics');
  const reasonCard=questionReport.getByRole('article').filter({hasText:questionTitle});
  await visible(reasonCard.getByText('۱ پاسخ از ۱ نفر مشمول سؤال · متن پاسخ‌ها خصوصی است',{exact:true}),'Conditional denominator counts only visible answers');
  assert.equal(await page.getByText(syntheticText,{exact:true}).count(),0);
  const downloadPromise=page.waitForEvent('download');
  await questionReport.getByRole('button',{name:'دریافت CSV آمار سؤال‌ها',exact:true}).click();
  const download=await downloadPromise;
  const csv=await readFile(await download.path(),'utf8');
  assert(csv.includes(questionTitle),'Aggregate question CSV missing expected question');
  assert(!csv.includes(syntheticText)&&!csv.includes(studentNumber),'Private response or identifier leaked to aggregate CSV');
  report.checks.push('Aggregate question CSV excludes private text and student identifier');
  await screenshot('05g-questionnaire-report');
  const workbookPanel=page.getByRole('region',{name:'خروجی اکسل نیازسنجی'});
  const workbookDownload=page.waitForEvent('download');
  await workbookPanel.getByRole('button',{name:'دریافت Excel آمار دروس',exact:true}).click();
  const workbookFile=await workbookDownload;
  assert.equal(workbookFile.suggestedFilename(),'darschin-demand-aggregate.xlsx');
  const workbookBytes=await readFile(await workbookFile.path());
  assert.equal(workbookBytes.readUInt32LE(0),0x04034b50);
  const workbookText=workbookBytes.toString('utf8');
  assert(workbookText.includes('xl/worksheets/sheet2.xml')&&workbookText.includes(secondName)&&workbookText.includes('آمار دروس'));
  assert(!workbookText.includes(syntheticText)&&!workbookText.includes(studentNumber),'Private response leaked into workbook');
  report.checks.push('Manager downloads real XLSX aggregate without private answers');
  await page.goto(base+'#/demo/student?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(surveyButton('۱۴۰۲'),'Student revisits conditional questionnaire');
  await surveyButton('۱۴۰۲').click();
  await waitEditable();
  await secondForm.getByRole('radio',{name:'خیر',exact:true}).check();
  await reason.waitFor({state:'detached'});
  await secondForm.getByRole('radio',{name:'بله',exact:true}).check();
  await visible(reason,'Previously hidden answer can be revisited');
  assert.equal(await reason.inputValue(),'','Hidden answer was not pruned');
  await secondForm.getByRole('radio',{name:'خیر',exact:true}).check();
  await saveResponse();
  await page.goto(base+'#/demo/admin?tab=demand',{waitUntil:'domcontentloaded'});
  await reportCounts('۱۴۰۲',secondName,firstName);
  await visible(reasonCard.getByText('۰ پاسخ از ۰ نفر مشمول سؤال · متن پاسخ‌ها خصوصی است',{exact:true}),'Hidden conditional answer is removed from manager statistics');
  await surveyButton('۱۴۰۳').click();
  await page.getByRole('button',{name:'بستن نیازسنجی',exact:true}).click();
  await visible(page.getByRole('button',{name:'بازکردن برای دانشجویان',exact:true}),'Manager closes first survey');
  await page.goto(base+'#/demo/student?tab=demand',{waitUntil:'domcontentloaded'});
  await visible(page.getByRole('button',{name:/نیازسنجی آزمایشی برق ورودی ۱۴۰۳.*بسته$/}),'Closed response remains labeled in student history');
  await surveyButton('۱۴۰۳').click();
  await visible(studentForm('۱۴۰۳').getByRole('status').filter({hasText:'این فرم فقط برای مشاهده سوابق است'}),'Closed response remains read-only');
  assert.equal(await saveButton().isDisabled(),true);
  assert.equal(await studentForm('۱۴۰۳').getByRole('checkbox').nth(0).isChecked(),true);
  await screenshot('05f-closed-demand-history');
  await page.goto(base+'#/admin',{waitUntil:'domcontentloaded'});
  await page.waitForURL(/#\/login(?:\?|$)/);
  await visible(page.getByRole('heading',{name:'فقط می‌خواهی سایت را امتحان کنی؟'}),'Anonymous real admin route redirects to login');
  await visible(page.getByRole('region',{name:'محدودیت ورود در پیش‌نمایش'}),'Static login explicitly explains unavailable authentication');
  assert.equal(await page.locator('input[type="password"],input[type="tel"]').count(),0);
  assert.equal(await page.getByRole('img',{name:/تصویر کد امنیتی/}).count(),0);
  await layout('Login');
  await screenshot('06-login');
  await selectTheme('dark');
  await layout('Dark login');
  await screenshot('06b-login-dark');
  await selectTheme('light');
  for(const route of ['/register','/forgot-password']){
    await page.goto(base+'#'+route,{waitUntil:'domcontentloaded'});
    await visible(page.getByRole('region',{name:'محدودیت ورود در پیش‌نمایش'}),'Static '+route+' explicitly disables real authentication');
    assert.equal(await page.locator('input[type="password"],input[type="tel"]').count(),0);
    assert.equal(await page.getByRole('img',{name:/تصویر کد امنیتی/}).count(),0);
  }
  report.checks.push('Static authentication routes never collect account credentials or fake CAPTCHA');
  await page.goto(base+'#/demo/student?tab=passed',{waitUntil:'domcontentloaded'});
  const recordsSearch=page.getByRole('textbox',{name:'جست‌وجو در سوابق تحصیلی'});
  const addMath=page.getByRole('button',{name:'ثبت قبولی ریاضی عمومی ۲',exact:true});
  await visible(addMath,'Academic history shows the synthetic course catalogue');
  const recordsCategory=page.getByRole('combobox',{name:'گروه درس در سوابق تحصیلی',exact:true});
  await layout('Academic history');
  assert.equal(await recordsCategory.count(),1,'Academic-history category filter must have an accessible name');
  const options=await recordsCategory.locator('option').evaluateAll(nodes=>nodes.map(el=>el.value));
  for(const category of ['آزمایشگاه','پروژه','کارآموزی','سایر'])
    assert(options.includes(category),'Missing supported academic-history category: '+category);
  await recordsCategory.selectOption('آزمایشگاه');
  const lab=page.getByRole('button',{name:'ثبت قبولی آزمایشگاه مدار',exact:true});
  await lab.waitFor({state:'visible'});
  assert.equal(await page.getByRole('button',{name:/^ثبت قبولی /}).count(),1);
  await recordsSearch.fill('math2');
  await visible(page.getByRole('status').filter({hasText:'درسی با این جست‌وجو و گروه پیدا نشد.'}),'Academic history explains a filtered-out catalogue');
  await recordsSearch.fill('');
  await recordsCategory.selectOption('all');

  await recordsSearch.fill('  رياضي  عمومي ٢  ');
  assert.equal(await addMath.count(),1,'Academic history must match equivalent Persian keyboard forms');
  assert.equal(await page.getByRole('button',{name:/^ثبت قبولی /}).count(),1);
  await addMath.click();
  const savedMath=page.getByRole('button',{name:'حذف قبولی ریاضی عمومی ۲',exact:true});
  await savedMath.waitFor({state:'visible'});
  await page.getByRole('button',{name:/^لیست ثبت‌شده‌ها/}).click();
  const history=page.getByRole('table').filter({has:page.getByRole('columnheader',{name:'نمره',exact:true})});
  await recordsSearch.fill('demo-۱۰۱');
  await visible(history.getByRole('cell',{name:'ریاضی عمومی ۲',exact:true}),'Registered record matches a localized course code');
  await recordsSearch.fill('demo-۱۰۲');
  assert.equal(await history.getByRole('cell',{name:'ریاضی عمومی ۲',exact:true}).count(),0);
  await recordsSearch.fill('');
  assert.equal(await history.getByRole('cell',{name:'ریاضی عمومی ۲',exact:true}).count(),1);
  await recordsCategory.selectOption('آزمایشگاه');
  assert.equal(await history.getByRole('cell',{name:'ریاضی عمومی ۲',exact:true}).count(),0);
  await recordsCategory.selectOption('all');
  await visible(history.getByRole('cell',{name:'ریاضی عمومی ۲',exact:true}),'Changing category does not remove a saved record');
  await layout('Registered course history');

  await page.goto(base+'#/demo/student?tab=wishlist',{waitUntil:'domcontentloaded'});
  const wishlist=page.getByRole('region',{name:/سبد|علاقه‌مندی/}).filter({has:page.getByRole('heading',{name:'درس‌های قابل افزودن به سبد',exact:true})});
  const wishlistSearch=wishlist.getByRole('textbox',{name:'جست‌وجوی درس برای سبد',exact:true});
  const addCircuits=wishlist.getByRole('button',{name:'افزودن مدارهای الکتریکی ۱ به سبد',exact:true});
  const removeCircuits=wishlist.getByRole('button',{name:'حذف مدارهای الکتریکی ۱ از سبد',exact:true});
  // Inspect only the synthetic browser store, not an authenticated user record.
  const readDemoPlan=()=>page.evaluate(()=>{
    const plan=JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')||'null')?.plan;
    return plan&&{wishlist:plan.wishlistCourseIds??[],selected:plan.selectedOfferingIds};
  });
  await visible(addCircuits,'Signed-out demo wishlist loads the synthetic catalogue');
  // A brand-new demo materializes its fixture only after the first write.
  const startingPlan=await readDemoPlan()??{wishlist:[],selected:['off-math2','off-physics']};
  assert(Array.isArray(startingPlan.selected));
  assert.equal(await removeCircuits.count(),0,'The new demo choice must start unsaved');
  const discoveryFilters=wishlist.getByRole('group',{name:'فیلتر وضعیت درس‌ها'});
  await discoveryFilters.getByRole('button',{name:/^بدون ارائه در داده‌ها/}).click();
  assert.equal(await discoveryFilters.getByRole('button',{name:/^بدون ارائه در داده‌ها/}).getAttribute('aria-pressed'),'true');
  await discoveryFilters.getByRole('button',{name:/^همه/}).click();
  assert.deepEqual(await readDemoPlan()??startingPlan,startingPlan,'Filtering is read-only');
  await wishlistSearch.fill('  مدارهاي  الكتريكي  ١  ');
  assert.equal(await addCircuits.count(),1,'Wishlist must match the equivalent Persian spelling');
  await wishlistSearch.fill('demo-۱۰۲');
  assert.equal(await addCircuits.count(),1,'Wishlist must match localized course code digits');
  await addCircuits.click();
  await visible(removeCircuits,'The demo can save a wishlist choice separately from the weekly plan');
  const savedDemoPlan=await readDemoPlan();
  assert.deepEqual(savedDemoPlan.selected,startingPlan.selected,'A wishlist edit cannot change selected groups');
  assert.equal(savedDemoPlan.wishlist.length,startingPlan.wishlist.length+1);
  await page.reload({waitUntil:'domcontentloaded'});
  await visible(removeCircuits,'The isolated demo restores the saved wishlist after reload');
  assert.deepEqual(await readDemoPlan(),savedDemoPlan);
  await layout('Student demo wishlist');
  await removeCircuits.click();
  await addCircuits.waitFor();
  assert.deepEqual(await readDemoPlan(),startingPlan,'Removing the demo choice must leave the prior plan intact');

  const priorDemo = await page.evaluate(() => localStorage.getItem('darschin_browser_mock_pilot_v4'));
  try {
    for (const [index, sample] of [
      { saved: '۱۴۰۵/۰۱/۲۱', candidate: '۱۴۰۵/۰۱/۲۱', label: /همزمانی روز امتحان/, not: /تداخل دقیق زمان امتحان/ },
      { saved: '۱۴۰۵/۱/۲۱ - ۰۹:۰۰', candidate: '2026-04-10T09:00:00', label: /تداخل دقیق زمان امتحان/, not: /همزمانی روز امتحان/ },
      { saved: '', candidate: '', classClash: true, label: /تداخل زمان کلاس/ },
    ].entries()) {
      await page.evaluate(({ priorDemo, saved, candidate, classClash }) => {
        const fixture = JSON.parse(priorDemo);
        const list = fixture.collections['/api/offerings'];
        Object.assign(list.find(row => row.id === 'off-math2'), {
          examDate: saved, dayOfWeek: classClash ? 'سه‌شنبه' : 'شنبه', startTime: '۰۹:۰۰', endTime: '۱۰:۳۰',
        });
        Object.assign(list.find(row => row.id === 'off-physics'), {
          examDate: candidate, dayOfWeek: classClash ? 'سهشنبه' : 'یکشنبه',
          startTime: '09:20', endTime: '11:00', instructor: 'Fixture Physics',
        });
        Object.assign(fixture.plan, { wishlistCourseIds: ['physics', 'math2'], journeyStep: 6, selectedOfferingIds: ['off-math2'] });
        localStorage.setItem('darschin_browser_mock_pilot_v4', JSON.stringify(fixture));
      }, { priorDemo, saved: sample.saved, candidate: sample.candidate, classClash: sample.classClash });
      // A new document must read the synthetic fixture before evaluating.
      // Avoid reloading an unresolved same-document hash navigation.
      const target = new URL(base);
      target.searchParams.set('warningCase', String(index + 1));
      target.hash = '/demo/student?tab=recommendations';
      await page.goto(target.href, { waitUntil: 'domcontentloaded' });
      const workspace = page.getByRole('region', { name: 'پیشنهاد هوشمند انتخاب واحد', exact: true });
      await workspace.waitFor({ state: 'visible' });
      const card = workspace.getByText('استاد: Fixture Physics', { exact: true })
        .locator('xpath=ancestor::div[.//button[normalize-space(.)="افزودن به برنامه"]][1]');
      await card.getByRole('button', { name: 'افزودن به برنامه', exact: true }).click();
      const warning = page.getByRole('alertdialog', { name: 'هشدار تداخل برنامه' });
      await warning.waitFor();
      assert.match(await warning.innerText(), sample.label);
      if (sample.not) assert.doesNotMatch(await warning.innerText(), sample.not);
      await warning.getByRole('button', { name: 'انصراف', exact: true }).click();
      assert.deepEqual((await readDemoPlan()).selected, ['off-math2']);
    }
    await layout('Manual group warnings agree with the shared conflict rules');
    console.log('PASS: Date-only, cross-calendar and localized class warnings never rewrite the plan on cancellation');
    await page.evaluate(prior => {
      const fixture = JSON.parse(prior);
      const offerings = fixture.collections['/api/offerings'];
      Object.assign(offerings.find(row => row.id === 'off-math2'), {
        examDate: '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ – ۱۰:۰۰', dayOfWeek: 'شنبه', startTime: '09:00', endTime: '10:00',
      });
      Object.assign(offerings.find(row => row.id === 'off-physics'), {
        examDate: '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰ یا ۱۴۰۵/۰۱/۲۲، ۱۰:۰۰', dayOfWeek: '', startTime: '', endTime: '',
      });
      Object.assign(fixture.plan, { wishlistCourseIds: ['physics', 'math2'], journeyStep: 6, selectedOfferingIds: ['off-math2', 'off-physics'] });
      localStorage.setItem('darschin_browser_mock_pilot_v4', JSON.stringify(fixture));
    }, priorDemo);
    await page.goto(base+'?examDateReview=1#/demo/student?tab=schedule', {waitUntil:'domcontentloaded'});
    const conflictCoverage = page.getByTestId('saved-plan-conflict-coverage');
    await conflictCoverage.getByText('بررسی تداخل کامل نیست', {exact:true}).waitFor();
    assert.match(await conflictCoverage.innerText(),/کلاس با روز یا ساعت نامشخص/);
    assert.match(await conflictCoverage.innerText(),/امتحان بدون تاریخ قابل تأیید/);
    assert.doesNotMatch(await conflictCoverage.innerText(),/بدون تداخل/);
    await page.locator('#tabPlannerExams').click();
    const dateReview=page.getByTestId('exam-calendar-date-review');
    await visible(dateReview,'The exam calendar flags multiple source dates rather than grouping the first one');
    assert.match(await dateReview.innerText(),/فیزیک/);
    assert.doesNotMatch(await dateReview.innerText(),/ریاضی/);
    assert.equal(await page.getByText('فشرده (2 امتحان)',{exact:true}).count(),0);
    const download=page.waitForEvent('download');
    await page.locator('#btnExportICS').click();
    const contents=await readFile(await (await download).path(),'utf8');
    assert.equal(contents.match(/BEGIN:VEVENT/g)?.length,1);
    assert.match(contents,/DTSTART:20260410T053000Z/);
    assert.match(contents,/DTEND:20260410T063000Z/);
    assert.doesNotMatch(contents,/off-physics/);
    assert.deepEqual((await readDemoPlan()).selected,['off-math2','off-physics']);
    await layout('Ambiguous exam dates and the verified calendar download');

    await page.evaluate(prior => {
      const fixture = JSON.parse(prior);
      const offerings = fixture.collections['/api/offerings'];
      Object.assign(offerings.find(row => row.id === 'off-math2'), {
        examDate: '۱۴۰۵/۰۱/۲۱، ۰۹:۰۰', dayOfWeek: 'شنبه', startTime: '۰۹:۰۰', endTime: '۱۰:۰۰',
      });
      Object.assign(offerings.find(row => row.id === 'off-physics'), {
        examDate: '2026-04-10 09:30 - 10:30', dayOfWeek: 'شنبه', startTime: '09:30', endTime: '10:30',
      });
      Object.assign(offerings.find(row => row.id === 'off-english'), {
        examDate: '۱۴۰۵/۰۱/۲۱ یا ۱۴۰۵/۰۱/۲۲', dayOfWeek: '', startTime: '', endTime: '',
      });
      Object.assign(offerings.find(row => row.id === 'off-logic'), {
        examDate: '2026-04-10 09:30 - 10:00', dayOfWeek: 'یکشنبه', startTime: '10:00', endTime: '11:00',
      });
      const ids = ['off-math2', 'off-physics', 'off-english', 'off-logic'];
      Object.assign(fixture.plan, { wishlistCourseIds: ['math2', 'physics', 'english', 'logic'], journeyStep: 6,
        selectedOfferingIds: ids });
      localStorage.setItem('darschin_browser_mock_pilot_v4', JSON.stringify(fixture));
    }, priorDemo);
    await page.goto(base+'?plannerPrint=1#/demo/student?tab=schedule', {waitUntil:'domcontentloaded'});
    const planner = page.locator('#schedule-planner-container');
    const printedHeader = planner.locator('header > h2');
    const confirmedPrint = planner.getByText('هشدار تداخلات آموزشی در برنامه انتخابی:', {exact:true});
    const sameDayPrint = planner.getByRole('region', {name:'بررسی زمان امتحان', exact:true});
    const printButton = planner.getByRole('button', {name:'چاپ جدول هفتگی', exact:true});
    await confirmedPrint.waitFor();
    await sameDayPrint.waitFor();
    await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printRequested = 'yes'; }; });
    await printButton.click();
    assert.equal(await page.locator('html').getAttribute('data-print-requested'),'yes');
    for (const [tab, title] of [
      ['#tabPlannerTimetable', 'جدول هفتگی'],
      ['#tabPlannerExams', 'تقویم امتحانات'],
    ]) {
      await page.locator(tab).click();
      const wasDark = await page.evaluate(() => {
        const dark = document.documentElement.classList.contains('dark');
        document.documentElement.classList.add('dark');
        return dark;
      });
      await page.emulateMedia({media:'print'});
      try {
        assert(await printedHeader.isVisible(), 'The current view must title the printed document');
        assert.equal(await printedHeader.innerText(), title);
        assert(await planner.getByText('داده‌های این نسخه نمونه‌اند و به ثبت‌نام واقعی مربوط نیستند.',{exact:true}).isVisible());
        assert(await confirmedPrint.isVisible(), 'Confirmed collision details cannot disappear from the printout');
        assert(await planner.getByText('تداخل کلاسی:',{exact:true}).isVisible());
        assert(await planner.getByText('تداخل دقیق آزمون:',{exact:true}).isVisible());
        assert.deepEqual(await confirmedPrint.evaluate(el => {
          const style = getComputedStyle(el);
          return [style.color, style.transitionProperty, style.animationName];
        }), ['rgb(17, 17, 17)', 'none', 'none'],
        'Printed text uses the specified ink without waiting for a screen transition');
        assert(await sameDayPrint.isVisible(), 'Uncertain same-day exams must remain distinguishable on paper');
        assert.match(await sameDayPrint.innerText(), /۱۴۰۵|1405/);
        assert(await planner.getByText('بررسی تداخل کامل نیست',{exact:true}).isVisible());
        assert(await conflictCoverage.getByText(/کلاس با روز یا ساعت نامشخص/).isVisible());
        assert(await conflictCoverage.getByText(/امتحان بدون تاریخ قابل تأیید/).isVisible());
        assert.equal(await page.locator('#btnPrintSchedule').isVisible(),false);
        assert.equal(await page.getByText('این بخش چه کاری می‌کند؟',{exact:true}).isVisible(),false);
        assert.equal(await page.locator('.dc-stepper').isVisible(),false,'The dashboard wizard is not part of the printed plan');
        if (title === 'جدول هفتگی') {
          assert(await planner.getByRole('region',{name:'برنامهٔ هفتگی چاپی',exact:true}).isVisible());
          assert.equal(await planner.getByTestId('exam-calendar-date-review').count(),0);
        } else {
          assert(await planner.getByTestId('exam-calendar-date-review').isVisible());
          assert.equal(await planner.getByRole('region',{name:'برنامهٔ هفتگی چاپی',exact:true}).count(),0);
        }
        if (engine === 'chromium' && process.env.SCHEDULE_PRINT_QA === '1') {
          await page.pdf({path:path.join(artifacts,tab.slice(1)+'-'+viewportName+'.pdf'),format:'A4',margin:{top:'12mm',bottom:'12mm',left:'12mm',right:'12mm'}});
        }
      } finally {
        await page.emulateMedia({media:'screen'});
        await page.evaluate(dark => document.documentElement.classList.toggle('dark',dark), wasDark);
      }
    }
    assert.deepEqual((await readDemoPlan()).selected,['off-math2','off-physics','off-english','off-logic']);
    report.checks.push('Weekly and exam print views keep truthful sample provenance, schedule warnings and saved selections');
  } finally {
    await page.evaluate(priorDemo => localStorage.setItem('darschin_browser_mock_pilot_v4', priorDemo), priorDemo);
  }

  await page.goto(base+'#/demo',{waitUntil:'domcontentloaded'});
  const sampleSearch=page.getByRole('textbox',{name:'جست‌وجوی درس',exact:true});
  await visible(sampleSearch,'Public timetable sample search is available');
  const catalogue=page.getByRole('region',{name:'فهرست درس‌های نمونه'});
  const signals=catalogue.getByText('سیگنال‌ها و سیستم‌ها',{exact:true});
  await sampleSearch.fill('سيگنال ها');
  assert.equal(await signals.count(),1,'Public timetable must match equivalent half-space spelling');
  await sampleSearch.fill('Demo-١٠٤');
  assert.equal(await signals.count(),1,'Public timetable must match localized course codes');
  const weekday=page.getByRole('combobox',{name:'روز هفته',exact:true});
  await weekday.selectOption('شنبه');
  assert.equal(await signals.count(),0,'Course search must respect the selected weekday');
  await weekday.selectOption('دوشنبه');
  assert.equal(await signals.count(),1);
  report.checks.push('Consistent localized search in academic history and public planner');
  const importContext=await newOfflinePreviewContext();
  try{
    const importPage=await importContext.newPage();
    importPage.on('pageerror',error=>report.pageErrors.push(error.message));
    await importPage.addInitScript(()=>{
      const readAsText=FileReader.prototype.readAsText;
      const deferred=new Map();
      window.releaseSyntheticImportRead=(name)=>{
        const start=deferred.get(name);
        if(!start) throw Error('Expected deferred file read: '+name);
        deferred.delete(name);
        return start();
      };
      FileReader.prototype.readAsText=function(file,...args){
        if(!file.name.startsWith('deferred-')) return Reflect.apply(readAsText,this,[file,...args]);
        const reader=this;
        deferred.set(file.name,()=>{
          if(file.name==='deferred-error.tsv') {
            reader.dispatchEvent(new ProgressEvent('error'));
            return;
          }
          return new Promise(resolve=>{
            reader.addEventListener('loadend',resolve,{once:true});
            Reflect.apply(readAsText,reader,[file,...args]);
          }).then(()=>undefined);
        });
      };
    });
    await importPage.goto(base+'#/demo/student',{waitUntil:'domcontentloaded'});
    await importPage.getByRole('button',{name:'دریافت دروس',exact:true}).click();
    const importDialog=importPage.getByRole('dialog',{name:'ورود دروس ارائه‌شده'});
    const readImportBaseline=()=>importPage.evaluate(()=>{
      const fixture=JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4'));
      const offerings=fixture?.collections?.['/api/offerings'];
      if(fixture?.profile?.userId!=='demo-student'||!Array.isArray(offerings)){
        throw Error('Expected only the isolated student import fixture');
      }
      return {plan:fixture.plan,offerings};
    });
    const importSubmit=importDialog.getByRole('button',{name:'شروع اعتبارسنجی و تطبیق دروس',exact:true});
    const resultLabel=importDialog.getByText('کل رکوردهای شناسایی‌شده',{exact:true});
    const importedRows=importDialog.locator('tbody tr');
    const pasted=importDialog.locator('textarea');
    await pasted.fill(' \t\n');
    assert(await importSubmit.isDisabled(),'Whitespace-only import remains disabled');
    await pasted.fill('\uFEFF '+JSON.stringify([{courseCode:'QA-93',courseName:'داده آزمایشی',group:'03'}]));
    await importSubmit.click();
    await resultLabel.waitFor();
    assert.deepEqual((await importedRows.first().getByRole('cell').allTextContents()).slice(0,3),
      ['QA-93','داده آزمایشی','03']);
    report.checks.push('Student import still rejects blank input and accepts BOM-prefixed JSON');

    // The browser demo persists its fixture only after the first staged import.
    const baseline=await readImportBaseline();
    await importDialog.getByRole('button',{name:'بارگذاری فایل دیگر',exact:true}).click();
    const sampleTitle='برنامه‌نویسی پیشرفته آزمایشی';
    await importDialog.locator('input[type=file]').setInputFiles({
      name:'headerless-example.tsv',mimeType:'text/tab-separated-values',
      buffer:Buffer.from('\t'+sampleTitle+'\t01\r\nQA-92\tشبکه آزمایشی\t02'),
    });
    await importSubmit.click();
    await resultLabel.waitFor();
    assert.equal(await importedRows.count(),2);
    assert.deepEqual((await importedRows.first().getByRole('cell').allTextContents()).slice(0,3),
      ['---',sampleTitle,'01'],'A blank first TSV column must not shift the course title or group');
    assert.deepEqual((await importedRows.last().getByRole('cell').allTextContents()).slice(0,3),
      ['QA-92','شبکه آزمایشی','02']);
    report.checks.push('Student file upload preserves both headerless TSV rows and a blank first code');
    await importDialog.getByRole('button',{name:'بارگذاری فایل دیگر',exact:true}).click();
    const chooseFile=(name,text)=>importDialog.locator('input[type=file]').setInputFiles({
      name,mimeType:'text/tab-separated-values',buffer:Buffer.from(text),
    });
    const releaseFile=name=>importPage.evaluate(name=>window.releaseSyntheticImportRead(name),name);
    const submitControl=importDialog.locator('#btnProcessImportJson');
    await pasted.fill('PREVIOUS-100,Previous course,01');
    await chooseFile('deferred-older.tsv','OLDER-101\tOlder course\t02');
    assert(await submitControl.isDisabled(),'A pending replacement may not submit the previous text');
    await chooseFile('deferred-error.tsv','ERROR-102\tUnreadable course\t03');
    await releaseFile('deferred-error.tsv');
    await importDialog.getByText('خطا در بارگذاری فایل از حافظه دستگاه.',{exact:true}).waitFor();
    assert.equal(await pasted.inputValue(),'','A failed replacement cannot leave stale content available');
    assert(await submitControl.isDisabled());
    await releaseFile('deferred-older.tsv');
    assert.equal(await pasted.inputValue(),'','An older read cannot overwrite the failed replacement');
    assert(await submitControl.isDisabled());
    await chooseFile('deferred-manual.tsv','IGNORED-104\tSuperseded course\t02');
    await pasted.fill('MANUAL-105,Manually replaced course,03');
    await releaseFile('deferred-manual.tsv');
    assert.equal(await pasted.inputValue(),'MANUAL-105,Manually replaced course,03');
    await chooseFile('deferred-newer.tsv','NEW-103\tNew course\t04');
    assert(await submitControl.isDisabled());
    await releaseFile('deferred-newer.tsv');
    await importSubmit.click();
    await resultLabel.waitFor();
    assert.deepEqual((await importedRows.first().getByRole('cell').allTextContents()).slice(0,3),
      ['NEW-103','New course','04']);
    report.checks.push('Student import submits only the latest successfully read file after replacement races');
    await importDialog.getByRole('button',{name:'مشاهده نتایج در میز کار',exact:true}).click();
    await importDialog.waitFor({state:'hidden'});
    assert.deepEqual(await readImportBaseline(),baseline,'Review staging may not write the student plan or canonical offerings');
  }finally{
    await importContext.close();
  }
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
