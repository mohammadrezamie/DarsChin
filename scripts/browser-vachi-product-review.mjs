import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime);
const playwright=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
for(const name of ['.env','.env.local','.env.production','.env.production.local'])assert(!existsSync(name),'Remove private dotenv files before synthetic review');
const output=await mkdtemp(path.join(os.tmpdir(),'vachi-product-review-'));
const artifacts=path.resolve('browser-artifacts');
await mkdir(artifacts,{recursive:true});
const origin='http://127.0.0.1:4176';
const report={checks:[],renderers:[],pageErrors:[],unexpectedRequests:[]};
const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('VITE_'))),NODE_ENV:'production',VITE_STATIC_PREVIEW:'true',VITE_VAHEDCHI_LANDING_PREVIEW:'true',VITE_PASHO_COMPANION_PREVIEW:'true',VITE_VAHEDCHI_RESEARCH_LAB:'false',VITE_VAHEDCHI_CHARACTER_REVIEW:'true'};
let server,browser,context;
try{
  execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--base=/','--outDir',output,'--emptyOutDir'],{env,stdio:'inherit'});
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4176','--strictPort','--base=/','--outDir',output],{env,stdio:'inherit'});
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error('Review server exited');
    try{if((await fetch(origin)).ok){ready=true;break;}}catch{}
    await new Promise(r=>setTimeout(r,500));
  }
  assert(ready);
  browser=await playwright.chromium.launch({headless:true});
  for(const [label,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844],['narrow-software',320,700]]){
    context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'fa-IR',hasTouch:label!=='desktop',reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
    if(label==='desktop')await context.addInitScript(()=>{
      // Test-only draw counters; no instrumentation in the product runtime.
      window.__vachiFrameCount=0;window.__vachiFramesByBackend={webgl:0,software:0};
      // Remember the canvas identity even after detachment. A selector-only
      // counter would miss an orphan callback drawing to a detached canvas.
      const portraitCanvases=new WeakSet();
      const count=(canvas,backend)=>{
        if(canvas.closest?.('[data-presentation=true]'))portraitCanvases.add(canvas);
        if(portraitCanvases.has(canvas)){window.__vachiFrameCount++;window.__vachiFramesByBackend[backend]++;}
      };
      const clear=WebGLRenderingContext.prototype.clear;
      WebGLRenderingContext.prototype.clear=function(...args){const result=clear.apply(this,args);count(this.canvas,'webgl');return result;};
      const put=CanvasRenderingContext2D.prototype.putImageData;
      CanvasRenderingContext2D.prototype.putImageData=function(...args){const result=put.apply(this,args);count(this.canvas,'software');return result;};
      const Observer=window.IntersectionObserver;
      const held=[];
      window.__vachiHoldOffscreen=false;
      window.__vachiHeldIntersections=()=>held.length;
      window.__vachiReleaseOffscreen=()=>{
        window.__vachiHoldOffscreen=false;
        for(const deliver of held.splice(0))deliver();
      };
      const Resize=window.ResizeObserver;
      window.__vachiResizeCount=0;
      window.ResizeObserver=class extends Resize{
        constructor(callback){
          super((entries,observer)=>{
            for(const entry of entries){
              if(entry.target instanceof HTMLCanvasElement&&entry.target.closest('[data-presentation=true]'))window.__vachiResizeCount++;
            }
            callback(entries,observer);
          });
        }
      };
      window.IntersectionObserver=class extends Observer{
        constructor(callback,options){
          super((entries,observer)=>{
            const immediate=[];
            for(const entry of entries){
              const delayed=window.__vachiHoldOffscreen&&!entry.isIntersecting&&
                entry.target instanceof HTMLCanvasElement&&entry.target.closest('[data-presentation=true]');
              if(delayed)held.push(()=>callback([entry],observer));else immediate.push(entry);
            }
            if(immediate.length)callback(immediate,observer);
          },options);
        }
      };
    });
    if(label==='narrow-software')await context.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'||type==='experimental-webgl'?null:get.call(this,type,...args);};
    });
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin||/^\/api(?:\/|$)/.test(url.pathname)){report.unexpectedRequests.push(url.origin+url.pathname);return route.abort();}
      return route.continue();
    });
    const page=await context.newPage();page.on('pageerror',e=>report.pageErrors.push(e.message));
    await page.goto(origin+'/#/',{waitUntil:'domcontentloaded'});
    const figure=page.locator('[data-vachi-product-portrait]');
    await figure.waitFor({state:'visible',timeout:30000});
    const model=figure.locator('[data-presentation="true"]');
    await model.locator('canvas:visible').waitFor({state:'visible',timeout:30000});
    await page.waitForFunction(()=>['webgl','software'].includes(document.querySelector('[data-presentation=true]')?.getAttribute('data-renderer')??''));
    const mode=await model.getAttribute('data-renderer');
    if(label==='narrow-software')assert.equal(mode,'software');
    const sceneBox=await figure.locator('.vh-vachi-review-scene').boundingBox();
    assert(sceneBox&&sceneBox.width>=Math.min(230,width*.65),'Portrait too small for the review viewport');
    report.renderers.push({label,mode,sceneWidth:sceneBox.width,sceneHeight:sceneBox.height});
    assert.equal(await page.locator('h1').count(),1);
    const theme=page.locator('.vh-header .vh-theme-switch');
    assert.equal(await theme.getByRole('radio').count(),2);
    for(const choice of await theme.getByRole('radio').all()){
      const bounds=await choice.boundingBox();assert(bounds&&bounds.width>=44&&bounds.height>=44,'Theme target too small');
    }
    const nav=page.locator('.vh-header nav');assert.equal(await nav.getByRole('link').count(),width>=768?4:0);assert.equal(await page.getByRole('button',{name:'باز کردن منوی سایت',exact:true}).count(),width<768?1:0);assert.equal(await page.locator('.vh-hero').getByText('VACHI',{exact:true}).count(),0);
    await theme.getByRole('radio',{name:'روز',exact:true}).check();
    await page.waitForFunction(()=>!document.documentElement.classList.contains('dark'));
    assert.equal(await page.locator('.vh-hero .vh-primary').count(),1);
    assert.equal(await page.locator('.vh-preview-course').count(),3);
    assert.equal(await page.locator('footer').count(),1);assert.equal(await page.locator('#vh-questions details').count(),0);
    assert.equal(await page.locator('.pasho-orbit,.pasho-studio-controls,.vc-welcome').count(),0);
    assert.equal(await figure.locator('button').count(),0);
    assert.equal(await model.getAttribute('data-stage'),'true');
    const dimensions=await model.locator('canvas:visible').evaluate(el=>({width:el.width,height:el.height}));
    assert(dimensions.width>32&&dimensions.height>32,'Renderer did not size its canvas');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),'Product portrait overflows viewport');
    const canvas=model.locator('canvas:visible');
    await figure.scrollIntoViewIfNeeded();
    // Let visibility/resize callbacks finish; a blank initial paint is not evidence.
    await page.waitForTimeout(150);
    const still=await canvas.screenshot({animations:'disabled'});
    await page.waitForTimeout(250);
    assert(still.equals(await canvas.screenshot({animations:'disabled'})),'Reduced motion portrait changes');
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(artifacts,'vachi-product-review-'+label+'-light.png'),fullPage:true,animations:'disabled'});
    await canvas.screenshot({path:path.join(artifacts,'vachi-product-review-'+label+'-actor.png'),animations:'disabled'});
    await page.locator('.vh-header .vh-theme-switch').getByRole('radio',{name:'شب',exact:true}).check();
    await page.waitForFunction(()=>document.documentElement.classList.contains('dark'));
    await page.screenshot({path:path.join(artifacts,'vachi-product-review-'+label+'-dark.png'),fullPage:true,animations:'disabled'});
    if(label==='desktop'){
      // Trigger a real resize repaint while the actor is offscreen and
      // the intersection notification is held. Reduced motion keeps the
      // check independent of the greeting length or renderer frame rate.
      await figure.scrollIntoViewIfNeeded();
      await page.evaluate(()=>{
        window.__vachiHoldOffscreen=true;
        window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
      });
      await page.waitForFunction(()=>window.__vachiHeldIntersections()>0&&
        document.querySelector('[data-presentation=true]').getBoundingClientRect().bottom<=0);
      const offscreen=await page.evaluate(()=>window.__vachiFrameCount);
      const resizeCount=await page.evaluate(()=>window.__vachiResizeCount);
      const priorWidth=await canvas.evaluate(node=>{
        const old=node.style.width;
        node.style.width=Math.floor(node.getBoundingClientRect().width*.75)+'px';
        return old;
      });
      await page.waitForFunction(count=>window.__vachiResizeCount>count,resizeCount);
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(()=>window.__vachiFrameCount),offscreen,'Offscreen portrait must not draw before the intersection callback');
      await page.evaluate(()=>window.__vachiReleaseOffscreen());
      await canvas.evaluate((node,width)=>{node.style.width=width;},priorWidth);
      await figure.scrollIntoViewIfNeeded();
      await page.waitForFunction(count=>window.__vachiFrameCount>count,offscreen);
      report.checks.push('Actual portrait skips an offscreen resize repaint before delayed intersection and resumes on return');
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.reload({waitUntil:'domcontentloaded'});
      await figure.scrollIntoViewIfNeeded();
      await canvas.waitFor({state:'visible'});
      await page.waitForTimeout(5300);
      const frozen=await canvas.screenshot({animations:'disabled'});
      await page.waitForTimeout(350);
      assert(frozen.equals(await canvas.screenshot({animations:'disabled'})),'Product greeting must stop rather than loop');
      const beforeLoss=await page.evaluate(()=>({...window.__vachiFramesByBackend}));
      const available=await page.evaluate(()=>{
        if(document.querySelector('[data-presentation=true]')?.getAttribute('data-renderer')!=='webgl')return false;
        const gl=document.querySelector('[data-presentation=true] canvas').getContext('webgl');
        const ext=gl?.getExtension('WEBGL_lose_context');
        if(!ext)return false;
        window.__vachiLoseContext=ext;ext.loseContext();return true;
      });
      if(available){
        await page.waitForFunction(()=>document.querySelector('[data-presentation=true]')?.getAttribute('data-renderer')==='software');
        await figure.scrollIntoViewIfNeeded();
        await page.waitForFunction(count=>window.__vachiFramesByBackend.software>count,beforeLoss.software);
        const softwareCount=await page.evaluate(()=>window.__vachiFramesByBackend.software);
        // Resize the actual CSS-sized fallback canvas; changing only the
        // viewport can leave its capped desktop dimensions unchanged.
        await canvas.evaluate(node=>{node.style.width=Math.floor(node.getBoundingClientRect().width*.75)+'px';});
        await page.waitForFunction(count=>window.__vachiFramesByBackend.software>count,softwareCount);
        await canvas.evaluate(node=>{node.style.width='';});
        const beforeRestore=await page.evaluate(()=>window.__vachiFramesByBackend.webgl);
        await page.evaluate(()=>window.__vachiLoseContext.restoreContext());
        await page.waitForFunction(()=>document.querySelector('[data-presentation=true]')?.getAttribute('data-renderer')==='webgl');
        await page.setViewportSize({width,height});
        await figure.scrollIntoViewIfNeeded();
        await page.waitForFunction(count=>window.__vachiFramesByBackend.webgl>count,beforeRestore);
        report.checks.push('Real WebGL context loss draws a software frame, then restores and draws WebGL');
      }else report.checks.push('Context-loss extension unavailable; restoration not exercised in this environment');
    }
    if(label==='desktop'){
      const editor=page.locator('.vh-sample-editor');
      await editor.locator('summary').click();
      const add=editor.locator('[data-landing-sample-choice=circuits]');
      await add.click();
      await page.waitForFunction(()=>document.querySelector('[data-vachi-product-portrait]')?.getAttribute('data-vachi-cue')==='review');
      assert.equal(await figure.locator('button').count(),0);
      await page.emulateMedia({reducedMotion:'reduce'});
      await figure.scrollIntoViewIfNeeded();
      await canvas.screenshot({path:path.join(artifacts,'vachi-product-review-desktop-conflict-actor.png'),animations:'disabled'});
      await editor.getByRole('button',{name:'بازگردانی نمونه',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('[data-vachi-product-portrait]')?.getAttribute('data-vachi-cue')==='thinking');
      await editor.locator('summary').click();
      assert.equal(await page.locator('.vh-preview-course').count(),3);
      report.checks.push('Actual sample interaction drives bounded private portrait cues; no technical control');
    }
    await page.locator('.vh-hero .vh-primary').click();
    await page.locator('[data-product-workspace="student"]').waitFor({state:'visible',timeout:30000});
    assert.equal(await page.locator('[data-vachi-product-portrait]').count(),0);
    if(label==='desktop'){
      const afterUnmount=await page.evaluate(()=>window.__vachiFrameCount);
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>window.__vachiFrameCount),afterUnmount,'Unmounted portrait must not draw');
      report.checks.push('Route transition leaves no product portrait draw calls');
    }
    report.checks.push(label+' product portrait, no technical controls, responsive, reduced motion, task route');
    await context.close();context=null;
  }
  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.unexpectedRequests,[]);
}catch(e){report.failure=e instanceof Error?e.message:String(e);throw e;}
finally{
  await writeFile(path.join(artifacts,'vachi-product-review-report.json'),JSON.stringify(report,null,2)+'\n');
  await context?.close().catch(()=>{});await browser?.close().catch(()=>{});server?.kill('SIGTERM');await rm(output,{recursive:true,force:true});
}
