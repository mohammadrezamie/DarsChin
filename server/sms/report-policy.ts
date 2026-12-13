/** Shared single-process provider report admission. No secrets or phone
 * numbers are retained; accountRevision is an opaque SHA-256 fingerprint. */
export const REPORT_WINDOW_MS=7*86400000;
export const REPORT_COOLDOWN_MS=60000;
export function validReportBatch(value:unknown):value is string{
 return typeof value==='string'&&/^[1-9]\d{0,14}$/.test(value)&&Number.isSafeInteger(Number(value));
}
export function withinReportWindow(sentAt:number,now:number){
 const elapsed=now-sentAt;
 return Number.isFinite(elapsed)&&elapsed>=0&&elapsed<REPORT_WINDOW_MS;
}
export function reportRecentlyChecked(checkedAt:string|undefined,now:number){
 if(checkedAt===undefined)return false;
 const elapsed=now-Date.parse(checkedAt);
 return !Number.isFinite(elapsed)||elapsed<REPORT_COOLDOWN_MS;
}
export function validDeliveryStatus(value:unknown):value is number{
 return typeof value==='number'&&Number.isSafeInteger(value);
}
export function createReportAdmission(){
 const active=new Set<string>(),attempts=new Map<string,number>();
 return (accountRevision:string,batch:string,now=Date.now()):(()=>void)|null=>{
  if(!/^[a-f0-9]{64}$/.test(accountRevision)||!validReportBatch(batch)||!Number.isFinite(now))return null;
  const key=accountRevision+':'+batch;
  for(const [id,time] of attempts)if(now-time>=REPORT_COOLDOWN_MS)attempts.delete(id);
  if(active.has(key)||active.size>=2||attempts.has(key)||attempts.size>=100)return null;
  active.add(key);attempts.set(key,now);
  let released=false;
  return ()=>{if(!released){released=true;active.delete(key);}};
 };
}
export const admitDeliveryReport=createReportAdmission();
