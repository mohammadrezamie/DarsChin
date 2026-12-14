import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import {build} from 'vite';
const runtime=process.env.BROWSER_QA_ROOT;
assert(runtime,'Use existing pinned browser QA runtime');
const {chromium}=createRequire(path.join(path.resolve(runtime),'package.json'))('playwright');
const tmp=await mkdtemp(path.join(os.tmpdir(),'vachi-model-sheet-'));
const out=path.resolve('browser-artifacts/vachi-model-sheet');
await mkdir(out,{recursive:true});
let browser;
const report={views:[],expressions:[],drawCost:[],studioIsolation:[],errors:[],note:'Actual procedural model captures, not approved target artwork; timing measures synchronous draw submission, not GPU completion or device FPS'};
try{
 await writeFile(path.join(tmp,'index.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><title>VACHI model QA</title><style>body{margin:0;background:white}canvas{display:block;width:900px;height:900px;background:white}</style><canvas id="model"></canvas><script type="module" src="/review.js"></script></html>');
 await writeFile(path.join(tmp,'review.js'),`import {createPashoRenderer} from ${JSON.stringify(path.resolve('src/brand/pasho-renderer.ts'))};import {createPashoSoftwareRenderer} from ${JSON.stringify(path.resolve('src/brand/pasho-software-renderer.ts'))};import {vachiModelSheetAngles} from ${JSON.stringify(path.resolve('src/brand/vachi-camera.ts'))};
 const canvas=document.getElementById('model');let renderer;
 window.initialize=(mode)=>{renderer=mode==='webgl'?createPashoRenderer(canvas):createPashoSoftwareRenderer(canvas);return Boolean(renderer)};
 window.capture=(view,angle,stage=false)=>{renderer.draw('idle',0,angle*Math.PI/180,true,[0,0],stage,'full','detail',false,view);return {width:canvas.width,height:canvas.height}};
 window.expression=(mood,angle,time=0,reduced=true,gaze=[0,0])=>{renderer.draw(mood,time,angle*Math.PI/180,reduced,gaze,false,'full','detail',false,'expression');};
 window.measure=()=>{const samples=[];for(let i=0;i<10;i++){const t=performance.now();renderer.draw('welcome',i*.12,Math.PI/4,false,[.4,-.2],false,'full','detail',false,'expression');samples.push(performance.now()-t);}samples.sort((a,b)=>a-b);return {samples,medianMs:(samples[4]+samples[5])/2,p90Ms:samples[8],width:canvas.width,height:canvas.height};};
 window.angles=vachiModelSheetAngles;window.cleanup=()=>renderer?.dispose();`);
 await build({configFile:false,root:tmp,publicDir:false,build:{outDir:path.join(tmp,'dist'),emptyOutDir:true},logLevel:'warn'});
 browser=await chromium.launch({headless:true});
 for(const mode of ['webgl','software']){
  const page=await browser.newPage({viewport:{width:900,height:900},deviceScaleFactor:1});
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://vachi-review.invalid')return route.abort();
   const rel=url.pathname==='/'?'index.html':url.pathname.slice(1);
   const filename=path.resolve(tmp,'dist',rel);
   if(!filename.startsWith(path.resolve(tmp,'dist')+path.sep))return route.abort();
   const bytes=await readFile(filename);
   await route.fulfill({body:bytes,contentType:filename.endsWith('.html')?'text/html':'text/javascript'});
  });
  await page.goto('http://vachi-review.invalid/');
  await page.waitForFunction(()=>typeof window.initialize==='function');
  const ready=await page.evaluate(mode=>window.initialize(mode),mode);
  if(!ready&&mode==='webgl'){report.errors.push('WebGL unavailable; software evidence only');await page.close();continue;}
  assert(ready,'Software renderer must be available');
  const canvas=page.locator('#model');
  await page.evaluate(()=>window.capture('body',45,false));
  const ordinaryCapture=await canvas.screenshot();
  await page.evaluate(()=>window.capture('body',45,true));
  const stagedCapture=await canvas.screenshot();
  assert(stagedCapture.equals(ordinaryCapture),mode+': construction captures must ignore the live studio flag');
  report.studioIsolation.push(mode);
  const angles=await page.evaluate(()=>window.angles);
  for(const view of ['body','head']){
   let previous;
   for(const angle of angles[view]){
    const size=await page.evaluate(({view,angle})=>window.capture(view,angle),{view,angle});
    assert(size.width>100&&size.height>100);
    const capture=await page.locator('#model').screenshot();
    if(previous)assert(!capture.equals(previous),'Adjacent views must change');
    previous=capture;
    await writeFile(path.join(out,mode+'-'+view+'-'+String(angle).padStart(3,'0')+'.png'),capture);
    report.views.push({mode,view,angle,...size});
   }
  }
  // Match framing across the six product cues. Also inspect the transient
  // wink and an offset gaze, which the neutral orthographic sheet cannot show.
  for(const [name,mood,angle,time,reduced,gaze] of [
   ...['idle','welcome','guide','thinking','review','celebrate'].map(mood=>[mood,mood,0,0,true,[0,0]]),
   ['wink','welcome',45,1.1,false,[0,0]],['gaze','guide',45,2,false,[.8,-.4]],
  ]){
   await page.evaluate(({mood,angle,time,reduced,gaze})=>window.expression(mood,angle,time,reduced,gaze),{mood,angle,time,reduced,gaze});
   await canvas.screenshot({path:path.join(out,mode+'-expression-'+name+'.png')});
   report.expressions.push({mode,name,mood,angle,time,reduced,gaze});
  }
  const drawCost=await page.evaluate(()=>window.measure());
  assert(drawCost.samples.length===10&&drawCost.samples.every(v=>Number.isFinite(v)&&v>=0));
  report.drawCost.push({mode,...drawCost});
  await page.evaluate(()=>window.cleanup());await page.close();
 }
 assert.equal(report.views.filter(v=>v.mode==='software').length,14);
 assert.equal(report.expressions.filter(v=>v.mode==='software').length,8);
 assert(report.drawCost.some(v=>v.mode==='software'));
 assert.equal(report.errors.filter(x=>!x.startsWith('WebGL unavailable')).length,0);
}finally{
 await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 await browser?.close();await rm(tmp,{recursive:true,force:true});
}
