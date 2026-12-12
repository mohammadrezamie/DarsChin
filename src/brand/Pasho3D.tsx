import React, { useEffect, useRef, useState } from 'react';
import { createPashoRenderer } from './pasho-renderer';
import type { PashoMood } from './pasho-state';
import { centeredGaze, clampGaze, type Gaze } from './pasho-life';
import type { PashoDock } from './pasho-motion';

export function Pasho3D({mood,paused,visit,cueKey,dock,fallback}: {mood:PashoMood;paused:boolean;visit:number;cueKey?:string;dock?:PashoDock;fallback:React.ReactNode}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const gaze=useRef<Gaze>(centeredGaze);
  const [ready,setReady]=useState(false);
  const [yaw,setYaw]=useState(0.20);
  const [generation,setGeneration]=useState(0);
  const [engine,setEngine]=useState<ReturnType<typeof createPashoRenderer>>(null);
  useEffect(()=>{
    const node=canvas.current;if(!node)return;
    const renderer=createPashoRenderer(node);
    setEngine(renderer);setReady(!!renderer);
    const lost=(event:Event)=>{event.preventDefault();setReady(false);setEngine(null);};
    const restored=()=>setGeneration(v=>v+1);
    node.addEventListener('webglcontextlost',lost);node.addEventListener('webglcontextrestored',restored);
    return()=>{node.removeEventListener('webglcontextlost',lost);node.removeEventListener('webglcontextrestored',restored);renderer?.dispose();};
  },[generation]);
  useEffect(()=>{
    if(!engine||!canvas.current)return;
    const node=canvas.current;
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0, start=performance.now(), last=-Infinity, visible=true, elapsed=0, running=false;
    const stop=()=>{if(running)elapsed+=Math.max(0,(performance.now()-start)/1000);running=false;cancelAnimationFrame(frame);frame=0;};
    const still=()=>engine.draw(mood,0,yaw,true);
    const tick=(now:number)=>{
      frame=0;
      if(paused||preference.matches||!visible||document.hidden||mood==='idle'){stop();return;}
      if(now-last>=1000/30){engine.draw(mood,elapsed+(now-start)/1000,yaw,false,gaze.current);last=now;}
      frame=requestAnimationFrame(tick);
    };
    const sync=()=>{stop();if(!visible||document.hidden)return;still();if(!paused&&!preference.matches&&mood!=='idle'){start=performance.now();last=-Infinity;running=true;frame=requestAnimationFrame(tick);}};
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;sync();});
    observer?.observe(node);
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{if(visible&&!document.hidden)still();});
    resize?.observe(node);
    preference.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);sync();
    return()=>{stop();observer?.disconnect();resize?.disconnect();preference.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);};
  },[engine,mood,paused,visit,cueKey,dock,yaw]);
  return <div className="pasho-model" data-renderer={ready?'webgl':'fallback'}>
    <canvas ref={canvas} onPointerMove={event=>{const rect=event.currentTarget.getBoundingClientRect();gaze.current=clampGaze((event.clientX-rect.left)/Math.max(1,rect.width)*2-1,1-(event.clientY-rect.top)/Math.max(1,rect.height)*2);}} onPointerLeave={()=>{gaze.current=centeredGaze;}} className="pasho-canvas" aria-hidden="true" style={{visibility:ready?'visible':'hidden'}}/>
    {!ready&&<div className="pasho-model-fallback">{fallback}</div>}
    {ready&&<div className="pasho-orbit">
      <button type="button" onClick={()=>setYaw(y=>y-Math.PI/4)} aria-label="چرخاندن مدل پاشو به چپ">↶</button>
      <button type="button" onClick={()=>setYaw(0.20)} aria-label="نمای روبه‌روی پاشو">•</button>
      <button type="button" onClick={()=>setYaw(y=>y+Math.PI/4)} aria-label="چرخاندن مدل پاشو به راست">↷</button>
    </div>}
  </div>;
}
