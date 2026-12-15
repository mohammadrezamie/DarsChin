/** Local rendering controls only. Never fingerprint hardware, persist preferences,
 * collect telemetry, change academic data or infer device capability from identity. */
export const vachiQualityKeys=['balanced','detail','economy'] as const;
export type VachiQuality=typeof vachiQualityKeys[number];
export type VachiRenderMode='webgl'|'software';
export type VachiRenderBudget={pixelCap:number;fps:number;dprCap:number};
export function vachiRenderBudget(mode:VachiRenderMode,studio:boolean,quality:VachiQuality='balanced'):VachiRenderBudget{
  // Preserve the existing lightweight companion irrespective of studio choice.
  if(!studio)return mode==='software'?{pixelCap:360,fps:12,dprCap:1}:{pixelCap:360,fps:30,dprCap:2};
  if(quality==='economy')return mode==='software'?{pixelCap:220,fps:8,dprCap:1}:{pixelCap:280,fps:18,dprCap:1};
  if(quality==='detail')return mode==='software'?{pixelCap:360,fps:12,dprCap:1}:{pixelCap:960,fps:30,dprCap:2};
  return mode==='software'?{pixelCap:360,fps:12,dprCap:1}:{pixelCap:720,fps:30,dprCap:2};
}

/** IntersectionObserver callbacks can arrive after a queued paint. */
export function vachiCanvasInViewport(
 rect:Pick<DOMRectReadOnly,'width'|'height'|'top'|'right'|'bottom'|'left'>,
 viewportWidth:number,
 viewportHeight:number,
){
 return rect.width>0&&rect.height>0&&viewportWidth>0&&viewportHeight>0&&
  rect.bottom>0&&rect.right>0&&rect.top<viewportHeight&&rect.left<viewportWidth;
}

/** One scheduled frame at a time; cancelling or replacing the lease also
 * invalidates callbacks already dispatched by an animation-frame provider. */
export function createVachiFrameLease(request:(callback:(now:number)=>void)=>number,cancel:(id:number)=>void){
 let pending:number|null=null,version=0,closed=false;
 return {
  schedule(callback:(now:number)=>void){
   if(closed||pending!==null)return;
   const ticket=++version;
   pending=request(now=>{
    if(closed||ticket!==version)return;
    pending=null;version++;callback(now);
   });
  },
  cancel(){version++;if(pending!==null)cancel(pending);pending=null;},
  close(){closed=true;version++;if(pending!==null)cancel(pending);pending=null;},
 };
}
