import {useEffect,useState,type RefObject} from 'react';
import {landingChapters,landingChapterAt,landingReadFraction,landingReadingLine,type LandingChapterId} from './landing-chapters';

/** Local presentation state only. The scroll event merely queues one frame;
 * there is no scroll history, tracking, network request or persistence. */
export function useLandingChapters(enabled:boolean,main:RefObject<HTMLElement|null>,header:RefObject<HTMLElement|null>,progress:RefObject<HTMLSpanElement|null>){
  const [active,setActive]=useState<LandingChapterId>('vc-intro');
  useEffect(()=>{
    const body=main.current,bar=header.current,fill=progress.current;
    if(!enabled||!body||!bar||!fill)return;
    const sections=landingChapters.flatMap(chapter=>{
      const node=document.getElementById(chapter.id);
      return node&&body.contains(node)?[{id:chapter.id,node}]:[];
    });
    let frame:number|null=null;
    const update=()=>{
      frame=null;
      const bounds=body.getBoundingClientRect();
      const fraction=landingReadFraction(bounds.top,bounds.height,window.innerHeight);
      // Root scroll-padding and target scroll-margin are additive. Compare
      // the target's margin edge with the same padded viewport used by anchors.
      const root=document.scrollingElement??document.documentElement;
      const line=landingReadingLine(bar.getBoundingClientRect().bottom,parseFloat(getComputedStyle(root).scrollPaddingTop));
      const positions=sections.map(({id,node})=>({id,top:node.getBoundingClientRect().top,scrollMargin:parseFloat(getComputedStyle(node).scrollMarginTop)}));
      fill.style.transform='scaleX('+fraction.toFixed(4)+')';
      fill.dataset.readFraction=fraction.toFixed(4);
      setActive(landingChapterAt(positions,line));
    };
    const queue=()=>{if(frame===null)frame=window.requestAnimationFrame(update);};
    window.addEventListener('scroll',queue,{passive:true});
    window.addEventListener('resize',queue,{passive:true});
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(queue);
    observer?.observe(body);observer?.observe(bar);
    for(const {node} of sections)observer?.observe(node);
    queue();
    return()=>{if(frame!==null)window.cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);};
  },[enabled,main,header,progress]);
  return active;
}
