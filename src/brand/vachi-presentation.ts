/** A nonessential customer-facing greeting never loops continuously. */
export const VACHI_PRESENTATION_SECONDS=4;
export function vachiPresentationTime(elapsed:number,presentation:boolean):number{
  const time=Number.isFinite(elapsed)?Math.max(0,elapsed):0;
  return presentation?Math.min(VACHI_PRESENTATION_SECONDS,time):time;
}
export function vachiPresentationCanRun(elapsed:number,presentation:boolean):boolean{
  return !presentation||vachiPresentationTime(elapsed,true)<VACHI_PRESENTATION_SECONDS;
}
