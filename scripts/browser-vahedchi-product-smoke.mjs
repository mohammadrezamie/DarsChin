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
  assert.equal(await page.locator('footer').count(),1);assert.equal(await page.locator('[data-planner-presentation=synthetic]').count(),1);
  assert.equal(await page.locator('[data-visual-rebuild=semester-studio]').count(),1);
  assert.equal(await page.locator('[data-product-footer=editorial]').count(),1);
  assert.equal(await page.locator('.vh-draft-status').count(),1);
  const actor=page.locator('.vh-hero [data-vachi-product-portrait]');
  await actor.waitFor({state:'visible',timeout:30000});
  assert.equal(await actor.locator('button').count(),0);
  assert.equal(await actor.getAttribute('data-vachi-cue'),'welcome');
  const box=await actor.locator('.vh-vachi-review-scene').boundingBox();
  assert(box&&box.width>=Math.min(220,viewport.width*.6),'Draft character too small');
  const footer=page.locator('[data-product-footer=editorial]');
  assert.equal(await footer.getByRole('link',{name:'راهنما و پشتیبانی',exact:true}).count(),1);
  assert.match(await footer.getByRole('link',{name:'راهنما و پشتیبانی',exact:true}).getAttribute('href'),/help$/);
  record('Semester Studio: actual draft character, editorial brand/footer and separate useful timetable');
  assert.equal(await footer.locator('.vh-product-footer-boundary').count(),1);
  assert.equal(await page.locator('.vh-hero').getByText('VACHI',{exact:true}).count(),0);
  const checkPalette=async()=>{
    const ratios=await page.evaluate(()=>{
      const style=getComputedStyle(document.documentElement),value=name=>style.getPropertyValue(name).trim();
      const luminance=hex=>{
        if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Expected six-digit token: '+hex);
        const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
      };
      return [['--vh-ink','--vh-paper'],['--vh-muted','--vh-canvas'],['--vh-accent','--vh-paper'],['--vh-on-accent','--vh-accent']].map(([a,b])=>{
        const values=[luminance(value(a)),luminance(value(b))].sort((a,b)=>b-a);return {a,b,ratio:(values[0]+.05)/(values[1]+.05)};
      });
    });
    for(const pair of ratios)assert(pair.ratio>=4.5,'Product text contrast: '+JSON.stringify(pair));
  };
  await checkPalette();
  const initialViewport=page.viewportSize();
  await page.setViewportSize({width:1280,height:844});
  const hamburger=page.getByRole('button',{name:'باز کردن منوی سایت',exact:true});
  assert.equal(await hamburger.count(),0);
  assert.equal(await page.locator('.vh-header .vh-nav').getByRole('link').count(),4);
  await page.locator('.vh-header .vh-nav').getByRole('link',{name:'درباره ما',exact:true}).click();
  await page.locator('[data-public-product-page="/about"]').waitFor();
  assert.match(await page.locator('.vh-clean-about a').getAttribute('href'),/tnacompany\.ir/);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('.vh-header .vh-nav').isVisible(),false);
  await hamburger.click();
  const menu=page.getByRole('dialog',{name:'واحدچی',exact:true});
  await menu.waitFor();assert.equal(await menu.getByRole('link').count(),5);
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  assert.equal(await hamburger.evaluate(el=>document.activeElement===el),true);
  await hamburger.click();await menu.getByRole('link',{name:'امکانات',exact:true}).click();
  await page.locator('[data-public-product-page="/features"]').waitFor();
  assert.equal(await page.locator('.vh-clean-tools article').count(),5);
  assert.deepEqual(await page.locator('[data-student-step]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-student-step'))),['1','2','3','4','5']);
  assert.equal(await page.locator('.vh-journey-list article[data-task-available=true]').count(),5);
  assert.equal(await footer.locator('a[aria-current=page]').count(),1);
  assert.match(await footer.locator('a[aria-current=page]').getAttribute('href'),/features$/);
  assert.equal(await page.locator('[data-public-tour]').count(),0);
  assert.deepEqual(await page.locator('[data-public-task-stage]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-public-task-stage'))),['prepare','choose','register']);
  assert.deepEqual(await page.locator('[data-public-task-stage]').evaluateAll(nodes=>nodes.map(node=>node.querySelectorAll('[data-student-step]').length)),[2,2,1]);
  await fit('compact public features');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-feature-stages-mobile.png'),fullPage:true,animations:'disabled'});
  await page.setViewportSize({width:1440,height:900});
  await fit('desktop public features');
  const stageGeometry=await page.locator('[data-public-task-stage]').evaluateAll(stages=>stages.map(stage=>{
   const rows=[...stage.querySelectorAll('[data-student-step]')].map(row=>row.getBoundingClientRect());
   return {count:rows.length,sameRow:rows.length===2?Math.abs(rows[0].top-rows[1].top)<2:true};
  }));
  assert.deepEqual(stageGeometry,[{count:2,sameRow:true},{count:2,sameRow:true},{count:1,sameRow:true}]);
  assert.equal(await page.locator('.vh-tool-step').count(),0);
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-feature-stages-desktop.png'),fullPage:true,animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'#/features/registration',{waitUntil:'domcontentloaded'});
  await page.locator('[data-public-product-page="/features"]').waitFor();
  await page.goto(base+'#/for-universities',{waitUntil:'domcontentloaded'});
  await page.locator('[data-public-product-page="/for-universities"]').waitFor();
  assert.equal(await page.locator('.vh-clean-tools article').count(),3);
  await page.setViewportSize(initialViewport);
  await page.goto(base+'#/',{waitUntil:'domcontentloaded'});
  await page.locator('[data-product-design="vahedchi"]').waitFor();
  const prereq=page.locator('[data-public-proof=prerequisite]');
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:844});
   await fit('public editorial composition '+width);
   const studio=await page.locator('.vh-studio').boundingBox(),planner=await page.locator('.vh-studio .vh-product-visual').boundingBox();
   assert(studio&&planner&&planner.width>=studio.width-12,'Planner must use the full available section width');
  }
  await page.setViewportSize(initialViewport);
  await prereq.getByRole('checkbox').uncheck();
  assert.equal(await prereq.locator('[data-state=blocked]').count(),2);
  assert.equal(await page.locator('[data-public-tour=week]').count(),1);
  record('Public information pages: desktop visible links, mobile drawer, compatibility redirect and no duplicate tours');
  const publicMain = page.locator('#vh-main');
  const publicSkip = page.getByRole('link',{name:'رفتن به محتوای اصلی',exact:true});
  await page.setViewportSize({width:320,height:780});
  await hamburger.focus();
  await page.keyboard.press('Enter');await menu.waitFor();
  assert.equal(await menu.getByRole('button',{name:'بستن منوی سایت'}).evaluate(el=>document.activeElement===el),true);
  await menu.getByRole('link',{name:'راهنما',exact:true}).focus();await page.keyboard.press('Enter');
  await page.locator('[data-public-product-page="/help"]').waitFor();await menu.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.id==='vh-main',{},{timeout:2500});
  assert.equal(await publicMain.getByRole('heading',{level:1}).innerText(),'راهنمای واحدچی');
  assert.equal(await publicSkip.count(),1);
  await publicSkip.focus();await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash,'#/help');
  assert.equal(await publicMain.evaluate(el=>document.activeElement===el),true);
  await hamburger.focus();await page.keyboard.press('Enter');
  await menu.getByRole('link',{name:'راهنما',exact:true}).focus();await page.keyboard.press('Enter');
  await menu.waitFor({state:'hidden'});
  assert.equal(await hamburger.evaluate(el=>document.activeElement===el),true,'Selecting the current page is a dismissal, not a focus reset');
  await hamburger.focus();await page.keyboard.press('Enter');await menu.waitFor();
  await page.setViewportSize({width:768,height:780});await menu.waitFor({state:'hidden'});
  const currentDesktop=page.locator('.vh-nav a[aria-current=page]');
  assert.equal(await currentDesktop.innerText(),'راهنما');
  assert.equal(await currentDesktop.evaluate(el=>document.activeElement===el),true,'Breakpoint handoff must favor the current route');
  await page.locator('.vh-nav').getByRole('link',{name:'درباره ما',exact:true}).focus();await page.keyboard.press('Enter');
  await page.locator('[data-public-product-page="/about"]').waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='vh-main',{},{timeout:2500});
  await page.getByRole('link',{name:'صفحه اصلی واحدچی',exact:true}).focus();await page.keyboard.press('Enter');
  await page.locator('[data-product-design="vahedchi"]').waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='vh-main',{},{timeout:2500});
  assert.equal(await publicSkip.count(),1);
  await page.setViewportSize({width:320,height:780});
  await hamburger.focus();await page.keyboard.press('Enter');await menu.waitFor();
  await page.setViewportSize({width:768,height:780});
  await page.locator('.vh-header .vh-nav').waitFor({state:'visible'});
  await menu.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.classList.contains('vh-brand'));
  assert.equal(await page.locator('.vh-brand').getAttribute('aria-current'),'page');
  // Closed-menu handoff in both directions. Focus in main must not be stolen.
  await page.locator('.vh-nav').getByRole('link',{name:'امکانات',exact:true}).focus();
  await page.setViewportSize({width:390,height:780});
  await page.waitForFunction(()=>document.activeElement?.classList.contains('vh-mobile-menu-trigger'));
  await page.setViewportSize({width:768,height:780});
  await page.waitForFunction(()=>document.activeElement?.classList.contains('vh-brand'));
  await publicMain.focus();
  await page.setViewportSize({width:390,height:780});
  assert.equal(await publicMain.evaluate(el=>document.activeElement===el),true);
  // A drag beginning inside the drawer must not count as backdrop dismissal.
  await hamburger.click();await menu.waitFor();
  await page.waitForTimeout(260); // finite drawer entrance, no screenshot masking
  const menuBounds=await menu.boundingBox();
  assert(menuBounds&&menuBounds.x>0,'Expected a visible RTL backdrop strip');
  const outsideX=menuBounds.x/2,insideX=menuBounds.x+menuBounds.width/2;
  await page.mouse.move(insideX,menuBounds.y+menuBounds.height-20);
  await page.mouse.down();await page.mouse.move(outsideX,menuBounds.y+menuBounds.height-20);await page.mouse.up();
  assert.equal(await menu.isVisible(),true,'Inside-to-outside drag must not dismiss');
  await page.mouse.click(outsideX,menuBounds.y+menuBounds.height-20);
  await menu.waitFor({state:'hidden'});
  // Actual header controls must stay inside the header and not overlap when
  // text is enlarged. This is a scoped text-reflow probe, not full WCAG proof.
  try{
   for(const [width,scale] of [[320,100],[390,100],[768,100],[1024,100],[1440,100],[320,200],[768,200]]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(value=>{document.documentElement.style.fontSize=value+'%';},scale);
    const geometry=await page.locator('.vh-header-inner').evaluate(root=>{
     const outer=root.getBoundingClientRect();
     const controls=[...root.querySelectorAll('.vh-brand,.vh-mobile-menu-trigger,.vh-nav a,.vh-theme-option,.vh-login')]
      .filter(el=>el.getClientRects().length>0).map(el=>{
       const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,label:el.textContent};
      });
     const escaped=controls.filter(r=>r.left<outer.left-1||r.right>outer.right+1||r.top<outer.top-1||r.bottom>outer.bottom+1);
     const overlap=[];
     for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){
      const a=controls[i],b=controls[j];
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)overlap.push([a.label,b.label]);
     }
     return {escaped,overlap};
    });
    assert.deepEqual(geometry.escaped,[],'Header controls outside layout at '+width+'/'+scale);
    assert.deepEqual(geometry.overlap,[],'Header controls overlap at '+width+'/'+scale);
    assert.equal(await hamburger.count(),width<768?1:0);
   }
  }finally{await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));}
  await page.setViewportSize(initialViewport);
  record('Public keyboard wayfinding: named destination, one route-safe skip, same-route close and active desktop handoff');
  record('Header reflow: five widths, enlarged text, closed-menu focus handoff and intentional backdrop dismissal');
  const beforeSample=await page.evaluate(()=>({plan:localStorage.getItem('darschin_browser_mock_pilot_v4'),simple:localStorage.getItem('darschin_demo_planner_v1')}));
  const sample=page.locator('[data-planner-presentation=synthetic]');
  const sampleEditor=sample.locator('.vh-sample-editor');
  await sampleEditor.locator('summary').focus();await page.keyboard.press('Enter');
  assert.equal(await sampleEditor.evaluate(el=>el.open),true);
  const circuits=sample.locator('[data-landing-sample-choice=circuits]');
  await circuits.focus();await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('[data-sample-status]')?.getAttribute('data-sample-status')==='conflict');
  assert.equal(await circuits.getAttribute('aria-pressed'),'true');
  await page.waitForFunction(()=>document.querySelector('.vh-hero [data-vachi-product-portrait]')?.getAttribute('data-vachi-cue')==='review');
  assert.match(await page.locator('[data-vachi-message]').innerText(),/هم‌زمان/);
  assert.equal(await sample.locator('[data-sample-conflict-count]').getAttribute('data-sample-conflict-count'),'1');
  assert.match(await sample.locator('[data-sample-units]').innerText(),/۱۲/);
  assert.equal(await sample.locator('.vh-preview-course[data-conflict=true]').count(),2);
  assert.equal(await sample.locator('.vh-week-strip li[data-state=conflict]').count(),1);
  assert.equal(await sample.locator('[data-week-course]').count(),4);
  assert.equal(await sample.locator('[data-week-course=math2]').getAttribute('data-lanes'),'2');
  assert.equal(await sample.locator('[data-week-course=circuits]').getAttribute('data-lane'),'1');
  assert.equal(await sample.locator('.vh-preview-list').count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await circuits.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  assert.equal(await sample.locator('[data-week-course=circuits]').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await circuits.evaluate(el=>document.activeElement===el),true);
  await fit('interactive sample conflict');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-sample-conflict.png'),animations:'disabled'});
  await sample.getByRole('button',{name:'پاک‌کردن انتخاب‌ها',exact:true}).click();
  assert.equal(await sample.locator('.vh-preview-course').count(),0);
  assert.equal(await sample.locator('[data-sample-status]').getAttribute('data-sample-status'),'empty');
  await sample.getByRole('button',{name:'بازگردانی نمونه',exact:true}).click();
  assert.equal(await sample.locator('.vh-preview-course').count(),3);
  assert.equal(await sample.locator('[data-sample-status]').getAttribute('data-sample-status'),'clear');
  await page.waitForFunction(()=>document.querySelector('.vh-hero [data-vachi-product-portrait]')?.getAttribute('data-vachi-cue')==='thinking');
  const afterSample=await page.evaluate(()=>({plan:localStorage.getItem('darschin_browser_mock_pilot_v4'),simple:localStorage.getItem('darschin_demo_planner_v1')}));
  assert.deepEqual(afterSample,beforeSample);
  await sampleEditor.locator('summary').click();
  const originalSize=page.viewportSize();
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844});await fit('landing '+width);
    assert.equal(await sample.locator('.vh-public-week-axis').isVisible(),width>=1120);
    assert.equal(await sample.locator('[data-week-course]').count(),3);
    await sampleEditor.locator('summary').click();await fit('expanded sample '+width);
    await sampleEditor.locator('summary').click();
  }
  await page.setViewportSize(originalSize);
  await publicSkip.focus();await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash,'#/');assert.equal(await page.locator('#vh-main').evaluate(el=>document.activeElement===el),true);
  assert.equal(await page.locator('.vh-clean-education a').count(),1);
  record('interactive timetable sample: keyboard, real collision, empty/reset, no plan mutation, four widths and skip link');
  assert.equal(await page.locator('#vh-questions').count(),0);
  // Capture an idle visual state after the separately asserted keyboard
  // checks; a focused skip link is valid but must not obscure the visual review.
  await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo(0,0);});
  await fit('product home');await page.screenshot({path:path.join(artifacts,'vahedchi-product-home-light.png'),fullPage:true,animations:'disabled'});
  record('default Pages product: concise home, real sample, one primary action and one footer');
  const theme=page.locator('.vh-header .vh-theme-switch');
  const themeKey='darschyn_theme_mode';
  const originalThemePreference=await page.evaluate(key=>localStorage.getItem(key),themeKey);
  const chrome=(tab)=>tab.locator('html').evaluate(node=>({
    mode:document.querySelector('meta[name="color-scheme"]').content,
    color:document.querySelector('meta[name="theme-color"]').content,
    css:getComputedStyle(node).colorScheme,
    dark:node.classList.contains('dark')
  }));
  const assertChrome=async(tab,mode)=>assert.deepEqual(await chrome(tab),{
   mode,color:mode==='dark'?'#101b2c':'#f3f8fa',css:mode,dark:mode==='dark'
  });
  assert.equal(await theme.getByRole('radio').count(),2);
  assert(await theme.getByRole('radio',{name:'روز',exact:true}).isChecked());
  await theme.getByRole('radio',{name:'شب',exact:true}).check();
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
  await assertChrome(page,'dark');await checkPalette();
  await page.reload({waitUntil:'domcontentloaded'});
  await theme.getByRole('radio',{name:'شب',exact:true}).waitFor();
  assert(await theme.getByRole('radio',{name:'شب',exact:true}).isChecked());
  await theme.getByRole('radio',{name:'روز',exact:true}).check();
  await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
  await page.emulateMedia({colorScheme:'dark'});
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('dark')),false);
  await page.emulateMedia({colorScheme:'light'});
  await assertChrome(page,'light');
  assert.equal(originalThemePreference,null,'Opening existing routes must not write a default manual preference');
  const themeTab=await context.newPage();themeTab.on('pageerror',error=>report.pageErrors.push(error.message));
  try{
   await themeTab.goto(base+'#/help',{waitUntil:'domcontentloaded'});
   const otherTheme=themeTab.locator('.vh-header .vh-theme-switch');
   const day=otherTheme.getByRole('radio',{name:'روز',exact:true});
   const night=otherTheme.getByRole('radio',{name:'شب',exact:true});
   await day.waitFor();await assertChrome(themeTab,'light');
   await night.check();
   await page.waitForFunction(()=>document.documentElement.classList.contains('dark'),{},{timeout:2500});
   await assertChrome(page,'dark');await assertChrome(themeTab,'dark');
   assert(await theme.getByRole('radio',{name:'شب',exact:true}).isChecked());
   await theme.getByRole('radio',{name:'روز',exact:true}).check();
   await themeTab.waitForFunction(()=>!document.documentElement.classList.contains('dark'),{},{timeout:2500});
   assert(await day.isChecked());
   await theme.getByRole('radio',{name:'شب',exact:true}).check();
   await themeTab.waitForFunction(()=>document.documentElement.classList.contains('dark'),{},{timeout:2500});
   await themeTab.evaluate(key=>localStorage.removeItem(key),themeKey);
   await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'),{},{timeout:2500});
   await assertChrome(page,'light');
   await themeTab.reload({waitUntil:'domcontentloaded'});await day.waitFor();await assertChrome(themeTab,'light');
   assert.equal(await themeTab.evaluate(key=>localStorage.getItem(key),themeKey),null,'Reload cannot rewrite a removed preference');
  }finally{await themeTab.close();}
  await theme.getByRole('radio',{name:'شب',exact:true}).check();
  record('landing theme: two manual choices, persisted reload and independent system preference, with live browser chrome and cross-tab synchronization');
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));await actor.waitFor({state:'visible',timeout:30000});await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo(0,0);});await fit('dark product');await page.screenshot({path:path.join(artifacts,'vahedchi-product-home-dark.png'),fullPage:true,animations:'disabled'});
  await page.locator('.vh-hero .vh-primary').click();await page.locator('[data-product-workspace="student"]').waitFor({state:'visible',timeout:30000});
  assert.equal(await page.locator('.pasho-companion,.pasho-orbit,.vc-cockpit-orbit').count(),0);await fit('student shell');
  assert.equal(await page.locator('.vc-cockpit,.darschin-mobile-home').count(),0);
  assert.equal(await page.locator('.vh-student-companion').count(),1);
  await page.locator('.vh-student-companion [data-vachi-product-portrait]').waitFor({state:'visible',timeout:30000});
  if(mobile){
    const dock=page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}),more=dock.getByRole('button',{name:'بخش‌های بیشتر میز کار'});
    const sheet=page.getByRole('dialog',{name:'سایر بخش‌های میز کار دانشجو'});
    const beforeOverflow=await page.evaluate(()=>document.body.style.overflow);
    await more.click();await sheet.waitFor({state:'visible'});
    assert.equal(await sheet.locator('[data-student-destination]').count(),5);
    assert.equal(await sheet.evaluate(el=>el instanceof HTMLDialogElement&&el.matches(':modal')),true);
    assert.equal(await sheet.getByRole('button',{name:'بستن فهرست بخش‌ها'}).evaluate(el=>document.activeElement===el),true);
    assert.equal(await page.evaluate(()=>document.body.style.overflow),beforeOverflow,'Native dialog must not rewrite the root scroll style');
    // Background remains inert even to direct focus attempts; native Tab
    // navigation can move within the modal without a custom keyboard trap.
    await more.evaluate(el=>el.focus());
    assert.equal(await sheet.evaluate(el=>el.contains(document.activeElement)),true);
    await page.keyboard.press('Tab');
    assert.equal(await sheet.evaluate(el=>el.contains(document.activeElement)),true);
    await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
    assert.equal(await more.evaluate(el=>document.activeElement===el),true);
    assert.equal(await page.evaluate(()=>document.body.style.overflow),beforeOverflow);
    await more.click();await sheet.waitFor({state:'visible'});
    const size=page.viewportSize();
    if(size){
      await page.setViewportSize({width:900,height:size.height});
      await sheet.waitFor({state:'detached'});
      const desktopNav=page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'});
      await desktopNav.waitFor({state:'visible'});
      assert.equal(await page.evaluate(()=>document.body.style.overflow),beforeOverflow);
      await page.waitForFunction(()=>document.querySelector('.vh-student-desktop-nav button[aria-current="page"]')===document.activeElement);
      await page.setViewportSize(size);
      await dock.waitFor({state:'visible'});
    }else{await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});}
    await more.click();await sheet.waitFor({state:'visible'});
    const sheetBounds=await sheet.boundingBox();
    assert(sheetBounds&&sheetBounds.y>0,'Expected a visible backdrop above student sheet');
    const insideX=sheetBounds.x+sheetBounds.width/2,insideY=sheetBounds.y+8,outsideY=sheetBounds.y/2;
    await page.mouse.move(insideX,insideY);await page.mouse.down();await page.mouse.move(insideX,outsideY);await page.mouse.up();
    assert.equal(await sheet.isVisible(),true,'Inside-to-outside drag cannot dismiss student sheet');
    await page.mouse.click(insideX,outsideY);await sheet.waitFor({state:'detached'});
    assert.equal(await more.evaluate(el=>document.activeElement===el),true);
    await more.click();await sheet.waitFor({state:'visible'});
    await page.screenshot({path:path.join(artifacts,'vahedchi-product-student-dock.png'),animations:'disabled'});
    await sheet.locator('[data-student-destination="wishlist"]').click();
    await page.locator('[data-student-section="wishlist"]').waitFor({state:'visible'});
    assert.equal(await more.getAttribute('aria-current'),'page');
    await dock.getByRole('button',{name:'برنامه',exact:true}).click();
    record('student mobile secondary sheet: native modal, inert background, Escape, resize, unchanged scroll style, intentional backdrop dismissal, focus handoff and real wishlist route');
  }else{
    const desktopNav=page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'});
    assert.equal(await desktopNav.locator('[data-student-destination]').count(),8);
    assert(await desktopNav.locator('.vh-student-desktop-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'All desktop destinations fit the grid');
    await desktopNav.getByRole('button',{name:'برنامه من',exact:true}).click();
  }
  await page.locator('[data-student-section="schedule"]').waitFor({state:'visible'});assert(new URL(page.url()).hash.includes('tab=schedule'));
  assert.equal(await page.locator('.vh-student-companion').count(),0);
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-student.png'),animations:'disabled'});record('student draft companion appears on overview only, task route retains compact layout');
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
  const chartProgress=page.locator('[data-chart-progress]:not(.vh-chart-progress-compact)');
  await chartProgress.waitFor({state:'visible'});
  assert((await chartProgress.locator('[data-chart-category]').count())>0);
  await chartProgress.getByText('این نمای پوشش فهرست چارت است، نه درصد قطعی فارغ‌التحصیلی.',{exact:false}).waitFor();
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
  assert.equal(await recs.locator('[data-recommendation-course]').count(),recCount);
  const courseIds=await recs.locator('[data-recommendation-course]').evaluateAll(els=>els.map(el=>el.getAttribute('data-recommendation-course')));
  assert.equal(new Set(courseIds).size,recCount);
  const firstComparison=recs.locator('[data-recommendation-groups]').first();
  await firstComparison.locator('summary').click();
  assert.equal(await firstComparison.getAttribute('open'),'');
  await firstComparison.locator('summary').click();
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
  await journey.locator('[data-journey-state=current]').waitFor({state:'visible'});
  assert.equal(await journey.locator('[data-journey-state]').count(),6);
  assert.equal(await journey.locator('[data-journey-state=upcoming]:disabled').count(),5);
  assert.equal(await journey.locator('[data-journey-state=current]').getAttribute('aria-current'),'step');
  await fit('guided student milestone track');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-journey-start.png'),animations:'disabled'});
  await journey.getByRole('button',{name:'پرونده‌ام را بررسی و تأیید کردم',exact:true}).click();
  await page.waitForURL(url=>new URLSearchParams(url.hash.split('?')[1]||'').get('tab')==='passed');
  await journey.locator('[aria-current=step][aria-label="مرحلهٔ ۲: سوابق درس‌ها"]').waitFor({state:'visible'});
  await journey.getByRole('button',{name:'سوابق ثبت‌شده را بررسی کردم',exact:true}).click();
  await page.waitForURL(url=>new URLSearchParams(url.hash.split('?')[1]||'').get('tab')==='offerings');
  await journey.locator('[aria-current=step][aria-label="مرحلهٔ ۳: شرایط این ترم"]').waitFor({state:'visible'});
  await journey.getByRole('button',{name:'انتخاب درس‌ها و پیشنهادها',exact:true}).click();
  // A URL change alone is not evidence that the confirmed step has rendered.
  const currentStep=journey.locator('button[aria-current="step"]');
  await page.waitForURL(url=>new URLSearchParams(url.hash.split('?')[1]||'').get('tab')==='registration');
  await page.locator('[data-student-section="registration"]').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.dc-stepper button[aria-current="step"]')?.getAttribute('aria-label')==='مرحلهٔ ۴: انتخاب درس‌ها');
  assert.equal(await currentStep.getAttribute('aria-label'),'مرحلهٔ ۴: انتخاب درس‌ها');
  assert.equal(await journey.locator('[data-journey-state=complete]').count(),3);
  assert.equal(await journey.locator('[data-journey-state=upcoming]:disabled').count(),2);
  assert.equal(await journey.locator('[data-journey-state=current]').count(),1);
  await fit('guided student course-selection milestone');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-journey-selection.png'),animations:'disabled'});
  record('guided milestone track reflects saved step and disables future milestones');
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
  const offeringSearch=offerings.getByRole('textbox',{name:'جست‌وجوی درس و استاد',exact:true});
  const clearOfferingFilters=offerings.getByRole('button',{name:'پاک کردن فیلترهای ارائه',exact:true});
  await offeringSearch.fill('VAHEDCHI-NO-OFFERING-TEST');
  assert.equal(await offerings.locator('[data-offering-course]').count(),0);
  await clearOfferingFilters.focus();
  await clearOfferingFilters.press('Enter');
  assert.equal(await offerings.locator('[data-offering-course]').count(),courseCount);
  assert.equal(await offeringSearch.evaluate(el=>document.activeElement===el),true,'Clearing filters must return focus to catalogue search');
  await offeringSearch.fill('   ');
  assert.equal(await clearOfferingFilters.count(),0,'Whitespace alone is not an active filter');
  await offeringSearch.fill('DEMO-۱۰۹_۰۱');
  const matchedOffering=offerings.locator('[data-offering-course]');
  assert.equal(await matchedOffering.count(),1,'A normalized course-and-group code must locate its course');
  assert.match(await matchedOffering.innerText(),/معادلات دیفرانسیل/);
  await offeringSearch.fill('DEMO-۱۰۹_۹۹');
  assert.equal(await matchedOffering.count(),0,'A nonexistent group must not match');
  await clearOfferingFilters.click();
  assert.equal(await matchedOffering.count(),courseCount);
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
  const registrationNav=mobile
    ? page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}).getByRole('button',{name:'صف ثبت',exact:true})
    : page.getByRole('navigation',{name:'بخش‌های میز کار دانشجو'}).getByRole('button',{name:'انتخاب درس و صف ثبت',exact:true});
  await registrationNav.click();
  await page.locator('[data-student-section="registration"]').waitFor({state:'visible'});
  const registration=page.getByRole('region',{name:'انتخاب درس و صف ثبت یکپارچه',exact:true});
  const courseNext=registration.getByRole('button',{name:'مرحله بعد: اولویت استاد',exact:true});
  await courseNext.waitFor();
  const discovery=registration.getByRole('group',{name:'فیلتر درس‌های پیشنهادی',exact:true});
  await discovery.waitFor();
  const beforeDiscovery=await readDemoPlan();
  const orderControl=registration.getByRole('combobox',{name:'ترتیب نمایش درس‌ها',exact:true});
  await orderControl.selectOption('name');
  const courseOrder=await registration.locator('[data-discovery-course] .vh-wishlist-course-name').allTextContents();
  assert.deepEqual(courseOrder,[...courseOrder].sort((a,b)=>a.localeCompare(b,'fa')));
  await orderControl.selectOption('semester');
  assert.equal(await orderControl.inputValue(),'semester');
  const reviewNav=registration.getByRole('navigation',{name:'مرور فهرست درس‌ها و سبد'});
  await reviewNav.getByRole('button',{name:/^مرور سبد/}).click();
  assert.equal(await registration.getByRole('heading',{name:'درس‌های انتخاب‌شده',exact:true}).evaluate(el=>document.activeElement===el),true);
  await reviewNav.getByRole('button',{name:'مرور درس‌های چارت',exact:true}).click();
  assert.equal(await registration.getByRole('heading',{name:'درس‌های قابل افزودن به سبد',exact:true}).evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(await readDemoPlan(),beforeDiscovery,'Sort and section review must not mutate saved choices');
  await discovery.getByRole('button',{name:/^بدون گروه در گزارش/}).click();
  assert.equal(await registration.locator('[data-discovery-course]:not([data-discovery-availability="not-offered"])').count(),0);
  const courseSearch=registration.getByRole('searchbox',{name:'جست‌وجوی درس برای سبد',exact:true});
  await courseSearch.fill('VAHEDCHI-NO-COURSE-TEST');
  await registration.getByText('درسی با جست‌وجو و فیلتر فعلی پیدا نشد. فیلترها را پاک کن.',{exact:true}).waitFor();
  await registration.getByRole('button',{name:'پاک‌کردن فیلتر درس‌ها',exact:true}).click();
  assert.equal(await courseSearch.inputValue(),'');
  assert.equal(await orderControl.inputValue(),'priority');
  assert.equal(await discovery.getByRole('button',{name:/^همه/}).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await readDemoPlan(),beforeDiscovery,'Discovery filters must never alter saved choices');
  await fit('student course discovery');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-course-discovery.png'),fullPage:true,animations:'disabled'});
  const beforeBatch=await readDemoPlan();
  await registration.getByRole('button',{name:'انتخاب چند درس',exact:true}).click();
  const wishlistBatch=registration.locator('[data-wishlist-batch]');
  const choices=registration.locator('input[aria-label^="انتخاب چندتایی "]');
  if(await choices.count()>0){await choices.first().check();assert.equal(await wishlistBatch.getByRole('button',{name:'تأیید افزودن درس‌های منتخب'}).isEnabled(),true);}
  assert.deepEqual(await readDemoPlan(),beforeBatch,'Batch selection is local until explicitly saved');
  await wishlistBatch.getByRole('button',{name:'انصراف از انتخاب چندتایی'}).click();
  assert.deepEqual(await readDemoPlan(),beforeBatch,'Cancelling batch must not change saved plan');
  record('course discovery: three sorting modes, section focus, status filter, empty search, reset, unchanged plan, local batch cancellation and RTL fit');
  if(!(await readDemoPlan()).wishlistCourseIds?.includes('math2')){
    await registration.getByRole('button',{name:'انتخاب چند درس',exact:true}).click();
    await registration.getByRole('checkbox',{name:'انتخاب چندتایی ریاضی عمومی ۲',exact:true}).check();
    await wishlistBatch.getByRole('button',{name:'تأیید افزودن درس‌های منتخب',exact:true}).click();
    await registration.getByRole('button',{name:'حذف ریاضی عمومی ۲ از سبد',exact:true}).waitFor();
    assert((await readDemoPlan()).wishlistCourseIds.includes('math2'));
  }
  await courseNext.click();
  const mathTeachers=registration.locator('[data-teacher-course="math2"]');
  await mathTeachers.waitFor({state:'visible'});
  const teacherDisclosure=mathTeachers.locator('button[aria-controls="course-teachers-math2"]');
  if(await teacherDisclosure.getAttribute('aria-expanded')!=='true')await teacherDisclosure.click();
  const teacherSearch=mathTeachers.getByRole('searchbox',{name:'جست‌وجوی استاد یا شماره گروه',exact:true});
  await teacherSearch.waitFor();
  const teacherPlan=await readDemoPlan();assert.equal(teacherPlan.journeyStep,5);
  const primaryTeacher=mathTeachers.locator('[data-teacher-offering="off-math2"]');
  const alternativeTeacher=mathTeachers.locator('[data-teacher-offering="off-math2-alt"]');
  await primaryTeacher.waitFor();await alternativeTeacher.waitFor();
  await teacherSearch.fill('استاد نمونه جایگزین');
  await alternativeTeacher.waitFor();await primaryTeacher.waitFor();
  await teacherSearch.fill('VAHEDCHI-NO-TEACHER-TEST');
  await alternativeTeacher.waitFor({state:'detached'});
  await primaryTeacher.waitFor();
  await mathTeachers.getByRole('button',{name:'پاک‌کردن فیلتر',exact:true}).click();
  await alternativeTeacher.waitFor();
  await mathTeachers.getByRole('button',{name:'نیازمند بررسی',exact:true}).click();
  await alternativeTeacher.getByText('اطلاعات زمانی یا گروه‌های ذخیره‌شده برای بررسی کامل کافی نیست.',{exact:true}).waitFor();
  await mathTeachers.getByRole('button',{name:'پاک‌کردن فیلتر',exact:true}).click();
  assert.deepEqual(await readDemoPlan(),teacherPlan,'Read-only teacher comparison must not mutate choices');
  await fit('teacher comparison');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-teacher-comparison.png'),fullPage:true,animations:'disabled'});
  record('teacher comparison: saved primary retained, normalized search, missing exam warning, filter reset and unchanged plan');
  // The initial demo is volatile until the first actual student write.
  // Run this fixture after the existing confirmed journey/teacher checks materialize it.
  const priorWeek=await page.evaluate(()=>localStorage.getItem('darschin_browser_mock_pilot_v4'));
  assert(priorWeek);
  try{
    await page.evaluate(prior=>{
      const fixture=JSON.parse(prior);
      if(fixture.profile?.userId!=='demo-student')throw Error('Expected only the isolated student fixture');
      const offerings=fixture.collections['/api/offerings'];
      Object.assign(offerings.find(row=>row.id==='off-math2'),{dayOfWeek:'شنبه',startTime:'۰۹:۰۰',endTime:'۱۰:۰۰'});
      Object.assign(offerings.find(row=>row.id==='off-physics'),{dayOfWeek:'شنبه',startTime:'09:30',endTime:'10:30'});
      Object.assign(offerings.find(row=>row.id==='off-logic'),{dayOfWeek:'یکشنبه',startTime:'10:00',endTime:'11:00'});
      Object.assign(offerings.find(row=>row.id==='off-english'),{dayOfWeek:'',startTime:'',endTime:''});
      Object.assign(fixture.plan,{wishlistCourseIds:['math2','physics','english','logic'],journeyStep:6,selectedOfferingIds:['off-math2','off-physics','off-english','off-logic']});
      localStorage.setItem('darschin_browser_mock_pilot_v4',JSON.stringify(fixture));
    },priorWeek);
    await page.goto(base+'?plannerPrint=1#/demo/student?tab=schedule',{waitUntil:'domcontentloaded'});
    const overview=page.getByRole('region',{name:'نمای کلی هفته',exact:true});
    await overview.waitFor();
    assert.equal(await overview.getAttribute('data-visible-count'),'3');
    assert.equal(await overview.getAttribute('data-outside-count'),'1');
    assert.equal(await overview.getAttribute('data-occupied-minutes'),'150');
    assert.equal(await overview.locator('[data-week-day="شنبه"]').getAttribute('data-day-minutes'),'90');
    assert.equal(await overview.locator('[data-week-day="شنبه"]').getAttribute('data-conflict'),'true');
    const beforeView=await page.evaluate(()=>JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')).plan);
    if(!mobile){
      await page.getByRole('button',{name:'نمای روزانه',exact:true}).click();
      assert.equal(await page.getByRole('region',{name:'برنامهٔ پیوستهٔ هفتگی از ساعت ۷ تا ۲۰',exact:true}).isVisible(),false);
    }
    const daily=page.getByRole('region',{name:'برنامهٔ فشردهٔ هفتگی',exact:true});
    await daily.waitFor();
    const dayTab=daily.getByRole('tab',{name:/شنبه/}).first();
    await dayTab.focus();await page.keyboard.press('ArrowLeft');
    assert.match(await daily.locator('[role=tab][aria-selected=true]').innerText(),/یکشنبه/);
    await fit('daily timetable');
    await page.screenshot({path:path.join(artifacts,'vahedchi-week-agenda.png'),fullPage:true,animations:'disabled'});
    if(!mobile){
      await page.getByRole('button',{name:'نمای هفتگی',exact:true}).click();
      await page.getByRole('region',{name:'برنامهٔ پیوستهٔ هفتگی از ساعت ۷ تا ۲۰',exact:true}).waitFor();
      assert.equal(await daily.isVisible(),false);
    }
    await fit('week overview');
    await page.screenshot({path:path.join(artifacts,'vahedchi-week-overview.png'),fullPage:true,animations:'disabled'});
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('darschin_browser_mock_pilot_v4')).plan),beforeView);
    record('Weekly overview uses union of real fixture intervals, reports off-grid classes; day/week navigation never writes plan');
  }finally{await page.evaluate(prior=>localStorage.setItem('darschin_browser_mock_pilot_v4',prior),priorWeek);}
  await page.goto(base+'#/demo/admin',{waitUntil:'domcontentloaded'});const management=page.locator('[data-product-workspace="management"]');await management.waitFor({state:'visible',timeout:30000});
  assert.equal(await management.getAttribute('data-admin-density'),'overview');
  assert.equal(await page.locator('.pasho-companion,.pasho-orbit,[data-student-motion],.vc-cockpit,[data-vachi-product-portrait]').count(),0);await fit('management shell');
  const overviewOps=management.locator('[data-admin-overview=semester-operations]');
  await overviewOps.waitFor();
  assert.equal(await overviewOps.locator('[data-admin-metric-group]').count(),3);
  assert.equal(await overviewOps.locator('[data-admin-metric]').count(),10);
  await page.waitForFunction(()=>document.querySelector('[data-admin-metric=totalStudents] dd')?.textContent!=='—');
  const overviewAction=overviewOps.locator('[data-admin-overview-task=demand]');
  assert.equal(await overviewAction.count(),1);
  await fit('management operations overview');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-management-overview.png'),fullPage:true,animations:'disabled'});
  await overviewAction.focus();await page.keyboard.press('Enter');
  await page.locator('.dc-workspace-section h2').filter({hasText:/^نیازسنجی و گزارش مدیر گروه$/}).waitFor();
  assert(new URL(page.url()).hash.includes('tab=demand'));
  assert.equal(await management.locator('[data-admin-overview]').count(),0);
  await page.goto(base+'#/demo/admin',{waitUntil:'domcontentloaded'});
  await overviewOps.waitFor();
  record('Management operations overview: grouped actual metric data and authorized keyboard task routing');
  const demoTools=page.locator('[data-management-demo-tools]');
  assert.equal(await demoTools.evaluate(el=>el.open),false);
  await demoTools.locator('summary').click();
  await demoTools.getByRole('button',{name:'گزارش باگ دمو',exact:true}).click();
  const feedback=page.getByRole('dialog',{name:'ساخت گزارش باگ قابل اشتراک',exact:true});
  await feedback.waitFor();
  await feedback.getByRole('textbox',{name:'عنوان خطا',exact:true}).focus();
  await page.keyboard.press('Control+k');
  assert.equal(await page.getByRole('dialog',{name:'فهرست بخش‌های مدیریت',exact:true}).count(),0);
  assert.equal(await feedback.getByRole('textbox',{name:'عنوان خطا',exact:true}).evaluate(el=>el===document.activeElement),true);
  await feedback.getByRole('button',{name:'بستن فرم گزارش باگ',exact:true}).click();
  await feedback.waitFor({state:'hidden'});await demoTools.locator('summary').click();
  if(mobile){
    const trigger=page.getByRole('button',{name:'بازکردن فهرست بخش‌های مدیریت',exact:true});
    await trigger.click();
    const drawer=page.getByRole('dialog',{name:'فهرست بخش‌های مدیریت',exact:true});
    await drawer.waitFor();assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
    await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    await trigger.click();await drawer.waitFor();
    await page.setViewportSize({width:1024,height:844});
    await drawer.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.body.style.overflow!=='hidden');
    assert.equal(await page.getByRole('complementary',{name:'ناوبری دسکتاپ مدیریت'}).evaluate(el=>el.contains(document.activeElement)),true);
    await page.setViewportSize(viewport);
  }
  record('management demo tools and modal shortcut ownership, mobile drawer Escape/resize');
  await page.getByRole('button',{name:'جست‌وجوی سریع بخش‌های مدیریت',exact:true}).click();
  const search=page.getByRole('searchbox',{name:'جست‌وجوی بخش‌های مدیریت',exact:true});await search.waitFor();
  await search.fill('نیازسنجی');
  await page.getByRole('button',{name:'نیازسنجی و گزارش مدیر گروه',exact:true}).filter({visible:true}).click();
  await page.locator('.dc-workspace-section h2').filter({hasText:/^نیازسنجی و گزارش مدیر گروه$/}).waitFor();
  assert.equal(await management.getAttribute('data-admin-density'),'compact');
  const help=management.locator('.dc-workspace-section .vh-context-help-compact');
  assert.equal(await help.evaluate(el=>el.open),false);
  await help.locator('summary').click();assert.equal(await help.evaluate(el=>el.open),true);
  await help.locator('summary').click();
  await page.evaluate(()=>window.scrollTo(0,0));await fit('compact management task');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-management.png'),animations:'disabled'});record('professional workspace uses compact task heading, contextual help and no student effects');
  // Reuse the authorized synthetic admin navigation and exercise the full
  // next-term workflow. No real API or permission is involved.
  await page.getByRole('button',{name:'جست‌وجوی سریع بخش‌های مدیریت',exact:true}).click();
  await search.waitFor();await search.fill('ارائه‌های ترمی');
  await page.getByRole('button',{name:'ارائه‌های ترمی',exact:true}).filter({visible:true}).click();
  await page.locator('.dc-workspace-section h2').filter({hasText:/^ارائه‌های ترمی$/}).waitFor();
  const planningPreview=page.locator('[data-department-preview]');
  await planningPreview.waitFor();
  assert.equal(await planningPreview.locator('[data-department-planner]').count(),0);
  await planningPreview.locator('summary').first().click();
  const department=planningPreview.getByRole('region',{name:'آزمایشگاه برنامه‌ریزی ارائه ترم آینده',exact:true});
  await department.waitFor({state:'visible',timeout:30000});
  assert.equal(await department.getAttribute('data-review-ready'),'true');
  assert.equal(await department.getByRole('option',{name:'درس عمومی نمونه',exact:true}).count(),0);
  assert.equal(await department.locator('[data-coverage-course=circuits]').getAttribute('data-remaining-sections'),'1');
  const week=department.locator('[data-department-week]');
  assert.equal(await week.locator('[data-week-day]').count(),7);
  assert.equal(await week.locator('[data-week-day="شنبه"]').getAttribute('data-week-lanes'),'2');
  const filterTeacher=department.getByRole('combobox',{name:'فیلتر استاد جدول'});
  await filterTeacher.selectOption('a');assert.equal(await week.locator('[data-department-session]').count(),1);
  await filterTeacher.selectOption('');assert.equal(await week.locator('[data-department-session]').count(),2);
  const rulePreview=department.locator('[data-department-slot-preview]');
  await rulePreview.locator('summary').click();
  assert.equal(await rulePreview.locator('[data-theory-slot][data-provisional=true]').count(),4);
  await rulePreview.getByRole('button',{name:'۲ واحد',exact:true}).click();
  assert.equal(await rulePreview.locator('input[aria-label="پایان مجاز"]').inputValue(),'');
  assert.equal(await rulePreview.getByRole('combobox',{name:'قاعده وقفه'}).inputValue(),'unknown');
  await rulePreview.locator('summary').click();
  await fit('department continuous timetable');
  const second=department.getByRole('article',{name:'گروه نمونه ۲',exact:true});
  await second.getByRole('combobox',{name:'استاد',exact:true}).selectOption('a');
  await second.getByText('هم‌پوشانی زمان تدریس استاد',{exact:true}).waitFor();
  assert.equal(await department.getAttribute('data-review-ready'),'false');
  await department.getByRole('button',{name:'بازنشانی نمونه',exact:true}).click();
  assert.equal(await department.getAttribute('data-review-ready'),'true');
  await department.getByRole('button',{name:'افزودن گروه نمونه',exact:true}).click();
  await department.getByRole('article',{name:'گروه نمونه ۳',exact:true}).getByText('استاد نامشخص',{exact:true}).waitFor();
  await department.getByRole('button',{name:'حذف گروه نمونه ۳',exact:true}).click();
  const method=department.getByRole('combobox',{name:'روش ساعت‌بندی پیشنهاد'});
  await method.selectOption('fixed');
  await department.getByRole('button',{name:'محاسبه پیشنهاد نمونه',exact:true}).click();
  const fixedProposal=department.getByRole('region',{name:'نتیجه پیشنهاد گروه‌ها',exact:true});
  await fixedProposal.getByText('آزمایشگاه مدار: تقاضا نامشخص',{exact:true}).waitFor();
  assert.equal(await fixedProposal.getByRole('button',{name:'افزودن پیشنهاد به پیش‌نویس نمونه',exact:true}).count(),1);
  await method.selectOption('flexible');await fixedProposal.waitFor({state:'hidden'});
  await department.getByRole('button',{name:'محاسبه پیشنهاد نمونه',exact:true}).click();
  const proposal=department.getByRole('region',{name:'نتیجه پیشنهاد گروه‌ها',exact:true});
  await proposal.getByText('آزمایشگاه مدار: تقاضا نامشخص',{exact:true}).waitFor();
  assert.equal(await department.getByRole('article',{name:'گروه نمونه ۳',exact:true}).count(),0);
  await department.getByRole('button',{name:'بازکردن مدیریت منابع تدریس',exact:true}).click();
  const resource=department.getByRole('region',{name:'مدیریت منابع تدریس نمونه',exact:true});
  await resource.getByText('استاد نمونه الف · عضو هیئت علمی · ۱ گروه',{exact:true}).click();
  const firstResource=resource.getByRole('article',{name:'منبع تدریس ۱',exact:true});
  assert.equal(await firstResource.getByRole('button',{name:'حذف منبع تدریس ۱',exact:true}).isDisabled(),true);
  await firstResource.getByRole('spinbutton',{name:'سقف دقیقه هفتگی',exact:true}).fill('60');
  await proposal.waitFor({state:'hidden'});
  await department.getByRole('article',{name:'گروه نمونه ۱',exact:true}).getByText('بیش از سقف تدریس',{exact:true}).waitFor();
  await firstResource.getByRole('spinbutton',{name:'سقف دقیقه هفتگی',exact:true}).fill('360');
  await department.getByRole('button',{name:'بستن مدیریت منابع تدریس',exact:true}).click();
  await department.getByRole('button',{name:'محاسبه پیشنهاد نمونه',exact:true}).click();
  await proposal.getByRole('button',{name:'افزودن پیشنهاد به پیش‌نویس نمونه',exact:true}).click();
  await department.getByRole('article',{name:'گروه نمونه ۳',exact:true}).waitFor();
  assert.equal(await department.locator('[data-coverage-course=circuits]').getAttribute('data-remaining-sections'),'0');
  assert.equal(await department.getAttribute('data-review-ready'),'true');
  const draft=department.getByRole('region',{name:'نسخه‌بندی و تأیید نمونه',exact:true});
  assert.equal(await draft.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).isDisabled(),true);
  await draft.getByRole('button',{name:'ثبت نسخه نمونه',exact:true}).click();
  await draft.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).click();
  await draft.getByRole('textbox',{name:'دلیل برگشت',exact:true}).fill('بازبینی نمونه');
  await draft.getByRole('button',{name:'برگشت برای اصلاح نمونه',exact:true}).click();
  await draft.getByRole('button',{name:'ثبت نسخه نمونه',exact:true}).click();
  await draft.getByRole('button',{name:'ارسال نمونه برای بررسی',exact:true}).click();
  await draft.getByRole('button',{name:'تأیید نسخه نمونه توسط آموزش',exact:true}).click();
  await draft.getByText('نسخه تأییدشده ثابت است. تغییرات جاری در آن اعمال نمی‌شوند.',{exact:true}).waitFor();
  for(const [label,ext] of [['دریافت CSV برنامه نمونه','csv'],['دریافت جدول HTML نمونه','html']]){
   const file=page.waitForEvent('download');await draft.getByRole('button',{name:label,exact:true}).click();
   assert((await file).suggestedFilename().endsWith('.'+ext));
  }
  await fit('department planning preview');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-department-planner.png'),fullPage:true,animations:'disabled'});
  await planningPreview.locator('summary').first().click();
  await department.waitFor({state:'hidden'});
  await planningPreview.locator('summary').first().click();
  await draft.getByText('نسخه تأییدشده ثابت است. تغییرات جاری در آن اعمال نمی‌شوند.',{exact:true}).waitFor();
  record('department preview: real route, additive proposal, resource conflict and invalidation, revision review and disclosure persistence');
  await planningPreview.locator('summary').first().click();
  const cohortPreview=page.locator('[data-cohort-preview]');
  assert.equal(await cohortPreview.locator('[data-cohort-allocation]').count(),0);
  await cohortPreview.locator('summary').first().click();
  const cohort=cohortPreview.locator('[data-cohort-allocation]');
  await cohort.waitFor({state:'visible',timeout:30000});
  const handoff=cohort.getByRole('region',{name:'پیش‌نمایش تحویل الگوها به آموزش',exact:true});
  assert.equal(await handoff.getByRole('button',{name:'دریافت بسته نمونه CSV',exact:true}).count(),0);
  await cohort.getByRole('button',{name:'پیش‌نمایش پیشنهاد چند الگو',exact:true}).click();
  const batch=cohort.getByRole('region',{name:'پیشنهاد چند الگو',exact:true});
  await batch.getByText('۸ الگوی جدید · ۴۰۰ نفر قابل بررسی · ۰ نفر باقی‌مانده',{exact:true}).waitFor();
  assert.equal(await cohort.getByRole('article',{name:'الگوی ورودی ۱',exact:true}).count(),0);
  await batch.getByRole('button',{name:'افزودن الگوهای پیشنهادی',exact:true}).click();
  await handoff.getByText('۴۰۰ نفر در بسته نمونه؛ ۰ نفر هنوز بدون الگو. این فهرست صرفاً برای بررسی آموزش است.',{exact:true}).waitFor();
  const csv=handoff.getByRole('button',{name:'دریافت بسته نمونه CSV',exact:true});
  const download=page.waitForEvent('download');await csv.click();
  assert.equal((await download).suggestedFilename(),'vahedchi-synthetic-cohort.csv');
  const firstQuota=cohort.getByRole('article',{name:'الگوی ورودی ۱',exact:true}).getByRole('spinbutton',{name:'سهمیه الگو',exact:true});
  await firstQuota.fill('51');
  await handoff.getByText('برای تهیه بسته، الگوها و ظرفیت‌های مشترک باید بدون هشدار باشند.',{exact:true}).waitFor();
  assert.equal(await csv.count(),0);
  await firstQuota.fill('50');await csv.waitFor();
  await fit('cohort allocation preview');
  await page.screenshot({path:path.join(artifacts,'vahedchi-product-cohort-allocation.png'),fullPage:true,animations:'disabled'});
  await cohortPreview.locator('summary').first().click();
  record('cohort preview: 400 synthetic entrants, explicit batch apply, capacity rejection and local CSV download');
  for(const route of ['/login','/register','/forgot-password']){await page.goto(base+'#'+route,{waitUntil:'domcontentloaded'});await page.locator('[data-product-auth]').waitFor();await page.locator('form').first().waitFor();await page.locator('h1').first().waitFor();assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('.vh-auth-progress [aria-current=step]').count(),1);assert.equal(await page.locator('.vh-auth-theme input[type=radio]').count(),2);assert.equal(await page.locator('.vh-auth-preview-note').count(),1);await fit(route);assert.equal(await page.locator('.pasho-companion,.pasho-orbit').count(),0);await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo(0,0);});await page.screenshot({path:path.join(artifacts,'vahedchi-product-'+route.slice(1)+'.png'),fullPage:true,animations:'disabled'});}
  await page.goto(base+'#/login',{waitUntil:'domcontentloaded'});
  const invalidMobile=page.locator('#login-mobile');
  const authTheme=page.locator('.vh-auth-theme');
  for(const name of ['روز','شب']){
   await authTheme.getByRole('radio',{name,exact:true}).check();
   await page.waitForFunction(expected=>document.documentElement.classList.contains('dark')===expected,name==='شب');
   // Theme classes and tokens update before the existing 180ms button
   // background-color transition completes. Await the exact final palette,
   // not an arbitrary sleep, and retain the independent strict assertions.
   await page.waitForFunction(()=>{
    const el=document.querySelector('.vh-auth .dc-auth-form button[type=submit]');
    if(!el)return false;
    const expected=document.createElement('span');
    expected.style.backgroundColor='var(--vh-accent)';expected.style.color='var(--vh-on-accent)';
    el.append(expected);
    const style=getComputedStyle(el),token=getComputedStyle(expected);
    const matches=style.backgroundColor===token.backgroundColor&&style.color===token.color&&style.backgroundImage==='none';
    expected.remove();return matches;
   },undefined,{timeout:2000});
   const palette=await page.locator('.vh-auth .dc-auth-form button[type=submit]').evaluate(el=>{
    const style=getComputedStyle(el),expected=document.createElement('span');
    expected.style.backgroundColor='var(--vh-accent)';expected.style.color='var(--vh-on-accent)';el.append(expected);
    const token=getComputedStyle(expected),result={background:style.backgroundColor,expectedBackground:token.backgroundColor,color:style.color,expectedColor:token.color,image:style.backgroundImage};expected.remove();return result;
   });
   assert.equal(palette.background,palette.expectedBackground);assert.equal(palette.color,palette.expectedColor);assert.equal(palette.image,'none');
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:path.join(artifacts,'vahedchi-product-login-'+(name==='روز'?'light':'dark')+'.png'),fullPage:true,animations:'disabled'});
  }
  await invalidMobile.fill('123');
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  await page.locator('#auth-form-error').waitFor();
  assert.equal(await invalidMobile.getAttribute('aria-invalid'),'true');
  assert.equal(await invalidMobile.getAttribute('aria-describedby'),'auth-form-error');
  await page.waitForFunction(()=>document.activeElement?.id==='login-mobile');
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});await fit('auth invalid field '+width);}
  await page.setViewportSize(initialViewport);
  await invalidMobile.fill('');
  assert.equal(await invalidMobile.getAttribute('aria-invalid'),null);
  record('Auth field feedback: explicit description, focus, correction and four-width reflow');
  await page.goto(base+'#/help',{waitUntil:'domcontentloaded'});await page.locator('h1').first().waitFor();assert.equal(await page.locator('.pasho-companion,.pasho-orbit').count(),0);
  const guide=page.locator('[data-public-product-page="/help"]');
  await guide.waitFor();assert.equal(await guide.locator('h1').innerText(),'راهنمای واحدچی');
  const helpSearch=guide.getByRole('searchbox');await helpSearch.fill('پيش‌نياز');
  assert(await guide.locator('.vh-guide-list details').count()>0);
  assert.match(await guide.getByRole('status').innerText(),/نتیجه/);
  await helpSearch.fill('zzzz-no-result');assert.equal(await guide.locator('.vh-guide-list details').count(),0);
  assert.equal(await guide.locator('.vh-guide-empty').count(),1);
  await guide.getByRole('button',{name:'پاک کردن جست‌وجو'}).click();assert.equal(await helpSearch.inputValue(),'');
  assert.equal(await helpSearch.evaluate(el=>document.activeElement===el),true);
  const firstGuide=guide.locator('.vh-guide-list details').first();
  await firstGuide.locator('summary').focus();await page.keyboard.press('Enter');assert.equal(await firstGuide.evaluate(el=>el.open),true);
  assert.match(await firstGuide.locator('a').getAttribute('href'),/tab=offerings/);
  await page.setViewportSize({width:390,height:844});await fit('public help mobile');
  await page.screenshot({path:path.join(artifacts,'vahedchi-public-help-mobile.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'باز کردن منوی سایت'}).click();await page.getByRole('dialog',{name:'واحدچی'}).waitFor();
  await page.setViewportSize({width:1280,height:844});await page.getByRole('dialog',{name:'واحدچی'}).waitFor({state:'hidden'});
  assert.equal(await page.getByRole('button',{name:'باز کردن منوی سایت'}).count(),0);
  await fit('public help desktop');await page.screenshot({path:path.join(artifacts,'vahedchi-public-help-desktop.png'),fullPage:true,animations:'disabled'});
  record('Public help: Persian search, empty/reset, keyboard disclosure, real task link and drawer breakpoint closure');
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
