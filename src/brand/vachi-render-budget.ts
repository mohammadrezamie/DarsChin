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
