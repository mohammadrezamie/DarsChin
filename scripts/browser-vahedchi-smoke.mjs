import assert from 'node:assert/strict';
import { execFileSync,spawn } from 'node:child_process';
import { mkdir,mkdtemp,rm,writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {finalizePagesPreview,pagesBase} from './build-pages-preview.mjs';

const engine=process.env.BROWSER_ENGINE||'chromium',mobile=process.env.BROWSER_VIEWPORT==='mobile';
assert(['chromium','firefox','webkit'].includes(engine));
assert(process.env.BROWSER_QA_ROOT,'Set BROWSER_QA_ROOT to an isolated Playwright installation.');
const playwright=createRequire(path.join(path.resolve(process.env.BROWSER_QA_ROOT),'package.json'))('playwright');
const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
const origin='http://127.0.0.1:4174',base=mobile?pagesBase:'/',home=origin+base+'#/';
const output=await mkdtemp(path.join(os.tmpdir(),'vahedchi-browser-'));
const artifacts=path.resolve('browser-artifacts');
await mkdir(artifacts,{recursive:true});
const report={engine,viewport,checks:[],pageErrors:[],unexpectedApiRequests:[],blockedExternalRequests:[],renderers:[]};
let server,browser,context,page,softwareContext;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const record=name=>{report.checks.push(name);console.log('VAHEDCHI PASS: '+name);};
const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('VITE_'))),NODE_ENV:'production',VITE_STATIC_PREVIEW:'true',VITE_VAHEDCHI_LANDING_PREVIEW:'true',VITE_PASHO_COMPANION_PREVIEW:'true',VITE_VAHEDCHI_RESEARCH_LAB:'true'};
const key='darschin_demo_planner_v1';
async function newContext(){
  const c=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:mobile,locale:'fa-IR',reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
  await c.addInitScript(()=>{
    // Test-only per-canvas frame witnesses, never product telemetry.
    const counts=new WeakMap();
    window.__vachiDrawCount=canvas=>counts.get(canvas)??0;
    const mark=canvas=>counts.set(canvas,(counts.get(canvas)??0)+1);
    const clear=WebGLRenderingContext.prototype.clear;
    WebGLRenderingContext.prototype.clear=function(...args){const result=clear.apply(this,args);mark(this.canvas);return result;};
    const put=CanvasRenderingContext2D.prototype.putImageData;
    CanvasRenderingContext2D.prototype.putImageData=function(...args){const result=put.apply(this,args);mark(this.canvas);return result;};
  });
  await c.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){report.blockedExternalRequests.push(url.origin);return route.abort();}
    if(/^(?:\/DarsChin)?\/api(?:\/|$)/.test(url.pathname)){report.unexpectedApiRequests.push(url.pathname);return route.abort();}
    return route.continue();
  });
  c.on('page',p=>p.on('pageerror',e=>report.pageErrors.push(e.message)));
  return c;
}
async function fit(p,label){
  const size=await p.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dir:getComputedStyle(document.querySelector('.darschin-app-shell')||document.documentElement).direction}));
  assert(size.scroll<=size.w+2,label+' page overflow '+JSON.stringify(size));
  assert.equal(size.dir,'rtl');record(label+' RTL and viewport fit');
}
// A selected quality button is not proof of a completed draw. Derive
// expected dimensions from an independent budget and actual CSS size.
async function waitQuality(p,canvas,mode,quality){
  const cap=mode==='software'?(quality==='economy'?220:360):({economy:280,balanced:720,detail:960})[quality];
  const dprCap=mode==='software'||quality==='economy'?1:2;
  await canvas.scrollIntoViewIfNeeded();
  const element=await canvas.elementHandle();
  assert(element,'Missing active quality canvas');
  try{
    await p.waitForFunction(({el,cap,dprCap})=>{
      const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
      const scale=Math.min(2,dprCap,devicePixelRatio||1,cap/Math.max(w,h));
      return window.__vachiDrawCount(el)>0&&el.width===Math.max(1,Math.min(cap,Math.round(w*scale)))&&el.height===Math.max(1,Math.min(cap,Math.round(h*scale)));
    },{el:element,cap,dprCap},{timeout:5000});
  }finally{await element.dispose();}
}
async function waitDraw(p,canvas,action){
  await canvas.scrollIntoViewIfNeeded();
  const element=await canvas.elementHandle();assert(element);
  try{
    const before=await element.evaluate(el=>window.__vachiDrawCount(el));
    await action();
    await canvas.scrollIntoViewIfNeeded();
    await p.waitForFunction(({el,before})=>window.__vachiDrawCount(el)>before,{el:element,before},{timeout:5000});
  }finally{await element.dispose();}
}
async function waitHero(p){
  await p.locator('.vc-welcome').waitFor({state:'visible',timeout:30000});
  await p.locator('.vc-character .pasho-model[data-renderer="webgl"], .vc-character .pasho-model[data-renderer="software"]').waitFor({state:'visible',timeout:20000});
  // Preserve natural initial viewport geometry; do not scroll here.
  await p.waitForFunction(()=>[...document.querySelectorAll('.vc-character canvas')].some(el=>getComputedStyle(el).visibility==='visible'&&window.__vachiDrawCount(el)>0));
}
try{
  // Build into an isolated temporary directory; never replace the legacy suite's dist or publish anything.
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--base='+base,'--outDir',output,'--emptyOutDir'],{env,stdio:'inherit'});
  if(mobile)finalizePagesPreview(output,'vahedchi',null);
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort','--base='+base,'--outDir',output],{env,stdio:'inherit'});
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error('Brand preview exited early.');
    try{if((await fetch(origin+base,{signal:AbortSignal.timeout(1000)})).ok){ready=true;break;}}catch{}
    await wait(500);
  }
  assert(ready,'Brand preview did not start.');
  browser=await playwright[engine].launch({headless:true});
  context=await newContext();
  await context.addInitScript(k=>{try{if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(['lab']));}catch{}},key);
  page=await context.newPage();
  await page.goto(home,{waitUntil:'domcontentloaded'});
  await waitHero(page);
  assert.equal(await page.locator('html').getAttribute('data-brand-preview'),'vahedchi');
  assert.match(await page.locator('link[rel="icon"]').getAttribute('href'),/vahedchi-icon\.svg$/);
  assert.equal(await page.locator('link[rel="manifest"]').count(),0);
  if(mobile){
    const marker=await (await fetch(origin+base+'preview-version.json')).json();
    assert.equal(marker.brand,'vahedchi');assert.equal(marker.synthetic,true);assert.equal(marker.api,'disabled');
    assert.equal(new URL(page.url()).pathname,pagesBase);
    assert((await fetch(origin+base+'vahedchi-icon.svg')).ok);
    record('actual Pages build uses project subpath, safe metadata and synthetic preview marker');
  }
  assert.equal(await page.locator('.vc-character').count(),1);
  assert.equal(await page.locator('.vc-feature-rail .vc-feature').count(),4);
  assert.equal(await page.locator('.vc-hero-week').count(),1);
  assert(await page.locator('.vc-hero-week-cell[data-occupied=true]').count()>0);
  const layout=await page.locator('.vc-hero-grid').evaluate(el=>getComputedStyle(el).gridTemplateAreas);
  assert(layout.includes('copy')&&layout.includes('character')&&layout.includes('features')&&layout.includes('week'));
  if(mobile){
    const geometry=await page.evaluate(()=>{
      const character=document.querySelector('.vc-character'),week=document.querySelector('.vc-hero-week'),canvas=Array.from(character?.querySelectorAll('canvas')??[]).find(el=>getComputedStyle(el).visibility==='visible');
      const c=character?.getBoundingClientRect(),w=week?.getBoundingClientRect(),v=canvas?.getBoundingClientRect();
      return {sceneTop:c?.top,sceneBottom:c?.bottom,weekTop:w?.top,visibleCanvas:v?Math.max(0,Math.min(v.bottom,innerHeight)-Math.max(v.top,0)):0,viewport:innerHeight};
    });
    assert(geometry.sceneBottom<=geometry.weekTop+2,'Mobile timetable must follow live scene: '+JSON.stringify(geometry));
    assert(geometry.visibleCanvas>=Math.min(120,geometry.viewport*.15),'VACHI must be visible on initial mobile viewport: '+JSON.stringify(geometry));
    record('mobile opening viewport prioritizes live VACHI before the timetable');
  }
  record('reference composition uses live hero, four feature routes and synthetic schedule');
  const pointerCard=page.locator('.vc-feature[data-student-motion="card"]').first();
  assert.equal(await page.locator('.vc-feature[data-student-motion="card"]').count(),3);
  if(await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches)){
    await page.emulateMedia({reducedMotion:'no-preference'});
    await pointerCard.scrollIntoViewIfNeeded();
    const b=await pointerCard.boundingBox();assert(b);
    await page.mouse.move(b.x+b.width*.2,b.y+b.height*.4);
    assert.equal(await pointerCard.getAttribute('data-pointer-active'),'true');
    const x=await pointerCard.evaluate(el=>parseFloat(el.style.getPropertyValue('--vc-pointer-x')));
    assert(x>=0&&x<50);
    await page.mouse.move(b.x+b.width*.8,b.y+b.height*.4);
    assert(await pointerCard.evaluate(el=>parseFloat(el.style.getPropertyValue('--vc-pointer-x')))>50);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.mouse.move(b.x+b.width*.7,b.y+b.height*.5);
    assert.equal(await pointerCard.getAttribute('data-pointer-active'),null);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.mouse.move(b.x+b.width*.4,b.y+b.height*.4);
    await page.mouse.move(1,1);
    assert.equal(await pointerCard.getAttribute('data-pointer-active'),null);
    await page.evaluate(()=>window.scrollTo(0,0));
    record('student pointer reacts locally, clears on exit, honors reduced motion');
  }else{assert.equal(await pointerCard.getAttribute('data-pointer-active'),null);record('coarse-pointer layout does not activate mouse motion');}
  assert.equal(await page.locator('.vc-studio').count(),1);
  assert.equal(await page.locator('.vc-demo-only').count(),0,'The brand studio replaces the duplicate legacy mini-planner.');
  assert.equal(await page.locator('#hero #workspaces').count(),1);
  assert.equal(await page.locator('h1').count(),1);
  const heroRenderer=await page.locator('.vc-character .pasho-model').getAttribute('data-renderer');
  report.renderers.push(heroRenderer);
  // A fallback alone must not silently certify the changed GPU shader.
  // Probe the same context attributes only when the hero chose CPU.
  if(heroRenderer==='software'){
    const available=await page.evaluate(()=>{
      const probe=document.createElement('canvas');
      const gl=probe.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
      if(!gl)return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    });
    assert(!available,'WebGL context available but VACHI fell back: investigate shader or resource initialization.');
    record('GPU unavailable; actual software renderer used');
  }else{
    assert.equal(heroRenderer,'webgl');
    record('actual GPU shader initialized');
  }
  await fit(page,'brand landing');
  assert.equal(await page.locator('.vc-character .pasho-model').getAttribute('data-stage'),'true');
  assert.equal(await page.locator('.vc-platform').count(),0,'Do not cover scene controls with a CSS platform.');
  await page.screenshot({path:path.join(artifacts,'vahedchi-landing-light.png'),animations:'disabled'});
  await page.locator('.vc-character .pasho-model').screenshot({path:path.join(artifacts,'vachi-studio-portrait-light.png'),animations:'disabled'});
  await page.getByRole('link',{name:'امکانات بیشتر',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#/');
  assert.equal(await page.locator('#hero').evaluate(el=>document.activeElement===el),true);
  await fit(page,'unified feature chapter');
  await page.locator('#workspaces').screenshot({path:path.join(artifacts,'vahedchi-feature-chapter.png'),animations:'disabled'});
  await page.evaluate(()=>window.scrollTo(0,0));
  record('single studio, one hero heading and preserved feature anchor');
  const studio=page.locator('#vc-studio'),choices=studio.locator('[data-demo-course]');
  assert.equal(await choices.count(),8);
  await page.getByRole('link',{name:'آزمایشگاه ترم',exact:true}).click();
  assert.equal(new URL(page.url()).hash,'#/');
  assert.equal(await studio.evaluate(el=>document.activeElement===el),true);
  record('section link retains hash route and keyboard focus');
  const chapterHeader=page.locator('.dc-landing-header');
  await page.waitForFunction(()=>document.querySelector('.dc-landing-header')?.getAttribute('data-active-chapter')==='vc-studio').catch(async error=>{
    console.error('Chapter alignment diagnostic',await page.evaluate(()=>({active:document.querySelector('.dc-landing-header')?.getAttribute('data-active-chapter'),headerBottom:document.querySelector('.dc-landing-header')?.getBoundingClientRect().bottom,rootPadding:getComputedStyle(document.scrollingElement??document.documentElement).scrollPaddingTop,studioTop:document.getElementById('vc-studio')?.getBoundingClientRect().top,studioMargin:getComputedStyle(document.getElementById('vc-studio')).scrollMarginTop,scrollY:window.scrollY})));
    throw error;
  });
  assert(Number(await chapterHeader.locator('[data-read-fraction]').getAttribute('data-read-fraction'))>0);
  if(mobile){
    await chapterHeader.getByRole('button',{name:'بازکردن منوی اصلی'}).click();
    const drawer=page.getByRole('dialog',{name:'منوی اصلی صفحه'});
    assert.equal(await drawer.getByRole('link',{name:'آزمایشگاه ترم',exact:true}).getAttribute('aria-current'),'location');
    await drawer.getByRole('button',{name:'بستن منوی اصلی'}).click();
  }else{
    assert.equal(await chapterHeader.getByRole('link',{name:'آزمایشگاه',exact:true}).getAttribute('aria-current'),'location');
  }
  assert.equal(new URL(page.url()).hash,'#/');
  record('reading location follows real section and remains independent of hash routing');
  await studio.locator('[data-demo-course="circuits"]').click();
  assert.equal(await studio.locator('.vc-quick-status').getAttribute('data-conflict'),'true');
  assert.equal(await studio.locator('.vc-studio-vachi').getAttribute('data-reaction'),'conflict');
  assert.match(await page.locator('.vc-speech').textContent(),/تداخل ساعت/);
  assert.equal(await page.locator('.vc-hero-week').getAttribute('data-conflict'),'true');
  assert(await page.locator('.vc-hero-week-cell[data-overlap=true]').count()>0);
  assert.match(await page.locator('.vc-hero-week').textContent(),/مدارهای الکتریکی/);
  record('sample conflict drives planner and mascot feedback');
  const week=page.locator('.vc-hero-week');
  await week.getByRole('button',{name:'بررسی شنبه',exact:true}).click();
  assert.equal(await week.locator('[data-review-course]').count(),2);
  assert.equal(await week.locator('[data-day-focus="true"]').count(),4);
  assert.match(await week.locator('.vc-hero-day-warning').textContent(),/تداخل ساعت/);
  assert.match(await page.locator('.vc-speech').textContent(),/شنبه.*تداخل ساعت/);
  await week.getByRole('button',{name:'بررسی پنجشنبه',exact:true}).click();
  assert.equal(await week.locator('[data-review-course]').count(),0);
  assert.match(await week.locator('.vc-hero-day-detail').textContent(),/درسی انتخاب نشده/);
  assert.match(await page.locator('.vc-speech').textContent(),/پنجشنبه.*درسی ندارد/);
  await week.getByRole('button',{name:'بستن جزئیات روز',exact:true}).click();
  assert.equal(await week.locator('.vc-hero-day-detail').getAttribute('data-open'),'false');
  assert.equal(await week.getByRole('button',{name:'بررسی پنجشنبه',exact:true}).evaluate(el=>document.activeElement===el),true);
  assert.equal(await studio.locator('[data-demo-course="circuits"]').getAttribute('aria-pressed'),'true');
  await fit(page,'interactive day inspector');
  record('day inspector and VACHI use actual shared sample data without changing selection');
  await studio.getByRole('button',{name:'ساخت گزینه‌های نمونه',exact:true}).click();
  assert.equal(await studio.locator('.vc-option').count(),3);
  await studio.getByRole('button',{name:'اعمال این نمونه',exact:true}).first().click();
  assert.equal(await studio.locator('.vc-quick-status').getAttribute('data-conflict'),'false');
  assert.equal(await studio.locator('.vc-studio-vachi').getAttribute('data-reaction'),'applied');
  assert.match(await page.locator('.vc-speech').textContent(),/برنامه نمونه اعمال شد/);
  assert.equal(await page.locator('.vc-hero-week').getAttribute('data-conflict'),'false');
  assert.equal(await page.locator('.vc-hero-week-cell[data-overlap=true]').count(),0);
  record('hero timetable tracks actual sample selection and conflicts');
  await fit(page,'studio comparison');
  await studio.getByRole('button',{name:'بازنشانی',exact:true}).click();
  await studio.locator('[data-demo-course="circuits"]').click();
  await studio.locator('.vc-constraints summary').click();
  await studio.getByRole('checkbox',{name:'ریاضی عمومی ۲',exact:true}).check();
  await studio.getByRole('checkbox',{name:'مدارهای الکتریکی ۱',exact:true}).check();
  await studio.getByRole('button',{name:'ساخت گزینه‌های نمونه',exact:true}).click();
  assert.equal(await studio.locator('.vc-option').count(),0);
  assert.match(await studio.locator('.vc-plan-options').textContent(),/درس‌های قفل‌شده با هم تداخل/);
  await studio.getByRole('checkbox',{name:'مدارهای الکتریکی ۱',exact:true}).uncheck();
  await studio.getByRole('checkbox',{name:'شنبه',exact:true}).check();
  assert.match(await studio.locator('.vc-plan-options').textContent(),/روز نامناسب/);
  await studio.getByRole('button',{name:'پاک کردن محدودیت‌ها',exact:true}).click();
  assert.equal(await studio.locator('.vc-option').count(),3);
  await studio.getByRole('button',{name:'اعمال این نمونه',exact:true}).first().click();
  assert.equal(await studio.locator('.vc-quick-status').getAttribute('data-conflict'),'false');
  await studio.getByRole('button',{name:'بازگشت یک تغییر',exact:true}).click();
  assert.equal(await studio.locator('.vc-quick-status').getAttribute('data-conflict'),'true');
  await studio.getByRole('button',{name:'ساخت گزینه‌های نمونه',exact:true}).click();
  await studio.getByRole('button',{name:'اعمال این نمونه',exact:true}).first().click();
  await fit(page,'studio constraints and undo');
  record('hard locks, excluded days, conflict diagnostics and reversible apply');
  await studio.screenshot({path:path.join(artifacts,'vahedchi-campus-studio.png'),animations:'disabled'});
  await studio.getByRole('link',{name:'انتقال به برنامه‌ریز کامل',exact:true}).click();
  const handoff=page.getByRole('region',{name:'تأیید انتقال برنامه نمونه'});
  await handoff.waitFor({state:'visible',timeout:20000});
  const stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.deepEqual(await stored(),['lab']);
  await handoff.getByRole('button',{name:'حفظ برنامه فعلی',exact:true}).click();
  await handoff.waitFor({state:'hidden'});
  assert.deepEqual(await stored(),['lab']);
  record('declining handoff preserves existing local plan');
  await page.goto(home,{waitUntil:'domcontentloaded'});
  await waitHero(page);
  await studio.getByRole('button',{name:'حذف همه',exact:true}).click();
  await studio.locator('[data-demo-course="physics"]').click();
  await studio.getByRole('link',{name:'انتقال به برنامه‌ریز کامل',exact:true}).click();
  await handoff.waitFor({state:'visible',timeout:20000});
  assert.deepEqual(await stored(),['lab']);
  await handoff.getByRole('button',{name:'تأیید و جایگزینی برنامه',exact:true}).click();
  await handoff.waitFor({state:'hidden'});
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.join(',')==='physics',key);
  await fit(page,'full planner');
  record('explicit acceptance writes only validated synthetic IDs');
  await page.goto(home,{waitUntil:'domcontentloaded'});
  await waitHero(page);
  const character=page.locator('.vc-character');
  const header=page.locator('.dc-landing-header').first();
  const picker=header.locator('select[aria-label="انتخاب حالت نمایش"]:visible');
  if(await picker.count())await picker.first().selectOption('dark');
  else await header.getByRole('button',{name:'حالت شب',exact:true}).click();
  await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
  await fit(page,'brand dark theme');
  await character.getByRole('button',{name:'سلام',exact:true}).click();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await wait(350);
  await character.getByRole('button',{name:'توقف حرکت',exact:true}).click();
  assert.equal(await character.getByRole('button',{name:'ادامه حرکت',exact:true}).getAttribute('aria-pressed'),'true');
  const canvas=character.locator('canvas:visible').first();
  await canvas.scrollIntoViewIfNeeded();
  await wait(200);
  const still=await canvas.screenshot({animations:'disabled'});
  await wait(250);
  assert(still.equals(await canvas.screenshot({animations:'disabled'})),'Paused 3D canvas changed.');
  await character.getByRole('button',{name:'چرخاندن مدل واچی به راست',exact:true}).click();
  await wait(150);
  const rotated=await canvas.screenshot({animations:'disabled'});
  assert(!still.equals(rotated),'Orbit did not change the rendered view.');
  if(!mobile){
    const box=await canvas.boundingBox();
    assert(box,'Canvas is missing.');
    await page.mouse.move(box.x+box.width*.40,box.y+box.height*.45);
    await page.mouse.down();await page.mouse.move(box.x+box.width*.65,box.y+box.height*.45,{steps:5});await page.mouse.up();
    assert(!rotated.equals(await canvas.screenshot({animations:'disabled'})),'Desktop drag did not orbit.');
  }
  record('pause freezes actual canvas; orbit controls render another view');
  await character.getByRole('button',{name:'نمای کامل',exact:true}).click();
  const fullView=await canvas.screenshot({animations:'disabled'});
  for(const [label,preset] of [['نمای نزدیک','portrait'],['نمای بالا','elevated']]){
    const control=character.getByRole('button',{name:label,exact:true});await control.click();
    assert.equal(await control.getAttribute('aria-pressed'),'true');
    assert.equal(await character.locator('.pasho-model').getAttribute('data-view'),preset);
    assert(!fullView.equals(await canvas.screenshot({animations:'disabled'})),'Camera preset must change actual rendered pixels while paused.');
  }
  await character.getByRole('button',{name:'نمای کامل',exact:true}).click();
  assert(fullView.equals(await canvas.screenshot({animations:'disabled'})),'Full view must restore the same paused frame.');
  record('three real camera views and deterministic paused reset');
  const studioQuality=character.getByRole('group',{name:'کیفیت نمایش سه‌بعدی'});
  const model=character.locator('.pasho-model');
  const activeCanvas=character.locator('canvas:visible').first();
  const qualitySize=()=>activeCanvas.evaluate(el=>Math.max(el.width,el.height));
  const renderMode=await model.getAttribute('data-renderer');
  await waitQuality(page,activeCanvas,renderMode,'balanced');
  const baselineQualitySize=await qualitySize();
  await studioQuality.getByRole('button',{name:'سبک',exact:true}).click();
  assert.equal(await model.getAttribute('data-quality'),'economy');
  await waitQuality(page,activeCanvas,renderMode,'economy');
  assert(await qualitySize()<=(renderMode==='software'?220:280));
  assert(await qualitySize()<=baselineQualitySize);
  await studioQuality.getByRole('button',{name:'جزئیات بیشتر',exact:true}).click();
  assert.equal(await model.getAttribute('data-quality'),'detail');
  await waitQuality(page,activeCanvas,renderMode,'detail');
  assert(await qualitySize()<= (renderMode==='software'?360:960));
  assert(await qualitySize()>=Math.min(baselineQualitySize,renderMode==='software'?360:960));
  await studioQuality.getByRole('button',{name:'متعادل',exact:true}).click();
  await waitQuality(page,activeCanvas,renderMode,'balanced');
  assert.equal(await qualitySize(),baselineQualitySize);
  await fit(page,'responsive render quality controls');
  record('real canvas quality budgets switch and restore without recreating the studio');
  await character.getByRole('button',{name:'پنهان کردن شخصیت',exact:true}).click();
  assert.equal(await character.locator('canvas').count(),0);
  await character.getByRole('button',{name:'نمایش شخصیت',exact:true}).click();
  await waitHero(page);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({path:path.join(artifacts,'vahedchi-landing-dark.png'),animations:'disabled'});
  await page.locator('.vc-character .pasho-model').screenshot({path:path.join(artifacts,'vachi-studio-portrait-dark.png'),animations:'disabled'});
  record('hide and restore companion');
  if(engine==='chromium'&&!mobile){
    softwareContext=await newContext();
    await softwareContext.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        if(type==='webgl'||type==='webgl2'||type==='experimental-webgl')return null;
        return Reflect.apply(original,this,[type,...args]);
      };
    });
    const cpu=await softwareContext.newPage();
    await cpu.goto(home,{waitUntil:'domcontentloaded'});
    await cpu.locator('.vc-character .pasho-model[data-renderer="software"]').waitFor({state:'visible',timeout:20000});
    report.renderers.push('forced-software');
    assert.equal(await cpu.locator('.vc-character .pasho-model').getAttribute('data-stage'),'true');
    await cpu.locator('.vc-character .pasho-model').screenshot({path:path.join(artifacts,'vahedchi-software.png'),animations:'disabled'});
    const cpuCanvas=cpu.locator('.vc-character canvas:visible').first();
    await waitQuality(cpu,cpuCanvas,'software','balanced');
    const stats=await cpuCanvas.evaluate(el=>{
      const ctx=el.getContext('2d'),data=ctx.getImageData(0,0,el.width,el.height).data;
      let opaque=0;const colors=new Set();
      for(let i=0;i<data.length;i+=4)if(data[i+3]){opaque++;colors.add((data[i]<<16)|(data[i+1]<<8)|data[i+2]);}
      return {width:el.width,height:el.height,opaque,colors:colors.size};
    });
    assert(stats.width<=360&&stats.height<=360);
    assert(stats.opaque>stats.width*stats.height*.05,'Software renderer has too few visible pixels.');
    assert(stats.colors>128,'Software renderer lacks tonal detail.');
    const beforeCpu=await cpuCanvas.screenshot({animations:'disabled'});
    await waitDraw(cpu,cpuCanvas,()=>cpu.getByRole('button',{name:'چرخاندن مدل واچی به راست',exact:true}).click());
    assert(!beforeCpu.equals(await cpuCanvas.screenshot({animations:'disabled'})),'Software orbit must change the actual frame.');
    await cpu.getByRole('button',{name:'توقف حرکت',exact:true}).click();
    await waitDraw(cpu,cpuCanvas,()=>cpu.getByRole('button',{name:'نمای کامل',exact:true}).click());
    const fullCpu=await cpuCanvas.screenshot({animations:'disabled'});
    await waitDraw(cpu,cpuCanvas,()=>cpu.getByRole('button',{name:'نمای نزدیک',exact:true}).click());
    assert(!fullCpu.equals(await cpuCanvas.screenshot({animations:'disabled'})),'CPU close-up must change actual pixels.');
    await waitDraw(cpu,cpuCanvas,()=>cpu.getByRole('button',{name:'نمای کامل',exact:true}).click());
    assert(fullCpu.equals(await cpuCanvas.screenshot({animations:'disabled'})),'CPU reset must restore the same paused frame.');
    record('forced WebGL unavailability uses actual CPU renderer');
    record('software depth frame has bounded dimensions, tonal detail and responsive orbit');
    const cpuQuality=cpu.getByRole('group',{name:'کیفیت نمایش سه‌بعدی'});
    await cpuQuality.getByRole('button',{name:'سبک',exact:true}).click();
    await waitQuality(cpu,cpuCanvas,'software','economy');
    assert(await cpuCanvas.evaluate(el=>Math.max(el.width,el.height))<=220);
    await cpuQuality.getByRole('button',{name:'متعادل',exact:true}).click();
    await waitQuality(cpu,cpuCanvas,'software','balanced');
    assert.equal(await cpuCanvas.evaluate(el=>Math.max(el.width,el.height)),Math.max(stats.width,stats.height));
    record('forced software renderer honors the same explicit economy control');
  }
  await page.goto(origin+base+'#/demo/student',{waitUntil:'domcontentloaded'});
  const student=page.locator('.vc-cockpit[data-workspace="student"]');
  await student.waitFor({state:'visible',timeout:30000});
  await fit(page,'brand student cockpit');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{
    const original=Element.prototype.animate;
    window.__vcSectionAnimations=[];
    if(typeof original==='function')Element.prototype.animate=function(...args){
      if(this.classList.contains('vc-section-accent'))window.__vcSectionAnimations.push(this.closest('[data-student-section]')?.getAttribute('data-student-section'));
      return Reflect.apply(original,this,args);
    };
  });
  await student.locator('[data-cockpit-action="schedule"]').click();
  await page.waitForFunction(()=>location.hash.includes('tab=schedule'));
  await student.locator('[data-cockpit-action="schedule"][aria-pressed="true"]').waitFor({state:'visible',timeout:15000});
  assert.equal(await student.locator('[data-cockpit-action="schedule"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-student-section="schedule"]').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.pasho-message')?.textContent?.includes('جدول هفتگی'));
  assert.match(await page.locator('.pasho-message').textContent(),/تأیید نبودن تداخل نیست/);
  await page.locator('[data-student-section="schedule"] .vc-section-return').click();
  assert.equal(await student.evaluate(el=>document.activeElement===el),true);
  assert(new URL(page.url()).hash.includes('tab=schedule'),'Return to cockpit must not change the workspace.');
  const motionSupported=await page.evaluate(()=>typeof Element.prototype.animate==='function'&&!matchMedia('(forced-colors: active)').matches);
  if(motionSupported)await page.waitForFunction(()=>window.__vcSectionAnimations.includes('schedule'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await student.locator('[data-cockpit-action="passed"]').click();
  await page.waitForFunction(()=>location.hash.includes('tab=passed'));
  await student.locator('[data-cockpit-action="passed"][aria-pressed="true"]').waitFor({state:'visible',timeout:15000});
  await page.locator('[data-student-section="passed"]').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.pasho-message')?.textContent?.includes('واقعاً گذروندی'));
  assert(!((await page.locator('.pasho-message').textContent())??'').includes('اول پرونده'));
  record('VACHI guidance follows actual student workspace rather than saved step');
  assert.equal(await page.evaluate(()=>window.__vcSectionAnimations.includes('passed')),false);
  if(mobile)assert.equal(await page.getByRole('navigation',{name:'دسترسی سریع میز کار دانشجو'}).getByRole('button',{name:'بخش‌های بیشتر میز کار'}).getAttribute('aria-current'),'page');
  record('student section orientation, focus return and reduced-motion-safe native animation');
  await page.screenshot({path:path.join(artifacts,'vahedchi-student-cockpit.png'),animations:'disabled'});
  record('student cockpit uses existing workspace navigation');
  await page.goto(origin+base+'#/demo/admin',{waitUntil:'domcontentloaded'});
  const admin=page.locator('.vc-cockpit[data-workspace="admin"]');
  await admin.waitFor({state:'visible',timeout:30000});
  await fit(page,'brand admin cockpit');
  assert.equal(await page.locator('.pasho-companion,.pasho-preview').count(),0,'Management must not reserve a mascot rail.');
  assert.equal(await admin.locator('[data-student-motion],.vc-cockpit-orbit').count(),0);
  assert.equal(await admin.getAttribute('data-design-audience'),'professional');
  assert.equal(await page.locator('[data-student-section],.vc-section-accent').count(),0);
  record('professional admin layout excludes mascot and student pointer motion');
  await admin.locator('[data-cockpit-action="demand"]').click();
  await page.waitForFunction(()=>location.hash.includes('tab=demand'));
  // Hash navigation can complete before React commits the new active tab.
  await admin.locator('[data-cockpit-action="demand"][aria-pressed="true"]').waitFor({state:'visible',timeout:15000});
  await page.locator('.dc-workspace-section h2').filter({hasText:/^نیازسنجی و گزارش مدیر گروه$/}).waitFor({state:'visible',timeout:15000});
  assert.equal(await admin.locator('[data-cockpit-action="demand"]').getAttribute('aria-pressed'),'true');
  await page.screenshot({path:path.join(artifacts,'vahedchi-admin-cockpit.png'),animations:'disabled'});
  record('admin cockpit uses existing authorized navigation');
  await page.getByRole('button',{name:'جست‌وجوی سریع بخش‌های مدیریت',exact:true}).click();
  const adminSearch=page.getByRole('searchbox',{name:'جست‌وجوی بخش‌های مدیریت',exact:true});
  await adminSearch.waitFor({state:'visible'});
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='جست‌وجوی بخش‌های مدیریت');
  await adminSearch.fill('پيش نياز');
  await adminSearch.press('Enter');
  await page.waitForFunction(()=>location.hash.includes('tab=academic-rules'));
  await page.locator('.dc-workspace-section h2').filter({hasText:/^قوانین آموزشی$/}).waitFor({state:'visible'});
  await page.getByRole('button',{name:'جست‌وجوی سریع بخش‌های مدیریت',exact:true}).click();
  await adminSearch.waitFor({state:'visible'});
  const recentDemand=page.locator('[data-admin-recent="demand"]').filter({visible:true});
  await recentDemand.waitFor({state:'visible'});await recentDemand.click();
  await page.waitForFunction(()=>location.hash.includes('tab=demand'));
  await page.locator('.dc-workspace-section h2').filter({hasText:/^نیازسنجی و گزارش مدیر گروه$/}).waitFor({state:'visible'});
  record('professional admin search accepts Persian variants, keyboard entry and permitted recent destinations');
  assert.deepEqual(report.pageErrors,[],'Uncaught brand browser errors');
  assert.deepEqual(report.unexpectedApiRequests,[],'Brand preview attempted live API');
}catch(error){
  report.failure=error instanceof Error?error.message:String(error);
  if(page)await page.screenshot({path:path.join(artifacts,'vahedchi-failure.png'),timeout:10000}).catch(()=>{});
  throw error;
}finally{
  await writeFile(path.join(artifacts,'vahedchi-report.json'),JSON.stringify(report,null,2)+'\n');
  await softwareContext?.close().catch(()=>{});
  await context?.close().catch(()=>{});
  await browser?.close().catch(()=>{});
  server?.kill('SIGTERM');
  await rm(output,{recursive:true,force:true});
}
