/** A presentation-only index of actual static preview sections, never a route
 * table or a student's academic progress. */
export const landingChapters=[
  {id:'vc-intro',label:'شروع'},
  {id:'vc-studio',label:'آزمایشگاه ترم'},
  {id:'workspaces',label:'امکانات سامانه'},
  {id:'eligibility',label:'قوانین آموزشی'},
  {id:'recommendations',label:'پیشنهاد درس'},
  {id:'schedule',label:'برنامه هفتگی'},
  {id:'data-flow',label:'ورود داده'},
  {id:'demand-showcase',label:'ابزار نیازسنجی'},
  {id:'vc-next',label:'قدم بعدی'},
] as const;
export type LandingChapterId=typeof landingChapters[number]['id'];
type Position={id:LandingChapterId;top:number};
export function landingChapterAt(positions:readonly Position[],readingLine:number):LandingChapterId{
  const valid=positions.filter(p=>Number.isFinite(p.top));
  if(!valid.length)return 'vc-intro';
  let active=valid[0].id;
  for(const p of valid)if(p.top<=readingLine)active=p.id;
  return active;
}
export function landingReadFraction(top:number,height:number,viewport:number):number{
  if(![top,height,viewport].every(Number.isFinite)||height<=0||viewport<=0)return 0;
  return Math.min(1,Math.max(0,-top/Math.max(1,height-viewport)));
}
