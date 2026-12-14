import {vachiPresentationTime,vachiPresentationCanRun} from './vachi-presentation';
import {vachiQualityKeys,vachiRenderBudget,type VachiQuality} from './vachi-render-budget';
import {vachiCameraKeys,type VachiCameraPreset} from './vachi-camera';
import { smoothVachiGaze } from './vachi-performance';
import { normalizeOrbit,orbitFromDrag } from './vachi-orbit';
import { companionName } from './companion-name';
import React, { useEffect, useRef, useState } from 'react';
import { createPashoSoftwareRenderer } from './pasho-software-renderer';
import { createPashoRenderer } from './pasho-renderer';
import type { PashoMood } from './pasho-state';
import { centeredGaze, clampGaze, type Gaze } from './pasho-life';
import type { PashoDock } from './pasho-motion';

export function Pasho3D({mood,paused,visit,cueKey,dock,fallback,interactive=false,presentation=false}: {mood:PashoMood;paused:boolean;visit:number;cueKey?:string;dock?:PashoDock;fallback:React.ReactNode;interactive?:boolean;presentation?:boolean}) {
  const stage=interactive||presentation;
  const canvas=useRef<HTMLCanvasElement>(null);
  const softwareCanvas=useRef<HTMLCanvasElement>(null);
  const gaze=useRef<Gaze>(centeredGaze);
  const renderedGaze=useRef<Gaze>(centeredGaze);
  const [mode,setMode]=useState<'webgl'|'software'|'fallback'>('fallback');
  const ready=mode!=='fallback';
  const yaw=useRef(.20);
  const redraw=useRef<(()=>void)|null>(null);
  const setYaw=(next:number|((old:number)=>number))=>{yaw.current=normalizeOrbit(typeof next==='function'?next(yaw.current):next);redraw.current?.();};
  const camera=useRef<VachiCameraPreset>('full');
  const [view,setView]=useState<VachiCameraPreset>('full');
  const quality=useRef<VachiQuality>('balanced');
  const [qualityChoice,setQualityChoice]=useState<VachiQuality>('balanced');
  const chooseQuality=(next:VachiQuality)=>{quality.current=next;setQualityChoice(next);redraw.current?.();};
  const qualityLabels:Record<VachiQuality,string>={balanced:'متعادل',detail:'جزئیات بیشتر',economy:'سبک'};
  const chooseView=(next:VachiCameraPreset)=>{camera.current=next;setView(next);yaw.current=.20;redraw.current?.();};
  const viewLabels:Record<VachiCameraPreset,string>={full:'نمای کامل',portrait:'نمای نزدیک',elevated:'نمای بالا'};
  const playhead=useRef({key:'',elapsed:0});
  const drag=useRef<{id:number;x:number;yaw:number}|null>(null);
  const [generation,setGeneration]=useState(0);
  const [engine,setEngine]=useState<ReturnType<typeof createPashoRenderer>>(null);
  useEffect(()=>{
    const node=canvas.current,cpuNode=softwareCanvas.current;if(!node||!cpuNode)return;
    const renderer=createPashoRenderer(node);
    let software:ReturnType<typeof createPashoSoftwareRenderer>=null;
    const useSoftware=()=>{software??=createPashoSoftwareRenderer(cpuNode);setEngine(software);setMode(software?'software':'fallback');};
    if(renderer){setEngine(renderer);setMode('webgl');}else useSoftware();
    const lost=(event:Event)=>{event.preventDefault();useSoftware();};
    const restored=()=>setGeneration(v=>v+1);
    node.addEventListener('webglcontextlost',lost);node.addEventListener('webglcontextrestored',restored);
    return()=>{node.removeEventListener('webglcontextlost',lost);node.removeEventListener('webglcontextrestored',restored);renderer?.dispose();software?.dispose();};
  },[generation]);
  useEffect(()=>{
    const node=mode==='software'?softwareCanvas.current:canvas.current;
    if(!engine||!node)return;
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const key=[mood,visit,cueKey,dock,presentation].join('|');
    if(playhead.current.key!==key)playhead.current={key,elapsed:0};
    let frame=0, start=performance.now(), last=-Infinity, visible=true, running=false, cost=0;
    const phase=()=>vachiPresentationTime(playhead.current.elapsed+(running?Math.max(0,(performance.now()-start)/1000):0),presentation);
    const stop=()=>{if(running)playhead.current.elapsed=phase();running=false;cancelAnimationFrame(frame);frame=0;};
    const still=()=>engine.draw(mood,playhead.current.elapsed,yaw.current,preference.matches||mood==='idle',renderedGaze.current,stage,camera.current,quality.current,presentation);
    const tick=(now:number)=>{
      frame=0;
      if(paused||preference.matches||!visible||document.hidden||mood==='idle'){stop();return;}
      if(!vachiPresentationCanRun(phase(),presentation)){stop();still();return;}
      const budget=vachiRenderBudget(mode==='software'?'software':'webgl',stage,quality.current);
      const interval=Math.max(1000/budget.fps,cost*2.5);
      if(now-last>=interval){
        const dt=Number.isFinite(last)?Math.max(0,(now-last)/1000):1/30;
        renderedGaze.current=smoothVachiGaze(renderedGaze.current,gaze.current,dt);
        const before=performance.now();engine.draw(mood,phase(),yaw.current,false,renderedGaze.current,stage,camera.current,quality.current,presentation);
        cost=.8*cost+.2*Math.min(500,performance.now()-before);last=now;
      }
      frame=requestAnimationFrame(tick);
    };
    const sync=()=>{stop();if(!visible||document.hidden)return;still();if(!paused&&!preference.matches&&mood!=='idle'&&vachiPresentationCanRun(playhead.current.elapsed,presentation)){start=performance.now();last=-Infinity;running=true;frame=requestAnimationFrame(tick);}};
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;sync();});
    observer?.observe(node);
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{if(visible&&!document.hidden&&!running)still();});
    resize?.observe(node);
    redraw.current=()=>{if(!running&&visible&&!document.hidden)still();};
    preference.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);sync();
    return()=>{redraw.current=null;stop();observer?.disconnect();resize?.disconnect();preference.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);};
  },[engine,mode,mood,paused,visit,cueKey,dock,stage,presentation]);
  const pointerDown=(event:React.PointerEvent<HTMLCanvasElement>)=>{if(presentation||!interactive||event.button!==0||!event.isPrimary)return;drag.current={id:event.pointerId,x:event.clientX,yaw:yaw.current};event.currentTarget.setPointerCapture?.(event.pointerId);};
  const pointerMove=(event:React.PointerEvent<HTMLCanvasElement>)=>{if(presentation)return;const rect=event.currentTarget.getBoundingClientRect();gaze.current=clampGaze((event.clientX-rect.left)/Math.max(1,rect.width)*2-1,1-(event.clientY-rect.top)/Math.max(1,rect.height)*2);const active=drag.current;if(interactive&&active?.id===event.pointerId)setYaw(orbitFromDrag(active.yaw,event.clientX-active.x,rect.width));};
  const pointerEnd=(event:React.PointerEvent<HTMLCanvasElement>)=>{if(drag.current?.id===event.pointerId)drag.current=null;};
  return <><div className="pasho-model" data-view={interactive?view:undefined} data-quality={interactive?qualityChoice:undefined} data-renderer={mode} data-interactive={interactive?'true':undefined} data-stage={stage?'true':undefined} data-presentation={presentation?'true':undefined}>
    <canvas ref={canvas} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} onPointerLeave={()=>{gaze.current=centeredGaze;}} className="pasho-canvas" aria-hidden="true" style={{visibility:mode==='webgl'?'visible':'hidden'}}/>
    <canvas ref={softwareCanvas} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} onPointerLeave={()=>{gaze.current=centeredGaze;}} className="pasho-canvas" aria-hidden="true" style={{visibility:mode==='software'?'visible':'hidden'}}/>
    {!ready&&<div className="pasho-model-fallback">{fallback}</div>}
    {ready&&!presentation&&<div className="pasho-orbit">
      <button type="button" onClick={()=>setYaw(y=>normalizeOrbit(y-Math.PI/4))} aria-label={"چرخاندن مدل "+companionName.fa+" به چپ"}>↶</button>
      <button type="button" onClick={()=>setYaw(0.20)} aria-label={"نمای روبه‌روی "+companionName.fa}>•</button>
      <button type="button" onClick={()=>setYaw(y=>normalizeOrbit(y+Math.PI/4))} aria-label={"چرخاندن مدل "+companionName.fa+" به راست"}>↷</button>
    </div>}
  </div>{ready&&interactive&&!presentation&&<div className="pasho-studio-controls">
    <div className="pasho-view-controls" role="group" aria-label="زاویه دید سه‌بعدی">
      {vachiCameraKeys.map(key=><button type="button" key={key} aria-pressed={view===key} onClick={()=>chooseView(key)}>{viewLabels[key]}</button>)}
    </div>
    <div className="pasho-quality-controls" role="group" aria-label="کیفیت نمایش سه‌بعدی">
      <span className="pasho-quality-caption">کیفیت رندر</span>
      <div>{vachiQualityKeys.map(key=><button type="button" key={key} aria-pressed={qualityChoice===key} onClick={()=>chooseQuality(key)}>{qualityLabels[key]}</button>)}</div>
      <small>{mode==='software'?'رندر پردازنده · حالت جزئیات بیشتر سقف امن پردازنده را حفظ می‌کند.':'رندر گرافیکی · حالت سبک مصرف رندر را کاهش می‌دهد.'}</small>
    </div>
  </div>}</>;
}
