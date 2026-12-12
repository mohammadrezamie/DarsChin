import { useEffect, useState } from 'react';
import { railProgress } from './pasho-motion';

/** Observe only viewport geometry, not page contents, pointer events or identity. */
export function usePashoScrollProgress(enabled:boolean):number {
  const [progress,setProgress]=useState(0);
  useEffect(()=>{
    if(!enabled)return;
    let pending=0;
    const update=()=>{
      pending=0;
      const root=document.scrollingElement;
      if(root)setProgress(railProgress(root.scrollTop,root.scrollHeight,root.clientHeight));
    };
    const schedule=()=>{if(!pending)pending=requestAnimationFrame(update);};
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule,{passive:true});
    update();
    return()=>{cancelAnimationFrame(pending);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);};
  },[enabled]);
  return progress;
}
